UPDATE "Request" SET title = 'Тестовая заявка №1' WHERE number = 'REQ-2026-000006';
UPDATE "Request" SET title = 'Тестовая заявка №2' WHERE number = 'REQ-2026-000007';
UPDATE "Request" SET title = 'Тестовая заявка №3' WHERE number = 'REQ-2026-000008';
UPDATE "Request" SET title = 'Тестовая заявка №4' WHERE number = 'REQ-2026-000009';
UPDATE "Request" SET title = 'Тестовая заявка №5' WHERE number = 'REQ-2026-000010';
UPDATE "Request" SET title = 'Тестовая заявка №6' WHERE number = 'REQ-2026-000011';
UPDATE "Request" SET title = 'Тестовая заявка №7' WHERE number = 'REQ-2026-000012';

-- Delete garbage request
DELETE FROM "RequestStatusHistory" WHERE "requestId" IN (SELECT id FROM "Request" WHERE number = 'REQ-2026-000013');
DELETE FROM "Comment" WHERE "requestId" IN (SELECT id FROM "Request" WHERE number = 'REQ-2026-000013');
DELETE FROM "Request" WHERE number = 'REQ-2026-000013';
