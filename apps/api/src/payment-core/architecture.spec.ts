import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// Build-time checks of the module boundaries (run by `pnpm test`), for Payment
// Core and for the identity and checkout modules, which are laid out the same way
// (domain/{entities,repositories,services}, application/, infrastructure/):
// 1. The transaction runner is the only code that opens a database transaction.
// 2. Outside `infrastructure/prisma`, a module never imports the database
//    client, so repositories are the only place that sees Prisma types.

const SRC = join(import.meta.dirname, '..');
/** The modules that own tables: each has a Prisma adapter and a runner. */
const TABLE_MODULES = [
  'payment-core',
  'identity',
  'checkout',
  'webhooks',
] as const;
/** `setup-status` owns no table, so it never imports the database client. */
const MODULES = [...TABLE_MODULES, 'setup-status'] as const;
const RUNNERS: readonly string[] = TABLE_MODULES.map(
  (module) => `${module}/infrastructure/prisma/transaction-runner.ts`,
);
const RUNNER = RUNNERS[0] as string;
const PRISMA_ADAPTER_DIRS: readonly string[] = TABLE_MODULES.map(
  (module) => `${module}/infrastructure/prisma/`,
);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'generated' ? [] : sourceFiles(path);
    }
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')
      ? [path]
      : [];
  });
}

const files = sourceFiles(SRC).map((path) => ({
  path: relative(SRC, path).split(sep).join('/'),
  text: readFileSync(path, 'utf8'),
}));

/** Files (other than the runner) that open a transaction. */
export function transactionOpeners(
  sources: readonly { path: string; text: string }[],
): string[] {
  return sources
    .filter((f) => !RUNNERS.includes(f.path) && /\$transaction\b/.test(f.text))
    .map((f) => f.path);
}

