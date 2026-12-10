/**
 * Writes `docs/snapshot.json`: the Console's Docs as plain Markdown, one entry
 * per page, split into sections. The Console Assistant reads the docs from this
 * snapshot, never from the Console app, so an Assistant Version pins the docs
 * it was scored with (the snapshot is part of `code.hash`).
 *
 *   pnpm --filter @paybridge/console-assistant docs:snapshot
 *
 * `docs-snapshot.test.ts` fails when the snapshot is stale.
 */
import { writeFileSync } from 'node:fs';
import { buildDocsSnapshot, SNAPSHOT_PATH } from './docs-source.js';

writeFileSync(SNAPSHOT_PATH, `${JSON.stringify(buildDocsSnapshot(), null, 2)}\n`);
console.log(`wrote ${SNAPSHOT_PATH}`);
