-- The Test Gateway (ADR 0012): its own records of the attempts started at it
-- and the outcome a tester chose for each, and a Test Mode Gateway Connection
-- to it for every existing Organization.

-- CreateTable
CREATE TABLE "core_test_gateway_attempts" (
    "attempt_key" UUID NOT NULL,
    "amount" TEXT,
    "return_url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paid_amount" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "core_test_gateway_attempts_pkey" PRIMARY KEY ("attempt_key")
);

-- Every existing Organization gets an enabled Test Gateway Connection in Test
-- Mode. Its secret is generated and encrypted by the API when it starts
-- (`ProvisionTestGateway`), since SQL cannot reach the credential keys.
INSERT INTO "core_gateway_connections" ("id", "organization_id", "mode", "gateway_id", "enabled", "updated_at")
SELECT gen_random_uuid(), o."id", 'TEST', 'test', true, CURRENT_TIMESTAMP
FROM "iam_organizations" o
ON CONFLICT DO NOTHING;
