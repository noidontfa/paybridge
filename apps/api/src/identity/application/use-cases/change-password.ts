import { Inject, Injectable } from '@nestjs/common';
import { RealtimePublisher } from '../../../common/realtime/realtime-publisher.js';
import { revokeUser } from '../../../common/realtime/revocations.js';
import {
  InvalidCurrentPasswordError,
  OrganizationSuspendedError,
  UserDeactivatedError,
} from '../../domain/errors.js';
import { assertStrongPassword } from '../../domain/entities/user.js';
import { TransactionRunner } from '../../domain/repositories/transaction-runner.js';
import { IdentityClock } from '../../domain/services/clock.js';
import { PasswordHasher } from '../../domain/services/password-hasher.js';
import { hashRefreshToken } from '../session.js';

export interface ChangePasswordInput {
  readonly userId: string;
  readonly currentPassword: string;
  readonly newPassword: string;
  /** The caller's own refresh token: its sign-in stays; every other ends. */
  readonly keepRefreshToken?: string | undefined;
}

/**
 * A signed-in User changes their own password by giving the current one. A
 * sensitive write: the User is re-read from the database, so a deactivation
 * or an Organization suspension since sign-in is honoured at once.
 */
@Injectable()
export class ChangePassword {
  constructor(
    @Inject(TransactionRunner) private readonly runner: TransactionRunner,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(IdentityClock) private readonly clock: IdentityClock,
    @Inject(RealtimePublisher) private readonly realtime: RealtimePublisher,
  ) {}

  async execute(input: ChangePasswordInput): Promise<void> {
    const user = await this.runner.repositories.users.findById(input.userId);
    if (!user?.active) throw new UserDeactivatedError();
    if (user.organizationId) {
      const organization = await this.runner.repositories.organizations.findById(
        user.organizationId,
      );
      if (organization?.status !== 'ACTIVE') {
        throw new OrganizationSuspendedError();
      }
    }
    if (!(await this.hasher.verify(input.currentPassword, user.passwordHash))) {
      throw new InvalidCurrentPasswordError();
    }
    assertStrongPassword(input.newPassword);
    const passwordHash = await this.hasher.hash(input.newPassword);
    const now = this.clock.now();
    await this.runner.run(async (repos) => {
      await repos.users.setPasswordHash(user.id, passwordHash);
      const kept = input.keepRefreshToken
        ? await repos.refreshTokens.findByHash(
            hashRefreshToken(input.keepRefreshToken),
          )
        : null;
      if (kept && kept.userId === user.id && kept.revokedAt === null) {
        await repos.refreshTokens.revokeAllOfUserExceptFamily(
          user.id,
          kept.familyId,
          now,
        );
      } else {
        await repos.refreshTokens.revokeAllOfUser(user.id, now);
      }
    });
    // Their own sockets close too: the page reconnects with a fresh ticket.
    this.realtime.publish([revokeUser(user.id)]);
  }
}
