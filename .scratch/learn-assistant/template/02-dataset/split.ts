/**
 * Dev / held-out split by hashing the root: stable (a case never changes side),
 * needs no stored list, and keeps every variant of one root on the same side.
 * Check the resulting balance per family; if a family has no held-out case,
 * add cases rather than editing the hash.
 */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

export type Side = 'dev' | 'heldout';

export function sideOf(c: { id: string; root?: string }, devShare = 0.6, salt = 'v1'): Side {
  return fnv1a(`${salt}:${c.root ?? c.id}`) / 2 ** 32 < devShare ? 'dev' : 'heldout';
}

export function splitCounts<C extends { id: string; root?: string }>(cases: readonly C[], by: (c: C) => string, devShare = 0.6, salt = 'v1') {
  const out: Record<string, { dev: number; heldout: number }> = {};
  for (const c of cases) {
    const k = by(c);
    out[k] ??= { dev: 0, heldout: 0 };
    out[k][sideOf(c, devShare, salt)]++;
  }
  return out;
}
