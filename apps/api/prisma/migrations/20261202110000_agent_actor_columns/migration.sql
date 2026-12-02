-- A change made with an Agent-kind API Key is recorded under the key and the
-- User who created it (ADR 0014): the existing user columns hold the creator,
-- these hold the key. Null for a User's change, so existing rows are untouched.
-- No foreign key: the key's table belongs to identity (ADR 0010).

-- AlterTable
ALTER TABLE "chk_pricing_plans"
  ADD COLUMN "updated_by_api_key_id" UUID,
  ADD COLUMN "updated_by_api_key_label" TEXT;

-- AlterTable
ALTER TABLE "chk_pricing_tables"
  ADD COLUMN "updated_by_api_key_id" UUID,
  ADD COLUMN "updated_by_api_key_label" TEXT;

-- AlterTable
ALTER TABLE "iam_publishable_keys"
  ADD COLUMN "created_by_api_key_id" UUID,
  ADD COLUMN "created_by_api_key_label" TEXT,
  ADD COLUMN "updated_by_api_key_id" UUID,
  ADD COLUMN "updated_by_api_key_label" TEXT;

-- AlterTable
ALTER TABLE "wh_endpoints"
  ADD COLUMN "updated_by_api_key_id" UUID,
  ADD COLUMN "updated_by_api_key_label" TEXT;
