import { PageHeader } from '@/components/layout/page-header';
import { PricingTableViewScreen } from '@/features/pricing-tables/components/pricing-table-view';

export const metadata = { title: 'Pricing Table' };

export default async function PricingTablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader title="Pricing Table" description="Its settings, preview and the snippet that embeds it." current="Details" />
      <PricingTableViewScreen id={id} />
    </>
  );
}
