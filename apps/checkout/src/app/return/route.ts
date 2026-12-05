import { deployment } from '../../server/deployment';
import { returnPageHtml } from '../../server/html';
import { returnPagePolicy } from '../../server/policies';
import { html } from '../../server/responses';

// Where redirect gateways send the Customer back. The page reads the Payment's
// status from the API itself; whatever the gateway added to the URL is not
// trusted, and this server neither calls the API nor echoes it.

export const dynamic = 'force-dynamic';

export function GET(): Response {
  const { publicConfig } = deployment();
  return html(200, returnPageHtml(publicConfig), returnPagePolicy(publicConfig.apiUrl));
}
