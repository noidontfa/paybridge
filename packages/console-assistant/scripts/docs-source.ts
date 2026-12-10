/**
 * Turns the Console's Docs (MDX under `apps/console`) into the plain-Markdown
 * snapshot the Console Assistant reads. Build-time only: the package's runtime
 * code never reaches into the Console app.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOCS_CONTENT_DIR, DOCS_PAGES } from '../../../apps/console/src/features/docs/utils/pages.js';
import type { DocsSnapshot } from '../src/docs.js';

const CONSOLE_ROOT = join(import.meta.dirname, '../../../apps/console');
export const SNAPSHOT_PATH = join(import.meta.dirname, '../docs/snapshot.json');

/** `Verify a Webhook` → `verify-a-webhook`. */
export function sectionId(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[`*]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const attr = (tag: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1];

/** MDX → Markdown a model reads: no imports, no screenshots, components as plain text. */
export function mdxToMarkdown(mdx: string): string {
  const out: string[] = [];
  let inImport = false;
  let inCallout = false;
  let skipUntil: RegExp | undefined;
  for (const raw of mdx.split('\n')) {
    const line = raw.trimEnd();
    if (skipUntil) {
      if (skipUntil.test(line)) skipUntil = undefined;
      continue;
    }
    // A JSX conditional (`{cond ? ( ... ) : ( ... )}`): what it shows depends on the Console's configuration.
    if (/^\{.*\?\s*\($/.test(line.trim())) {
      out.push('(Shown in the Console, depending on its configuration.)');
      skipUntil = /^\s*\)\}\s*$/;
      continue;
    }
    if (inImport) {
      if (/from ['"].*['"];?$/.test(line)) inImport = false;
      continue;
    }
    if (/^import\s/.test(line)) {
      if (!/from ['"].*['"];?$/.test(line)) inImport = true;
      continue;
    }
    if (/^export\s/.test(line)) continue;
    if (/^<Screenshot\b|^<FlowDiagram\b/.test(line.trim())) continue;
    const snippet = /^<Snippet\b/.test(line.trim());
    if (snippet) {
      const label = attr(line, 'label');
      out.push(label ? `(Code sample in the Console: ${label}.)` : '(Code sample in the Console.)');
      if (!/\/>\s*$/.test(line)) skipUntil = /\/>\s*$/;
      continue;
    }
    const step = /^<Step\b[^>]*>/.exec(line.trim());
    if (step) {
      const title = attr(step[0], 'title');
      if (title) out.push(`### Step: ${title}`);
      continue;
    }
    if (/^<\/Step>/.test(line.trim())) continue;
    const callout = /^<Callout\b([^>]*)>/.exec(line.trim());
    if (callout) {
      const type = attr(callout[1]!, 'type');
      inCallout = true;
      out.push(type === 'warning' ? '> **Warning.**' : type === 'admin' ? '> **For Organization Admins.**' : '> **Note.**');
      continue;
    }
    if (/^<\/Callout>/.test(line.trim())) {
      inCallout = false;
      continue;
    }
    out.push(inCallout && line ? `> ${line}` : line);
  }
  return out
    .join('\n')
    .replace(/<code>\{[^}]*\}<\/code>/g, '(shown in the Console)')
    .replace(/<code>(.*?)<\/code>/g, '`$1`')
    // A JSX expression in prose is a value the Console fills in; inside `code` it is literal (`/{id}`).
    .split(/(`[^`\n]*`)/)
    .map((part) => (part.startsWith('`') ? part : part.replace(/\{[a-zA-Z_.()]+\}/g, '(shown in the Console)')))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Splits a page at its `## ` headings; text before the first one is the `intro` section. */
export function splitSections(markdown: string): { id: string; heading: string; text: string }[] {
  const sections: { id: string; heading: string; text: string }[] = [];
  let current = { id: 'intro', heading: '', lines: [] as string[] };
  const push = () => {
    const text = current.lines.join('\n').trim();
    if (text) sections.push({ id: current.id, heading: current.heading, text });
  };
  for (const line of markdown.split('\n')) {
    const h = /^## (.+)$/.exec(line);
    if (h) {
      push();
      current = { id: sectionId(h[1]!), heading: h[1]!, lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  push();
  return sections;
}

export function buildDocsSnapshot(): DocsSnapshot {
  return {
    source: `apps/console/${DOCS_CONTENT_DIR}`,
    pages: DOCS_PAGES.map((page) => ({
      page: page.slug || 'overview',
      title: page.title,
      description: page.description,
      ...(page.permission ? { permission: page.permission } : {}),
      sections: splitSections(
        mdxToMarkdown(readFileSync(join(CONSOLE_ROOT, DOCS_CONTENT_DIR, `${page.content}.mdx`), 'utf8')),
      ),
    })),
  };
}
