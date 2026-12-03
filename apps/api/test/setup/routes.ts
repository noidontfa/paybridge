import { randomUUID } from 'node:crypto';
import { RequestMethod, type Type } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import type { TestingModule } from '@nestjs/testing';
import {
  AGENT_ACCESS_KEY,
  type AgentAccess,
} from '../../src/identity/infrastructure/http/agent-endpoint.js';
import { AgentRefusalController } from '../../src/identity/infrastructure/http/agent-refusal.controller.js';
import { IS_PUBLIC } from '../../src/identity/infrastructure/http/principal.guard.js';

export interface Route {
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

/** Every route the app serves, found by discovery, less the agent catch-all. */
export function discoverRoutes(moduleRef: TestingModule): Route[] {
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

export const isAgentRoute = (route: Route) =>
  route.url.startsWith('/api/agent/') || route.agentAccess !== undefined;
