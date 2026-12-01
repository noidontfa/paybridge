import type {
  GatewayCredentialsSchema,
  GatewayMode,
  GatewayPluginFactory,
  GatewayRegistration,
  PaymentGateway,
} from '../port/index.js';
import type { Mode } from '../domain/value-objects/organization-scope.js';

/** The port's name for a Core Mode: `LIVE` → `live`, `TEST` → `test`. */
export function gatewayModeOf(mode: Mode): GatewayMode {
  return mode === 'LIVE' ? 'live' : 'test';
}

/** Identifies one built instance in the Gateway Manager's cache. */
export interface PluginInstanceKey {
  /** The Mode the instance is built for; Live when omitted. */
  readonly mode?: GatewayMode;
  readonly connectionId?: string;
  readonly credentialsVersion?: number;
}

export function pluginCacheKey(
  gatewayId: string,
  key: PluginInstanceKey = {},
): string {
  return `${gatewayId}|${key.mode ?? 'live'}|${key.connectionId ?? ''}|${key.credentialsVersion ?? ''}`;
}

/** Boot-time error: two plugins declare the same gateway identifier. */
export class DuplicateGatewayError extends Error {
  override readonly name = 'DuplicateGatewayError';
}

/** Boot-time error: a registration is empty, or a required gateway has no plugin. */
export class MissingGatewayError extends Error {
  override readonly name = 'MissingGatewayError';
}

/** Runtime error: an attempt names a gateway identifier no plugin is registered for. */
export class UnknownGatewayError extends Error {
  override readonly name = 'UnknownGatewayError';

  constructor(
    readonly gatewayId: string,
    registered: readonly string[],
  ) {
    super(
      `No Gateway Plugin registered for gateway "${gatewayId}" (registered: ${
        registered.length > 0 ? registered.join(', ') : 'none'
      })`,
    );
  }
}

export interface GatewayManagerOptions {
  /** Gateway identifiers the deployment must serve; boot fails if one has no plugin. */
  readonly requiredGatewayIds?: readonly string[];
}

/**
 * Finds the Gateway Plugin for a PaymentTransaction from its gateway
 * identifier. Plugins are registered as factories explicitly in the
 * composition root; the manager builds each instance on first use, for one
 * Mode, and caches it by gateway, Mode, Gateway Connection id and credentials
 * version.
 */
export class GatewayManager {
  private readonly registrations = new Map<string, GatewayRegistration>();
  private readonly instances = new Map<string, PaymentGateway>();

  constructor(
    registrations: readonly GatewayRegistration[],
    options: GatewayManagerOptions = {},
  ) {
    registrations.forEach((entry, index) => {
      const gatewayId = entry?.factory?.gatewayId;
      if (typeof gatewayId !== 'string' || !gatewayId) {
        throw new MissingGatewayError(
          `Gateway Plugin registration #${index} is empty or has no gateway identifier`,
        );
      }
      if (this.registrations.has(gatewayId)) {
        throw new DuplicateGatewayError(
          `Duplicate Gateway Plugin registration for gateway "${gatewayId}"`,
        );
      }
      this.registrations.set(gatewayId, entry);
    });

    for (const gatewayId of options.requiredGatewayIds ?? []) {
      if (!this.registrations.has(gatewayId)) {
        throw new MissingGatewayError(
          `No Gateway Plugin registered for required gateway "${gatewayId}"`,
        );
      }
    }
  }

  /**
   * The deployment's own instance of a gateway, in `key.mode` (Live when
   * omitted): built from the registered credentials, or none for a gateway
   * that takes none.
   */
  resolve(gatewayId: string, key: PluginInstanceKey = {}): PaymentGateway {
    const entry = this.registrations.get(gatewayId);
    if (!entry) throw new UnknownGatewayError(gatewayId, this.gatewayIds());
    if (takesCredentials(entry) && entry.credentials === undefined) {
      // A gateway that needs credentials has no default instance unless the
      // deployment configured one (the legacy env account).
      throw new UnknownGatewayError(gatewayId, this.gatewayIds());
    }
    return this.build(entry, entry.credentials, key);
  }

  /**
   * The instance for one Gateway Connection: built from its decrypted
   * credentials, cached by connection id and credentials version. A
   * connection without credentials uses the registered default instance.
   */
  resolveForConnection(
    gatewayId: string,
    connection: {
      readonly id: string;
      readonly mode: GatewayMode;
      readonly credentialsVersion: number;
      readonly credentials: unknown;
    },
  ): PaymentGateway {
    if (
      connection.credentials === null ||
      connection.credentials === undefined
    ) {
      return this.resolve(gatewayId, { mode: connection.mode });
    }
    return this.build(this.entry(gatewayId), connection.credentials, {
      mode: connection.mode,
      connectionId: connection.id,
      credentialsVersion: connection.credentialsVersion,
    });
  }

  /** Whether the gateway's factory declares that it runs in `mode`. */
  supportsMode(gatewayId: string, mode: GatewayMode): boolean {
    return this.entry(gatewayId).factory.modes.includes(mode);
  }

  /**
   * The factory's credentials schema for a Gateway Connection in `mode`;
   * undefined when the gateway takes none.
   */
  credentialsSchema(
    gatewayId: string,
    mode: GatewayMode,
  ): GatewayCredentialsSchema<unknown> | undefined {
    const factory = this.entry(gatewayId)
      .factory as GatewayPluginFactory<unknown>;
    return factory.credentialsSchema?.(mode);
  }

  /**
   * Fresh credentials for a new Gateway Connection, when PayBridge generates
   * them for this gateway (the Test Gateway); undefined otherwise.
   */
  generateCredentials(gatewayId: string): unknown {
    const factory = this.entry(gatewayId)
      .factory as GatewayPluginFactory<unknown>;
    return factory.generateCredentials?.();
  }

  private entry(gatewayId: string): GatewayRegistration {
    const entry = this.registrations.get(gatewayId);
    if (!entry) throw new UnknownGatewayError(gatewayId, this.gatewayIds());
    return entry;
  }

  private build(
    entry: GatewayRegistration,
    credentials: unknown,
    key: PluginInstanceKey,
  ): PaymentGateway {
    const mode = key.mode ?? 'live';
    const cacheKey = pluginCacheKey(entry.factory.gatewayId, { ...key, mode });
    let instance = this.instances.get(cacheKey);
    if (!instance) {
      instance = (entry.factory as GatewayPluginFactory<unknown>).create(
        credentials,
        mode,
      );
      this.instances.set(cacheKey, instance);
    }
    return instance;
  }

  /**
   * Gateways the deployment itself serves (fake, or the legacy env account),
   * as opposed to those only Gateway Connections can supply credentials for.
   */
  deploymentGatewayIds(): string[] {
    return [...this.registrations.entries()]
      .filter(
        ([, entry]) =>
          !takesCredentials(entry) || entry.credentials !== undefined,
      )
      .map(([id]) => id);
  }

  isRegistered(gatewayId: string): boolean {
    return this.registrations.has(gatewayId);
  }

  gatewayIds(): string[] {
    return [...this.registrations.keys()];
  }
}

/** Whether a gateway's instances need credentials, entered or generated. */
function takesCredentials(entry: GatewayRegistration): boolean {
  return Boolean(
    entry.factory.credentialsSchema || entry.factory.generateCredentials,
  );
}
