import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS_CONTENT_DIR } from './pages';

const glossary = readFileSync(path.join(process.cwd(), '../../GLOSSARY.md'), 'utf8');
const concepts = readFileSync(path.join(process.cwd(), DOCS_CONTENT_DIR, 'concepts.mdx'), 'utf8');

/** GLOSSARY.md entries: `**Term**:` then the definition on the next line. */
function glossaryDefinitions(): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of glossary.matchAll(/^\*\*(.+?)\*\*:\n(.+)$/gm)) map.set(match[1], match[2].trim());
  return map;
}

/** concepts.mdx entries: `**Term.** definition` on one line. */
function conceptDefinitions(): [string, string][] {
  return [...concepts.matchAll(/^\*\*(.+?)\.\*\* (.+)$/gm)].map((m) => [m[1], m[2].trim()]);
}

describe('the concepts page', () => {
  const definitions = glossaryDefinitions();

  it.each(conceptDefinitions())('defines %s as GLOSSARY.md does', (term, text) => {
    const expected = definitions.get(term);
    expect(expected, `${term} is not in GLOSSARY.md`).toBeDefined();
    // The page may add a sentence (such as where the Console shows it), never change the definition.
    expect(text.startsWith(expected!)).toBe(true);
  });

  it.each(['Mode', 'Gateway Connection', 'Review', 'Webhook', 'Callback', 'Webhook Endpoint', 'Publishable Key', 'API Key', 'Payment'])(
    'covers %s',
    (term) => {
      expect(conceptDefinitions().map(([t]) => t)).toContain(term);
    },
  );

  it('shows Review as Exceptions', () => {
    expect(concepts).toContain('The Console lists Reviews under Exceptions.');
  });
});
