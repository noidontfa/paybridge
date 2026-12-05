import { deployment } from '../../server/deployment';
import { checkoutPageHtml } from '../../server/html';
import { checkoutPagePolicy, frameAncestors } from '../../server/policies';
import { html } from '../../server/responses';

// The page the SDK opens in an iframe. Who may frame it is decided per request.

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const current = deployment();
  const params = new URL(request.url).searchParams;
  const ancestors = await frameAncestors(current, params.get('key'), params.get('hostOrigin'));
  return html(
    200,
    checkoutPageHtml(current.publicConfig),
    checkoutPagePolicy(ancestors, current.publicConfig.apiUrl),
  );
}
