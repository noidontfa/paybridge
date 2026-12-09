import { connection } from 'next/server';
import { readReturnLink } from '../../return/return-context';
import { ReturnPage } from '../../return/return-page';
import { deployment } from '../../server/deployment';

// Where redirect gateways send the Customer back. The page reads the Payment's
// status from the API itself; whatever the gateway added to the URL is not
// trusted (the proxy removes it), and this server does not call the API.

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Rendered per request: for the deployment's settings and the policy's nonce.
  await connection();
  const url = new URL('http://return.invalid/return');
  for (const [name, value] of Object.entries(await searchParams)) {
    for (const each of [value ?? []].flat())
      url.searchParams.append(name, each);
  }
  const { publicConfig, realtimeUrl } = deployment();
  return (
    <ReturnPage
      link={readReturnLink(url)}
      apiUrl={publicConfig.apiUrl}
      realtimeUrl={realtimeUrl}
    />
  );
}
