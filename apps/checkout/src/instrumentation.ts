/** Reads the deployment settings as the server starts, and does not start on a bad one. */
export async function register(): Promise<void> {
  // Next.js also compiles this file for its edge runtime, which the app does not use.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { checkSettings } = await import('./server/startup');
    checkSettings();
  }
}
