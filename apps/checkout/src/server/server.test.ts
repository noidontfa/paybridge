import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

// The checkout app's HTTP surface: the versioned SDK and the checkout page
// with its frame-ancestors policy, as served by the built app (`pnpm build`,
// then `pnpm start`) against a stand-in for the API.

const SHOP = 'https://shop.example.com';
const OTHER_SHOP = 'https://www.example.com';
const KEY = 'pb_pk_test_key';

let api: Server;
let apiUrl: string;
let apiRequests: IncomingMessage[] = [];
/** What the stand-in API answers to `GET /api/checkout/frame`. */
let frameAnswer: { status: number; body: unknown } = {
  status: 200,
  body: { allowedOrigins: [SHOP, OTHER_SHOP] },
};

/** What the stand-in API answers to the Test Gateway's routes. */
let testGatewayAnswer: (
  method: string,
  path: string,
  body: string,
) => { status: number; body: unknown };
let testGatewayRequests: { method: string; path: string; body: string }[] = [];

let checkout: ChildProcess;
let base: string;
const PUBLIC_URL = 'https://checkout.paybridge.example';
const PUBLIC_API_URL = 'https://api.paybridge.example';

const APP_DIR = fileURLToPath(new URL('../..', import.meta.url));
const { version: VERSION } = JSON.parse(readFileSync(`${APP_DIR}package.json`, 'utf8')) as {
  version: string;
};
const built = (name: string) => readFileSync(`${APP_DIR}dist/public/${name}`, 'utf8');

const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );

async function freePort(): Promise<number> {
  const probe = createServer();
  const url = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  return Number(new URL(url).port);
}

/** Runs `pnpm start`, as a deployment does. */
function pnpmStart(port: number, env: Record<string, string>): ChildProcess {
  return spawn('pnpm', ['start'], {
    cwd: APP_DIR,
    // As in production, not with the test runner's `NODE_ENV=test`.
    env: {
      ...process.env,
      PAYBRIDGE_REALTIME_URL: '',
      ...env,
      NODE_ENV: 'production',
      PORT: String(port),
      HOST: '127.0.0.1',
    },
    stdio: 'pipe',
  });
}

/** pnpm passes the signal on to the app, which stays in the test run's process group. */
function stop(app: ChildProcess | undefined): void {
  app?.kill('SIGTERM');
}

/** Starts the built app and waits for its health check. */
async function startBuiltApp(
  env: Record<string, string>,
  started: (app: ChildProcess) => void,
): Promise<string> {
  const port = await freePort();
  const app = pnpmStart(port, env);
  started(app);
  let output = '';
  for (const stream of [app.stdout, app.stderr]) {
    stream?.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
  }
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && app.exitCode === null) {
    const res = await fetch(`${url}/healthz`).catch(() => null);
    if (res?.ok) return url;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`The built app did not start (run \`pnpm build\` first).\n${output}`);
}

const policyOf = (res: Response) => res.headers.get('content-security-policy') ?? '';
const nonceOf = (res: Response) => /'nonce-([A-Za-z0-9+/=_-]+)'/.exec(policyOf(res))?.[1];

/** Every script a page writes carries the nonce of its response, inline ones included. */
async function expectNonceOnEveryScript(res: Response): Promise<void> {
  const tags = (await res.text()).match(/<script\b[^>]*>/g) ?? [];
  expect(tags.some((tag) => !tag.includes(' src='))).toBe(true);
  for (const tag of tags) expect(tag).toContain(`nonce="${nonceOf(res)}"`);
}

/** A page's scripts, stylesheets and fonts are all this app's own. */
async function expectOwnAssets(res: Response): Promise<void> {
  const html = await res.text();
  const scripts = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]!);
  const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]!);

  expect(scripts.length).toBeGreaterThan(0);
  expect(styles.length).toBeGreaterThan(0);
  for (const path of [...scripts, ...styles]) {
    expect(path).toMatch(/^\/[^/]/);
    expect((await fetch(`${base}${path}`)).status).toBe(200);
  }
  const sheets = await Promise.all(
    styles.map(async (path) => ({ path, css: await (await fetch(`${base}${path}`)).text() })),
  );
  const fonts = sheets.flatMap(({ path, css }) =>
    [...css.matchAll(/url\(["']?([^"')]+\.woff2[^"')]*)/g)].map((m) => new URL(m[1]!, `${base}${path}`)),
  );
  expect(fonts.length).toBeGreaterThan(0);
  for (const font of fonts) {
    expect(font.origin).toBe(base);
    expect((await fetch(font)).status).toBe(200);
  }
}

