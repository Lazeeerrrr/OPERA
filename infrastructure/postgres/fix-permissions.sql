-- Добавляем request:create и dispatch:assign для Руководителя (BRIGADIER)
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r.id, p.id
FROM "Role" r, "Permission" p
WHERE r.code = 'BRIGADIER' AND p.code IN ('requests:request:create', 'dispatch:assign', 'dispatch:brigade:write', 'reports:report:run', 'analytics:dashboard:read')
ON CONFLICT DO NOTHING;

-- Добавляем request:create для TENANT_ADMIN (если нет)
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r.id, p.id
FROM "Role" r, "Permission" p
WHERE r.code = 'TENANT_ADMIN' AND p.code = 'requests:request:create'
ON CONFLICT DO NOTHING;

-- Проверка
SELECT r.code AS role, string_agg(p.code, ', ' ORDER BY p.code) AS permissions
FROM "RolePermission" rp
JOIN "Role" r ON r.id = rp."roleId"
JOIN "Permission" p ON p.id = rp."permissionId"
WHERE r.code IN ('BRIGADIER', 'TENANT_ADMIN', 'DISPATCHER')
GROUP BY r.code
ORDER BY r.code;
