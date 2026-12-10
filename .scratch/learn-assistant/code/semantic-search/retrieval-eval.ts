/**
 * Retrieval eval: no chat model, only the search. Each case says which sections
 * hold the answer; the score says whether the search puts one of them near the top.
 */
export interface RetrievalCase {
  readonly id: string;
  readonly query: string;
  /** What this case tests, so a failure can be read by kind. */
  readonly kind: 'exact-term' | 'paraphrase' | 'vietnamese' | 'enum';
  /** Any of these sections answers the query. */
  readonly relevant: readonly string[];
}

export type Search = (query: string, k: number) => Promise<readonly { id: string }[]>;

export interface RetrievalScore { recallAtK: number; mrr: number; misses: string[]; byKind: Record<string, number> }

export async function scoreRetrieval(cases: readonly RetrievalCase[], search: Search, k = 3): Promise<RetrievalScore> {
  let hits = 0;
  let rr = 0;
  const misses: string[] = [];
  const kind: Record<string, { hit: number; n: number }> = {};
  for (const c of cases) {
    const ranked = await search(c.query, 10);
    const rank = ranked.findIndex((r) => c.relevant.includes(r.id)); // -1 when absent
    const hit = rank >= 0 && rank < k;
    if (hit) hits++; else misses.push(c.id);
    if (rank >= 0) rr += 1 / (rank + 1);
    const g = (kind[c.kind] ??= { hit: 0, n: 0 });
    g.n++;
    if (hit) g.hit++;
  }
  return {
    recallAtK: hits / cases.length,
    mrr: rr / cases.length,
    misses,
    byKind: Object.fromEntries(Object.entries(kind).map(([key, g]) => [key, g.hit / g.n])),
  };
}
