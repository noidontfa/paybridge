import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service.js';
import type { ReadScope } from '../../../domain/value-objects/organization-scope.js';
import { scopeWhere } from '../scope.js';
import {
  GatewaysReadRepository,
  type CallbackStatus,
  type GatewayCallbackHealth,
  type GatewayConnectionRef,
} from '../../../domain/repositories/console-read/gateways-read.repository.js';

/** Read side of the operator Gateways endpoints (ADR 0005). */
@Injectable()
export class PrismaGatewaysReadRepository implements GatewaysReadRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Gateway ids that appear on any PaymentTransaction or stored Callback. */
  async gatewayIdsWithData(scope: ReadScope): Promise<string[]> {
    const [transactions, callbacks] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        where: scopeWhere(scope),
        distinct: ['gatewayId'],
        select: { gatewayId: true },
      }),
      this.prisma.webhookInbox.findMany({
        where: scopeWhere(scope),
        distinct: ['gatewayId'],
        select: { gatewayId: true },
      }),
    ]);
    return [
      ...new Set([...transactions, ...callbacks].map((r) => r.gatewayId)),
    ];
  }

  /** Gateway Connections in scope (id and Mode), by gateway id. */
  async connections(
    scope: ReadScope,
  ): Promise<Map<string, GatewayConnectionRef[]>> {
    const rows = await this.prisma.gatewayConnection.findMany({
      where: scopeWhere(scope),
      select: { id: true, mode: true, gatewayId: true },
      orderBy: { id: 'asc' },
    });
    const byGateway = new Map<string, GatewayConnectionRef[]>();
    for (const { gatewayId, id, mode } of rows) {
      byGateway.set(gatewayId, [
        ...(byGateway.get(gatewayId) ?? []),
        { id, mode },
      ]);
    }
    return byGateway;
  }

  async callbackHealth(
    scope: ReadScope,
    gatewayId: string,
    since: Date,
  ): Promise<GatewayCallbackHealth> {
    const [grouped, last] = await Promise.all([
      this.prisma.webhookInbox.groupBy({
        by: ['status'],
        where: { ...scopeWhere(scope), gatewayId, receivedAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.webhookInbox.aggregate({
        where: { ...scopeWhere(scope), gatewayId, receivedAt: { gte: since } },
        _max: { receivedAt: true },
      }),
    ]);
    const counts: Record<CallbackStatus, number> = {
      RECEIVED: 0,
      PROCESSING: 0,
      PROCESSED: 0,
      FAILED: 0,
    };
    for (const g of grouped) counts[g.status] = g._count._all;
    return { counts, lastCallbackAt: last._max.receivedAt };
  }
}
