import { FROZEN_VERSIONS, frozenBundle, sdkBundle } from './bundles';
import { deployment } from './deployment';
import { LONG_CACHE, notFound, script, SHORT_CACHE } from './responses';

/** The free identifier the SDK bundle reads its configuration from. */
const SDK_CONFIG_PLACEHOLDER = '__PAYBRIDGE_CONFIG__';

/**
 * The SDK script: under `/v<major>/` (briefly cached) and the exact version
 * for pinning (cached for good), as are the frozen earlier releases. Each is
 * wrapped with the deployment's configuration and its own version. Any other
 * version is not found.
 */
export function serveSdk(pathname: string): Response {
  const { publicConfig } = deployment();
  const { version } = publicConfig;
  const released = new Map<
    string,
    { version: string; cache: string; source: () => string }
  >([
    [
      `/v${version.split('.')[0]}/paybridge.js`,
      { version, cache: SHORT_CACHE, source: sdkBundle },
    ],
    [
      `/v${version}/paybridge.js`,
      { version, cache: LONG_CACHE, source: sdkBundle },
    ],
    ...FROZEN_VERSIONS.map(
      (frozen) =>
        [
          `/v${frozen}/paybridge.js`,
          {
            version: frozen,
            cache: LONG_CACHE,
            source: () => frozenBundle(frozen),
          },
        ] as const,
    ),
  ]).get(pathname);
  if (!released) return notFound();
  const config = JSON.stringify({ ...publicConfig, version: released.version });
  const wrapped = `(function (${SDK_CONFIG_PLACEHOLDER}) {\n${released.source()}\n})(${config});\n`;
  return script(wrapped, released.cache, {
    'Access-Control-Allow-Origin': '*',
  });
}
