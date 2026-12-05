import { PageHeader } from '@/components/layout/page-header';
import { PricingTableEditorScreen } from '@/features/pricing-tables/components/pricing-table-editor';

export const metadata = { title: 'Edit Pricing Table' };

export default async function EditPricingTablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader
        title="Edit Pricing Table"
        description="Changes show on every page that embeds it, without pasting the snippet again."
        current="Edit"
        parent={{ title: 'Details', url: `/pricing-tables/${encodeURIComponent(id)}` }}
      />
      <PricingTableEditorScreen id={id} />
    </>
  );
}
