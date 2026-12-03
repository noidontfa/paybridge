import {
  Body,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import type { AgentActor } from '../../../common/principal/actor.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
  CurrentAgent,
} from '../../../identity/port/index.js';
import type { OrganizationScope } from '../../../payment-core/port/organization-scope.js';
import { ManagePricingTables } from '../../application/use-cases/pricing-tables.js';
import { MapCheckoutErrors } from './checkout-errors.js';
import {
  agentPricingTableView,
  tableSchema,
  type TableBody,
} from './pricing-tables.controller.js';

/** Pricing Tables for a tool using an Agent key, in Test Mode (ADR 0013). */
@AgentController('pricing-tables')
@MapCheckoutErrors()
export class AgentPricingTablesController {
  constructor(
    @Inject(ManagePricingTables) private readonly tables: ManagePricingTables,
  ) {}

  @Get()
  @AgentEndpoint('pricing:view')
  @ApiOperation({ summary: "List the Organization's Test Pricing Tables" })
  async list(@CurrentScope() scope: OrganizationScope) {
    const items = await this.tables.list(scope);
    return { items: items.map(agentPricingTableView) };
  }

  @Post()
  @AgentEndpoint('pricing:manage')
  @ApiOperation({ summary: 'Create a Test Pricing Table' })
  async create(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Body(new ZodValidationPipe(tableSchema)) body: TableBody,
  ) {
    return agentPricingTableView(await this.tables.create(scope, body, agent));
  }

  @Post(':id')
  @HttpCode(HttpStatus.OK)
  @AgentEndpoint('pricing:manage')
  @ApiOperation({ summary: 'Replace every field of a Test Pricing Table' })
  async update(
    @CurrentScope() scope: OrganizationScope,
    @CurrentAgent() agent: AgentActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(tableSchema)) body: TableBody,
  ) {
    return agentPricingTableView(
      await this.tables.update(scope, id, body, agent),
    );
  }

  @Delete(':id')
  @AgentEndpoint('pricing:manage')
  @ApiOperation({
    summary: 'Delete a Test Pricing Table; pages embedding it show unavailable',
  })
  async delete(
    @CurrentScope() scope: OrganizationScope,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.tables.delete(scope, id);
    return { deleted: true };
  }
}
