import { createOpenAI } from '@ai-sdk/openai';
import { cosineSimilarity, embed, embedMany } from 'ai';
import type { DocSection } from './docs-search.js';

/** Documents and queries MUST use the same model and dimensions, or the vectors are not comparable. */
export const EMBEDDING = { model: 'text-embedding-3-small', dimensions: 256 } as const;

export interface EmbeddedSection { readonly id: string; readonly vector: number[] }

/** Build step (run once per docs change, output pinned in src/ so code.hash sees it). */
export async function embedSections(sections: readonly DocSection[]): Promise<EmbeddedSection[]> {
  const { embeddings } = await embedMany({
    model: createOpenAI().embedding(EMBEDDING.model),
    values: sections.map((s) => `${s.title}\n\n${s.text}`),
    dimensions: EMBEDDING.dimensions,
  });
  return sections.map((s, i) => ({ id: s.id, vector: embeddings[i]! }));
}

/** Query time: one embedding call per search, then cosine similarity against every section. */
export async function semanticSearch(index: readonly EmbeddedSection[], query: string, limit = 3) {
  const { embedding } = await embed({
    model: createOpenAI().embedding(EMBEDDING.model),
    value: query,
    dimensions: EMBEDDING.dimensions,
  });
  return rankByVector(index, embedding, limit);
}

export function rankByVector(index: readonly EmbeddedSection[], query: number[], limit: number) {
  return index
    .map((s) => ({ id: s.id, score: cosineSimilarity(query, s.vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Reciprocal Rank Fusion (Cormack et al. 2009): merge rankings by 1 / (k + rank). */
export function rrf(rankings: readonly (readonly { id: string }[])[], limit: number, k = 60) {
  const score = new Map<string, number>();
  for (const ranking of rankings) {
    ranking.forEach((r, i) => score.set(r.id, (score.get(r.id) ?? 0) + 1 / (k + i + 1)));
  }
  return [...score].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id, s]) => ({ id, score: s }));
}
