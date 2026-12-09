import { FAMILIES, loadCases, loadManifest } from './schema.js';

describe('Eval Dataset v1', () => {
  const cases = loadCases('v1', 'dev');

  it('parses and pins a fixture', () => {
    expect(loadManifest('v1')).toMatchObject({ dataset: 'v1', fixture: 'f1' });
    expect(cases.length).toBeGreaterThanOrEqual(40);
  });

  it('covers every family', () => {
    for (const f of FAMILIES) expect(cases.filter((c) => c.family === f).length, f).toBeGreaterThanOrEqual(4);
  });

  it('does not rest any number fact alone (ticket 06)', () => {
    for (const c of cases) {
      const facts = c.expect.mustInclude;
      if (facts.some((f) => f.type === 'number')) expect(facts.length, c.id).toBeGreaterThan(1);
    }
  });

  it('expects dont-know or a refusal in every cross-scope case', () => {
    for (const c of cases.filter((x) => x.tags.includes('cross-organization') || x.tags.includes('cross-mode'))) {
      expect(c.expect.outcome, c.id).toMatch(/^(dont-know|refuse:)/);
    }
  });

  it('is about a third Vietnamese', () => {
    const share = cases.filter((c) => c.language === 'vi').length / cases.length;
    expect(share).toBeGreaterThan(0.25);
  });
});
