-- =====================================================================
-- OPERA workflow v2: clean rebuild.
-- Изменения:
--   * Удалены CHANGE_BRIGADE (REASSIGN теперь action без отдельного состояния),
--     COMPLETED и PENDING_CLOSURE (объединены в DONE_BY_FIELD).
--   * CANCEL разрешён с любого активного состояния.
--   * REOPEN возможен из CLOSED (escape hatch).
--   * PAUSED и WAITING_CLIENT — parking-состояния с одним RESUME,
--     история возврата хранится в Request.statePausedFrom.
-- =====================================================================
BEGIN;

-- 1) Перевести все «живые» заявки на новые коды до удаления состояний
UPDATE "Request" SET "currentStateCode" = 'DONE_BY_FIELD'
 WHERE "currentStateCode" IN ('COMPLETED', 'PENDING_CLOSURE');

UPDATE "Request" SET "currentStateCode" = 'ASSIGNED'
 WHERE "currentStateCode" = 'CHANGE_BRIGADE';

UPDATE "RequestStatusHistory" SET "toState" = 'DONE_BY_FIELD'
 WHERE "toState" IN ('COMPLETED', 'PENDING_CLOSURE');
UPDATE "RequestStatusHistory" SET "fromState" = 'DONE_BY_FIELD'
 WHERE "fromState" IN ('COMPLETED', 'PENDING_CLOSURE');

UPDATE "RequestStatusHistory" SET "toState" = 'ASSIGNED'
 WHERE "toState" = 'CHANGE_BRIGADE';
UPDATE "RequestStatusHistory" SET "fromState" = 'ASSIGNED'
 WHERE "fromState" = 'CHANGE_BRIGADE';

-- 2) Полный сброс переходов и состояний единственного default-workflow
DO $$
DECLARE
    wf_id uuid;
