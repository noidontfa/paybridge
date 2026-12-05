import { deployment } from '../../../server/deployment';
import { methodNotAllowed } from '../../../server/responses';
import { handleTestGateway } from '../../../server/test-gateway';

// A route handler, not a page: the Test Gateway answers GET and POST on one
// address, sends its own status codes and headers, and runs no script. The
// proxy leaves this address alone, so the form's body is read here only.

export const dynamic = 'force-dynamic';

function serve(request: Request): Promise<Response> {
  return handleTestGateway(request, { apiUrl: deployment().internalApiUrl });
}

export { serve as GET, serve as POST };
export {
  methodNotAllowed as DELETE,
  methodNotAllowed as OPTIONS,
  methodNotAllowed as PATCH,
  methodNotAllowed as PUT,
};
