-- Existing users were created before email verification field existed.
-- Mark them as verified so they can still log in.
UPDATE "User" SET "emailVerified" = TRUE WHERE "emailVerified" = FALSE;
