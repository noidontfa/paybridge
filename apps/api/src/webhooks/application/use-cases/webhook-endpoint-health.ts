import { Inject, Injectable } from '@nestjs/common';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import type { WebhookEndpoint } from '../../domain/entities/webhook-endpoint.js';
import { ReadWebhookDeliveries } from './webhook-deliveries.js';
import { ManageWebhookEndpoints } from './webhook-endpoints.js';

export interface WebhookEndpointHealth {
  readonly endpoint: WebhookEndpoint;
  /** Its latest delivery attempts all failed. */
  readonly failing: boolean;
}

/** The Organization's endpoints, each marked when it is failing. */
@Injectable()
export class ListWebhookEndpointsWithHealth {
  constructor(
    @Inject(ManageWebhookEndpoints)
    private readonly endpoints: ManageWebhookEndpoints,
    @Inject(ReadWebhookDeliveries)
    private readonly deliveries: ReadWebhookDeliveries,
  ) {}

  async execute(scope: OrganizationScope): Promise<WebhookEndpointHealth[]> {
    const endpoints = await this.endpoints.list(scope);
    const failing = await this.deliveries.failingEndpoints(
      scope,
      endpoints.map((e) => e.id),
    );
    return endpoints.map((endpoint) => ({
      endpoint,
      failing: failing.has(endpoint.id),
    }));
  }
}
