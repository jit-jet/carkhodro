CREATE TYPE "Storefront" AS ENUM ('RETAIL', 'WHOLESALE');

ALTER TABLE "orders" ADD COLUMN "storefront" "Storefront";
ALTER TABLE "stock_notifications" ADD COLUMN "storefront" "Storefront" NOT NULL DEFAULT 'WHOLESALE';

CREATE TABLE "login_transfers" (
    "digest" TEXT PRIMARY KEY,
    "user_id" TEXT NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "target" "Storefront" NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL
);

-- Carry over contact details without sharing uploaded assets across brands.
INSERT INTO "site_settings" ("id", "retail_phone_1", "retail_phone_2", "email", "address", "working_hours", "admin_sms_notification_phone", "updated_at")
SELECT 2, "retail_phone_1", "retail_phone_2", "email", "address", "working_hours", "admin_sms_notification_phone", CURRENT_TIMESTAMP
FROM "site_settings" WHERE "id" = 1 ON CONFLICT ("id") DO NOTHING;