beforeAll(async () => {
  api = createServer((req, res) => {
    if (req.url?.startsWith('/api/test-gateway/')) {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        testGatewayRequests.push({ method: req.method ?? '', path: req.url ?? '', body });
        const answer = testGatewayAnswer(req.method ?? '', req.url ?? '', body);
        res.writeHead(answer.status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(answer.body));
      });
      return;
    }
    apiRequests.push(req);
    res.writeHead(frameAnswer.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(frameAnswer.body));
  });
  apiUrl = await listen(api);
  base = await startBuiltApp(
    {
      CHECKOUT_PUBLIC_URL: PUBLIC_URL,
      PAYBRIDGE_API_URL: PUBLIC_API_URL,
      PAYBRIDGE_INTERNAL_API_URL: apiUrl,
    },
    (app) => (checkout = app),
  );
}, 60_000);
afterAll(() => {
  api.close();
  stop(checkout);
});
beforeEach(() => {
  apiRequests = [];
  testGatewayRequests = [];
  testGatewayAnswer = () => ({ status: 200, body: openAttempt });
  frameAnswer = { status: 200, body: { allowedOrigins: [SHOP, OTHER_SHOP] } };
});

describe('the SDK script', () => {
  it('is served under its major version, with its configuration, briefly cached', async () => {
    const res = await fetch(`${base}/v1/paybridge.js`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const config = { checkoutUrl: PUBLIC_URL, apiUrl: PUBLIC_API_URL, version: VERSION };
    expect(await res.text()).toBe(
      `(function (__PAYBRIDGE_CONFIG__) {\n${built('paybridge.js')}\n})(${JSON.stringify(config)});\n`,
    );
  });

  it('is served under its exact version for pinning, cached for good', async () => {
    const res = await fetch(`${base}/v${VERSION}/paybridge.js`);

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('serves release 1.1.0 at its major-version and exact-version addresses alike', async () => {
    const major = await fetch(`${base}/v1/paybridge.js`);
    const exact = await fetch(`${base}/v1.1.0/paybridge.js`);

    expect(exact.status).toBe(200);
    expect(exact.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    const body = await exact.text();
    expect(body).toContain('"version":"1.1.0"');
    expect(body).toBe(await major.text());
  });

  it('still serves 1.0.0 to pages that pin it: the script as released, wrapped as before', async () => {
    const res = await fetch(`${base}/v1.0.0/paybridge.js`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const released = readFileSync(`${APP_DIR}frozen/paybridge-1.0.0.js`, 'utf8');
    // The release's own fingerprint: the file must never change again.
    expect(createHash('sha256').update(released).digest('hex')).toBe(
      '0ebb947a14794ba669f7ddc0c1fca479a4ff1988173f55ced4bb886afa2d564a',
    );
    const config = { checkoutUrl: PUBLIC_URL, apiUrl: PUBLIC_API_URL, version: '1.0.0' };
    expect(await res.text()).toBe(
      `(function (__PAYBRIDGE_CONFIG__) {\n${released}\n})(${JSON.stringify(config)});\n`,
    );
  });

  it.each(['/v2/paybridge.js', '/v1.0.999/paybridge.js', '/paybridge.js', '/v1/paybridge.js/'])(
    'is not served under %s',
    async (path) => {
      expect((await fetch(`${base}${path}`)).status).toBe(404);
    },
  );
});

describe('the checkout page', () => {
  const page = (query: string) => fetch(`${base}/checkout?${query}`);
  const frameAncestors = (res: Response) =>
    /frame-ancestors ([^;]+)/.exec(res.headers.get('content-security-policy') ?? '')?.[1];

  it("may be framed only by the key's allowed origins", async () => {
    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(frameAncestors(res)).toBe(`${SHOP} ${OTHER_SHOP}`);
  });

  it('asks the API as the checkout app, for the host page it was opened for', async () => {
    await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);

    expect(apiRequests).toHaveLength(1);
    const [request] = apiRequests;
    expect(request!.url).toBe('/api/checkout/frame');
    expect(request!.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(request!.headers.origin).toBe(PUBLIC_URL);
    expect(request!.headers['x-paybridge-host-origin']).toBe(SHOP);
  });

  it('may not be framed at all when the API refuses the key or the host page', async () => {
    frameAnswer = {
      status: 422,
      body: { code: 'CHECKOUT_UNAVAILABLE', details: { reason: 'ORIGIN_NOT_ALLOWED' } },
    };

    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent('https://evil.example')}`);

    expect(frameAncestors(res)).toBe("'none'");
  });

  it('may not be framed at all without a key', async () => {
    const res = await page(`hostOrigin=${encodeURIComponent(SHOP)}`);

    expect(frameAncestors(res)).toBe("'none'");
    expect(apiRequests).toHaveLength(0);
  });

  const openedBySdk = () => page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);

  it('gives the page the API it may call', async () => {
    const res = await openedBySdk();

    expect(policyOf(res)).toContain('connect-src https://api.paybridge.example');
    const html = await res.text();
    expect(html).toContain(PUBLIC_API_URL);
    expect(html).toContain(PUBLIC_URL);
    expect(html).not.toContain(apiUrl);
  });

  it('is rendered with its key and host origin alone', async () => {
    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}&injected=zz-not-echoed`);

    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('zz-not-echoed');
  });

  it('allows a new nonce each time', async () => {
    const first = nonceOf(await openedBySdk());
    const second = nonceOf(await openedBySdk());

    expect(first).toMatch(/^.{20,}$/);
    expect(second).toMatch(/^.{20,}$/);
    expect(second).not.toBe(first);
  });

  it("puts the response's nonce on every script, inline ones included", async () => {
    await expectNonceOnEveryScript(await openedBySdk());
  });

  it('takes its scripts, stylesheet and font from this app', async () => {
    await expectOwnAssets(await openedBySdk());
  });

  it('answers HEAD with the same headers and no body', async () => {
    const res = await fetch(`${base}/checkout?key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`, {
      method: 'HEAD',
    });

    expect(res.status).toBe(200);
    expect(frameAncestors(res)).toBe(`${SHOP} ${OTHER_SHOP}`);
    expect(nonceOf(res)).toBeDefined();
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('');
  });

  it('sends its whole policy and the other security headers', async () => {
    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);

    expect(res.headers.get('content-security-policy')).toBe(
      `default-src 'self'; script-src 'self' https://js.stripe.com 'nonce-${nonceOf(res)}'; ` +
        "style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: https://*.stripe.com; " +
        'frame-src https://js.stripe.com https://hooks.stripe.com; ' +
        'connect-src https://api.paybridge.example https://api.stripe.com; ' +
        `frame-ancestors ${SHOP} ${OTHER_SHOP}; base-uri 'none'; form-action 'none'`,
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('names no framer the API answers that is not an origin', async () => {
    frameAnswer = {
      status: 200,
      body: { allowedOrigins: ["'self'; script-src *", `${SHOP}/path`, SHOP] },
    };

    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);

    expect(frameAncestors(res)).toBe(SHOP);
  });

  it("lets Stripe.js load, draw its Payment Element and reach Stripe's API, and nothing else", async () => {
    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);
    const policy = res.headers.get('content-security-policy') ?? '';
    const directive = (name: string) =>
      new RegExp(`(?:^|; )${name} ([^;]+)`).exec(policy)?.[1]?.split(' ');

    expect(directive('script-src')).toEqual(["'self'", 'https://js.stripe.com', `'nonce-${nonceOf(res)}'`]);
    expect(directive('frame-src')).toEqual(['https://js.stripe.com', 'https://hooks.stripe.com']);
    expect(directive('connect-src')).toEqual(['https://api.paybridge.example', 'https://api.stripe.com']);
  });
});

describe('the return page', () => {
  const returnPage = () =>
    fetch(`${base}/return?paymentId=p1&key=${KEY}&back=${encodeURIComponent(`${SHOP}/`)}&vnp_ResponseCode=00`);

  it('is a top-level page that may not be framed, calling only the API', async () => {
    const res = await returnPage();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const policy = policyOf(res);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain('connect-src https://api.paybridge.example');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(policy).toBe(
      `default-src 'self'; script-src 'self' 'nonce-${nonceOf(res)}'; style-src 'self' 'unsafe-inline'; ` +
        "img-src 'self' data:; connect-src https://api.paybridge.example; frame-ancestors 'none'; " +
        "base-uri 'none'; form-action 'none'",
    );
    expect(await res.text()).not.toContain('vnp_ResponseCode');
  });

  it('allows a new nonce each time', async () => {
    const first = nonceOf(await returnPage());
    const second = nonceOf(await returnPage());

    expect(first).toMatch(/^.{20,}$/);
    expect(second).toMatch(/^.{20,}$/);
    expect(second).not.toBe(first);
  });

  it("puts the response's nonce on every script, inline ones included", async () => {
    await expectNonceOnEveryScript(await returnPage());
  });

  it('takes its scripts, stylesheet and font from this app', async () => {
    await expectOwnAssets(await returnPage());
  });

  it('answers HEAD with the same headers and no body', async () => {
    const res = await fetch(`${base}/return`, { method: 'HEAD' });

    expect(res.status).toBe(200);
    expect(nonceOf(res)).toBeDefined();
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('');
  });

  it('does not ask the API anything itself', async () => {
    await returnPage();

    expect(apiRequests).toHaveLength(0);
  });
});

const ATTEMPT_KEY = '019a2b3c-4d5e-7f00-8a00-0000000000aa';
const openAttempt = {
  attemptKey: ATTEMPT_KEY,
  amount: '150000',
  currency: 'VND',
  status: 'PENDING',
  open: true,
  returnUrl: 'https://checkout.paybridge.example/return?paymentId=p1',
};

describe('the Test Gateway simulator page', () => {
  const simulator = (key = ATTEMPT_KEY) => fetch(`${base}/test-gateway/${key}`);
  const choose = (fields: Record<string, string>, key = ATTEMPT_KEY) =>
    fetch(`${base}/test-gateway/${key}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
      redirect: 'manual',
    });

  it('shows the Amount and every outcome for an open attempt, read from the API', async () => {
    const res = await simulator();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('150,000 VND');
    for (const outcome of ['PAID', 'DECLINED', 'PENDING', 'PAID_DIFFERENT_AMOUNT']) {
      expect(html).toContain(`value="${outcome}"`);
    }
    expect(html).not.toContain('value="PAID_LATE"');
    expect(testGatewayRequests).toEqual([
      { method: 'GET', path: `/api/test-gateway/attempts/${ATTEMPT_KEY}`, body: '' },
    ]);
  });

  it('offers only "paid late" once the attempt is closed', async () => {
    testGatewayAnswer = () => ({
      status: 200,
      body: { ...openAttempt, status: 'EXPIRED', open: false },
    });

    const html = await (await simulator()).text();

    expect(html).toContain('value="PAID_LATE"');
    expect(html).not.toContain('value="PAID"');
  });

  it('is a top-level page that posts only to itself and runs no script', async () => {
    const res = await simulator();
    const policy = res.headers.get('content-security-policy') ?? '';

    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("form-action 'self'");
    expect(policy).toBe(
      "default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; " +
        "frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await res.text()).not.toContain('<script');
  });

  it('takes its stylesheet and the Lexend font from the app itself', async () => {
    const html = await (await simulator()).text();
    const href = /<link rel="stylesheet" href="([^"]+)">/.exec(html)?.[1];
    expect(href).toBe('/assets/test-gateway/page.css');

    const stylesheet = await fetch(`${base}${href}`);
    expect(stylesheet.status).toBe(200);
    expect(stylesheet.headers.get('content-type')).toBe('text/css; charset=utf-8');
    expect(stylesheet.headers.get('cache-control')).toBe('public, max-age=300');
    const css = await stylesheet.text();
    expect(css).toContain('Lexend');

    const fonts = [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(
      (match) => new URL(match[1]!, stylesheet.url),
    );
    expect(fonts.length).toBeGreaterThan(0);
    for (const url of fonts) {
      expect(url.origin).toBe(base);
      const font = await fetch(url);
      expect(font.status).toBe(200);
      expect(font.headers.get('content-type')).toBe('font/woff2');
      expect(font.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      // The signature every WOFF2 file starts with.
      expect(Buffer.from(await font.arrayBuffer()).subarray(0, 4).toString('latin1')).toBe('wOF2');
    }
  });

  it.each(['other.css', '..%2Fpaybridge.js', '..%2F..%2F..%2Fpackage.json'])(
    'serves no other file as its asset %s',
    async (file) => {
      const res = await fetch(`${base}/assets/test-gateway/${file}`);

      expect(res.status).toBe(404);
      expect(await res.text()).toBe('Not found');
    },
  );

  it('answers HEAD with the same headers and no body', async () => {
    const res = await fetch(`${base}/test-gateway/${ATTEMPT_KEY}`, { method: 'HEAD' });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("script-src 'none'");
    expect(await res.text()).toBe('');
  });

  it('answers 502 when the API fails', async () => {
    testGatewayAnswer = () => ({ status: 500, body: null });

    const res = await simulator();

    expect(res.status).toBe(502);
    expect(await res.text()).toContain('The Test Gateway is unavailable');
  });

  it('fails plainly when the API answers nonsense', async () => {
    testGatewayAnswer = () => ({ status: 200, body: null });

    const res = await simulator();

    expect(res.status).toBe(500);
    expect(await res.text()).toBe('Internal error');
  });

  it('takes a form posted with no referrer and an opaque origin', async () => {
    const res = await fetch(`${base}/test-gateway/${ATTEMPT_KEY}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'null' },
      body: 'outcome=PAID',
      redirect: 'manual',
    });

    expect(res.status).toBe(303);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('says the outcome was recorded when there is nowhere to return to', async () => {
    testGatewayAnswer = () => ({ status: 200, body: { ...openAttempt, returnUrl: null } });

    const res = await choose({ outcome: 'PAID' });

    expect(res.status).toBe(200);
    expect(await res.text()).toContain('The outcome was recorded');
  });

  it('reads no field from a form over the size limit', async () => {
    await choose({ outcome: 'PAID', padding: 'x'.repeat(2_000) });

    expect(JSON.parse(testGatewayRequests.at(-1)!.body)).toEqual({ outcome: '' });
  });

  it('says so when the API knows no such Test attempt', async () => {
    testGatewayAnswer = () => ({ status: 404, body: { code: 'TEST_ATTEMPT_NOT_FOUND' } });

    const res = await simulator();

    expect(res.status).toBe(404);
    expect(await res.text()).toContain('No Test Gateway payment');
  });

  it('never asks the API about something that is not an Attempt Key', async () => {
    const res = await simulator('..%2F..%2Fpayments');

    expect(res.status).toBe(404);
    expect(testGatewayRequests).toEqual([]);
  });

  it('sends the chosen outcome to the API, then the Customer back to the return URL', async () => {
    const res = await choose({ outcome: 'PAID' });

    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(openAttempt.returnUrl);
    expect(testGatewayRequests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['GET', `/api/test-gateway/attempts/${ATTEMPT_KEY}`, ''],
      ['POST', `/api/test-gateway/attempts/${ATTEMPT_KEY}/outcome`, JSON.stringify({ outcome: 'PAID' })],
    ]);
  });

  it('passes on the Amount for "paid a different Amount"', async () => {
    await choose({ outcome: 'PAID_DIFFERENT_AMOUNT', amount: '90000' });

    expect(JSON.parse(testGatewayRequests.at(-1)!.body)).toEqual({
      outcome: 'PAID_DIFFERENT_AMOUNT',
      amount: '90000',
    });
  });

  it('shows the page again with the reason when the API refuses the outcome', async () => {
    testGatewayAnswer = (method) =>
      method === 'POST'
        ? {
            status: 409,
            body: { code: 'TEST_OUTCOME_NOT_ALLOWED', message: 'Attempt is EXPIRED <now>' },
          }
        : { status: 200, body: openAttempt };

    const res = await choose({ outcome: 'PAID' });

    expect(res.status).toBe(409);
    const html = await res.text();
    expect(html).toContain('Attempt is EXPIRED &lt;now&gt;');
    expect(html).toContain('value="DECLINED"');
  });
});

