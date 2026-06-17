// =========================================================================
// OPERA — словари локализованных лейблов состояний и событий workflow v2.
// =========================================================================

export const STATE_LABELS: Record<string, string> = {
  CREATED:        'Создана',
  ASSIGNED:       'Назначена',
  ACCEPTED:       'Принята в работу',
  EN_ROUTE:       'В пути',
  ON_SITE:        'На объекте',
  IN_PROGRESS:    'Выполняется',
  PAUSED:         'Приостановлена',
  WAITING_CLIENT: 'Ожидает клиента',
  DONE_BY_FIELD:  'Готово (на проверке)',
  CLOSED:         'Закрыта',
  CANCELLED:      'Отменена',
};

export function stateLabel(code: string): string {
  return STATE_LABELS[code] ?? code;
}

export const STATE_COLORS: Record<string, string> = {
  CREATED:        '#94A3B8',
  ASSIGNED:       '#3B82F6',
  ACCEPTED:       '#0EA5E9',
  EN_ROUTE:       '#6366F1',
  ON_SITE:        '#8B5CF6',
  IN_PROGRESS:    '#F59E0B',
  PAUSED:         '#A1A1AA',
  WAITING_CLIENT: '#FBBF24',
  DONE_BY_FIELD:  '#10B981',
  CLOSED:         '#16A34A',
  CANCELLED:      '#EF4444',
};

export function stateColor(code: string): string {
  return STATE_COLORS[code] ?? '#94A3B8';
}

// -------------------------------------------------------------------------
// События workflow (имена кнопок)
// -------------------------------------------------------------------------
export const EVENT_LABELS: Record<string, string> = {
  ASSIGN:             'Назначить',
  CANCEL:             'Отменить заявку',
  ACCEPT:             'Принять в работу',
  DEPART:             'Выехать',
  ARRIVE:             'Прибыл на объект',
  START_WORK:         'Начать работу',
  PAUSE:              'Поставить на паузу',
  RESUME:             'Продолжить работу',
  RESUME_TO_ACCEPTED: 'Вернуться к приёму',
  RESUME_TO_EN_ROUTE: 'Возобновить поездку',
  RESUME_TO_ON_SITE:  'Вернуться на объект',
  WAIT_CLIENT:        'Ожидать клиента',
  COMPLETE:           'Доложить о готовности',
  APPROVE_CLOSE:      'Подтвердить и закрыть',
  REJECT_RESULT:      'Вернуть на доработку',
  // legacy / редко: оставлены для совместимости со старой историей
  REASSIGN:           'Переназначение',
  REOPEN:             'Переоткрыть',
  RESCHEDULE:         'Перенос выезда',
  DEADLINE_SET:       'Крайний срок',
};

export function eventLabel(code: string): string {
  return EVENT_LABELS[code] ?? code;
}

// -------------------------------------------------------------------------
// Приоритеты
// -------------------------------------------------------------------------
export const PRIORITY_LABELS: Record<string, string> = {
  LOW:       'Низкий',
  NORMAL:    'Обычный',
  HIGH:      'Высокий',
  CRITICAL:  'Критичный',
  EMERGENCY: 'Экстренный',
};

export function priorityLabel(code: string): string {
  return PRIORITY_LABELS[code] ?? code;
}

// -------------------------------------------------------------------------
// Подсказки к каждому состоянию — что значит, что делать дальше.
// -------------------------------------------------------------------------
export const STATE_HINTS: Record<string, string> = {
  CREATED:        'Заявка создана и ждёт назначения подразделения/исполнителя.',
  ASSIGNED:       'Бригада/исполнитель назначены. Ждём, пока исполнитель примет заявку в работу.',
  ACCEPTED:       'Исполнитель подтвердил, что взял заявку. Готов к выезду или работе.',
  EN_ROUTE:       'Исполнитель в пути к объекту.',
  ON_SITE:        'Исполнитель прибыл на объект. Может начать работу или ждать клиента.',
  IN_PROGRESS:    'Работы выполняются.',
  PAUSED:         'Работы временно приостановлены. При возобновлении вернёмся туда, где остановились.',
  WAITING_CLIENT: 'Ждём действий или решения клиента. При возобновлении продолжаем с того же шага.',
  DONE_BY_FIELD:  'Исполнитель доложил о выполнении. Менеджер должен проверить и подтвердить закрытие либо вернуть на доработку.',
  CLOSED:         'Заявка успешно закрыта. Можно переоткрыть, если возникла рекламация.',
  CANCELLED:      'Заявка отменена. Финальное состояние, изменения невозможны.',
};

export function stateHint(code: string): string | undefined {
  return STATE_HINTS[code];
}
