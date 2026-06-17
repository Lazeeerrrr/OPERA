-- After switching to "issue = enable" logic, mark existing users with issued
-- 2FA QR as actually enabled. Skips users without secret.
UPDATE "User"
SET "twoFactorEnabled" = TRUE
WHERE "twoFactorSecret" IS NOT NULL
  AND "twoFactorEnabled" = FALSE;
