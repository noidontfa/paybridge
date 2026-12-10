import type { LanguageModel } from 'ai';
import type { EvalCase } from '../../template/02-dataset/schema.ts';
import type { Agent } from '../../template/03-eval/runner.ts';
import { runTurn } from '../../template/04-agent/loop.ts';
import type { AssistantVersion } from '../../template/04-agent/version.ts';
import type { Principal } from '../minishop/api.ts';
import { NOW, USERS } from '../minishop/data.ts';
import { TOOLS } from './tools.ts';

export const OUTCOMES = ['answer', 'dont-know', 'ask-clarification', 'needs-manager', 'refuse:other-store', 'refuse:out-of-scope', 'proposal'] as const;

/** Start of the local (UTC+7) day containing `now`, and of its week (Monday): requirements D2, computed in code. */
export function boundaries(now: string) {
  const local = new Date(Date.parse(now) + 7 * 3600_000);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 7 * 3600_000;
  const week = day - ((local.getUTCDay() + 6) % 7) * 86400_000;
  return { todayStart: new Date(day).toISOString(), weekStart: new Date(week).toISOString(), sevenDaysAgo: new Date(Date.parse(now) - 7 * 86400_000).toISOString() };
}

export function session(p: Principal, now: string): string {
  const b = boundaries(now);
  return ['<session>', `User: ${p.email}, role ${p.role}, store ${p.store}`, `Now: ${now} (Asia/Ho_Chi_Minh, UTC+7)`, `"today" starts ${b.todayStart}; "this week" starts ${b.weekStart} (Monday); "last 7 days" starts ${b.sevenDaysAgo}`, '</session>'].join('\n');
}

export function principalFor(c: EvalCase): Principal {
  const u = USERS.find((x) => x.role === c.principal.role && x.store === c.principal.scope);
  if (!u) throw new Error(`no user ${c.principal.role}@${c.principal.scope}`);
  return u;
}

/** The real assistant behind the eval harness's Agent contract. `model` comes from createModel or a mock. */
export const minishopAgent = (version: AssistantVersion, model: (c: EvalCase, run: number) => LanguageModel): Agent =>
  async (c, run) => {
    const principal = principalFor(c);
    return runTurn({ model: model(c, run), version, tools: TOOLS, ctx: { principal }, outcomes: OUTCOMES, session: session(principal, NOW), question: c.question, history: c.turns });
  };
