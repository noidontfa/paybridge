import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** The Console's docs pages (apps/console). */
export const DOCS_DIR = join(import.meta.dirname, '../../../apps/console/src/features/docs/content');

export interface DocSection { readonly id: string; readonly title: string; readonly text: string }

/** Split every .mdx file into sections at `## ` headings; id is `<file>#<slug>`. */
export function loadSections(dir: string = DOCS_DIR): DocSection[] {
  const out: DocSection[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.mdx')).sort()) {
    const page = file.replace(/\.mdx$/, '');
    const body = readFileSync(join(dir, file), 'utf8')
      .replace(/^(import|export) [\s\S]*?;\s*$/gm, '') // MDX imports/exports are code, not prose
      .replace(/<[A-Z][^>]*\/>/g, '');                   // self-closing JSX components
    const parts = body.split(/^## /m);
    parts.forEach((part, i) => {
      const [first, ...rest] = part.split('\n');
      const title = i === 0 ? page : first!.trim();
      const text = (i === 0 ? part : rest.join('\n')).trim();
      if (!text) return;
      const slug = i === 0 ? 'intro' : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      out.push({ id: `${page}#${slug}`, title, text });
    });
  }
  return out;
}

const tokens = (s: string) => s.toLowerCase().match(/[a-z0-9]+(?:[-_][a-z0-9]+)*/g) ?? [];

/** BM25 over sections (k1 = 1.2, b = 0.75): rewards rare words that appear often in a short section. */
export function search(sections: readonly DocSection[], query: string, limit = 3) {
  const docs = sections.map((s) => tokens(`${s.title} ${s.title} ${s.text}`));
  const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const q = [...new Set(tokens(query))];
  return sections
    .map((s, i) => {
      const d = docs[i]!;
      let score = 0;
      for (const t of q) {
        const tf = d.filter((x) => x === t).length;
        if (!tf) continue;
        const idf = Math.log(1 + (docs.length - df.get(t)! + 0.5) / (df.get(t)! + 0.5));
        score += idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * d.length / avg));
      }
      return { id: s.id, title: s.title, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
