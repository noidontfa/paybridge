/**
 * Requirement coverage as data: each requirement says where it comes from,
 * how many cases it needs, and how to recognise one. A test asserts no gaps.
 */
export interface Requirement<C> {
  id: string;
  /** Line of requirements.md (or ticket) it comes from. */
  source: string;
  min: number;
  test: (c: C) => boolean;
}

export interface Gap { id: string; source: string; have: number; min: number }

export function coverageGaps<C>(cases: readonly C[], reqs: readonly Requirement<C>[]): Gap[] {
  return reqs
    .map((r) => ({ id: r.id, source: r.source, have: cases.filter(r.test).length, min: r.min }))
    .filter((g) => g.have < g.min);
}

/** Requirement on a share instead of a count, e.g. "≥ 30% Vietnamese". */
export function shareGap<C>(id: string, source: string, cases: readonly C[], test: (c: C) => boolean, minShare: number): Gap | null {
  const have = cases.filter(test).length;
  const min = Math.ceil(minShare * cases.length);
  return have < min ? { id, source, have, min } : null;
}
