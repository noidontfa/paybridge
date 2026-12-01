-- Payment Core owns the Test Gateway's records (table ownership convention):
-- each row belongs to its attempt, in the attempt's Organization and Mode.

-- Records of attempts that do not exist have no scope.
DELETE FROM "core_test_gateway_attempts" a
WHERE NOT EXISTS (
  SELECT 1 FROM "core_payment_transactions" t WHERE t."id" = a."attempt_key"
);

-- AlterTable
ALTER TABLE "core_test_gateway_attempts"
  ADD COLUMN "organization_id" UUID,
  ADD COLUMN "mode" "iam_mode";

UPDATE "core_test_gateway_attempts" a
SET "organization_id" = t."organization_id", "mode" = t."mode"
FROM "core_payment_transactions" t
WHERE t."id" = a."attempt_key";

ALTER TABLE "core_test_gateway_attempts"
  ALTER COLUMN "organization_id" SET NOT NULL,
  ALTER COLUMN "mode" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "core_test_gateway_attempts" ADD CONSTRAINT "core_test_gateway_attempts_attempt_key_fkey" FOREIGN KEY ("attempt_key") REFERENCES "core_payment_transactions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
