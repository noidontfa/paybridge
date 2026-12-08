import packageJson from '../../package.json';

// Where this deployment lives, from the environment the server was started
// with (never inlined at build time, so one build runs anywhere):
//   PORT                       default 3200
//   CHECKOUT_PUBLIC_URL        how browsers reach this app (default http://localhost:PORT)
//   PAYBRIDGE_API_URL          how browsers reach the API (default http://localhost:9999)
//   PAYBRIDGE_INTERNAL_API_URL how this server reaches the API (default PAYBRIDGE_API_URL)
// The API must list CHECKOUT_PUBLIC_URL in its CHECKOUT_APP_ORIGINS.

/** What the SDK and the checkout page are told about their deployment. */
export interface PublicConfig {
  /** Where this app is reached by browsers, e.g. `https://checkout.paybridge.vn`. */
  readonly checkoutUrl: string;
  /** The API's origin as browsers reach it. */
  readonly apiUrl: string;
  /** The SDK's exact version, served at `/v<version>/paybridge.js`. */
  readonly version: string;
}

export interface Deployment {
  readonly publicConfig: PublicConfig;
  /** The API's base URL as this server reaches it. */
  readonly internalApiUrl: string;
}

let current: Deployment | undefined;

/** Read once; throws if a URL is not one. */
export function deployment(): Deployment {
  return (current ??= read(process.env));
}

function read(env: NodeJS.ProcessEnv): Deployment {
  const publicUrl =
    env.CHECKOUT_PUBLIC_URL || `http://localhost:${env.PORT || 3200}`;
  const apiUrl = env.PAYBRIDGE_API_URL || 'http://localhost:9999';
  return {
    publicConfig: {
      checkoutUrl: new URL(publicUrl).origin,
      apiUrl: new URL(apiUrl).origin,
      version: packageJson.version,
    },
    internalApiUrl: env.PAYBRIDGE_INTERNAL_API_URL || apiUrl,
  };
}
