import { connection } from 'next/server';
import { CheckoutPage } from '../../page/checkout-page';
import { deployment } from '../../server/deployment';
import { isOrigin } from '../../server/policies';

// The page the SDK opens in an iframe. Who may frame it is decided per request,
// in `src/proxy.ts`.

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Rendered per request: for the deployment's settings and the policy's nonce.
  await connection();
  const { key, hostOrigin } = await searchParams;
  const { publicConfig, realtimeUrl } = deployment();
  const { checkoutUrl, apiUrl } = publicConfig;
  const named = [hostOrigin].flat()[0];
  return (
    <CheckoutPage
      publishableKey={[key].flat()[0] || null}
      hostOrigin={named && isOrigin(named) ? named : null}
      checkoutUrl={checkoutUrl}
      apiUrl={apiUrl}
      realtimeUrl={realtimeUrl}
    />
  );
}
