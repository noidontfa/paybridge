import { randomUUID } from 'node:crypto';
import {
  RequestMethod,
  type INestApplication,
  type Type,
} from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { applyGlobalPrefix } from '../../src/http-prefix.js';
import { AGENT_KEY_PERMISSIONS } from '../../src/identity/domain/permissions.js';
import {
  AGENT_ACCESS_KEY,
  AGENT_OPERATION_REFUSED,
  type AgentAccess,
} from '../../src/identity/infrastructure/http/agent-endpoint.js';
import { AgentRefusalController } from '../../src/identity/infrastructure/http/agent-refusal.controller.js';
import { IS_PUBLIC } from '../../src/identity/infrastructure/http/principal.guard.js';
import { bearer, createApiKey } from '../setup/api-keys.js';
import { createTestPrismaClient } from '../setup/test-prisma.js';
import { signedInHttp } from '../setup/users.js';

// Every route the app serves, found by discovery, so a new one is covered
// without being listed here (ADR 0013): an agent route names a Permission of
// the fixed list, and every other route refuses an Agent key.

const prisma = createTestPrismaClient();
let app: INestApplication;
let moduleRef: TestingModule;
let agentKey: string;

interface Route {
  readonly name: string;
  readonly method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  /** As a caller writes it, with an id in place of every parameter. */
  readonly url: string;
  readonly isPublic: boolean;
  readonly agentAccess: AgentAccess | undefined;
}

const METHODS = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.PATCH]: 'patch',
  [RequestMethod.DELETE]: 'delete',
} as const;

const pathsOf = (target: object): string[] =>
  [Reflect.getMetadata('path', target) as string | string[]]
    .flat()
    .map((path) => path.replace(/^\/|\/$/g, ''));

function urlOf(controllerPath: string, handlerPath: string): string {
  const path = [controllerPath, handlerPath].filter(Boolean).join('/');
  const prefixed = /^(internal|\.well-known)(\/|$)/.test(path)
    ? path
    : `api/${path}`;
  return `/${prefixed.replace(/:\w+/g, randomUUID())}`;
}

function discoverRoutes(): Route[] {
  const reflector = moduleRef.get(Reflector);
  const scanner = new MetadataScanner();
  const routes: Route[] = [];
  for (const wrapper of moduleRef.get(DiscoveryService).getControllers()) {
    const { instance } = wrapper;
    const controller = wrapper.metatype as Type | null;
    // The catch-all serves no operation of its own; it is tested by its answer.
    if (!instance || !controller || controller === AgentRefusalController) {
      continue;
    }
    const proto = Object.getPrototypeOf(instance) as Record<
      string,
      () => unknown
    >;
    for (const name of scanner.getAllMethodNames(proto)) {
      const handler = proto[name]!;
      const verb = Reflect.getMetadata('method', handler) as
        RequestMethod | undefined;
      if (verb === undefined) continue;
      const method = METHODS[verb as keyof typeof METHODS];
      if (!method) throw new Error(`Unclassified method on ${controller.name}`);
      const targets = [handler, controller];
      for (const base of pathsOf(controller)) {
        for (const path of pathsOf(handler)) {
          routes.push({
            name: `${controller.name}.${name}`,
            method,
            url: urlOf(base, path),
            isPublic: reflector.getAllAndOverride(IS_PUBLIC, targets) === true,
            agentAccess: reflector.getAllAndOverride(AGENT_ACCESS_KEY, targets),
          });
        }
      }
    }
  }
  return routes;
}

let routes: Route[];
let agentRoutes: Route[];
let otherRoutes: Route[];

const isAgentRoute = (route: Route) =>
  route.url.startsWith('/api/agent/') || route.agentAccess !== undefined;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication({ logger: false });
  applyGlobalPrefix(app);
  await app.init();
  routes = discoverRoutes();
  agentRoutes = routes.filter(isAgentRoute);
  otherRoutes = routes.filter((route) => !isAgentRoute(route));
  const admin = await signedInHttp(app, prisma, { role: 'ORGANIZATION_ADMIN' });
  const created = await admin
    .post('/internal/api-keys')
    .set('X-Mode', 'test')
    .send({ label: 'Route walker', kind: 'AGENT' })
    .expect(201);
  agentKey = created.body.key as string;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const call = (route: Route, key: string) =>
  request(app.getHttpServer())
    [route.method](route.url)
    .set(bearer(key))
    .set('Origin', 'http://localhost:3000')
    .send({});

const describeRoute = (route: Route) =>
  `${route.method.toUpperCase()} ${route.name}`;

describe('every agent route', () => {
  it('is served under /api/agent and names a Permission of the fixed list', () => {
    const unclassified = agentRoutes.filter(
      (route) =>
        !route.url.startsWith('/api/agent/') ||
        route.isPublic ||
        !(AGENT_KEY_PERMISSIONS as readonly unknown[]).includes(
          route.agentAccess?.permission,
        ),
    );

    expect(agentRoutes.length).toBeGreaterThan(0);
    expect(unclassified.map(describeRoute)).toEqual([]);
  });

  it('is reached by an Agent key, ahead of the catch-all refusal', async () => {
    for (const route of agentRoutes) {
      const res = await call(route, agentKey);

      const where = `${describeRoute(route)} ${JSON.stringify(res.body)}`;
      expect(res.status, where).not.toBe(401);
      expect(res.status, where).toBeLessThan(500);
      expect(res.body.message, where).not.toBe(AGENT_OPERATION_REFUSED);
    }
  });

  it('refuses a Test Payments key', async () => {
    const paymentsKey = await createApiKey(prisma, undefined, 'p', 'TEST');
    for (const route of agentRoutes) {
      const res = await call(route, paymentsKey);

      expect(res.status, describeRoute(route)).toBe(401);
    }
  });
});

describe('every other route', () => {
  it('refuses an Agent key exactly as it refuses an unknown key', async () => {
    const unknownKey = `pb_test_${'x'.repeat(43)}`;
    const guarded = otherRoutes.filter((route) => !route.isPublic);
    expect(guarded.length).toBeGreaterThan(40);
    for (const route of guarded) {
      const asAgent = await call(route, agentKey);
      const asUnknown = await call(route, unknownKey);

      const where = `${describeRoute(route)} ${JSON.stringify(asAgent.body)}`;
      expect([401, 422], where).toContain(asAgent.status);
      expect(
        [asAgent.status, asAgent.body.code, asAgent.body.details],
        where,
      ).toEqual([
        asUnknown.status,
        asUnknown.body.code,
        asUnknown.body.details,
      ]);
    }
  });

  // A public route reads no credential, so an Agent key is worth nothing there.
  // A new one is added here on purpose.
  it('takes no credential at all only where listed', () => {
    const open = otherRoutes.filter((route) => route.isPublic);

    expect([...new Set(open.map((route) => route.name))].sort()).toEqual([
      'AuthController.acceptInvitation',
      'AuthController.completePasswordReset',
      'AuthController.refreshSession',
      'AuthController.requestPasswordReset',
      'AuthController.signInWithPassword',
      'AuthController.signOutSession',
      'BrowserReturnController.handle',
      'HealthController.live',
      'HealthController.ready',
      'JwksController.jwks',
      'TestGatewayController.choose',
      'TestGatewayController.get',
      'WebhooksController.receive',
      'WebhooksController.receiveForConnection',
    ]);
  });
});
