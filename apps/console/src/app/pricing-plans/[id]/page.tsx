import { PageHeader } from '@/components/layout/page-header';
import { PricingPlanViewScreen } from '@/features/pricing-plans/components/pricing-plan-view';

export const metadata = { title: 'Pricing Plan' };

export default async function PricingPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader title="Pricing Plan" description="What Customers buy, as it is set up now." current="Details" />
      <PricingPlanViewScreen id={id} />
    </>
  );
}
