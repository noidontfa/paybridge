import { Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import type { OrganizationScope } from '../../../common/organization-scope.js';
import { CurrentScope } from '../../../common/principal/caller.js';
import {
  AgentController,
  AgentEndpoint,
} from '../../../identity/port/index.js';
import {
  ReadSetupStatus,
  type SetupStatus,
} from '../../application/read-setup-status.js';

/** The setup checklist of the Agent key's Organization in Test Mode. */
@ApiBearerAuth('api-key')
@AgentController('setup-status')
export class AgentSetupStatusController {
  constructor(
    @Inject(ReadSetupStatus) private readonly status: ReadSetupStatus,
  ) {}

  @Get()
  @AgentEndpoint('test-gateway:view')
  @ApiOperation({
    summary:
      'Read what is set up in Test Mode, what is missing and what needs a person in the Console (Agent key)',
  })
  @ApiOkResponse({
    description:
      '`{ mode, complete, testGateway: { gatewayId, status }, steps, next, onlyInConsole }`; never a Gateway Connection’s credentials',
  })
  read(@CurrentScope() scope: OrganizationScope): Promise<SetupStatus> {
    return this.status.execute(scope);
  }
}
