/**
 * The request check for pages (Next 16 calls what used to be `middleware.ts` a
 * `proxy`). A page needs a session: with a live access cookie it passes; when
 * only the refresh cookie is left (the access token lasts 5 minutes) it goes
 * through `/api/auth/refresh` and back; with neither it goes to sign-in. A
 * signed-in page also gets the User's default Mode when no Mode is chosen yet.
 *
 * The `/api/...` routes check for themselves (the BFF answers 401
 * `SESSION_EXPIRED`). Mock mode has no sign-in and lets everything through.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { isMockModeEnabled } from '@/mocks/mode';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/server/session-cookies';
import { MODE_COOKIE, parseMode } from '@/features/mode/utils/mode';
import { getEnvironment } from '@/lib/environment';
import { defaultMode } from '@/server/default-mode';

const SIGN_IN_PATH = '/sign-in';
/** Pages for someone who may not be signed in. */
const PUBLIC_PATHS = ['/forgot-password', '/reset-password', '/accept-invitation'];

/** A year: the Mode is a preference, like the Organization switcher's choice. */
const MODE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/**
 * A signed-in page always carries a Mode cookie, so the root layout and every
 * BFF call that follows agree on the Mode. Without one (a first visit), the
 * User gets their default (`./server/default-mode.ts`), set on this request
 * and remembered in the browser.
 */
async function withMode(request: NextRequest): Promise<NextResponse> {
  if (parseMode(request.cookies.get(MODE_COOKIE)?.value)) return NextResponse.next();
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value ?? '';
  const mode = await defaultMode(getEnvironment().apiBaseUrl, accessToken);
  request.cookies.set(MODE_COOKIE, mode);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(MODE_COOKIE, mode, { path: '/', sameSite: 'lax', maxAge: MODE_MAX_AGE_SECONDS });
  return response;
}

export async function proxy(request: NextRequest) {
  if (isMockModeEnabled()) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/')) return NextResponse.next();

  const hasAccess = request.cookies.has(ACCESS_COOKIE);
  const hasRefresh = request.cookies.has(REFRESH_COOKIE);

  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  if (pathname === SIGN_IN_PATH) {
    return hasAccess ? NextResponse.redirect(new URL('/', request.url)) : NextResponse.next();
  }
  if (hasAccess) return withMode(request);
  if (hasRefresh) {
    const refresh = new URL('/api/auth/refresh', request.url);
    refresh.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(refresh);
  }
  return NextResponse.redirect(new URL(SIGN_IN_PATH, request.url));
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
