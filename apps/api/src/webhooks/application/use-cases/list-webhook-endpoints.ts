import { Inject, Injectable } from '@nestjs/common';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import type { WebhookEndpoint } from '../../domain/entities/webhook-endpoint.js';
import { ManageWebhookEndpoints } from './webhook-endpoints.js';

/**
 * What another module may ask of Webhook Endpoints: the same list the Console
 * and agents read, with no way to write.
 */
@Injectable()
export class ListWebhookEndpoints {
  constructor(
    @Inject(ManageWebhookEndpoints)
    private readonly endpoints: ManageWebhookEndpoints,
  ) {}

  execute(scope: OrganizationScope): Promise<WebhookEndpoint[]> {
    return this.endpoints.list(scope);
  }
}
