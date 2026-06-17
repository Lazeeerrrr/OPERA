-- =====================================================================
-- OPERA workflow v3 — финальная модель строго по согласованной спецификации.
--
-- Изменения относительно v2:
--   * Удалены REASSIGN из всех состояний (переназначение делается через
--     /assign endpoint без перехода state).
--   * Удалено ARRIVE_DIRECTLY (ACCEPTED → ON_SITE).
--   * Удалено WAIT_CLIENT из ON_SITE (только из IN_PROGRESS).
--   * Удалено REOPEN (CLOSED — финальное состояние).
--   * Удалено CANCEL из CREATED (отмена только с ASSIGNED и позже).
--   * Из PAUSED — 4 явных RESUME-перехода: в ACCEPTED, EN_ROUTE, ON_SITE,
--     IN_PROGRESS (пользователь сам выбирает, куда вернуться).
-- =====================================================================
BEGIN;

DO $$
DECLARE wf_id uuid;
BEGIN
  SELECT id INTO wf_id FROM "WorkflowDefinition" WHERE code = 'default' LIMIT 1;
  IF wf_id IS NULL THEN RAISE EXCEPTION 'default workflow not found'; END IF;

  DELETE FROM "WorkflowTransition" WHERE "workflowId" = wf_id;

  INSERT INTO "WorkflowTransition" (id, "workflowId", "fromStateId", "toStateId", "eventCode")
  SELECT gen_random_uuid(), wf_id,
         (SELECT id FROM "WorkflowState" WHERE "workflowId" = wf_id AND code = t.f),
         (SELECT id FROM "WorkflowState" WHERE "workflowId" = wf_id AND code = t.t),
         t.e
  FROM (VALUES
    -- CREATED: только назначение (отмена с этого состояния не положена)
    ('CREATED',        'ASSIGN',             'ASSIGNED'),

    -- ASSIGNED
    ('ASSIGNED',       'ACCEPT',             'ACCEPTED'),
    ('ASSIGNED',       'CANCEL',             'CANCELLED'),

    -- ACCEPTED
    ('ACCEPTED',       'DEPART',             'EN_ROUTE'),
    ('ACCEPTED',       'PAUSE',              'PAUSED'),
    ('ACCEPTED',       'CANCEL',             'CANCELLED'),

    -- EN_ROUTE
    ('EN_ROUTE',       'ARRIVE',             'ON_SITE'),
    ('EN_ROUTE',       'PAUSE',              'PAUSED'),
    ('EN_ROUTE',       'CANCEL',             'CANCELLED'),

    -- ON_SITE
    ('ON_SITE',        'START_WORK',         'IN_PROGRESS'),
    ('ON_SITE',        'PAUSE',              'PAUSED'),
    ('ON_SITE',        'CANCEL',             'CANCELLED'),

    -- IN_PROGRESS
    ('IN_PROGRESS',    'WAIT_CLIENT',        'WAITING_CLIENT'),
    ('IN_PROGRESS',    'PAUSE',              'PAUSED'),
    ('IN_PROGRESS',    'COMPLETE',           'DONE_BY_FIELD'),
    ('IN_PROGRESS',    'CANCEL',             'CANCELLED'),

    -- PAUSED — выбор куда возвращаться
    ('PAUSED',         'RESUME_TO_ACCEPTED', 'ACCEPTED'),
    ('PAUSED',         'RESUME_TO_EN_ROUTE', 'EN_ROUTE'),
    ('PAUSED',         'RESUME_TO_ON_SITE',  'ON_SITE'),
    ('PAUSED',         'RESUME',             'IN_PROGRESS'),
    ('PAUSED',         'CANCEL',             'CANCELLED'),

    -- WAITING_CLIENT
    ('WAITING_CLIENT', 'RESUME',             'IN_PROGRESS'),
    ('WAITING_CLIENT', 'PAUSE',              'PAUSED'),
    ('WAITING_CLIENT', 'CANCEL',             'CANCELLED'),

    -- DONE_BY_FIELD — менеджерская стадия
    ('DONE_BY_FIELD',  'APPROVE_CLOSE',      'CLOSED'),
    ('DONE_BY_FIELD',  'REJECT_RESULT',      'IN_PROGRESS'),
    ('DONE_BY_FIELD',  'CANCEL',             'CANCELLED')

    -- CLOSED и CANCELLED — финальные: переходов нет
  ) AS t(f, e, t);
END $$;

SELECT fs.code AS from_state, wt."eventCode" AS event, ts.code AS to_state
  FROM "WorkflowTransition" wt
  JOIN "WorkflowState" fs ON fs.id = wt."fromStateId"
  JOIN "WorkflowState" ts ON ts.id = wt."toStateId"
 ORDER BY fs.code, wt."eventCode";

COMMIT;
