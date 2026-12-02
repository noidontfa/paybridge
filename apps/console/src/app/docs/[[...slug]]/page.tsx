import { DocsScreen } from '@/features/docs/components/docs-screen';

export const metadata = { title: 'Docs' };

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  return <DocsScreen segments={slug} />;
}
