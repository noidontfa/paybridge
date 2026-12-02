import { createHmac, timingSafeEqual } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { agentListPlansSample, agentSetupStatusSample, agentSnippetSample, apiBase, createPaymentSamples, swaggerUrl, verifyFunctionSource } from './api-guide';

describe('the public API URL', () => {
  it('links Swagger from its own configured URL, without assuming a path', () => {
    expect(swaggerUrl('http://localhost:9999/swagger-ui')).toBe('http://localhost:9999/swagger-ui');
    expect(swaggerUrl(' https://api.example.com/reference ')).toBe('https://api.example.com/reference');
  });

  it('assumes nothing when it is not configured', () => {
    expect(swaggerUrl(undefined)).toBeNull();
    expect(swaggerUrl('  ')).toBeNull();
  });

  it('uses a placeholder in samples when it is not configured', () => {
    expect(apiBase(undefined)).toBe('https://YOUR_PAYBRIDGE_API');
    expect(apiBase('http://localhost:9999/')).toBe('http://localhost:9999');
  });
});

describe('the create-Payment samples', () => {
  const { curl, node } = createPaymentSamples('http://localhost:9999');

  it('use the API field names and the Bearer API Key', () => {
    for (const sample of [curl, node]) {
      expect(sample).toContain('http://localhost:9999/api/payments');
      for (const field of ['amount', 'currency', 'upstreamReference']) expect(sample).toContain(field);
      expect(sample).toContain('Idempotency-Key');
      expect(sample).toContain('Bearer');
    }
    expect(curl).toContain('"currency": "VND"');
  });
});

describe('the Agent key sample', () => {
  it('asks for the snippet of a Pricing Table and a Publishable Key with the Agent key', () => {
    const sample = agentSnippetSample('http://localhost:9999');

    expect(sample).toContain(
      'curl "http://localhost:9999/api/agent/pricing-tables/$PRICING_TABLE_ID/snippet?publishableKeyId=$PUBLISHABLE_KEY_ID"',
    );
    expect(sample).toContain('-H "Authorization: Bearer $PAYBRIDGE_AGENT_KEY"');
  });

  it('asks for the setup status with the Agent key', () => {
    const sample = agentSetupStatusSample('http://localhost:9999');

    expect(sample).toContain('curl http://localhost:9999/api/agent/setup-status');
    expect(sample).toContain('-H "Authorization: Bearer $PAYBRIDGE_AGENT_KEY"');
  });

  it('calls the agent route with the Agent key as a Bearer token', () => {
    const sample = agentListPlansSample('http://localhost:9999');

    expect(sample).toContain('curl http://localhost:9999/api/agent/pricing-plans');
    expect(sample).toContain('-H "Authorization: Bearer $PAYBRIDGE_AGENT_KEY"');
  });
});

describe('the Node signature check in the guide', () => {
  const secret = 'whsec_test';
  const body = '{"id":"evt_1","type":"payment.succeeded","mode":"test","data":{"paymentId":"p1"}}';
  // The guide's source text is run as-is, so what readers copy is what is tested.
  // oxlint-disable-next-line no-implied-eval
  const verify = new Function('createHmac', 'timingSafeEqual', `${verifyFunctionSource}\nreturn verifyWebhook;`)(
    createHmac,
    timingSafeEqual,
  ) as (secret: string, header: string | undefined, rawBody: string, nowSeconds?: number) => boolean;
  const digest = (t: number, s = secret, b = body) => createHmac('sha256', s).update(`${t}.${b}`).digest('hex');
  const sign = (t: number, s = secret) => `t=${t},v1=${digest(t, s)}`;
  const now = 1_800_000_000;

  it('accepts a good signature, including one of several during rotation', () => {
    expect(verify(secret, sign(now), body, now)).toBe(true);
    expect(verify(secret, `t=${now},v1=${digest(now, 'whsec_old')},v1=${digest(now)}`, body, now)).toBe(true);
  });

  it('refuses a changed body, a wrong secret, a stale timestamp and a missing header', () => {
    expect(verify(secret, sign(now), body.replace('p1', 'p2'), now)).toBe(false);
    expect(verify(secret, sign(now, 'other'), body, now)).toBe(false);
    expect(verify(secret, sign(now - 301), body, now)).toBe(false);
    expect(verify(secret, sign(now - 299), body, now)).toBe(true);
    expect(verify(secret, undefined, body, now)).toBe(false);
  });
});
