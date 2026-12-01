import { Module } from '@nestjs/common';
import type Stripe from 'stripe';
import { ConfigService } from '@nestjs/config';
import {
  isProduction,
  resolveCheckoutAppUrl,
  resolveStripeConfig,
  type Env,
} from '../config/env.schema.js';
import {
  TestGatewayLedger,
  type GatewayRegistration,
} from '../payment-core/port/index.js';
import { TestGatewayLedgerModule } from '../payment-core/test-gateway-ledger.module.js';
import { registration } from '../payment-core/port/gateway-plugin-factory.js';
import { GATEWAY_PLUGINS } from '../payment-core/port/gateway-plugins.token.js';
import {
  fakeGatewayFactory,
  fakeQrGatewayFactory,
} from './fake/fake-gateway.plugin.js';
import {
  StripeGatewayPlugin,
  stripeGatewayFactory,
} from './stripe/stripe-gateway.plugin.js';
import { testGatewayFactory } from './test/test-gateway.plugin.js';

/**
 * Optional replacement for the Stripe SDK's HTTP layer. Unset in production;
 * tests override it to replay recorded responses instead of calling Stripe.
 */
export const STRIPE_HTTP_CLIENT = Symbol('STRIPE_HTTP_CLIENT');

/**
 * Composition root for Gateway Plugins. Every plugin registers one factory
 * here, explicitly; there is no scanning. The Gateway Manager builds the
 * instances. This is the only place allowed to import both Core and plugin
 * code.
 *
 * Real plugins (VNPay, ZaloPay) are added to the factory below. The Stripe
 * plugin is registered in every environment whenever its configuration is
 * present, with credentials read from env. The Test Gateway (ADR 0012) is a
 * product feature, registered in every environment including production; it
 * runs in Test Mode only. The fake plugin is registered outside production
 * only, so tests and local development have a gateway to script; its QR
 * variant (`fake-qr`) in development only.
 */
@Module({
  // Payment Core stores the Test Gateway's records; the plugin gets the port.
  imports: [TestGatewayLedgerModule],
  providers: [
    { provide: STRIPE_HTTP_CLIENT, useValue: undefined },
    {
      provide: GATEWAY_PLUGINS,
      inject: [ConfigService, STRIPE_HTTP_CLIENT, TestGatewayLedger],
      useFactory: (
        config: ConfigService<Env, true>,
        httpClient: Stripe.HttpClient | undefined,
        ledger: TestGatewayLedger,
      ): GatewayRegistration[] => {
        const registrations: GatewayRegistration[] = [];
        const nodeEnv = config.get('NODE_ENV', { infer: true });
        if (!isProduction({ NODE_ENV: nodeEnv })) {
          registrations.push(registration(fakeGatewayFactory, undefined));
        }
        if (nodeEnv === 'development') {
          // Pays by QR in the embedded checkout, locally and in its
          // Playwright tests (ticket 09). Tests script the fake plugin.
          registrations.push(registration(fakeQrGatewayFactory, undefined));
        }
        // Gateway Connections supply their own credentials; the test hook
        // replaces the HTTP layer for those instances too.
        const stripeFactory: typeof stripeGatewayFactory = {
          ...stripeGatewayFactory,
          create: (credentials, mode) =>
            new StripeGatewayPlugin({
              ...credentials,
              mode,
              ...(httpClient ? { httpClient } : {}),
            }),
        };
        const stripe = resolveStripeConfig({
          STRIPE_SECRET_KEY: config.get('STRIPE_SECRET_KEY', { infer: true }),
          STRIPE_WEBHOOK_SECRET: config.get('STRIPE_WEBHOOK_SECRET', {
            infer: true,
          }),
          STRIPE_PUBLISHABLE_KEY: config.get('STRIPE_PUBLISHABLE_KEY', {
            infer: true,
          }),
        });
        if (stripe) {
          registrations.push(
            registration(stripeFactory, {
              secretKey: stripe.secretKey,
              webhookSecret: stripe.webhookSecret,
              publishableKey: stripe.publishableKey,
            }),
          );
        } else {
          // No env account: the factory still serves Gateway Connections.
          registrations.push(registration(stripeFactory, undefined as never));
        }
        // Each Test Gateway Connection holds its own generated secret; there
        // is no deployment-wide instance.
        registrations.push(
          registration(
            testGatewayFactory({
              ledger,
              simulatorUrl: resolveCheckoutAppUrl({
                NODE_ENV: nodeEnv,
                CHECKOUT_APP_ORIGINS: config.get('CHECKOUT_APP_ORIGINS', {
                  infer: true,
                }),
              }),
            }),
            undefined as never,
          ),
        );
        return registrations;
      },
    },
  ],
  exports: [GATEWAY_PLUGINS],
})
export class GatewaysModule {}