/** Module files outside their Prisma adapter that import the database client. */
export function databaseClientImporters(
  sources: readonly { path: string; text: string }[],
): string[] {
  const importsClient =
    /from\s+['"][^'"]*(generated\/prisma|@prisma\/client|database\/prisma\.service)[^'"]*['"]/;
  return sources
    .filter(
      (f) =>
        (MODULES.some((module) => f.path.startsWith(`${module}/`)) ||
          // Gateway Plugins are stateless adapters: they never read or write
          // a Core table (table ownership convention, ADR 0010).
          f.path.startsWith('gateways/')) &&
        !PRISMA_ADAPTER_DIRS.some((dir) => f.path.startsWith(dir)) &&
        importsClient.test(f.text),
    )
    .map((f) => f.path);
}

/**
 * Payment Core's application layer hands work to background jobs only through
 * the `JobDispatcher` port; BullMQ and the queue adapter stay in infrastructure.
 */
export function queueImporters(
  sources: readonly { path: string; text: string }[],
): string[] {
  const importsQueue =
    /from\s+['"](bullmq|@nestjs\/bullmq)['"]|from\s+['"][^'"]*infrastructure\/queue\//;
  return sources
    .filter(
      (f) =>
        f.path.startsWith('payment-core/application/') &&
        importsQueue.test(f.text),
    )
    .map((f) => f.path);
}

describe('transaction boundary', () => {
  it('only the transaction runner calls $transaction', () => {
    expect(transactionOpeners(files)).toEqual([]);
  });

  it('flags any other file that calls $transaction', () => {
    expect(
      transactionOpeners([
        { path: RUNNER, text: 'this.prisma.$transaction(fn)' },
        {
          path: 'payment-core/application/use-cases/x.ts',
          text: 'await prisma.$transaction(async (tx) => {})',
        },
        { path: 'health/health.controller.ts', text: 'prisma.$queryRaw`1`' },
      ]),
    ).toEqual(['payment-core/application/use-cases/x.ts']);
  });

  it('is actually scanning the source tree', () => {
    for (const runner of RUNNERS) {
      expect(files.map((f) => f.path)).toContain(runner);
    }
  });

  it('flags a transaction opened outside the identity runner', () => {
    expect(
      transactionOpeners([
        {
          path: 'identity/application/use-cases/x.ts',
          text: 'await prisma.$transaction(async (tx) => {})',
        },
      ]),
    ).toEqual(['identity/application/use-cases/x.ts']);
  });

  it('flags a transaction opened outside the checkout runner', () => {
    expect(
      transactionOpeners([
        {
          path: 'checkout/application/use-cases/x.ts',
          text: 'await prisma.$transaction(async (tx) => {})',
        },
      ]),
    ).toEqual(['checkout/application/use-cases/x.ts']);
  });
});

describe('application hands work to the queue through the port', () => {
  it('no Core application file imports BullMQ or the queue adapter', () => {
    expect(queueImporters(files)).toEqual([]);
  });

  it('flags an application service that imports BullMQ or the queue', () => {
    expect(
      queueImporters([
        {
          path: 'payment-core/application/use-cases/x.ts',
          text: "import type { Queue } from 'bullmq';",
        },
        {
          path: 'payment-core/application/sweeps/y.ts',
          text: "import { QUEUES } from '../../infrastructure/queue/queue.constants.js';",
        },
        {
          path: 'payment-core/infrastructure/queue/z.ts',
          text: "import type { Queue } from 'bullmq';",
        },
      ]),
    ).toEqual([
      'payment-core/application/use-cases/x.ts',
      'payment-core/application/sweeps/y.ts',
    ]);
  });
});

describe('repositories hide the database client', () => {
  it('no Core module outside infrastructure/prisma imports Prisma', () => {
    expect(databaseClientImporters(files)).toEqual([]);
  });

  it('flags an identity module that imports Prisma outside its adapter', () => {
    expect(
      databaseClientImporters([
        {
          path: 'identity/application/use-cases/x.ts',
          text: "import { PrismaService } from '../../../database/prisma.service.js';",
        },
        {
          path: 'identity/infrastructure/prisma/organization.repository.ts',
          text: "import type { Organization } from '../../../generated/prisma/client.js';",
        },
      ]),
    ).toEqual(['identity/application/use-cases/x.ts']);
  });

  it('flags a Core module that imports Prisma', () => {
    expect(
      databaseClientImporters([
        {
          path: 'payment-core/application/use-cases/x.ts',
          text: "import type { Payment } from '../../../generated/prisma/client.js';",
        },
        {
          path: 'payment-core/domain/y.ts',
          text: "import { PrismaService } from '../../database/prisma.service.js';",
        },
        {
          path: 'payment-core/infrastructure/prisma/mappers.ts',
          text: "import { Prisma } from '../../../generated/prisma/client.js';",
        },
      ]),
    ).toEqual([
      'payment-core/application/use-cases/x.ts',
      'payment-core/domain/y.ts',
    ]);
  });

  it('flags a Gateway Plugin that imports Prisma (plugins never touch Core tables)', () => {
    expect(
      databaseClientImporters([
        {
          path: 'gateways/some/some-ledger.ts',
          text: "import { PrismaService } from '../../database/prisma.service.js';",
        },
      ]),
    ).toEqual(['gateways/some/some-ledger.ts']);
  });
});

/**
 * Files that import from a layer that must not be a dependency: `domain/`
 * imports neither `application/` nor `infrastructure/`, and `application/`
 * never imports `infrastructure/`. Contracts the application needs (the
 * transaction runner, repositories, the job dispatcher, the credential cipher)
 * live in `domain/`; infrastructure implements them.
 */
export function layerViolations(
  sources: readonly { path: string; text: string }[],
): string[] {
  const importsInfrastructure = /from\s+['"][^'"]*\/infrastructure\/[^'"]*['"]/;
  const importsApplication = /from\s+['"][^'"]*\/application\/[^'"]*['"]/;
  return sources
    .filter((f) => {
      if (MODULES.some((m) => f.path.startsWith(`${m}/application/`))) {
        return importsInfrastructure.test(f.text);
      }
      if (MODULES.some((m) => f.path.startsWith(`${m}/domain/`))) {
        return (
          importsInfrastructure.test(f.text) || importsApplication.test(f.text)
        );
      }
      return false;
    })
    .map((f) => f.path);
}

describe('checkout follows the same rules', () => {
  it('flags checkout code that imports Prisma or breaks the layers', () => {
    const sources = [
      {
        path: 'checkout/application/use-cases/x.ts',
        text: "import { PrismaService } from '../../../database/prisma.service.js';",
      },
      {
        path: 'checkout/domain/entities/y.ts',
        text: "import { z } from '../../infrastructure/http/z.js';",
      },
    ];
    expect(databaseClientImporters(sources)).toEqual([
      'checkout/application/use-cases/x.ts',
    ]);
    expect(layerViolations(sources)).toEqual(['checkout/domain/entities/y.ts']);
  });
});

describe('setup-status follows the same rules', () => {
  it('flags setup-status code that imports Prisma or breaks the layers', () => {
    const sources = [
      {
        path: 'setup-status/infrastructure/prisma/x.ts',
        text: "import { PrismaService } from '../../../database/prisma.service.js';",
      },
      {
        path: 'setup-status/domain/y.ts',
        text: "import { z } from '../application/z.js';",
      },
    ];
    expect(databaseClientImporters(sources)).toEqual([
      'setup-status/infrastructure/prisma/x.ts',
    ]);
    expect(layerViolations(sources)).toEqual(['setup-status/domain/y.ts']);
  });
});

describe('layers depend inward', () => {
  it('domain and application import nothing from infrastructure, and domain nothing from application', () => {
    expect(layerViolations(files)).toEqual([]);
  });

  it('flags an application file that imports infrastructure', () => {
    expect(
      layerViolations([
        {
          path: 'payment-core/application/use-cases/x.ts',
          text: "import { T } from '../../infrastructure/prisma/transaction-runner.js';",
        },
        {
          path: 'payment-core/application/use-cases/console/y.ts',
          text: "import { R } from '../../../infrastructure/http/y.js';",
        },
      ]),
    ).toEqual([
      'payment-core/application/use-cases/x.ts',
      'payment-core/application/use-cases/console/y.ts',
    ]);
  });

  it('flags an identity application file that imports infrastructure', () => {
    expect(
      layerViolations([
        {
          path: 'identity/application/use-cases/x.ts',
          text: "import { T } from '../../infrastructure/prisma/transaction-runner.js';",
        },
        {
          path: 'identity/domain/entities/y.ts',
          text: "import { z } from '../../application/session.js';",
        },
      ]),
    ).toEqual([
      'identity/application/use-cases/x.ts',
      'identity/domain/entities/y.ts',
    ]);
  });

  it('flags a domain file that imports application or infrastructure', () => {
    expect(
      layerViolations([
        {
          path: 'payment-core/domain/a.ts',
          text: "import { x } from '../application/x.js';",
        },
        {
          path: 'payment-core/domain/b.ts',
          text: "import { y } from '../infrastructure/y.js';",
        },
      ]),
    ).toEqual(['payment-core/domain/a.ts', 'payment-core/domain/b.ts']);
  });

  it('accepts infrastructure that implements domain contracts and calls use cases', () => {
    expect(
      layerViolations([
        {
          path: 'payment-core/infrastructure/prisma/transaction-runner.ts',
          text: "import { TransactionRunner } from '../../domain/transaction-runner.js';",
        },
        {
          path: 'payment-core/infrastructure/http/payments.controller.ts',
          text: "import { PaymentService } from '../../application/payment.service.js';",
        },
        {
          path: 'payment-core/application/use-cases/x.ts',
          text: "import { Clock } from '../../domain/clock.js';",
        },
      ]),
    ).toEqual([]);
  });
});
