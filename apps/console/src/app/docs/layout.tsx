import { notFound } from 'next/navigation';
import { DOCS_PERMISSION } from '@/features/docs/utils/pages';
import { getSessionOperator } from '@/server/session-user';

// The sidebar only hides the item; this is what keeps the routes closed.
// An Operator (no Permission) gets a 404, as for any other unknown page.
export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const operator = await getSessionOperator();
  if (operator?.permissions && !operator.permissions.includes(DOCS_PERMISSION)) notFound();
  return children;
}
