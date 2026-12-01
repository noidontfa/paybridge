import {
  GatewayRejectedError,
  isSettleableGateway,
  type InitiateInput,
} from '../../payment-core/port/index.js';
import { InMemoryTestGatewayLedger } from './in-memory-test-gateway-ledger.js';
import {
  TestGatewayPlugin,
  testGatewayFactory,
} from './test-gateway.plugin.js';

const attemptKey = '019a2b3c-4d5e-7f00-8a00-0000000000aa';
const input: InitiateInput = {
  attemptKey,
  amount: '150000',
  currency: 'VND',
  expiresAt: new Date('2026-11-24T10:30:00.000Z'),
  returnUrl: 'https://checkout.paybridge.example/return?p=1',
  description: 'Order 42',
};

function plugin(
  options: { simulatorUrl?: string } = {
    simulatorUrl: 'https://checkout.example/',
  },
) {
  return new TestGatewayPlugin({
    secret: 's',
    ledger: new InMemoryTestGatewayLedger(),
    simulatorUrl: options.simulatorUrl,
  });
}

describe('TestGatewayPlugin', () => {
  it('sends the Customer to the simulator page in the checkout app', async () => {
    const result = await plugin().initiate(input);

    expect(result.nextAction).toEqual({
      type: 'REDIRECT',
      url: `https://checkout.example/test-gateway/${attemptKey}`,
    });
    expect(result.providerMetadata).toEqual({ returnUrl: input.returnUrl });
  });

  it('refuses to start an attempt when there is no checkout app to simulate in', async () => {
    await expect(plugin({}).initiate(input)).rejects.toBeInstanceOf(
      GatewayRejectedError,
    );
  });

  it('answers a re-query with the outcome the tester chose, including a different Amount', async () => {
    const gateway = plugin();
    const { providerMetadata } = await gateway.initiate(input);
    await gateway.settle({ attemptKey, status: 'SUCCEEDED', amount: '90000' });

    const result = await gateway.query({ attemptKey, providerMetadata });

    expect(result).toMatchObject({ status: 'SUCCEEDED', amount: '90000' });
  });

  it('lets a cancelled attempt be paid late', async () => {
    const gateway = plugin();
    const { providerMetadata } = await gateway.initiate(input);
    await gateway.cancel({ attemptKey, providerMetadata });
    expect((await gateway.query({ attemptKey, providerMetadata })).status).toBe(
      'FAILED',
    );

    await gateway.settle({ attemptKey, status: 'SUCCEEDED', amount: '150000' });

    expect((await gateway.query({ attemptKey, providerMetadata })).status).toBe(
      'SUCCEEDED',
    );
  });

  it('always succeeds a Refund', async () => {
    const gateway = plugin();
    await gateway.initiate(input);
    await gateway.settle({ attemptKey, status: 'SUCCEEDED', amount: '150000' });

    await expect(
      gateway.refund({ attemptKey, amount: '150000' }),
    ).resolves.toMatchObject({ status: 'SUCCEEDED' });
  });

  it('gives every Callback its own event id, so a later choice is not a duplicate', async () => {
    const gateway = plugin();
    const first = await gateway.parseCallback(
      await gateway.settle({ attemptKey, status: 'FAILED', amount: null }),
    );
    const second = await gateway.parseCallback(
      await gateway.settle({ attemptKey, status: 'SUCCEEDED', amount: '1' }),
    );

    expect(first.ignored).not.toBe(true);
    expect(second.ignored).not.toBe(true);
    if (first.ignored || second.ignored) return;
    expect(first.providerEventId).not.toBe(second.providerEventId);
  });
});

describe('testGatewayFactory', () => {
  const factory = testGatewayFactory({
    ledger: new InMemoryTestGatewayLedger(),
    simulatorUrl: 'https://checkout.example',
  });

  it('runs in Test Mode only and generates each connection a fresh secret', () => {
    expect(factory.gatewayId).toBe('test');
    expect(factory.modes).toEqual(['test']);
    const a = factory.generateCredentials!();
    const b = factory.generateCredentials!();
    expect(a.secret).toMatch(/^[\w-]{43}$/);
    expect(a.secret).not.toBe(b.secret);
  });

  it('builds a plugin Core can settle', () => {
    const built = factory.create({ secret: 'x' }, 'test');
    expect(isSettleableGateway(built)).toBe(true);
  });

  it('verifies only Callbacks signed with its own connection secret', async () => {
    const mine = factory.create(
      { secret: 'mine' },
      'test',
    ) as TestGatewayPlugin;
    const theirs = factory.create(
      { secret: 'theirs' },
      'test',
    ) as TestGatewayPlugin;
    const callback = await theirs.settle({
      attemptKey,
      status: 'SUCCEEDED',
      amount: '1',
    });

    await expect(mine.parseCallback(callback)).rejects.toMatchObject({
      category: 'InvalidCallback',
    });
  });
});
