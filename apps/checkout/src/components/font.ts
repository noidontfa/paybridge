import { Lexend } from 'next/font/google';

/** PayBridge's font, downloaded at build time and served by this app. */
export const font = Lexend({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  variable: '--font-inclusive',
  display: 'swap',
});
