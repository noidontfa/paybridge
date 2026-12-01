import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import Stripe from 'stripe';
import { fixedPlugin } from '../payment-core/port/gateway-plugin-factory.js';
import { GATEWAY_PLUGINS } from '../payment-core/port/gateway-plugins.token.js';
import { GatewayManagerModule } from '../payment-core/gateway-manager.module.js';
import { GatewayManager } from '../payment-core/application/gateway-manager.js';
import { FakeGatewayPlugin } from './fake/fake-gateway.plugin.js';
import { GatewaysModule } from './gateways.module.js';
import { StripeGatewayPlugin } from './stripe/stripe-gateway.plugin.js';
import { TestGatewayLedger } from '../payment-core/port/index.js';
import { InMemoryTestGatewayLedger } from './test/in-memory-test-gateway-ledger.js';
import { TestGatewayPlugin } from './test/test-gateway.plugin.js';

const STRIPE_ENV = {
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: 'whsec_123',
  STRIPE_PUBLISHABLE_KEY: 'pk_test_123',
};

function configFor(NODE_ENV: string, extra: Record<string, string> = {}) {
  return ConfigModule.forRoot({
    isGlobal: true,
    ignoreEnvFile: true,
    load: [() => ({ NODE_ENV, ...extra })],
  });
}

/** The composition root, with the Test Gateway's ledger kept in memory. */
function compileGateways(NODE_ENV: string, extra: Record<string, string> = {}) {
  return Test.createTestingModule({
    imports: [
      configFor(NODE_ENV, extra),
      GatewayManagerModule.forRoot({ imports: [GatewaysModule] }),
    ],
  })
    .overrideProvider(TestGatewayLedger)
    .useValue(new InMemoryTestGatewayLedger())
    .compile();
}

