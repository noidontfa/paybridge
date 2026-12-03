import { Inject, Injectable } from '@nestjs/common';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import type { PricingPlan } from '../../domain/entities/pricing-plan.js';
import type { PricingTable } from '../../domain/entities/pricing-table.js';
import { ManagePricingPlans } from './pricing-plans.js';
import { ManagePricingTables } from './pricing-tables.js';

// What another module may ask of Pricing Plans and Pricing Tables: the same
// lists the Console and agents read, with no way to write.

@Injectable()
export class ListPricingPlans {
  constructor(
    @Inject(ManagePricingPlans) private readonly plans: ManagePricingPlans,
  ) {}

  execute(scope: OrganizationScope): Promise<PricingPlan[]> {
    return this.plans.list(scope);
  }
}

@Injectable()
export class ListPricingTables {
  constructor(
    @Inject(ManagePricingTables) private readonly tables: ManagePricingTables,
  ) {}

  execute(scope: OrganizationScope): Promise<PricingTable[]> {
    return this.tables.list(scope);
  }
}
