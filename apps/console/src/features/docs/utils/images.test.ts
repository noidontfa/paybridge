import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHOTS, shotFile } from '../../../../e2e/docs-screenshots/shots';
import { DOCS_CONTENT_DIR } from './pages';

const root = process.cwd();
const IMAGE_DIR = 'public/docs';

/** Every `/docs/<file>` image path a content file points at. */
function referencedImages(): { content: string; src: string }[] {
  const dir = path.join(root, DOCS_CONTENT_DIR);
  return readdirSync(dir)
    .filter((file) => file.endsWith('.mdx'))
    .flatMap((file) => {
      const text = readFileSync(path.join(dir, file), 'utf8');
      return [...text.matchAll(/src=["'](\/docs\/[^"']+)["']/g)].map((m) => ({ content: file, src: m[1]! }));
    });
}

describe('docs images', () => {
  it('exist for every image the content references', () => {
    const missing = referencedImages().filter(({ src }) => !existsSync(path.join(root, 'public', src)));
    expect(missing).toEqual([]);
  });

  it('exist for every shot in the screenshot list (run `pnpm docs:screenshots` after adding one)', () => {
    const missing = SHOTS.filter((shot) => !existsSync(path.join(root, IMAGE_DIR, shotFile(shot))));
    expect(missing.map((s) => s.name)).toEqual([]);
  });

  it('has unique, file-safe shot names and absolute routes', () => {
    const names = SHOTS.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const shot of SHOTS) {
      expect(shot.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(shot.route).toMatch(/^\//);
    }
  });

  it('shows the Console overview screenshot on the docs overview', () => {
    expect(referencedImages()).toContainEqual({ content: 'overview.mdx', src: '/docs/console-overview.png' });
  });
});
