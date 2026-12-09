import { Inject, Injectable } from '@nestjs/common';
import {
  NO_REALTIME,
  RealtimePublisher,
} from '../../../common/realtime/realtime-publisher.js';
import {
  publishAfterCommit,
  publishAtOnce,
} from '../../../common/realtime/realtime-updates.js';
import type { PrismaClient } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { Repositories } from '../../domain/repositories/repositories.js';
import {
  TransactionRunner,
  type TransactionOptions,
} from '../../domain/repositories/transaction-runner.js';
import { createRepositories } from './repositories.js';

const DEFAULT_TIMEOUT_MS = 10_000;

@Injectable()
export class PrismaTransactionRunner extends TransactionRunner {
  readonly repositories: Repositories;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaClient,
    @Inject(RealtimePublisher)
    private readonly publisher: RealtimePublisher = NO_REALTIME,
  ) {
    super();
    this.repositories = {
      ...createRepositories({ db: prisma, inTransaction: false }),
      realtime: publishAtOnce(publisher),
    };
  }

  run<T>(
    work: (repos: Repositories) => Promise<T>,
    options: TransactionOptions = {},
  ): Promise<T> {
    return publishAfterCommit(this.publisher, (realtime) =>
      this.prisma.$transaction(
        (tx) =>
          work({
            ...createRepositories({ db: tx, inTransaction: true }),
            realtime,
          }),
        { timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS },
      ),
    );
  }
}
