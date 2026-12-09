import { existsSync } from 'node:fs';
import { ConsoleLogger } from '@nestjs/common';
import { createRealtimeApp } from './app.js';
import { loadConfig, type RealtimeConfig } from './config.js';

const nodeEnv = process.env.NODE_ENV ?? 'development';
// First wins, and the real environment wins over every file.
for (const file of [`.env.${nodeEnv}.local`, `.env.${nodeEnv}`, '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const logger = new ConsoleLogger({
  prefix: 'Realtime',
  json: nodeEnv === 'production',
});

let config: RealtimeConfig;
try {
  config = loadConfig(process.env);
} catch (error) {
  logger.fatal((error as Error).message);
  process.exit(1);
}

const app = await createRealtimeApp(config, { logger });
app.enableShutdownHooks(); // SIGTERM/SIGINT: sockets are told to reconnect
await app.listen(config.port);
logger.log(
  `PayBridge realtime app (${nodeEnv}) listening on port ${config.port}`,
);
