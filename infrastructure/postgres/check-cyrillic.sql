\echo ----- WorkflowState -----
SELECT code, name FROM "WorkflowState" ORDER BY code;
\echo ----- RequestType -----
SELECT code, name FROM "RequestType" ORDER BY code;
\echo ----- Tenant -----
SELECT slug, name FROM "Tenant";
\echo ----- Brigade -----
SELECT code, name FROM "Brigade" ORDER BY code;
\echo ----- GeoZone -----
SELECT code, name FROM "GeoZone" ORDER BY code;
\echo ----- Role -----
SELECT code, name FROM "Role" ORDER BY code;
\echo ----- User -----
SELECT email, "fullName" FROM "User" WHERE "deletedAt" IS NULL ORDER BY email;
