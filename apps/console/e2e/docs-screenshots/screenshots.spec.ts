import path from 'node:path';
import { test } from '@playwright/test';
import { SHOTS, VIEWPORT, shotFile } from './shots';

const OUT_DIR = path.join(import.meta.dirname, '..', '..', 'public', 'docs');

// One test per shot, each in a fresh context: light mode, one viewport, one Mode.
for (const shot of SHOTS) {
  test(`screenshot ${shot.name}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: VIEWPORT,
      colorScheme: 'light',
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    await context.addCookies([{ name: 'pb_mode', value: shot.mode ?? 'live', url: baseURL! }]);
    // next-themes defaults to the system theme; pin it.
    await context.addInitScript(() => localStorage.setItem('theme', 'light'));
    const page = await context.newPage();
    try {
      await page.goto(shot.route);
      await page.waitForLoadState('networkidle');
      await shot.setup?.(page);
      // Keep the Next dev indicator ("Compiling...") out of the pictures.
      await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
      const target =shot.locator?.(page) ?? page;
      await target.screenshot({ path: path.join(OUT_DIR, shotFile(shot)), animations: 'disabled' });
    } finally {
      await context.close();
    }
  });
}
