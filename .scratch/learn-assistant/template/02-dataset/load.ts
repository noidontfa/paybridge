import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

/** Every case in every *.yaml of `dir`, validated; ids unique across files. */
export function loadCases<S extends z.ZodType>(dir: string, schema: S): z.infer<S>[] {
  const out: z.infer<S>[] = [];
  const seen = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort()) {
    const list = z.array(z.unknown()).parse(parse(readFileSync(join(dir, file), 'utf8')) ?? []);
    list.forEach((item, i) => {
      const r = schema.safeParse(item);
      if (!r.success) throw new Error(`${file} #${i + 1}: ${z.prettifyError(r.error)}`);
      const id = (r.data as { id: string }).id;
      if (seen.has(id)) throw new Error(`${file}: duplicate id ${id}`);
      seen.add(id);
      out.push(r.data);
    });
  }
  return out;
}
