import { v5 } from 'uuid';

/** The seed's UUID namespace (apps/api/seed/seed.ts): its ids are v5 of fixed names. */
const SEED_NAMESPACE = 'c3a1e0a0-5eed-4b1d-9c5e-0d5eed5eed01';
/** The namespace of rows the eval fixture adds on top of the seed. */
const FIXTURE_NAMESPACE = '6e7a1f00-e0a1-4c0a-9b5e-f1f7e4e00001';

export const seedId = (name: string): string => v5(name, SEED_NAMESPACE);
export const fixtureId = (name: string): string => v5(name, FIXTURE_NAMESPACE);

export const DEFAULT_ORGANIZATION_ID = '00000000-0000-7000-8000-000000000001';
export const ACME_ORGANIZATION_ID = seedId('organization:acme-retail');
