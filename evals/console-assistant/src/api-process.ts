import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';

const API_DIR = join(import.meta.dirname, '../../../apps/api');

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(new Error('no port'))));
    });
  });
}

export interface RunningApi {
  readonly baseUrl: string;
  stop(): Promise<void>;
}

/**
 * Starts the built API (`apps/api/dist`) on the fixture database, with no
 * background work and the outbox relay off: nothing changes the fixture but
 * a request.
 */
export async function startApi(databaseUrl: string, options: { build?: boolean } = {}): Promise<RunningApi> {
  if (options.build) {
    execFileSync('pnpm', ['run', 'build'], { cwd: API_DIR, stdio: ['ignore', 'ignore', 'inherit'] });
  }
  const port = await freePort();
  const child: ChildProcess = spawn(
    process.execPath,
    ['--import', join(import.meta.dirname, 'no-background.mjs'), 'dist/main.js'],
    {
      cwd: API_DIR,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(port),
        LOG_LEVEL: 'silent',
        DATABASE_URL: databaseUrl,
        OUTBOX_RELAY_ENABLED: 'false',
        QUEUE_PREFIX: 'paybridge_eval',
        REALTIME_CHANNEL: 'paybridge_eval:realtime',
        EVAL_API_PACKAGE_JSON: join(API_DIR, 'package.json'),
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  let stderr = '';
  child.stderr?.on('data', (d: Buffer) => (stderr += d.toString()));
  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`API exited (${child.exitCode}):\n${stderr}`);
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.status < 500) break;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) {
      child.kill();
      throw new Error(`API did not start in 60 s:\n${stderr}`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return {
    baseUrl,
    stop: () =>
      new Promise<void>((resolve) => {
        child.once('exit', () => resolve());
        child.kill('SIGTERM');
      }),
  };
}

/** Signs a seeded User in and returns their access token. */
export async function signIn(baseUrl: string, email: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/internal/auth/sign-in`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (res.status !== 200) throw new Error(`Sign-in of ${email} failed: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { accessToken: string }).accessToken;
}
