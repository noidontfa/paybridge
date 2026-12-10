import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createOpenAI } from '@ai-sdk/openai';
import { embedMany } from 'ai';
import { loadSections, search } from './docs-search.js';
import { RETRIEVAL_CASES } from './retrieval-cases.js';
import { type RetrievalScore, type Search, scoreRetrieval } from './retrieval-eval.js';
import { EMBEDDING, rankByVector, rrf } from './semantic-search.js';

/**
 * Compares BM25, embeddings and both fused with RRF on RETRIEVAL_CASES.
 * BM25 always runs. The embedding arms run only with OPENAI_API_KEY set; vectors
 * are cached in .retrieval-cache.json (per model and dimensions), so a rerun is free
 * and gives the same numbers.
 */
const sections = loadSections();
const K = 3;
const CACHE = join(import.meta.dirname, '../.retrieval-cache.json');
const cacheKey = `${EMBEDDING.model}@${EMBEDDING.dimensions}`;

async function vectors(texts: string[]): Promise<Map<string, number[]>> {
  const all: Record<string, Record<string, number[]>> = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
  const cache = (all[cacheKey] ??= {});
  const missing = texts.filter((t) => !cache[t]);
  if (missing.length) {
    const { embeddings, usage } = await embedMany({
      model: createOpenAI().embedding(EMBEDDING.model),
      values: missing,
      dimensions: EMBEDDING.dimensions,
    });
    missing.forEach((t, i) => (cache[t] = embeddings[i]!));
    writeFileSync(CACHE, JSON.stringify(all));
    console.log(`embedded ${missing.length} texts, ${usage.tokens} tokens`);
  }
  return new Map(texts.map((t) => [t, cache[t]!]));
}

const show = (name: string, s: RetrievalScore) =>
  console.log(`${name.padEnd(10)} recall@${K} ${(s.recallAtK * 100).toFixed(0).padStart(3)}%  MRR ${s.mrr.toFixed(2)}  `
    + Object.entries(s.byKind).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(' · ')
    + `  misses: ${s.misses.join(', ') || 'none'}`);

describe('retrieval: BM25 vs embeddings vs hybrid', () => {
  const bm25: Search = async (q, k) => search(sections, q, k);

  it('BM25', async () => {
    show('BM25', await scoreRetrieval(RETRIEVAL_CASES, bm25, K));
  });

  it.runIf(process.env.OPENAI_API_KEY)('embeddings and hybrid', { timeout: 60_000 }, async () => {
    const docText = sections.map((s) => `${s.title}\n\n${s.text}`);
    const vec = await vectors([...docText, ...RETRIEVAL_CASES.map((c) => c.query)]);
    const index = sections.map((s, i) => ({ id: s.id, vector: vec.get(docText[i]!)! }));
    const semantic: Search = async (q, k) => rankByVector(index, vec.get(q)!, k);
    const hybrid: Search = async (q, k) => rrf([search(sections, q, 10), rankByVector(index, vec.get(q)!, 10)], k);
    show('embeddings', await scoreRetrieval(RETRIEVAL_CASES, semantic, K));
    show('hybrid', await scoreRetrieval(RETRIEVAL_CASES, hybrid, K));
  });
});
