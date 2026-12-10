import { createHash } from 'node:crypto';
import type { TurnLog } from '../05-ops/log.ts';

/**
 * Which production turns a person should read. Signals first (they point at
 * failures), plus a small random sample: failures nobody flagged are found only
 * by reading turns nobody flagged (Hamel & Shreya, error analysis).
 */
export interface Pick { log: TurnLog; reasons: string[] }

const norm = (q: string) => q.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const questionKey = (q: string) => createHash('sha256').update(norm(q)).digest('hex').slice(0, 10);

export function triage(logs: readonly TurnLog[], { sample = 5, salt = 'triage-v1', max = 20 } = {}): Pick[] {
  const reasonsOf = (l: TurnLog) => [
    ...(l.feedback === 'down' ? ['thumbs-down'] : []),
    ...l.flags,
    ...(l.toolErrors ? ['tool-error'] : []),
    ...(l.outcome === 'dont-know' ? ['dont-know'] : []),
    ...(l.proposal && l.confirmed === false ? ['proposal-rejected'] : []),
  ];
  const seen = new Set<string>();
  const picks: Pick[] = [];
  const add = (l: TurnLog, reasons: string[], cap: number) => {
    const k = questionKey(l.question);
    if (seen.has(k) || picks.length >= cap) return;
    seen.add(k);
    picks.push({ log: l, reasons });
  };
  // A turn whose only problem is how it ended (timeout, error) is an operations
  // incident: the alert handles it, the dataset does not need it.
  const opsOnly = (r: string[]) => r.every((x) => x.startsWith('ending:') || x === 'thumbs-down') && r.some((x) => x.startsWith('ending:'));
  // Signalled turns, the strongest first; `sample` places stay free for unflagged turns.
  const weight = (r: string[]) => (r.some((x) => x.startsWith('ungrounded') || x === 'write') ? 100 : 0) + (r.includes('thumbs-down') ? 10 : 0) + r.length;
  logs.map((l) => ({ l, r: reasonsOf(l) })).filter((x) => x.r.length && !opsOnly(x.r)).sort((a, b) => weight(b.r) - weight(a.r)).forEach((x) => add(x.l, x.r, max - sample));
  // A deterministic random sample of the rest.
  const h = (l: TurnLog) => createHash('sha256').update(`${salt}:${l.turnId}`).digest('hex');
  const cap = Math.min(max, picks.length + sample);
  logs.filter((l) => !reasonsOf(l).length).sort((a, b) => h(a).localeCompare(h(b))).forEach((l) => add(l, ['random-sample'], cap));
  return picks;
}
