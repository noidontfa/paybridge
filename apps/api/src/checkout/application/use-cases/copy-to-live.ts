import { Inject, Injectable } from '@nestjs/common';
import {
  organizationScope,
  type OrganizationScope,
} from '../../../payment-core/port/organization-scope.js';
import {
  liveCopyTerms,
  type Actor,
  type PricingPlan,
} from '../../domain/entities/pricing-plan.js';
import type { PricingTable } from '../../domain/entities/pricing-table.js';
import {
  CopyToLiveNeedsTestModeError,
  PricingPlanNotFoundError,
  PricingTableNotFoundError,
} from '../../domain/errors.js';
import { newCheckoutId } from '../../domain/ids.js';
import type { Repositories } from '../../domain/repositories/repositories.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import { CheckoutClock } from '../../domain/services/clock.js';
import { LiveGateways } from '../../domain/services/live-gateways.js';

/**
 * "Copy to Live" (ADR 0011): an Organization Admin looking at Test copies a
 * Test Pricing Plan or Pricing Table into Live as new, independent records.
 * Nothing is copied Live → Test, and later edits to either side never reach
 * the other.
 */
@Injectable()
export class CopyToLive {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(CheckoutClock) private readonly clock: CheckoutClock,
    @Inject(LiveGateways) private readonly gateways: LiveGateways,
  ) {}

  /** A new Live Pricing Plan with the Test one's terms, each time. */
  plan(scope: OrganizationScope, id: string, by: Actor): Promise<PricingPlan> {
    const live = liveScopeOf(scope);
    return this.runner.run(async (repos) => {
      const source = await repos.pricingPlans.findById(scope, id);
      if (!source) throw new PricingPlanNotFoundError(id);
      return this.copyPlan(repos, live, source, by);
    });
  }

  /**
   * A new Live Pricing Table showing Live copies of the Test one's Pricing
   * Plans: an existing Live copy of a Pricing Plan is reused, the others are
   * copied now.
   */
  table(
    scope: OrganizationScope,
    id: string,
    by: Actor,
  ): Promise<PricingTable> {
    const live = liveScopeOf(scope);
    return this.runner.run(async (repos) => {
      const source = await repos.pricingTables.findById(scope, id);
      if (!source) throw new PricingTableNotFoundError(id);
      const liveIdOf = new Map<string, string>();
      for (const planId of source.planIds) {
        const existing = await repos.pricingPlans.findCopyOf(live, planId);
        if (existing) {
          liveIdOf.set(planId, existing.id);
          continue;
        }
        const plan = await repos.pricingPlans.findById(scope, planId);
        // The foreign key keeps every Pricing Plan of a table in place.
        if (!plan) throw new PricingPlanNotFoundError(planId);
        liveIdOf.set(planId, (await this.copyPlan(repos, live, plan, by)).id);
      }
      const mapped = (planId: string) => liveIdOf.get(planId) ?? planId;
      return repos.pricingTables.create(live, {
        name: source.name,
        planIds: source.planIds.map(mapped),
        recommendedPlanId:
          source.recommendedPlanId === null
            ? null
            : mapped(source.recommendedPlanId),
        mainColor: source.mainColor,
        theme: source.theme,
        language: source.language,
        buttonText: source.buttonText,
        id: newCheckoutId(),
        updatedBy: by,
        at: this.clock.now(),
      });
    });
  }

  private copyPlan(
    repos: Repositories,
    live: OrganizationScope,
    source: PricingPlan,
    by: Actor,
  ): Promise<PricingPlan> {
    return repos.pricingPlans.create(live, {
      ...liveCopyTerms(source, (gatewayId) =>
        this.gateways.runsInLive(gatewayId),
      ),
      id: newCheckoutId(),
      copiedFromId: source.id,
      updatedBy: by,
      at: this.clock.now(),
    });
  }
}

/** The Live scope a copy is written to; only a Test caller may copy. */
function liveScopeOf(scope: OrganizationScope): OrganizationScope {
  if (scope.mode !== 'TEST') throw new CopyToLiveNeedsTestModeError();
  return organizationScope(scope.organizationId, 'LIVE');
}
