import { loadConfig } from './config.js';

const KEY = 'pb_test_abcdefghijklmnopqrstuvwxyz0123456789ABC';

describe('loadConfig', () => {
  it('needs only the Agent key and the API address', () => {
    expect(
      loadConfig({
        PAYBRIDGE_AGENT_KEY: KEY,
        PAYBRIDGE_API_URL: 'http://localhost:9999',
      }),
    ).toEqual({
      agentKey: KEY,
      apiUrl: 'http://localhost:9999',
    });
  });

  it('tolerates spaces around a pasted value and a trailing slash', () => {
    expect(
      loadConfig({
        PAYBRIDGE_AGENT_KEY: ` ${KEY}\n`,
        PAYBRIDGE_API_URL: 'https://pay.example.com/base/ ',
      }),
    ).toEqual({ agentKey: KEY, apiUrl: 'https://pay.example.com/base' });
  });

  it.each(['PAYBRIDGE_AGENT_KEY', 'PAYBRIDGE_API_URL'])(
    'names %s when it is missing',
    (name) => {
      const env = {
        PAYBRIDGE_AGENT_KEY: KEY,
        PAYBRIDGE_API_URL: 'http://localhost:9999',
        [name]: undefined,
      };

      expect(() => loadConfig(env)).toThrow(name);
    },
  );

  it.each([
    'pb_live_abcdefghijklmnop',
    'pb_pk_test_abcdefghijklmnop',
    'pb_test_two words',
    'pb_test_abc\ndef',
    'sk_secret_value',
  ])(
    'refuses a value that is not an Agent key, without repeating it',
    (value) => {
      const load = () =>
        loadConfig({
          PAYBRIDGE_AGENT_KEY: value,
          PAYBRIDGE_API_URL: 'http://localhost:9999',
        });

      expect(load).toThrow('PAYBRIDGE_AGENT_KEY');
      expect(load).not.toThrow(value);
    },
  );

  it.each([
    'localhost:9999',
    'ftp://localhost',
    'http://user:pw@localhost:9999',
    'http://localhost:9999?a=1',
    'nope',
  ])('refuses %s as the API address', (url) => {
    expect(() =>
      loadConfig({ PAYBRIDGE_AGENT_KEY: KEY, PAYBRIDGE_API_URL: url }),
    ).toThrow('PAYBRIDGE_API_URL');
  });

  it('does not repeat a key pasted as the API address', () => {
    expect(() =>
      loadConfig({ PAYBRIDGE_AGENT_KEY: KEY, PAYBRIDGE_API_URL: KEY }),
    ).not.toThrow(KEY);
  });
});
