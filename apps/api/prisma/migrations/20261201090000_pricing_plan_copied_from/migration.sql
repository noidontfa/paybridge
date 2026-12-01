-- Copy to Live (Test Mode ticket 08): a Live Pricing Plan copied from a Test
-- one remembers the Test Pricing Plan's id, so copying a Pricing Table copies
-- only the Pricing Plans that have no Live copy yet. It is a plain id, not a
-- foreign key: the copy keeps no link to the original, and later changes to
-- either never reach the other.

ALTER TABLE "chk_pricing_plans" ADD COLUMN "copied_from_id" UUID;

CREATE INDEX "chk_pricing_plans_org_mode_copied_from_idx" ON "chk_pricing_plans"("organization_id", "mode", "copied_from_id");
