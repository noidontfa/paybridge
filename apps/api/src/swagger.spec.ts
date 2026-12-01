import { describe, expect, it } from 'vitest';
import { swaggerConfig } from './swagger.js';

describe('swaggerConfig', () => {
  it('lets the Swagger UI send an API Key as a Bearer token on every request', () => {
    const config = swaggerConfig();

    expect(config.components?.securitySchemes?.['api-key']).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(config.security).toContainEqual({ 'api-key': [] });
  });
});
