import type { GatewayMode, PaymentGateway } from './payment-gateway.port.js';

/** Validates credentials for a gateway and narrows them to `C`. */
export interface GatewayCredentialsSchema<C> {
  safeParse(value: unknown):
    | { success: true; data: C }
    | {
        success: false;
        error: {
          issues: readonly {
            message: string;
            path: readonly PropertyKey[];
          }[];
        };
      };
}

/** Both Modes: a gateway with a sandbox (or no network at all). */
export const ALL_GATEWAY_MODES: readonly GatewayMode[] = ['test', 'live'];

/**
 * Builds a Gateway Plugin instance from one set of credentials, for one Mode
 * (ADR 0012). Each plugin registers one factory; the Gateway Manager decides
 * when to call it. The plugin alone knows which hosts each Mode uses.
 */
export interface GatewayPluginFactory<C = never> {
  readonly gatewayId: string;
  /**
   * The Modes this gateway can run in. Connecting it in any other Mode is
   * refused: a gateway without a sandbox is Live only, PayBridge's Test
   * Gateway is Test only.
   */
  readonly modes: readonly GatewayMode[];
  /**
   * The schema for the credentials a Gateway Connection in `mode` stores for
   * this gateway; it refuses credentials that clearly belong to the other
   * Mode. Absent for a gateway that takes no credentials (`fake`): its
   * Gateway Connection holds none.
   */
  readonly credentialsSchema?: (
    mode: GatewayMode,
  ) => GatewayCredentialsSchema<C>;
  /**
   * Present for a gateway whose credentials PayBridge generates itself (the
   * Test Gateway's per-connection secret): Core stores them, encrypted, when
   * the Gateway Connection is created, and refuses credentials from anyone
   * else.
   */
  readonly generateCredentials?: () => C;
  create(credentials: C, mode: GatewayMode): PaymentGateway;
}

/**
 * A factory together with the credentials of the deployment's own default
 * instance (the legacy env account, which predates Modes and so is Live), or
 * none.
 */
export interface GatewayRegistration {
  readonly factory: GatewayPluginFactory<never>;
  readonly credentials: unknown;
}

/** Pairs a factory with the credentials to call it with. */
export function registration<C>(
  factory: GatewayPluginFactory<C>,
  credentials: C,
): GatewayRegistration {
  return { factory: factory as GatewayPluginFactory<never>, credentials };
}

/** Registers an already-built plugin (tests, plugins without credentials). */
export function fixedPlugin(
  plugin: PaymentGateway,
  modes: readonly GatewayMode[] = ALL_GATEWAY_MODES,
): GatewayRegistration {
  return registration(
    { gatewayId: plugin.gatewayId, modes, create: () => plugin },
    undefined,
  );
}
