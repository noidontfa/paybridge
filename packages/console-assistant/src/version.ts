import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

/** Dollars per million tokens. */
const priceSchema = z.object({
  input: z.number().nonnegative(),
  cachedInput: z.number().nonnegative(),
  output: z.number().nonnegative(),
});

/**
 * An Assistant Version (GLOSSARY): everything that decides how the Console
 * Assistant behaves, pinned in one file. Changing any field, or the code of
 * this package (`code.hash`), makes a new Assistant Version.
 */
export const assistantVersionSchema = z.object({
  id: z.string().regex(/^av-\d+$/),
  description: z.string(),
  model: z.object({
    provider: z.enum(['openai']),
    id: z.string(),
    maxOutputTokens: z.number().int().positive(),
    reasoningEffort: z.enum(['none', 'low', 'medium', 'high', 'xhigh', 'max']),
    price: priceSchema,
  }),
  tools: z.array(z.string()).min(1),
  context: z.object({
    /** Most model calls in one turn before the loop gives up. */
    maxModelCalls: z.number().int().positive(),
    /** Tool results longer than this are cut, with a note saying so. */
    maxToolResultChars: z.number().int().positive(),
    /** `limit` a list tool uses when the model gives none. */
    defaultListLimit: z.number().int().min(1).max(100),
    /**
     * Docs in the prompt: none, a table of contents the model reads pages from
     * with `read_docs`, or every page the Role may read (ticket 12).
     */
    docs: z.enum(['none', 'contents', 'full']).default('none'),
  }),
  system: z.string().min(1),
  code: z.object({ hash: z.string() }),
}).refine((v) => (v.context.docs === 'contents') === v.tools.includes('read_docs'), {
  message: 'context.docs "contents" and the read_docs tool go together',
});

export type AssistantVersion = z.infer<typeof assistantVersionSchema>;
export type ModelPrice = z.infer<typeof priceSchema>;

const PACKAGE_ROOT = join(import.meta.dirname, '..');
export const VERSIONS_DIR = join(PACKAGE_ROOT, 'assistant-versions');

export function loadAssistantVersion(id: string): AssistantVersion {
  const raw: unknown = parse(
    readFileSync(join(VERSIONS_DIR, `${id}.yaml`), 'utf8'),
  );
  const version = assistantVersionSchema.parse(raw);
  if (version.id !== id) {
    throw new Error(`${id}.yaml declares id ${version.id}`);
  }
  return version;
}

/**
 * Hash of the loop and tool code (every non-test file in `src/`) and of the
 * docs snapshot the assistant reads. An Assistant Version pins it, so a code
 * or docs change cannot hide under an old id.
 */
export function currentCodeHash(): string {
  const dir = join(PACKAGE_ROOT, 'src');
  const hash = createHash('sha256');
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
    hash.update(name).update('\0').update(readFileSync(join(dir, name)));
  }
  hash.update('docs/snapshot.json').update('\0').update(readFileSync(join(PACKAGE_ROOT, 'docs/snapshot.json')));
  return `sha256:${hash.digest('hex').slice(0, 16)}`;
}

/** Content hash of the version file plus the code it pins. */
export function versionFingerprint(version: AssistantVersion): string {
  return `sha256:${createHash('sha256').update(JSON.stringify(version)).digest('hex').slice(0, 16)}`;
}
