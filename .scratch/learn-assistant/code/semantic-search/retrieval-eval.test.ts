import { loadSections, search } from './docs-search.js';
import { type RetrievalCase, scoreRetrieval } from './retrieval-eval.js';
import { rankByVector, rrf } from './semantic-search.js';

const sections = loadSections();
const bm25 = async (q: string, k: number) => search(sections, q, k);

const CASES: RetrievalCase[] = [
  { id: 'r-01', kind: 'exact-term', query: 'paybridge-signature header', relevant: ['api-integration#verify-a-webhook'] },
  { id: 'r-02', kind: 'paraphrase', query: 'how can my server tell a webhook really came from PayBridge', relevant: ['api-integration#verify-a-webhook', 'quickstart#5-see-the-result'] },
  { id: 'r-03', kind: 'vietnamese', query: 'xác thực chữ ký webhook', relevant: ['api-integration#verify-a-webhook'] },
  { id: 'r-04', kind: 'enum', query: 'AMOUNT_MISMATCH', relevant: ['reference-exceptions#why-a-review-opens'] },
];

describe('retrieval eval', () => {
  it('scores BM25 by kind', async () => {
    const s = await scoreRetrieval(CASES, bm25, 3);
    console.log(s);
    expect(s.byKind['exact-term']).toBe(1);
    expect(s.byKind['vietnamese']).toBe(0);
  });

  it('fuses two rankings with RRF', () => {
    const a = [{ id: 'x' }, { id: 'y' }];
    const b = [{ id: 'y' }, { id: 'z' }];
    expect(rrf([a, b], 3).map((r) => r.id)).toEqual(['y', 'x', 'z']);
    expect(rankByVector([{ id: 'p', vector: [1, 0] }, { id: 'q', vector: [0, 1] }], [0.9, 0.1], 1)[0]!.id).toBe('p');
  });
});
