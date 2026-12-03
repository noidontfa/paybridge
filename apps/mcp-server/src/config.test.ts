import { agentKeyFrom, loadConfig } from './config.js';

const KEY = 'pb_test_abcdefghijklmnopqrstuvwxyz0123456789ABC';

describe('loadConfig', () => {
  it('needs only the API address, and listens on this machine', () => {
    expect(loadConfig({ PAYBRIDGE_API_URL: 'http://localhost:9999' })).toEqual({
      apiUrl: 'http://localhost:9999',
      host: '127.0.0.1',
      port: 9997,
    });
  });

  it('takes the host and port to listen on', () => {
    expect(
      loadConfig({
        PAYBRIDGE_API_URL: ' https://pay.example.com/base/ ',
        MCP_HOST: '0.0.0.0',
        PORT: '3000',
      }),
    ).toEqual({
      apiUrl: 'https://pay.example.com/base',
      host: '0.0.0.0',
      port: 3000,
    });
  });

  it('names PAYBRIDGE_API_URL when it is missing', () => {
    expect(() => loadConfig({})).toThrow('PAYBRIDGE_API_URL');
  });

  it.each([
    'localhost:9999',
    'ftp://localhost',
    'http://user:pw@localhost:9999',
    'http://localhost:9999?a=1',
    'nope',
  ])('refuses %s as the API address', (url) => {
    expect(() => loadConfig({ PAYBRIDGE_API_URL: url })).toThrow(
      'PAYBRIDGE_API_URL',
    );
  });

  it('does not repeat a key pasted as the API address', () => {
    expect(() => loadConfig({ PAYBRIDGE_API_URL: KEY })).not.toThrow(KEY);
  });

  it.each(['abc', '-1', '70000', '1.5'])('refuses %s as the port', (port) => {
    expect(() =>
      loadConfig({ PAYBRIDGE_API_URL: 'http://localhost:9999', PORT: port }),
    ).toThrow('PORT');
  });
});

describe('agentKeyFrom', () => {
  it('reads the key of a Bearer header', () => {
    expect(agentKeyFrom(`Bearer ${KEY}`)).toBe(KEY);
    expect(agentKeyFrom(`bearer  ${KEY} `)).toBe(KEY);
  });

  it.each([
    undefined,
    '',
    KEY,
    'Bearer pb_live_abcdefghijklmnop',
    'Bearer pb_pk_test_abcdefghijklmnop',
    'Bearer pb_test_two words',
    'Basic cGI6dGVzdA==',
  ])('finds no Agent key in %s', (header) => {
    expect(agentKeyFrom(header)).toBeUndefined();
  });
});
