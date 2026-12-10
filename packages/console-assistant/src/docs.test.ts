import { readFileSync } from 'node:fs';
import { buildDocsSnapshot, mdxToMarkdown, SNAPSHOT_PATH } from '../scripts/docs-source.js';
import { docsContents, docsFullText, readDocs, visibleDocs } from './docs.js';

describe('the docs snapshot', () => {
  it('is current with the Console docs (run `pnpm docs:snapshot` if not)', () => {
    const committed = JSON.parse(readFileSync(SNAPSHOT_PATH, 'utf8'));
    expect(committed).toEqual(JSON.parse(JSON.stringify(buildDocsSnapshot())));
  });

  it('has no MDX left in it', () => {
    const text = docsFullText('SUPER_ADMIN');
    expect(text).not.toMatch(/<(Screenshot|Snippet|Callout|Step|FlowDiagram)\b|^import |^export /m);
  });
});

describe('mdxToMarkdown', () => {
  it('keeps prose, callouts and step titles, and drops screenshots and code components', () => {
    const md = mdxToMarkdown(
      [
        "import { a } from '@/x';",
        'export const b = a();',
        '<Step title="Open it">',
        'Open **Exceptions**.',
        '<Screenshot src="/x.png" alt="x" />',
        '</Step>',
        '<Callout type="warning">',
        'Mind the Mode.',
        '</Callout>',
        '<Snippet code={b} label="Verify (Node)" />',
        'Send `/api/plans/{id}` with {b}.',
      ].join('\n'),
    );
    expect(md).toBe(
      [
        '### Step: Open it',
        'Open **Exceptions**.',
        '> **Warning.**',
        '> Mind the Mode.',
        '(Code sample in the Console: Verify (Node).)',
        'Send `/api/plans/{id}` with (shown in the Console).',
      ].join('\n'),
    );
  });
});

describe('docs by Role', () => {
  it('opens every page to every Role except Platform, which only a Super Admin reads', () => {
    expect(visibleDocs('OPERATOR').map((p) => p.page)).not.toContain('platform');
    expect(visibleDocs('ORGANIZATION_ADMIN').map((p) => p.page)).not.toContain('platform');
    expect(visibleDocs('SUPER_ADMIN').map((p) => p.page)).toContain('platform');
    expect(readDocs('OPERATOR', 'platform')).toBeUndefined();
    expect(docsContents('OPERATOR')).not.toContain('- platform:');
  });

  it('reads a page or one section of it', () => {
    const section = readDocs('OPERATOR', 'reference/exceptions', 'how-a-review-closes')!;
    expect(section).toContain('72 hours');
    expect(section).not.toContain('Why a Review opens');
    expect(readDocs('OPERATOR', 'reference/exceptions')).toContain('Why a Review opens');
    expect(readDocs('OPERATOR', 'reference/exceptions', 'nope')).toBeUndefined();
  });
});
