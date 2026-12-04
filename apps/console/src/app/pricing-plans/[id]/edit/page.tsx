import { PageHeader } from '@/components/layout/page-header';
import { PricingPlanEditorScreen } from '@/features/pricing-plans/components/pricing-plan-editor';

export const metadata = { title: 'Edit Pricing Plan' };

export default async function EditPricingPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader
        title="Edit Pricing Plan"
        description="Changes apply to Payments created from now on; Payments already created keep their Amount."
        current="Edit"
        parent={{ title: 'Details', url: `/pricing-plans/${encodeURIComponent(id)}` }}
      />
      <PricingPlanEditorScreen id={id} />
    </>
  );
}
