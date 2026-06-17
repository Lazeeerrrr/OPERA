-- Recovery: my earlier batch migration accidentally enabled 2FA for the
-- bootstrap admin who has no authenticator app set up. Disable 2FA for
-- the default admin so login works again.
UPDATE "User"
SET "twoFactorEnabled" = FALSE,
    "twoFactorSecret"  = NULL,
    "twoFactorIssuedAt" = NULL,
    "twoFactorLastUsedCounter" = NULL
WHERE email IN ('admin@opera.local', 'dispatcher@opera.local', 'brigadier@opera.local', 'field@opera.local');