describe('every other request', () => {
  it('finds the health check', async () => {
    const res = await fetch(`${base}/healthz`);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.text()).toBe('{"status":"ok"}');
  });

  it.each([
    '/',
    '/nowhere',
    '/checkout/',
    '/checkout/more',
    '/return/',
    '/healthz/',
    '/favicon.ico',
    '/assets/other.js',
    '/assets/checkout.js',
    '/test-gateway',
    `/test-gateway/${ATTEMPT_KEY}/more`,
    `/test-gateway/${ATTEMPT_KEY}/`,
  ])('answers 404 in plain text at %s', async (path) => {
    const res = await fetch(`${base}${path}`, { redirect: 'manual' });

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(await res.text()).toBe('Not found');
  });

  it.each([
    ['POST', '/'],
    ['POST', '/checkout'],
    ['POST', '/return'],
    ['PUT', '/healthz'],
    ['DELETE', '/v1/paybridge.js'],
    ['OPTIONS', '/assets/checkout.js'],
    ['PATCH', '/nowhere'],
    ['PUT', `/test-gateway/${ATTEMPT_KEY}`],
    ['DELETE', `/test-gateway/${ATTEMPT_KEY}`],
    ['OPTIONS', `/test-gateway/${ATTEMPT_KEY}`],
    ['POST', `/test-gateway/${ATTEMPT_KEY}/more`],
    ['POST', `/test-gateway/${ATTEMPT_KEY}/`],
  ])('does not allow %s %s', async (method, path) => {
    const res = await fetch(`${base}${path}`, { method, redirect: 'manual' });

    expect(res.status).toBe(405);
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(await res.text()).toBe('Method not allowed');
    expect(testGatewayRequests).toEqual([]);
  });

  it('answers HEAD without a body', async () => {
    const res = await fetch(`${base}/v1/paybridge.js`, { method: 'HEAD' });

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(await res.text()).toBe('');
  });
});

