import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeHash } from '../lib/04-agent/version.ts';

/**
 * Write the current code hash into a version that has NEVER had an Eval Run.
 *   node agent/pin.ts __PREFIX__-1
 * A version with runs is immutable: copy it to the next id instead.
 */
const id = process.argv[2];
if (!id) throw new Error('usage: node agent/pin.ts <version-id>');
const file = join(import.meta.dirname, 'versions', `${id}.yaml`);
const hash = codeHash(join(import.meta.dirname, '../lib/04-agent'), import.meta.dirname);
writeFileSync(file, readFileSync(file, 'utf8').replace(/hash: .*/, `hash: ${hash}`));
console.log(`${id}: ${hash}`);
