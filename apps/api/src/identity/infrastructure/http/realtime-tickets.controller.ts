import {
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SessionOnly } from '../../../common/principal/access-policy.js';
import { organizationScopeOf } from '../../../common/principal/caller.js';
import {
  PRINCIPAL_REQUEST_KEY,
  type Principal,
} from '../../../common/principal/principal.js';
import { INTERNAL_PREFIX } from '../../../constants.js';
import type { UserRole } from '../../domain/entities/user.js';
import type { Permission } from '../../domain/permissions.js';
import { IdentityClock } from '../../domain/services/clock.js';
import { ConnectionTicketSigner } from '../../domain/services/connection-ticket-signer.js';

/**
 * The connection ticket a signed-in User's Console opens a realtime socket
 * with (ADR 0018). Everything in it comes from the access token and the
 * request's scope: no database lookup, so a deactivated User can still get one
 * until their access token expires, as they can still read over HTTP
 * (ADR 0008).
 */
@ApiTags('internal')
@Controller(`${INTERNAL_PREFIX}/realtime`)
export class RealtimeTicketsController {
  constructor(
    @Inject(ConnectionTicketSigner)
    private readonly tickets: ConnectionTicketSigner,
    @Inject(IdentityClock) private readonly clock: IdentityClock,
  ) {}

  @SessionOnly()
  @Post('ticket')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'A single-use realtime ticket for the Organization and Mode viewed',
  })
  ticket(@Req() request: Record<string, unknown>): { ticket: string } {
    const { organizationId, mode } = organizationScopeOf(request);
    const user = (request[PRINCIPAL_REQUEST_KEY] as Principal).user!;
    return {
      ticket: this.tickets.signConsoleTicket(
        {
          userId: user.id,
          role: user.role as UserRole,
          organizationId,
          mode,
          permissions: user.permissions as readonly Permission[],
        },
        this.clock.now(),
      ),
    };
  }
}
