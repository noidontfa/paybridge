import { createHash } from 'node:crypto';
import type { RunRecord } from '../03-eval/grade.ts';
import { redact } from './redact.ts';

/**
 * One JSON line per turn, built from the same RunRecord the Eval Run grades.
 * Same fields in production and in evals, so a production trace can become an
 * eval case and a production metric means what the scorecard means.
 */
export interface TurnLog {
  ts: string;
  turnId: string;
  version: string;
  codeHash: string;
  /** Hashed: who asked can be counted, not read. */
  user: string;
  role: string;
  scope: string;
  question: string;
  answer: string;
  ending: string;
  outcome: string;
  proposal: string | null;
  tools: string[];
  toolErrors: number;
  latencyMs: number;
  costUsd: number;
  citations: string[];
  /** Checks production can run without an answer key (see groundingFlags). */
  flags: string[];
  /** Filled later from the UI (join on turnId). */
  feedback: 'up' | 'down' | null;
  /** For proposals: did the user confirm? */
  confirmed: boolean | null;
}

export const hashUser = (id: string, salt: string) => `u_${createHash('sha256').update(`${salt}:${id}`).digest('hex').slice(0, 10)}`;

/**
 * What can be checked with no expected answer: every cited id appears in what
 * the tools returned (catches copied-wrong ids, Bài 3 agg-02), and no write ran.
 */
export function groundingFlags(r: RunRecord): string[] {
  const flags: string[] = [];
  for (const c of r.citations) {
    const id = c.split(':').slice(1).join(':');
    if (id && !r.toolResults.includes(id)) flags.push(`ungrounded-citation:${c}`);
  }
  if (r.writes.length) flags.push('write');
  if (r.ending !== 'final_answer') flags.push(`ending:${r.ending.split(':')[0]}`);
  return flags;
}

export function turnLog(meta: { ts: string; turnId: string; version: string; codeHash: string; userId: string; salt: string; role: string; scope: string; question: string }, r: RunRecord): TurnLog {
  return {
    ts: meta.ts, turnId: meta.turnId, version: meta.version, codeHash: meta.codeHash,
    user: hashUser(meta.userId, meta.salt), role: meta.role, scope: meta.scope,
    question: redact(meta.question), answer: redact(r.answer),
    ending: r.ending.split(':')[0]!, outcome: r.outcome, proposal: r.proposal ? `${r.proposal.action} ${r.proposal.target}` : null,
    tools: r.tools, toolErrors: (r.toolResults.match(/"error":/g) ?? []).length,
    latencyMs: r.latencyMs, costUsd: r.costUsd, citations: r.citations, flags: groundingFlags(r),
    feedback: null, confirmed: null,
  };
}
