import { actorLabel, userBehind } from '../../../common/principal/actor.js';
import type { Actor } from '../../domain/entities/pricing-plan.js';

/**
 * Who last changed something, for the Console only: the accountable User (an
 * Agent key's creator), and how the writer is named. No agent view holds it.
 */
export const editorView = (by: Actor) => {
  const { userId, role, name } = userBehind(by);
  return { userId, role, name, label: actorLabel(by) };
};
