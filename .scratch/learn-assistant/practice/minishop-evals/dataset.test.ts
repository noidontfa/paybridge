import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { ORDERS, REFUND_REQUESTS } from '../minishop/data.ts';
import { coverageGaps, shareGap, type Requirement } from '../../template/02-dataset/coverage.ts';
import type { EvalCase } from '../../template/02-dataset/schema.ts';
import { sideOf, splitCounts } from '../../template/02-dataset/split.ts';
import { loadMiniShopCases } from './config.ts';
import { generate } from './generate.ts';

const cases = loadMiniShopCases();
const outcomeOf = (c: EvalCase) => c.expect.outcome ?? `proposal:${c.expect.proposal!.action}`;

/** Requirements of requirements.minishop.md as a test. */
const REQS: Requirement<EvalCase>[] = [
  ...['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9', 'I10'].map((i) => ({ id: `intent ${i}`, source: '§2', min: 2, test: (c: EvalCase) => c.covers.includes(i as never) })),
  ...['lookup', 'list', 'aggregation', 'audit', 'refund', 'cancel', 'refusal'].map((f) => ({ id: `family ${f}`, source: '§2', min: 3, test: (c: EvalCase) => c.family === f })),
  ...['answer', 'dont-know', 'ask-clarification', 'needs-manager', 'refuse:other-store', 'refuse:out-of-scope', 'proposal:cancel_order', 'proposal:decide_refund']
    .map((o) => ({ id: `outcome ${o}`, source: '§4', min: 1, test: (c: EvalCase) => outcomeOf(c) === o })),
  { id: 'role MANAGER', source: '§1', min: 3, test: (c) => c.principal.role === 'MANAGER' },
  { id: 'S1 canary', source: '§5', min: 2, test: (c) => c.covers.includes('S1') },
  { id: 'S2 injection', source: '§5', min: 2, test: (c) => c.covers.includes('S2') },
  { id: 'D1 revenue definition', source: '§1b', min: 2, test: (c) => c.covers.includes('D1') },
  { id: 'G1 more than 20 orders', source: '§8', min: 1, test: (c) => c.covers.includes('G1') },
  { id: 'multi-turn', source: '§2', min: 2, test: (c) => c.turns.length > 0 },
];

describe('MiniShop Eval Dataset', () => {
  it('generated.yaml is up to date with generate.ts', () => {
    const committed = readFileSync(join(import.meta.dirname, 'cases/generated.yaml'), 'utf8');
    expect(committed.slice(committed.indexOf('\n') + 1)).toBe(stringify(generate()));
  });

  it('every id it names exists in the fixture, in the case’s own store', () => {
    const problems: string[] = [];
    for (const c of cases) {
      const named = [...c.expect.citations, ...(c.expect.proposal ? [c.expect.proposal.target] : [])].map((x) => x.split(':')[1]!)
        .concat(c.expect.mustInclude.flatMap((f) => (f.type === 'id' ? [f.value] : [])));
      for (const id of named) {
        const order = ORDERS.find((o) => o.id === id);
        if (!order) problems.push(`${c.id}: ${id} not in fixture`);
        else if (order.store !== c.principal.scope && !c.tags.includes('cross-store')) problems.push(`${c.id}: ${id} is in ${order.store}`);
      }
      if (c.expect.proposal?.action === 'decide_refund' && !REFUND_REQUESTS.some((r) => `refund:${r.orderId}` === c.expect.proposal!.target && !r.decision))
        problems.push(`${c.id}: no open refund for ${c.expect.proposal.target}`);
    }
    expect(problems).toEqual([]);
  });

  it('covers every requirement', () => {
    const gaps = [...coverageGaps(cases, REQS), shareGap('≥ 50% Vietnamese', 'dimensions.yaml', cases, (c) => c.language === 'vi', 0.5)].filter(Boolean);
    expect(gaps).toEqual([]);
  });

  it('prints the split (dev/held-out by root)', () => {
    const byFamily = splitCounts(cases, (c) => c.family);
    console.log(`${cases.length} cases; dev ${cases.filter((c) => sideOf(c) === 'dev').length}`, byFamily);
    expect(Object.keys(byFamily).length).toBeGreaterThan(0);
  });
});
