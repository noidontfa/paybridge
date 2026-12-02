import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  RequirePermission,
  RequireSensitivePermission,
} from '../../../common/principal/access-policy.js';
import { actorLabel, userBehind } from '../../../common/principal/actor.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { INTERNAL_PREFIX } from '../../../constants.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { CopyToLive } from '../../application/use-cases/copy-to-live.js';
import { ManagePricingTables } from '../../application/use-cases/pricing-tables.js';
import type { Actor } from '../../domain/entities/pricing-plan.js';
import {
  PRICING_TABLE_LANGUAGES,
  PRICING_TABLE_THEMES,
  type PricingTable,
} from '../../domain/entities/pricing-table.js';
import { MapCheckoutErrors } from './checkout-errors.js';
import {
  CurrentActor,
  CurrentScope,
} from '../../../common/principal/caller.js';

// Shapes only; the Pricing Table rules (plan count, recommended plan, colour,
// button text) are checked by the domain so every caller gets the same answers.
export const tableSchema = z.object({
  name: z.string(),
  planIds: z.array(z.uuid()).max(10),
  recommendedPlanId: z.uuid().nullable().optional(),
  mainColor: z.string(),
  theme: z.enum(PRICING_TABLE_THEMES),
  language: z.enum(PRICING_TABLE_LANGUAGES),
  buttonText: z.string(),
});
export type TableBody = z.output<typeof tableSchema>;

/** The accountable User (an Agent key's creator), and how the writer is named. */
const editorView = (by: Actor) => {
  const { userId, role, name } = userBehind(by);
  return { userId, role, name, label: actorLabel(by) };
};

/** A Pricing Table as the Console and agents read it. */
export const pricingTableView = (table: PricingTable) => ({
  id: table.id,
  name: table.name,
  planIds: table.planIds,
  recommendedPlanId: table.recommendedPlanId,
  mainColor: table.mainColor,
  theme: table.theme,
  language: table.language,
  buttonText: table.buttonText,
  updatedBy: editorView(table.updatedBy),
  createdAt: table.createdAt,
  updatedAt: table.updatedAt,
});

/**
 * Pricing Table management. Operators may read; every write is sensitive
 * (re-checked in the database, ADR 0008) and needs `pricing:manage`. Edits
 * are POSTs, so the Console's BFF needs no new methods.
 */
@ApiTags('internal')
@MapCheckoutErrors()
@Controller(`${INTERNAL_PREFIX}/pricing-tables`)
export class PricingTablesController {
  constructor(
    @Inject(ManagePricingTables) private readonly tables: ManagePricingTables,
    @Inject(CopyToLive) private readonly copy: CopyToLive,
  ) {}

  @Get()
  @RequirePermission('pricing:view')
  @ApiOperation({ summary: "List the Organization's Pricing Tables" })
  async list(@CurrentScope() scope: OrganizationScope) {
    const items = await this.tables.list(scope);
    return { items: items.map(pricingTableView) };
  }

  @Get(':id')
  @RequirePermission('pricing:view')
  @ApiOperation({ summary: 'One Pricing Table' })
  async get(
    @CurrentScope() scope: OrganizationScope,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return pricingTableView(await this.tables.get(scope, id));
  }

  @Post()
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({ summary: 'Create a Pricing Table' })
  async create(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Body(new ZodValidationPipe(tableSchema)) body: TableBody,
  ) {
    return pricingTableView(await this.tables.create(scope, body, editor));
  }

  @Post(':id')
  @HttpCode(HttpStatus.OK)
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({ summary: 'Replace every field of a Pricing Table' })
  async update(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(tableSchema)) body: TableBody,
  ) {
    return pricingTableView(await this.tables.update(scope, id, body, editor));
  }

  @Post(':id/copy-to-live')
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({
    summary:
      'Copy a Test Pricing Table into Live, with its Pricing Plans that have no Live copy yet',
  })
  async copyToLive(
    @CurrentScope() scope: OrganizationScope,
    @CurrentActor() editor: Actor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return pricingTableView(await this.copy.table(scope, id, editor));
  }

  @Delete(':id')
  @RequireSensitivePermission('pricing:manage')
  @ApiOperation({
    summary: 'Delete a Pricing Table; pages embedding it show unavailable',
  })
  async delete(
    @CurrentScope() scope: OrganizationScope,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.tables.delete(scope, id);
    return { deleted: true };
  }
}
