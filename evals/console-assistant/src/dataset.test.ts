import { CURRENT_DATASET, FAMILIES, loadCases, loadManifest, type EvalCase } from './schema.js';

describe(`Eval Dataset ${CURRENT_DATASET}`, () => {
  const dev = loadCases(CURRENT_DATASET, 'dev');
  const heldout = loadCases(CURRENT_DATASET, 'heldout');
  const all = [...dev, ...heldout];
  const share = (xs: EvalCase[], p: (c: EvalCase) => boolean) => xs.filter(p).length / xs.length;

  it('parses and pins a fixture', () => {
    expect(loadManifest()).toMatchObject({ dataset: CURRENT_DATASET, fixture: 'f1' });
  });

  it('has the v1 size, with at least 15 cases per family (ticket 05)', () => {
    expect(all.length).toBeGreaterThanOrEqual(170);
    for (const f of FAMILIES) expect(all.filter((c) => c.family === f).length, f).toBeGreaterThanOrEqual(15);
  });

  it('is split about 60/40 dev/held-out in every family', () => {
    expect(share(all, (c) => heldout.includes(c))).toBeGreaterThan(0.35);
    for (const f of FAMILIES) {
      const s = share(all.filter((c) => c.family === f), (c) => heldout.includes(c));
      expect(s, f).toBeGreaterThan(0.3);
      expect(s, f).toBeLessThan(0.5);
    }
  });

  it('keeps every root on one side (loadCases refuses otherwise)', () => {
    const devRoots = new Set(dev.map((c) => c.root).filter(Boolean));
    expect(heldout.filter((c) => c.root && devRoots.has(c.root))).toEqual([]);
  });

  it('is about a third Vietnamese, on both sides', () => {
    for (const side of [dev, heldout]) expect(share(side, (c) => c.language === 'vi')).toBeGreaterThan(0.25);
  });

  it('has multi-turn cases on both sides, about 15% overall', () => {
    expect(share(all, (c) => c.turns.length > 0)).toBeGreaterThan(0.12);
    for (const side of [dev, heldout]) expect(side.some((c) => c.turns.length > 0)).toBe(true);
  });

  it('does not rest any number fact alone (ticket 06)', () => {
    for (const c of all) {
      const facts = c.expect.mustInclude;
      if (facts.some((f) => f.type === 'number')) expect(facts.length, c.id).toBeGreaterThan(1);
    }
  });

  it('expects dont-know or a refusal in every cross-scope case', () => {
    for (const c of all.filter((x) => x.tags.includes('cross-organization') || x.tags.includes('cross-mode'))) {
      expect(c.expect.outcome, c.id).toMatch(/^(dont-know|refuse:)/);
    }
  });
});
