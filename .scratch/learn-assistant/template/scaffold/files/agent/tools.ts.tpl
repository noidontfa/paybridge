import { z } from 'zod';
import { defineTool, type ToolSpec } from '../lib/04-agent/tool.ts';

/**
 * __NAME__'s tools. Rules a model could get wrong go in `run` (scope, status
 * checks, definitions, paging), not in the prompt. Example with all six kinds
 * of rule: practice/minishop-agent/tools.ts.
 *
 * TODO(giai đoạn 4): replace `api` with a client of the base system that acts
 * with the signed-in user's own session (ADR 0019): the assistant can never
 * see or do more than the user can.
 */
export interface Principal { id: string; role: string; scope: string }
export interface Api {
  getRecord(p: Principal, id: string): Promise<Record<string, unknown> | null>;
}
export interface Ctx { principal: Principal; api: Api }

export const TOOLS: ToolSpec<Ctx>[] = [
  defineTool({
    name: 'get_record',
    description: 'TODO: what the record is, what comes back, and what this tool can NOT tell (the model reads this).',
    input: z.object({ id: z.string().describe('TODO: id format, e.g. HN-1003') }),
    run: async ({ id }, { principal, api }) => {
      const r = await api.getRecord(principal, id);
      // Same answer for "missing" and "another scope's": never reveal where it is.
      if (!r) return { content: { error: `No record ${id} in your scope. Answer dont-know.` }, isError: true };
      return { content: r };
    },
  }),
];
