import { Module } from '@nestjs/common';
import { AgentRefusalController } from './infrastructure/http/agent-refusal.controller.js';

/**
 * The catch-all of the agent routes. Routes match in the order modules are
 * registered, so the composition root imports this one last.
 */
@Module({ controllers: [AgentRefusalController] })
export class AgentRefusalModule {}
