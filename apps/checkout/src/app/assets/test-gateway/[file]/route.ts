import { serveTestGatewayAsset } from '../../../../server/test-gateway-assets';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  return serveTestGatewayAsset((await params).file);
}
