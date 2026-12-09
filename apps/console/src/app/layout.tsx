import type { Metadata, Viewport } from 'next';
import { Lexend } from 'next/font/google';
import { ThemeProvider } from 'next-themes';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { MockBanner } from '@/components/layout/mock-banner';
import { Providers } from '@/components/layout/providers';
import { OperatorProvider } from '@/features/auth/components/operator-provider';
import { getSessionOperator } from '@/server/session-user';
import { cookies } from 'next/headers';
import { ModeProvider } from '@/features/mode/components/mode-provider';
import { TestDataBanner } from '@/features/mode/components/test-data-banner';
import { API_DEFAULT_MODE, MODE_COOKIE, parseMode } from '@/features/mode/utils/mode';
import { Toaster } from '@/components/ui/sonner';
import { DensityEffect } from '@/components/layout/settings-panel';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { getEnvironment } from '@/lib/environment';
import { RealtimeUpdates } from '@/features/realtime/components/realtime-updates';
import { viewedOrganization } from '@/features/realtime/utils/viewed-organization';
import { ORGANIZATION_COOKIE } from '@/server/session-cookies';
import { PRODUCT_NAME } from '@/components/layout/navigation';
import './globals.css';

// Lexend is drawn for reading ease and covers Vietnamese, which names and Pricing Plans use.
const font = Lexend({ subsets: ['latin', 'latin-ext', 'vietnamese'], variable: '--font-lexend', display: 'swap' });

export const metadata: Metadata = {
  title: { default: PRODUCT_NAME, template: `%s | ${PRODUCT_NAME}` },
  description: 'Operator console for PayBridge.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// The mock-mode banner reads the server environment at request time, never the build.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const operator = await getSessionOperator();
  const cookieStore = await cookies();
  // The page proxy has set it for a signed-in User; the BFF forwards the same cookie.
  const mode = parseMode(cookieStore.get(MODE_COOKIE)?.value) ?? API_DEFAULT_MODE;
  const { mockMode, realtimeUrl } = getEnvironment();
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider>
            {/* Providers wraps the sidebar too: its Exceptions badge is a query. */}
            <Providers>
              {operator ? (
                <OperatorProvider operator={operator}>
                  <ModeProvider mode={mode}>
                    <RealtimeUpdates
                      url={realtimeUrl}
                      mode={mode}
                      organization={viewedOrganization(operator.role, cookieStore.get(ORGANIZATION_COOKIE)?.value)}
                      mock={mockMode}
                    />
                    <SidebarProvider>
                      <DensityEffect />
                      <AppSidebar />
                      <SidebarInset className="min-w-0 overflow-x-clip">
                        {mockMode && <MockBanner />}
                        <TestDataBanner />
                        {children}
                        {modal}
                      </SidebarInset>
                    </SidebarProvider>
                  </ModeProvider>
                </OperatorProvider>
              ) : (
                // Nobody is signed in: only the sign-in page, without the shell.
                children
              )}
              <Toaster />
            </Providers>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
