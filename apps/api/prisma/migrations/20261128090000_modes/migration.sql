-- Modes (ADR 0011): every Mode-owned row belongs to Live or Test. Everything
-- that exists before Modes is Live, so each new column is backfilled LIVE by
-- its default. Uniqueness that was per Organization becomes per Organization
-- and Mode: the Upstream Reference, Gateway Connections, the webhook inbox
-- dedupe key and idempotency keys.
-- CreateEnum
CREATE TYPE "iam_mode" AS ENUM ('LIVE', 'TEST');

-- DropIndex
DROP INDEX "core_gateway_connections_org_gateway_uq";

-- DropIndex
DROP INDEX "core_payments_org_merchant_order_id_uq";

-- DropIndex
DROP INDEX "core_webhook_inbox_org_gateway_dedupe_uq";

-- AlterTable
ALTER TABLE "chk_checkout_sessions" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "chk_pricing_plans" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "chk_pricing_tables" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_gateway_connections" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_gateway_raw_responses" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_idempotency_keys" DROP CONSTRAINT "core_idempotency_keys_pkey",
ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE',
ADD CONSTRAINT "core_idempotency_keys_pkey" PRIMARY KEY ("organization_id", "mode", "key");

-- AlterTable
ALTER TABLE "core_outbox_events" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_payment_transactions" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_payments" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_refunds" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_status_transitions" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "core_webhook_inbox" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "iam_api_keys" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "iam_publishable_keys" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "wh_deliveries" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "wh_delivery_attempts" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "wh_endpoints" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- CreateIndex
CREATE UNIQUE INDEX "core_gateway_connections_org_gateway_uq" ON "core_gateway_connections"("organization_id", "mode", "gateway_id");

-- CreateIndex
CREATE UNIQUE INDEX "core_payments_org_merchant_order_id_uq" ON "core_payments"("organization_id", "mode", "merchant_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "core_webhook_inbox_org_gateway_dedupe_uq" ON "core_webhook_inbox"("organization_id", "mode", "gateway_id", "dedupe_key");


-- AlterTable
ALTER TABLE "chk_pricing_table_plans" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';

-- AlterTable
ALTER TABLE "wh_secret_rolls" ADD COLUMN     "mode" "iam_mode" NOT NULL DEFAULT 'LIVE';
