import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ErrorResponseDto } from './common/filters/error-response.dto.js';

export const SWAGGER_PATH = 'docs';

/**
 * The OpenAPI settings. The public API takes an API Key as a Bearer token;
 * declaring it gives the Swagger UI an "Authorize" box that sends the key on
 * every request. The key's prefix picks the Mode (`pb_test_…` or `pb_live_…`).
 */
export function swaggerConfig() {
  return new DocumentBuilder()
    .setTitle('PayBridge API')
    .setDescription('PayBridge payment platform API')
    .setVersion('0.1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', description: 'An API Key: pb_test_… for Test Mode, pb_live_… for Live.' },
      'api-key',
    )
    .addSecurityRequirements('api-key')
    .build();
}

export function setupSwagger(app: INestApplication): void {
  const config = swaggerConfig();

  // Built lazily on first request of /docs.
  SwaggerModule.setup(
    SWAGGER_PATH,
    app,
    () =>
      SwaggerModule.createDocument(app, config, {
        extraModels: [ErrorResponseDto],
      }),
    {
      jsonDocumentUrl: `${SWAGGER_PATH}/json`,
      swaggerOptions: { persistAuthorization: true },
    },
  );
}
