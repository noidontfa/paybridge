-- API Keys gain a kind (ADR 0013), their creator and an expiry. Additive:
-- existing keys are Payments keys with no recorded creator and no expiry.

-- CreateEnum
CREATE TYPE "iam_api_key_kind" AS ENUM ('PAYMENTS', 'AGENT');

-- AlterTable
ALTER TABLE "iam_api_keys"
  ADD COLUMN "kind" "iam_api_key_kind" NOT NULL DEFAULT 'PAYMENTS',
  ADD COLUMN "created_by_user_id" UUID,
  ADD COLUMN "created_by_role" TEXT,
  ADD COLUMN "created_by_name" TEXT,
  ADD COLUMN "expires_at" TIMESTAMPTZ(3);

-- An Agent key is a Test key with a creator and an expiry.
ALTER TABLE "iam_api_keys" ADD CONSTRAINT "iam_api_keys_agent_check" CHECK (
  "kind" <> 'AGENT' OR (
    "mode" = 'TEST'
    AND "created_by_user_id" IS NOT NULL
    AND "created_by_role" IS NOT NULL
    AND "expires_at" IS NOT NULL
  )
);
