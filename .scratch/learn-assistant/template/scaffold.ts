import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

/**
 * Start an assistant for a new base system from this template.
 *   node template/scaffold.ts --name helpdesk --prefix hd --out ../helpdesk-assistant
 *
 *   <out>/lib/            the shared code (02-dataset … 06-feedback), copied as is
 *   <out>/requirements.md the stage-1 template
 *   <out>/evals/ agent/ ops/  files this system owns, with TODOs (from scaffold/files/*.tpl)
 *   <out>/CLAUDE.md       read by Claude Code: the order, the rules, where the worked example is
 *
 * It never overwrites: an existing <out> is refused.
 */
const { values } = parseArgs({ options: { name: { type: 'string' }, prefix: { type: 'string' }, out: { type: 'string' } } });
const { name, prefix, out } = values;
if (!name || !prefix || !out) throw new Error('usage: node template/scaffold.ts --name <system> --prefix <version prefix, a-z> --out <new folder>');
if (!/^[a-z]+$/.test(prefix)) throw new Error('--prefix: lowercase letters only (version ids are <prefix>-1, <prefix>-2…)');
if (existsSync(out)) throw new Error(`${out} exists: choose a new folder`);

const here = import.meta.dirname;
// __KIT__: where the kit lives, so the new project's CLAUDE.md can point at the worked example.
const kit = resolve(here, '..');
const fill = (s: string) => s.replaceAll('__NAME__', name).replaceAll('__PREFIX__', prefix).replaceAll('__KIT__', kit);

// 1. Shared code: every stage folder, without node_modules.
for (const stage of ['02-dataset', '03-eval', '04-agent', '05-ops', '06-feedback']) {
  cpSync(join(here, stage), join(out, 'lib', stage), { recursive: true, filter: (src) => !src.includes('node_modules') });
}
// 2. Stage-1 and stage-2 documents the system fills in.
mkdirSync(join(out, 'evals'), { recursive: true });
cpSync(join(here, '01-requirements', 'requirements.md'), join(out, 'requirements.md'));
for (const f of ['dimensions.yaml', 'manifest.yaml', 'CHANGELOG.md']) cpSync(join(here, '02-dataset', f), join(out, 'evals', f));
// 3. System-owned files with TODOs.
const files = join(here, 'scaffold', 'files');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
for (const src of walk(files)) {
  const dest = join(out, fill(relative(files, src)).replace(/\.tpl$/, ''));
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, fill(readFileSync(src, 'utf8')));
}
writeFileSync(join(out, 'package.json'), JSON.stringify({ name: `${name}-assistant`, private: true, type: 'module' }, null, 2) + '\n');
console.log(`${out}: done. Next: read ${join(out, 'README.md')}, step 1.`);
