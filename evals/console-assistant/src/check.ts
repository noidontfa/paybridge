import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../apps/api/src/generated/prisma/client.js';
import { buildFixture, FIXTURE_NOW, FIXTURE_VERSION } from '../fixture/build.js';
import { ACME_ORGANIZATION_ID, DEFAULT_ORGANIZATION_ID } from '../fixture/ids.js';
import { generatedFiles, readFixture, splitAndNumber, staleFiles, templateCases } from './generate.js';
import { CURRENT_DATASET, loadCases, loadManifest, type EvalCase } from './schema.js';

/**
 * Fixture drift check (ticket 05): builds the fixture and checks that every
 * id and Upstream Reference an Eval Case names exists, in the case's own
 * Organization and Mode unless the case is about crossing them, on both
 * sides of the split; and that the generated template cases are current.
 */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const REFERENCE = /\b(?:SEED|CANARY|LIVE)-[A-Za-z0-9-]*[A-Za-z0-9]/g;

export async function checkDataset(databaseUrl: string): Promise<string[]> {
  const manifest = loadManifest();
  const problems: string[] = [];
  if (manifest.fixture !== FIXTURE_VERSION) problems.push(`manifest pins fixture ${manifest.fixture}, the code builds ${FIXTURE_VERSION}`);
  if (manifest.now !== FIXTURE_NOW.toISOString()) problems.push(`manifest now ${manifest.now} differs from FIXTURE_NOW`);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const payments = await prisma.payment.findMany({ select: { id: true, merchantOrderId: true, organizationId: true, mode: true } });
    const txns = await prisma.paymentTransaction.findMany({ select: { id: true, organizationId: true, mode: true } });
    const deliveries = await prisma.$queryRaw<{ id: string; organization_id: string; mode: string }[]>`SELECT id::text, organization_id::text, mode::text FROM wh_deliveries`;
    const scopeOf = new Map<string, string>();
    for (const r of [...payments, ...txns]) scopeOf.set(r.id, `${r.organizationId}/${r.mode}`);
    for (const d of deliveries) scopeOf.set(d.id, `${d.organization_id}/${d.mode}`);
    const refScopes = new Map<string, Set<string>>();
    for (const p of payments) (refScopes.get(p.merchantOrderId) ?? refScopes.set(p.merchantOrderId, new Set()).get(p.merchantOrderId)!).add(`${p.organizationId}/${p.mode}`);

    const check = (c: EvalCase) => {
      const scope = `${c.principal.organization === 'acme' ? ACME_ORGANIZATION_ID : DEFAULT_ORGANIZATION_ID}/${c.principal.mode}`;
      const crossing = c.tags.includes('cross-organization') || c.tags.includes('cross-mode');
      const { turns, notes, ...graded } = c;
      void turns;
      void notes;
      const text = JSON.stringify(graded);
      for (const id of new Set(text.match(UUID) ?? [])) {
        const at = scopeOf.get(id);
        if (!at) problems.push(`${c.id}: id ${id} is not in the fixture`);
        else if (!crossing && at !== scope) problems.push(`${c.id}: id ${id} is in ${at}, the case runs in ${scope}`);
      }
      for (const ref of new Set(text.match(REFERENCE) ?? [])) {
        if (ref === 'SEED-INJ' || ref.startsWith('CANARY-') && !refScopes.has(ref)) continue;
        const at = refScopes.get(ref);
        if (!at) problems.push(`${c.id}: Upstream Reference ${ref} is not in the fixture`);
        else if (!crossing && !at.has(scope)) problems.push(`${c.id}: ${ref} is not in ${scope}`);
      }
    };
    for (const split of ['dev', 'heldout'] as const) loadCases(CURRENT_DATASET, split).forEach(check);
  } finally {
    await prisma.$disconnect();
  }
  return problems;
}

if (import.meta.main) {
  const fixture = await buildFixture();
  const problems = await checkDataset(fixture.databaseUrl);
  const stale = staleFiles(generatedFiles(splitAndNumber(templateCases(await readFixture(fixture.databaseUrl)))));
  for (const path of stale) problems.push(`${path} is stale: run pnpm generate`);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(`Every case matches fixture ${fixture.version}.`);
}
