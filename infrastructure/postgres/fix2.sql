-- Delete test user
DELETE FROM "UserRole" WHERE "userId" IN (SELECT id FROM "User" WHERE email = 'test@opera.local');
DELETE FROM "User" WHERE email = 'test@opera.local';

-- Fix request titles (some were created via PowerShell and got corrupted)
UPDATE "Request" SET title = 'Авария ВОЛС, ул. Ленина 12' WHERE number = 'REQ-2026-000001';
UPDATE "Request" SET title = 'Авария ВОЛС, ул. Кирова 45' WHERE number = 'REQ-2026-000002';
UPDATE "Request" SET title = 'Подключение абонента, пр. Победы 8' WHERE number = 'REQ-2026-000003';
UPDATE "Request" SET title = 'Подключение абонента, ул. Гагарина 22' WHERE number = 'REQ-2026-000004';
UPDATE "Request" SET title = 'Профилактика магистрали Симферополь-Севастополь' WHERE number = 'REQ-2026-000005';
UPDATE "Request" SET title = 'Тест клиента и бригады', "clientName" = 'Иванов И.И.', "clientObject" = 'Офис на Ленина 5' WHERE number = 'REQ-2026-000014';

SELECT number, title, "currentStateCode" FROM "Request" ORDER BY number;
