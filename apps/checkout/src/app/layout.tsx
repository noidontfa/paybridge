import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { font } from '../components/font';
import './globals.css';

// The frame of the checkout app's pages. Each page puts a `PageShell` in it,
// which gives it the Pricing Table's theme, main colour and language.

export const metadata: Metadata = {
  title: 'PayBridge Checkout',
  robots: { index: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  // The shell changes `lang` and the theme class here once it runs.
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
