-- Переименовываем роли на русский
UPDATE "Role" SET name = 'Администратор', description = 'Полный доступ: пользователи, workflow, настройки, все заявки' WHERE code = 'SYSTEM_ADMIN';
UPDATE "Role" SET name = 'Менеджер', description = 'Все заявки, отчёты, аналитика, назначение подразделений. Без управления пользователями и workflow' WHERE code = 'TENANT_ADMIN';
UPDATE "Role" SET name = 'Менеджер', description = 'Создание/назначение заявок, отчёты, аналитика, карта' WHERE code = 'DISPATCHER';
UPDATE "Role" SET name = 'Руководитель', description = 'Просмотр всех заявок, смена исполнителей, аналитика. Без управления пользователями и workflow' WHERE code = 'BRIGADIER';
UPDATE "Role" SET name = 'Исполнитель', description = 'Просмотр заявок своего подразделения, карта, профиль' WHERE code = 'FIELD';
UPDATE "Role" SET name = 'Наблюдатель', description = 'Только просмотр аналитики и дашбордов' WHERE code = 'OBSERVER';

SELECT code, name, description FROM "Role" ORDER BY code;
