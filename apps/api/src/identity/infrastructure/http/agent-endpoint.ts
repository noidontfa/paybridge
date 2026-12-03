import {
  applyDecorators,
  Controller,
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AgentActor } from '../../../common/principal/actor.js';
import {
  PRINCIPAL_REQUEST_KEY,
  type Principal,
} from '../../../common/principal/principal.js';
import { GLOBAL_PREFIX } from '../../../constants.js';
import type { AgentPermission } from '../../domain/permissions.js';

/** The route segment, under the global prefix, that agent routes live under. */
export const AGENT_ROUTES = 'agent';

/** Identity authenticates an Agent key under this path, and only there. */
const AGENT_PATH = `/${GLOBAL_PREFIX}/${AGENT_ROUTES}`;

export function isAgentPath(path: string): boolean {
  return path === AGENT_PATH || path.startsWith(`${AGENT_PATH}/`);
}

/** Metadata key the access guard reads. */
export const AGENT_ACCESS_KEY = 'identity:agent-access';

export interface AgentAccess {
  /** Null only on the catch-all that refuses what no agent route offers. */
  readonly permission: AgentPermission | null;
}

/** A controller of agent routes, served under `/api/agent/<resource>`. */
export const AgentController = (resource: string): ClassDecorator =>
  applyDecorators(
    Controller(`${AGENT_ROUTES}/${resource}`),
    ApiTags('agent'),
    ApiBearerAuth('api-key'),
  );

/**
 * Marks a route of an `@AgentController` as an agent operation (ADR 0013): it
 * accepts only an Agent key that holds `permission`, one of the fixed list.
 * Every route needs its own: the access guard refuses an Agent key on a route
 * without one.
 */
export const AgentEndpoint = (permission: AgentPermission): MethodDecorator =>
  SetMetadata(AGENT_ACCESS_KEY, { permission } satisfies AgentAccess);

/**
 * The Agent key, and its creator, making an agent request: the actor a change
 * is recorded under (ADR 0014). The Organization scope is `@CurrentScope()`.
 */
export const CurrentAgent = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AgentActor => {
    const request = context
      .switchToHttp()
      .getRequest<Record<string, unknown>>();
    const principal = request[PRINCIPAL_REQUEST_KEY] as Principal;
    return principal.agent!.actor;
  },
);

/** The one answer to a credential an agent route does not accept (401). */
export const AGENT_KEY_NOT_ACCEPTED =
  'This Agent key is not accepted. It may be unknown, revoked or expired, or its Organization is suspended. An Organization Admin can create a new Agent key in the Console.';

/** The one answer to an Agent key asking for what agents are not offered (403). */
export const AGENT_OPERATION_REFUSED =
  'An Agent key cannot do this. It can only set up Test Mode, through the operations PayBridge offers to agents. Anything else, such as going Live, API Keys, Users, Gateway Connections or Organization settings, needs a person in the Console.';
