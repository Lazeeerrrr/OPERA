SELECT 'admin' as kind, "tenantId" FROM "User" WHERE email = 'admin@opera.local'
UNION ALL
SELECT 'zone', "tenantId" FROM "GeoZone";
