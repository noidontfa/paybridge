import {
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { buildSnippet } from '@paybridge/checkout-snippet';
import { z } from 'zod';
import { MapErrors } from '../../../common/http/map-errors.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
  GetActivePublishableKey,
  PUBLISHABLE_KEY_ERROR_RULES,
} from '../../../identity/port/index.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { ManagePricingTables } from '../../application/use-cases/pricing-tables.js';
import { CheckoutSettings } from '../../domain/services/checkout-settings.js';
import { CHECKOUT_ERROR_RULES } from './checkout-errors.js';

const querySchema = z.object({ publishableKeyId: z.uuid() });
type SnippetQuery = z.output<typeof querySchema>;

/** Pasted into the page with the tag, so a reader of the page sees the Mode. */
const TEST_SNIPPET_COMMENT =
  '<!-- PayBridge Test snippet: Test Mode, no money moves. -->';

const TEST_SNIPPET_NOTICE =
  'This is a Test snippet: it uses a Test Publishable Key and a Test Pricing Table, and no money moves. Going Live needs a person in the Console.';

/**
 * The Embedded Checkout snippet for a tool using an Agent key (ADRs 0009 and
 * 0013): the script tag the Console shows on a Pricing Table, in Test Mode.
 */
@AgentController('pricing-tables')
@MapErrors([...CHECKOUT_ERROR_RULES, ...PUBLISHABLE_KEY_ERROR_RULES])
export class AgentCheckoutSnippetController {
  constructor(
    @Inject(ManagePricingTables) private readonly tables: ManagePricingTables,
    @Inject(GetActivePublishableKey)
    private readonly publishableKeys: GetActivePublishableKey,
    @Inject(CheckoutSettings) private readonly settings: CheckoutSettings,
  ) {}

  @Get(':id/snippet')
  @AgentEndpoint('publishable-keys:manage')
  @ApiOperation({
    summary:
      'The Embedded Checkout snippet for a Test Pricing Table and a Test Publishable Key',
  })
  async snippet(
    @CurrentScope() scope: OrganizationScope,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query(new ZodValidationPipe(querySchema)) query: SnippetQuery,
  ) {
    const table = await this.tables.get(scope, id);
    const key = await this.publishableKeys.execute(
      scope,
      query.publishableKeyId,
    );
    const checkoutUrl = this.settings.checkoutAppUrl;
    if (!checkoutUrl) {
      throw new ServiceUnavailableException({
        message:
          'This PayBridge has no checkout app configured, so there is no snippet to give',
        code: 'CHECKOUT_APP_NOT_CONFIGURED',
      });
    }
    const tag = buildSnippet({
      checkoutUrl,
      publishableKey: key.key,
      pricingTableId: table.id,
    });
    return {
      mode: scope.mode,
      notice: TEST_SNIPPET_NOTICE,
      snippet: `${TEST_SNIPPET_COMMENT}\n${tag}`,
      pricingTableId: table.id,
      publishableKeyId: key.id,
      allowedOrigins: key.allowedOrigins,
    };
  }
}
