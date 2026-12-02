import { All, Controller, SetMetadata } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  AGENT_ACCESS_KEY,
  AGENT_ROUTES,
  type AgentAccess,
} from './agent-endpoint.js';

/**
 * Every path under `/api/agent` that no agent operation serves. The access
 * guard authenticates the Agent key and refuses it in plain words (403), so an
 * agent asking for something it is not offered learns that this is not a fault
 * in its setup. Its module must be registered after every agent controller.
 */
@ApiExcludeController()
@Controller()
export class AgentRefusalController {
  @All([AGENT_ROUTES, `${AGENT_ROUTES}/{*path}`])
  @SetMetadata(AGENT_ACCESS_KEY, { permission: null } satisfies AgentAccess)
  refuse(): never {
    throw new Error('The access guard refuses this route');
  }
}
