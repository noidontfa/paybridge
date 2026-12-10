import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

/**
 * An Assistant Version: everything that decides behaviour, in one file.
 * Changing any field, or the agent's code (`code.hash`), makes a new version.
 * Same idea as packages/console-assistant/src/version.ts, made generic.
 */
export const versionSchema = z.object({
  id: z.string().regex(/^[a-z]+-\d+$/),
  description: z.string(),
  /** Why this version exists: the failure mode or capability it targets (Bài 9, 13). */
  change: z.string(),
  model: z.object({
    provider: z.enum(['openai', 'mock']),
    id: z.string(),
    maxOutputTokens: z.number().int().positive(),
    /** Dollars per million tokens. */
    price: z.object({ input: z.number().nonnegative(), cachedInput: z.number().nonnegative(), output: z.number().nonnegative() }),
  }),
  tools: z.array(z.string()).min(1),
  limits: z.object({
    maxModelCalls: z.number().int().positive(),
    maxToolResultChars: z.number().int().positive(),
    /** Whole turn, including retries (Bài 6). */
    turnTimeoutMs: z.number().int().positive(),
    maxRetries: z.number().int().min(0).max(5),
  }),
  system: z.string().min(1),
  code: z.object({ hash: z.string() }),
});
export type AssistantVersion = z.infer<typeof versionSchema>;

export function loadVersion(dir: string, id: string): AssistantVersion {
  const v = versionSchema.parse(parse(readFileSync(join(dir, `${id}.yaml`), 'utf8')));
  if (v.id !== id) throw new Error(`${id}.yaml declares id ${v.id}`);
  return v;
}

/** Hash of every non-test .ts file in `dirs`: a version pins it, so code cannot change under an old id. */
export function codeHash(...dirs: string[]): string {
  const h = createHash('sha256');
  for (const dir of dirs) {
    for (const name of readdirSync(dir).sort()) {
      if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
      h.update(name).update('\0').update(readFileSync(join(dir, name)));
    }
  }
  return `sha256:${h.digest('hex').slice(0, 16)}`;
}