describe('Gateway composition root', () => {
  it('boots a GatewayManager that resolves the fake plugin outside production', async () => {
    const moduleRef = await compileGateways('test');

    const manager = moduleRef.get(GatewayManager);
    expect(manager.resolve('fake')).toBeInstanceOf(FakeGatewayPlugin);
    expect(manager.resolve('fake')).toBe(manager.resolve('fake'));
  });

  it('also registers a QR variant of the fake plugin in development', async () => {
    const moduleRef = await compileGateways('development');

    const qr = moduleRef.get(GatewayManager).resolve('fake-qr');
    const result = await qr.initiate({
      attemptKey: 'a-1',
      amount: '1000',
      currency: 'VND',
      expiresAt: new Date('2026-11-26T10:00:00Z'),
      returnUrl: 'http://localhost:3200/return',
      description: 'Test',
    });
    expect(result.nextAction).toEqual({
      type: 'QR_CODE',
      payload: 'fake-qr://pay/a-1',
    });
  });

  it('leaves the QR variant out of tests, which script the fake plugin instead', async () => {
    const moduleRef = await compileGateways('test');

    expect(moduleRef.get(GatewayManager).isRegistered('fake-qr')).toBe(false);
  });

  it('does not register the fake plugin in production', async () => {
    const moduleRef = await compileGateways('production');

    // Stripe's factory is always registered: Gateway Connections supply the
    // credentials; so is the Test Gateway's. The fake plugin is not.
    expect(moduleRef.get(GatewayManager).gatewayIds()).toEqual([
      'stripe',
      'test',
    ]);
  });

  it('registers the Stripe plugin when Stripe is configured', async () => {
    const moduleRef = await compileGateways('test', STRIPE_ENV);

    const manager = moduleRef.get(GatewayManager);
    expect(manager.gatewayIds()).toEqual(['fake', 'stripe', 'test']);
    expect(manager.resolve('stripe')).toBeInstanceOf(StripeGatewayPlugin);
  });

  it('wires the configured webhook secret into the Stripe plugin', async () => {
    const moduleRef = await compileGateways('test', STRIPE_ENV);
    // The env account predates Modes: it is the default Organization's Live account.
    const plugin = moduleRef.get(GatewayManager).resolve('stripe');

    const sign = (secret: string) => {
      const body = JSON.stringify({
        id: 'evt_1QxModule',
        object: 'event',
        type: 'payment_intent.succeeded',
        livemode: true,
        data: {
          object: {
            id: 'pi_3QxModule',
            object: 'payment_intent',
            amount: 150000,
            amount_received: 150000,
            livemode: true,
            metadata: { attemptKey: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b' },
          },
        },
      });
      return {
        rawBody: new TextEncoder().encode(body),
        headers: {
          'stripe-signature': new Stripe(
            'sk_test_123',
          ).webhooks.generateTestHeaderString({ payload: body, secret }),
        },
        query: {},
      };
    };

    await expect(
      plugin.parseCallback(sign(STRIPE_ENV.STRIPE_WEBHOOK_SECRET)),
    ).resolves.toMatchObject({
      status: 'SUCCEEDED',
      providerRef: 'pi_3QxModule',
    });
    await expect(plugin.parseCallback(sign('whsec_wrong'))).rejects.toThrow(
      /Invalid Stripe webhook/,
    );
  });

  it('has no default Stripe instance when no env account is configured', async () => {
    const moduleRef = await compileGateways('test');

    const manager = moduleRef.get(GatewayManager);
    expect(manager.gatewayIds()).toEqual(['fake', 'stripe', 'test']);
    // Only a Gateway Connection can supply Stripe credentials.
    expect(() => manager.resolve('stripe')).toThrow(/No Gateway Plugin/);
  });

  it('registers exactly Stripe and the Test Gateway in production when configured', async () => {
    const moduleRef = await compileGateways('production', STRIPE_ENV);

    expect(moduleRef.get(GatewayManager).gatewayIds()).toEqual([
      'stripe',
      'test',
    ]);
  });

  it('registers the Test Gateway in Test Mode only, with a secret per Gateway Connection', async () => {
    const moduleRef = await compileGateways('production', {
      CHECKOUT_APP_ORIGINS: 'https://checkout.paybridge.vn',
    });
    const manager = moduleRef.get(GatewayManager);

    expect(manager.supportsMode('test', 'test')).toBe(true);
    expect(manager.supportsMode('test', 'live')).toBe(false);
    const credentials = manager.generateCredentials('test');
    expect(credentials).toEqual({ secret: expect.any(String) });
    const plugin = manager.resolveForConnection('test', {
      id: '019a2b3c-4d5e-7f00-8a00-000000000001',
      mode: 'test',
      credentialsVersion: 1,
      credentials,
    });
    expect(plugin).toBeInstanceOf(TestGatewayPlugin);
    const result = await plugin.initiate({
      attemptKey: 'a-1',
      amount: '1000',
      currency: 'VND',
      expiresAt: new Date('2026-11-26T10:00:00Z'),
      returnUrl: 'https://checkout.paybridge.vn/return',
      description: 'Test',
    });
    // The simulator page lives in the checkout app.
    expect(result.nextAction).toEqual({
      type: 'REDIRECT',
      url: 'https://checkout.paybridge.vn/test-gateway/a-1',
    });
  });

  it('fails at boot when two plugins share a gateway identifier', async () => {
    @Module({
      providers: [
        {
          provide: GATEWAY_PLUGINS,
          useValue: [
            fixedPlugin(new FakeGatewayPlugin()),
            fixedPlugin(new FakeGatewayPlugin()),
          ],
        },
      ],
      exports: [GATEWAY_PLUGINS],
    })
    class DuplicatePlugins {}

    await expect(
      Test.createTestingModule({
        imports: [
          GatewayManagerModule.forRoot({ imports: [DuplicatePlugins] }),
        ],
      }).compile(),
    ).rejects.toThrow(
      /Duplicate Gateway Plugin registration for gateway "fake"/,
    );
  });

  it('fails at boot when a required gateway is missing', async () => {
    await expect(
      Test.createTestingModule({
        imports: [
          configFor('test'),
          GatewayManagerModule.forRoot({
            imports: [GatewaysModule],
            requiredGatewayIds: ['vnpay'],
          }),
        ],
      })
        .overrideProvider(TestGatewayLedger)
        .useValue(new InMemoryTestGatewayLedger())
        .compile(),
    ).rejects.toThrow(/required gateway "vnpay"/);
  });
});