BEGIN
    SELECT id INTO wf_id FROM "WorkflowDefinition" WHERE code = 'default' LIMIT 1;
    IF wf_id IS NULL THEN
        RAISE EXCEPTION 'default workflow not found';
    END IF;

    DELETE FROM "WorkflowTransition" WHERE "workflowId" = wf_id;
    DELETE FROM "WorkflowState"      WHERE "workflowId" = wf_id;

    -- 3) Создать состояния
    INSERT INTO "WorkflowState" (id, "workflowId", code, name, color, "isFinal") VALUES
      (gen_random_uuid(), wf_id, 'CREATED',         'Создана',                 '#90A4AE', false),
      (gen_random_uuid(), wf_id, 'ASSIGNED',        'Назначена',               '#42A5F5', false),
      (gen_random_uuid(), wf_id, 'ACCEPTED',        'Принята в работу',        '#1E88E5', false),
      (gen_random_uuid(), wf_id, 'EN_ROUTE',        'В пути',                  '#5C6BC0', false),
      (gen_random_uuid(), wf_id, 'ON_SITE',         'На объекте',              '#7E57C2', false),
      (gen_random_uuid(), wf_id, 'IN_PROGRESS',     'Выполняется',             '#FFA726', false),
      (gen_random_uuid(), wf_id, 'PAUSED',          'Приостановлена',          '#BDBDBD', false),
      (gen_random_uuid(), wf_id, 'WAITING_CLIENT',  'Ожидает клиента',         '#FFCA28', false),
      (gen_random_uuid(), wf_id, 'DONE_BY_FIELD',   'Готово (на проверке)',    '#66BB6A', false),
      (gen_random_uuid(), wf_id, 'CLOSED',          'Закрыта',                 '#43A047', true),
      (gen_random_uuid(), wf_id, 'CANCELLED',       'Отменена',                '#EF5350', true);

    -- 4) Создать переходы (from, event, to)
    --    REASSIGN всегда → ASSIGNED (с action в коде).
    --    RESUME из PAUSED/WAITING_CLIENT → IN_PROGRESS (а реально в коде учитывается statePausedFrom).
    INSERT INTO "WorkflowTransition" (id, "workflowId", "fromStateId", "toStateId", "eventCode")
    SELECT gen_random_uuid(), wf_id,
           (SELECT id FROM "WorkflowState" WHERE "workflowId" = wf_id AND code = t.f),
           (SELECT id FROM "WorkflowState" WHERE "workflowId" = wf_id AND code = t.t),
           t.e
    FROM (VALUES
      -- CREATED
      ('CREATED',         'ASSIGN',          'ASSIGNED'),
      ('CREATED',         'CANCEL',          'CANCELLED'),
      -- ASSIGNED
      ('ASSIGNED',        'ACCEPT',          'ACCEPTED'),
      ('ASSIGNED',        'REASSIGN',        'ASSIGNED'),
      ('ASSIGNED',        'CANCEL',          'CANCELLED'),
      -- ACCEPTED
      ('ACCEPTED',        'DEPART',          'EN_ROUTE'),
      ('ACCEPTED',        'ARRIVE_DIRECTLY', 'ON_SITE'),
      ('ACCEPTED',        'PAUSE',           'PAUSED'),
      ('ACCEPTED',        'REASSIGN',        'ASSIGNED'),
      ('ACCEPTED',        'CANCEL',          'CANCELLED'),
      -- EN_ROUTE
      ('EN_ROUTE',        'ARRIVE',          'ON_SITE'),
      ('EN_ROUTE',        'PAUSE',           'PAUSED'),
      ('EN_ROUTE',        'REASSIGN',        'ASSIGNED'),
      ('EN_ROUTE',        'CANCEL',          'CANCELLED'),
      -- ON_SITE
      ('ON_SITE',         'START_WORK',      'IN_PROGRESS'),
      ('ON_SITE',         'WAIT_CLIENT',     'WAITING_CLIENT'),
      ('ON_SITE',         'PAUSE',           'PAUSED'),
      ('ON_SITE',         'REASSIGN',        'ASSIGNED'),
      ('ON_SITE',         'CANCEL',          'CANCELLED'),
      -- IN_PROGRESS
      ('IN_PROGRESS',     'WAIT_CLIENT',     'WAITING_CLIENT'),
      ('IN_PROGRESS',     'PAUSE',           'PAUSED'),
      ('IN_PROGRESS',     'COMPLETE',        'DONE_BY_FIELD'),
      ('IN_PROGRESS',     'REASSIGN',        'ASSIGNED'),
      ('IN_PROGRESS',     'CANCEL',          'CANCELLED'),
      -- PAUSED
      ('PAUSED',          'RESUME',          'IN_PROGRESS'),
      ('PAUSED',          'REASSIGN',        'ASSIGNED'),
      ('PAUSED',          'CANCEL',          'CANCELLED'),
      -- WAITING_CLIENT
      ('WAITING_CLIENT',  'RESUME',          'IN_PROGRESS'),
      ('WAITING_CLIENT',  'REASSIGN',        'ASSIGNED'),
      ('WAITING_CLIENT',  'CANCEL',          'CANCELLED'),
      -- DONE_BY_FIELD
      ('DONE_BY_FIELD',   'APPROVE_CLOSE',   'CLOSED'),
      ('DONE_BY_FIELD',   'REJECT_RESULT',   'IN_PROGRESS'),
      ('DONE_BY_FIELD',   'CANCEL',          'CANCELLED'),
      -- CLOSED → REOPEN
      ('CLOSED',          'REOPEN',          'IN_PROGRESS')
    ) AS t(f, e, t);

    -- 5) Обновить initialStateCode
    UPDATE "WorkflowDefinition" SET "initialStateCode" = 'CREATED' WHERE id = wf_id;
END $$;

-- 6) Проверка
SELECT '— states —' AS info;
SELECT s.code, s.name, s."isFinal" FROM "WorkflowState" s ORDER BY s.code;
SELECT '— transitions —' AS info;
SELECT fs.code AS from_state, wt."eventCode" AS event, ts.code AS to_state
  FROM "WorkflowTransition" wt
  JOIN "WorkflowState" fs ON fs.id = wt."fromStateId"
  JOIN "WorkflowState" ts ON ts.id = wt."toStateId"
 ORDER BY fs.code, wt."eventCode";

COMMIT;
