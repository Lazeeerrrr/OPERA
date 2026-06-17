-- Fix workflow state names (were corrupted by PowerShell encoding)
UPDATE "WorkflowState" SET name = 'Создана' WHERE code = 'CREATED';
UPDATE "WorkflowState" SET name = 'Назначена' WHERE code = 'ASSIGNED';
UPDATE "WorkflowState" SET name = 'В пути' WHERE code = 'EN_ROUTE';
UPDATE "WorkflowState" SET name = 'В работе' WHERE code = 'IN_PROGRESS';
UPDATE "WorkflowState" SET name = 'Ожидает клиента' WHERE code = 'WAITING_CLIENT';
UPDATE "WorkflowState" SET name = 'Исполнена' WHERE code = 'COMPLETED';
UPDATE "WorkflowState" SET name = 'Ожидает подтверждения закрытия' WHERE code = 'PENDING_CLOSURE';
UPDATE "WorkflowState" SET name = 'Смена подразделения' WHERE code = 'CHANGE_BRIGADE';
UPDATE "WorkflowState" SET name = 'Закрыта' WHERE code = 'CLOSED';
UPDATE "WorkflowState" SET name = 'Отменена' WHERE code = 'CANCELLED';

-- Fix workflow definition name
UPDATE "WorkflowDefinition" SET name = 'Стандартный жизненный цикл заявки' WHERE code = 'default';

-- Fix request type names
UPDATE "RequestType" SET name = 'Авария ВОЛС' WHERE code = 'AVARY_VOLS';
UPDATE "RequestType" SET name = 'Подключение абонента' WHERE code = 'INSTALL';

-- Fix tenant name
UPDATE "Tenant" SET name = 'ООО «Связь-Крым» (демо)' WHERE slug = 'telecom-demo';

-- Fix user names
UPDATE "User" SET "fullName" = 'Системный администратор' WHERE email = 'admin@opera.local';
UPDATE "User" SET "fullName" = 'Анна Петрова' WHERE email = 'dispatcher@opera.local';
UPDATE "User" SET "fullName" = 'Иван Иванов' WHERE email = 'brigadier@opera.local';
UPDATE "User" SET "fullName" = 'Сергей Сидоров' WHERE email = 'field@opera.local';

-- Fix brigade name
UPDATE "Brigade" SET name = 'Бригада №1 (центр)' WHERE code = 'BR-01';

-- Fix geozone name
UPDATE "GeoZone" SET name = 'Симферополь — центр' WHERE code = 'SIMF-CENTER';

-- Fix role names
UPDATE "Role" SET name = 'Системный администратор' WHERE code = 'SYSTEM_ADMIN';
UPDATE "Role" SET name = 'Администратор организации' WHERE code = 'TENANT_ADMIN';
UPDATE "Role" SET name = 'Диспетчер' WHERE code = 'DISPATCHER';
UPDATE "Role" SET name = 'Бригадир' WHERE code = 'BRIGADIER';
UPDATE "Role" SET name = 'Полевой сотрудник' WHERE code = 'FIELD';
UPDATE "Role" SET name = 'Наблюдатель' WHERE code = 'OBSERVER';

-- Verify
SELECT code, name FROM "WorkflowState" ORDER BY code;
SELECT code, name FROM "RequestType" ORDER BY code;
SELECT "fullName", email FROM "User" ORDER BY email;
