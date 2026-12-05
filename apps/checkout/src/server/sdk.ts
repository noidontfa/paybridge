import { bundle } from './bundles';
import { deployment } from './deployment';
import { LONG_CACHE, notFound, script, SHORT_CACHE } from './responses';

/** The free identifier the SDK bundle reads its configuration from. */
const SDK_CONFIG_PLACEHOLDER = '__PAYBRIDGE_CONFIG__';

/**
 * The SDK script: under `/v<major>/` (briefly cached) and the exact version
 * for pinning (cached for good), wrapped with the deployment's configuration.
 * Any other version is not found.
 */
export function serveSdk(pathname: string): Response {
  const { publicConfig } = deployment();
  const { version } = publicConfig;
  const cache = new Map([
    [`/v${version.split('.')[0]}/paybridge.js`, SHORT_CACHE],
    [`/v${version}/paybridge.js`, LONG_CACHE],
  ]).get(pathname);
  if (!cache) return notFound();
  const wrapped = `(function (${SDK_CONFIG_PLACEHOLDER}) {\n${bundle('paybridge.js')}\n})(${JSON.stringify(publicConfig)});\n`;
  return script(wrapped, cache, { 'Access-Control-Allow-Origin': '*' });
}