describe('with a realtime app named', () => {
  const REALTIME = 'wss://realtime.paybridge.example';
  let app: ChildProcess;
  let url: string;
  beforeAll(async () => {
    url = await startBuiltApp(
      {
        CHECKOUT_PUBLIC_URL: PUBLIC_URL,
        PAYBRIDGE_API_URL: PUBLIC_API_URL,
        PAYBRIDGE_INTERNAL_API_URL: apiUrl,
        PAYBRIDGE_REALTIME_URL: REALTIME,
      },
      (started) => (app = started),
    );
  }, 60_000);
  afterAll(() => stop(app));

  const connectSrc = (res: Response) => /connect-src ([^;]+)/.exec(policyOf(res))?.[1];

  it('lets the checkout page connect to it, and tells the page where it is', async () => {
    const res = await fetch(`${url}/checkout?key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);

    expect(connectSrc(res)).toBe(`${PUBLIC_API_URL} https://api.stripe.com ${REALTIME}`);
    expect(await res.text()).toContain(REALTIME);
  });

  it('lets the return page connect to it, and tells the page where it is', async () => {
    const res = await fetch(`${url}/return?paymentId=p1&key=${KEY}&origin=${encodeURIComponent(SHOP)}`);

    expect(connectSrc(res)).toBe(`${PUBLIC_API_URL} ${REALTIME}`);
    expect(await res.text()).toContain(REALTIME);
  });

  it('says nothing of it to the host page: the SDK script is the same', async () => {
    const [named, unnamed] = await Promise.all(
      [url, base].map(async (app) => (await fetch(`${app}/v1/paybridge.js`)).text()),
    );

    expect(named).toBe(unnamed);
  });
});

describe('starting the app', () => {
  it('refuses a realtime URL that is not a WebSocket one', async () => {
    const app = pnpmStart(await freePort(), {
      PAYBRIDGE_REALTIME_URL: 'https://realtime.paybridge.example',
    });
    try {
      const code = await new Promise((resolve) => {
        app.once('exit', resolve);
        setTimeout(() => resolve('still running'), 15_000).unref();
      });

      expect(code).toBe(1);
    } finally {
      stop(app);
    }
  }, 20_000);

  it('reads its settings then, and refuses one that is not a URL', async () => {
    const app = pnpmStart(await freePort(), { CHECKOUT_PUBLIC_URL: 'not a URL' });
    try {
      const code = await new Promise((resolve) => {
        app.once('exit', resolve);
        setTimeout(() => resolve('still running'), 15_000).unref();
      });

      expect(code).toBe(1);
    } finally {
      stop(app);
    }
  }, 20_000);
});
