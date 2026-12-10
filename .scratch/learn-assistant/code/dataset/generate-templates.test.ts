import { describe, expect, it } from 'vitest';
import { generate } from './generate-templates.js';
import { loadCases } from './schema.js';

describe('template cases', () => {
  const generated = generate();

  it('is deterministic', () => {
    expect(generate()).toEqual(generated);
  });

  it('never reuses a hand-written id', () => {
    const hand = new Set(loadCases().map((c) => c.id));
    expect(generated.filter((c) => hand.has(c.id)).map((c) => c.id)).toEqual([]);
  });

  it('pairs every slot in EN and VI under one root', () => {
    const byRoot = Map.groupBy(generated, (c) => c.root!);
    for (const cases of byRoot.values()) {
      const en = cases.filter((c) => c.language === 'en').length;
      expect(cases.length).toBe(en * 2);
    }
  });

  it('keeps one template a minority of its family', () => {
    const hand = loadCases();
    for (const [root, cases] of Map.groupBy(generated, (c) => c.root!)) {
      const family = cases[0]!.family;
      const total = hand.filter((c) => c.family === family).length + generated.filter((c) => c.family === family).length;
      expect.soft(cases.length / total, `${root} in ${family}`).toBeLessThanOrEqual(0.5);
    }
  });
});
