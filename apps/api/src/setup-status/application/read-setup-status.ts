import { Inject, Injectable } from '@nestjs/common';
import {
  ManagePricingPlans,
  ManagePricingTables,
  ShowPricingTable,
} from '../../checkout/port/index.js';
import type { OrganizationScope } from '../../common/organization-scope.js';
import { ListPublishableKeys } from '../../identity/port/index.js';
import {
  ReadTestGatewayStatus,
  TEST_GATEWAY_ID,
  type TestGatewayStatus,
} from '../../payment-core/port/test-gateway-status.js';
import { ManageWebhookEndpoints } from '../../webhooks/port/index.js';
import {
  ONLY_IN_CONSOLE,
  setupChecklist,
  type PricingTablesState,
  type SetupChecklist,
} from '../domain/setup-checklist.js';

export interface SetupStatus extends SetupChecklist {
  readonly mode: 'TEST';
  readonly testGateway: {
    readonly gatewayId: string;
    readonly status: TestGatewayStatus;
  };
  readonly onlyInConsole: typeof ONLY_IN_CONSOLE;
}

/**
 * What an Organization has set up in Test Mode, read through the same use
 * cases that list it, so the checklist cannot disagree with those lists.
 * `scope` is an Agent key's, so always Test.
 */
@Injectable()
export class ReadSetupStatus {
  constructor(
    @Inject(ReadTestGatewayStatus)
    private readonly testGateway: ReadTestGatewayStatus,
    @Inject(ManagePricingPlans) private readonly plans: ManagePricingPlans,
    @Inject(ManagePricingTables) private readonly tables: ManagePricingTables,
    @Inject(ShowPricingTable) private readonly shown: ShowPricingTable,
    @Inject(ListPublishableKeys) private readonly keys: ListPublishableKeys,
    @Inject(ManageWebhookEndpoints)
    private readonly endpoints: ManageWebhookEndpoints,
  ) {}

  async execute(scope: OrganizationScope): Promise<SetupStatus> {
    const [testGateway, plans, pricingTables, keys, endpoints] =
      await Promise.all([
        this.testGateway.execute(scope),
        this.plans.list(scope),
        this.pricingTables(scope),
        this.keys.execute(scope),
        this.endpoints.list(scope),
      ]);
    return {
      mode: 'TEST',
      testGateway: { gatewayId: TEST_GATEWAY_ID, status: testGateway },
      ...setupChecklist({
        testGateway,
        hasActivePricingPlan: plans.some((p) => p.status === 'ACTIVE'),
        pricingTables,
        hasActivePublishableKey: keys.some((k) => !k.revokedAt),
        hasEnabledWebhookEndpoint: endpoints.some(
          (e) => e.status === 'ENABLED',
        ),
      }),
      onlyInConsole: ONLY_IN_CONSOLE,
    };
  }

  /** Judged card by card, as Embedded Checkout would show each Pricing Table. */
  private async pricingTables(
    scope: OrganizationScope,
  ): Promise<PricingTablesState> {
    const tables = await this.tables.list(scope);
    if (tables.length === 0) return 'NONE';
    let state: PricingTablesState = 'NO_ACTIVE_PRICING_PLAN';
    for (const table of tables) {
      const { cards } = await this.shown.execute(scope, table.id);
      if (cards.some((c) => c.buyable)) return 'SELLABLE';
      if (cards.some((c) => c.unavailableReason === 'NO_GATEWAY_AVAILABLE')) {
        state = 'NO_GATEWAY_AVAILABLE';
      }
    }
    return state;
  }
}
