import { bundle } from '../../../server/bundles';
import { script, SHORT_CACHE } from '../../../server/responses';

export const dynamic = 'force-dynamic';

/** The return page's script. */
export function GET(): Response {
  return script(bundle('return.js'), SHORT_CACHE);
}
