UPDATE "WorkflowState" SET name = 'Создана'                WHERE code = 'CREATED';
UPDATE "WorkflowState" SET name = 'Назначена'              WHERE code = 'ASSIGNED';
UPDATE "WorkflowState" SET name = 'Принята в работу'       WHERE code = 'ACCEPTED';
UPDATE "WorkflowState" SET name = 'В пути'                 WHERE code = 'EN_ROUTE';
UPDATE "WorkflowState" SET name = 'На объекте'             WHERE code = 'ON_SITE';
UPDATE "WorkflowState" SET name = 'Выполняется'            WHERE code = 'IN_PROGRESS';
UPDATE "WorkflowState" SET name = 'Приостановлена'         WHERE code = 'PAUSED';
UPDATE "WorkflowState" SET name = 'Ожидает клиента'        WHERE code = 'WAITING_CLIENT';
UPDATE "WorkflowState" SET name = 'Готово (на проверке)'   WHERE code = 'DONE_BY_FIELD';
UPDATE "WorkflowState" SET name = 'Закрыта'                WHERE code = 'CLOSED';
UPDATE "WorkflowState" SET name = 'Отменена'               WHERE code = 'CANCELLED';

SELECT code, name FROM "WorkflowState" ORDER BY code;
