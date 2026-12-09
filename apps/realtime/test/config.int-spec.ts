import { DEFAULT_REALTIME_CHANNEL } from '@paybridge/realtime/contract';
import { loadConfig } from '../src/config.js';

const required = {
  REDIS_URL: 'redis://localhost:6379',
  API_JWKS_URL: 'http://api:9999/.well-known/jwks.json',
  ALLOWED_ORIGINS: 'https://console.example.com, https://pay.example.com/',
};

describe('the environment', () => {
  it('gives the configuration, with defaults', () => {
    expect(loadConfig(required)).toEqual({
      port: 9996,
      redisUrl: 'redis://localhost:6379',
      channel: DEFAULT_REALTIME_CHANNEL,
      jwksUrl: 'http://api:9999/.well-known/jwks.json',
      allowedOrigins: [
        'https://console.example.com',
        'https://pay.example.com',
      ],
    });
  });

  it('can name the port and the channel', () => {
    expect(
      loadConfig({ ...required, PORT: '80', REALTIME_CHANNEL: 'mine' }),
    ).toMatchObject({ port: 80, channel: 'mine' });
  });

  it.each([
    ['REDIS_URL', undefined],
    ['API_JWKS_URL', 'not a url'],
    ['ALLOWED_ORIGINS', ''],
    ['ALLOWED_ORIGINS', 'https://example.com/console'],
    ['ALLOWED_ORIGINS', '*'],
  ])('is refused when %s is %s', (name, value) => {
    expect(() => loadConfig({ ...required, [name]: value })).toThrow(name);
  });
});
