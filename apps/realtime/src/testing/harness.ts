// Boots the realtime app in-process for tests (`@paybridge/realtime-server/testing`),
// with a stand-in for the API's signing key and JWKS. It needs a real Redis:
// REDIS_URL, or the one of docker compose.
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { LoggerService } from '@nestjs/common';
import {
  TICKET_AUDIENCE,
  TICKET_ISSUER,
  TICKET_LIFETIME_SECONDS,
  type RealtimeChannelMessage,
  type RealtimeMode,
} from '@paybridge/realtime/contract';
import { Redis } from 'ioredis';
import { WebSocket } from 'ws';
import { createRealtimeApp } from '../app.js';
import type { RealtimeConfig } from '../config.js';

/** The one origin a test app allows. */
export const TEST_ORIGIN = 'http://console.test';

export interface TestSigner {
  /** Where the public keys are served, as the API serves them. */
  readonly jwksUrl: string;
  /** How many times the JWKS has been asked for. */
  readonly requests: number;
  /** While false the JWKS answers 503, as an API that is down would. */
  available: boolean;
  /** Signs from now on with a new key, which replaces the published one. */
  rotate(): void;
  /** A JWT of exactly these claims, signed with the current key. */
  sign(claims: object): string;
  consoleTicket(ticket: {
    organizationId: string;
    mode: RealtimeMode;
    userId?: string;
    role?: string;
    permissions?: readonly string[];
  }): string;
  checkoutTicket(ticket: {
    paymentId: string;
    organizationId?: string;
    mode?: RealtimeMode;
  }): string;
  close(): Promise<void>;
}

function newKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const kid = randomUUID();
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256' };
  return { privateKey, kid, jwk };
}

const encode = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/** The claims every ticket carries, as the API signs them. */
export function ticketClaims() {
  const iat = Math.floor(Date.now() / 1000);
  return {
    iss: TICKET_ISSUER,
    aud: TICKET_AUDIENCE,
    jti: randomUUID(),
    iat,
    exp: iat + TICKET_LIFETIME_SECONDS,
  };
}

export async function startTestSigner(): Promise<TestSigner> {
  let key = newKey();
  let requests = 0;
  const server = createServer((_request, response) => {
    requests += 1;
    if (!signer.available) {
      response.writeHead(503).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ keys: [key.jwk] }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  const signer: TestSigner = {
    jwksUrl: `http://127.0.0.1:${port}/.well-known/jwks.json`,
    get requests() {
      return requests;
    },
    available: true,
    rotate() {
      key = newKey();
    },
    sign(claims) {
      const head = encode({ alg: 'ES256', typ: 'JWT', kid: key.kid });
      const body = `${head}.${encode(claims)}`;
      const signature = sign('sha256', Buffer.from(body), {
        key: key.privateKey,
        dsaEncoding: 'ieee-p1363',
      });
      return `${body}.${signature.toString('base64url')}`;
    },
    consoleTicket(ticket) {
      return signer.sign({
        ...ticketClaims(),
        sub: ticket.userId ?? randomUUID(),
        role: ticket.role ?? 'OPERATOR',
        org: ticket.organizationId,
        mode: ticket.mode,
        permissions: ticket.permissions ?? ['payments:view'],
      });
    },
    checkoutTicket(ticket) {
      return signer.sign({
        ...ticketClaims(),
        payment: ticket.paymentId,
        org: ticket.organizationId ?? randomUUID(),
        mode: ticket.mode ?? 'TEST',
      });
    },
    close() {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
  return signer;
}

export interface TestRealtimeOptions {
  /** Shared by instances that should accept the same tickets. */
  readonly signer?: TestSigner;
  /** Shared by instances that should hear the same publishes. */
  readonly channel?: string;
  /** Default 0: any free port. Name one to restart where an app was. */
  readonly port?: number;
  readonly config?: Partial<RealtimeConfig>;
  /** Default: the app logs nothing. */
  readonly logger?: LoggerService;
  /** Default true: resolve once the health endpoint reports ready. */
  readonly waitUntilReady?: boolean;
}

export interface TestRealtime {
  /** The address sockets connect to. */
  readonly url: string;
  readonly healthUrl: string;
  readonly port: number;
  readonly channel: string;
  readonly signer: TestSigner;
  /** Publishes on the app's channel, as the API does. */
  publish(...messages: RealtimeChannelMessage[]): Promise<void>;
  /** Closes the sockets (1001) and stops the app. */
  close(): Promise<void>;
}

export async function startTestRealtime(
  options: TestRealtimeOptions = {},
): Promise<TestRealtime> {
  const signer = options.signer ?? (await startTestSigner());
  const config: RealtimeConfig = {
    port: options.port ?? 0,
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    channel: options.channel ?? `test:${randomUUID()}:realtime`,
    jwksUrl: signer.jwksUrl,
    allowedOrigins: [TEST_ORIGIN],
    ...options.config,
  };
  const app = await createRealtimeApp(config, {
    logger: options.logger ?? false,
  });
  await app.listen(config.port, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  const redis = new Redis(config.redisUrl);

  const realtime: TestRealtime = {
    url: `ws://127.0.0.1:${port}`,
    healthUrl: `http://127.0.0.1:${port}/health`,
    port,
    channel: config.channel,
    signer,
    async publish(...messages) {
      for (const message of messages) {
        await redis.publish(config.channel, JSON.stringify(message));
      }
    },
    async close() {
      redis.disconnect();
      await app.close();
      if (!options.signer) await signer.close();
    },
  };

  if (options.waitUntilReady ?? true) {
    const deadline = Date.now() + 10_000;
    while (!(await fetch(realtime.healthUrl)).ok) {
      if (Date.now() > deadline) {
        await realtime.close();
        throw new Error('The realtime app did not become ready. Is Redis up?');
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
  return realtime;
}

/**
 * A `WebSocket` class that sends `Origin` as a page of that origin would, for
 * code under test that opens its sockets with the browser's `WebSocket`.
 */
export function webSocketFrom(origin: string = TEST_ORIGIN) {
  return class extends WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols, { origin });
    }
  };
}
