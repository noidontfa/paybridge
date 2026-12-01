import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createCheckoutServer } from './server.js';

// The checkout app's HTTP surface: the versioned SDK and the checkout page
// with its frame-ancestors policy, against a stand-in for the API.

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

let checkout: Server;
let base: string;
const PUBLIC_URL = 'https://checkout.paybridge.example';

const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );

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
  checkout = createCheckoutServer({
    publicUrl: PUBLIC_URL,
    apiUrl: 'https://api.paybridge.example',
    internalApiUrl: apiUrl,
    version: '1.2.3',
    assets: {
      sdk: 'console.log("sdk", __PAYBRIDGE_CONFIG__);',
      page: 'console.log("page");',
      returnPage: 'console.log("return");',
    },
  });
  base = await listen(checkout);
});
afterAll(() => {
  api.close();
  checkout.close();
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
    const body = await res.text();
    expect(body).toContain('"checkoutUrl":"https://checkout.paybridge.example"');
    expect(body).toContain('"apiUrl":"https://api.paybridge.example"');
    expect(body).toContain('"version":"1.2.3"');
  });

  it('is served under its exact version for pinning, cached for good', async () => {
    const res = await fetch(`${base}/v1.2.3/paybridge.js`);

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it.each(['/v2/paybridge.js', '/v1.2.4/paybridge.js', '/paybridge.js'])(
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

  it('gives the page the API it may call', async () => {
    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);

    expect(res.headers.get('content-security-policy')).toContain(
      'connect-src https://api.paybridge.example',
    );
    expect(await res.text()).toContain('/assets/checkout.js');
  });

  it("lets Stripe.js load, draw its Payment Element and reach Stripe's API, and nothing else", async () => {
    const res = await page(`key=${KEY}&hostOrigin=${encodeURIComponent(SHOP)}`);
    const policy = res.headers.get('content-security-policy') ?? '';
    const directive = (name: string) =>
      new RegExp(`(?:^|; )${name} ([^;]+)`).exec(policy)?.[1]?.split(' ');

    expect(directive('script-src')).toEqual(["'self'", 'https://js.stripe.com']);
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
    const policy = res.headers.get('content-security-policy') ?? '';
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain('connect-src https://api.paybridge.example');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    const html = await res.text();
    expect(html).toContain('/assets/return.js');
    expect(html).not.toContain('vnp_ResponseCode');
  });

  it('serves its script', async () => {
    const res = await fetch(`${base}/assets/return.js`);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('console.log("return");');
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
    expect(policy).toContain("script-src 'none'");
    expect(res.headers.get('cache-control')).toBe('no-store');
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
