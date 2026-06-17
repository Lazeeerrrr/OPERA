/**
 * Описание встроенных отраслевых шаблонов.
 * При создании тенанта или прохождении онбординга администратор выбирает один
 * из шаблонов — платформа автоматически разворачивает соответствующие типы
 * заявок, workflow, роли и применяет терминологию и цветовую схему интерфейса.
 *
 * Структура расширяема: можно добавить новый шаблон без изменения кода
 * фронтенда — он подгружает конфигурацию по API.
 */

export interface IndustryWorkflowState {
  code: string;
  name: string;
  color: string;
  isFinal?: boolean;
  description?: string;
}

export interface IndustryWorkflowTransition {
  fromState: string;
  toState: string;
  event: string;
  /** Если указано — переход доступен только перечисленным ролям. */
  requiredRoles?: string[];
}

export interface IndustryRequestType {
  code: string;
  name: string;
  color: string;
  slaResponseMin: number;
  slaResolveMin: number;
}

export interface IndustryCustomField {
  code: string;
  label: string;
  fieldType: 'text' | 'number' | 'select' | 'boolean' | 'date';
  isRequired: boolean;
  options?: string[];
  helpText?: string;
}

export interface IndustryRole {
  code: string;
  name: string;
  description: string;
  permissions: string[];
}

export interface IndustryTerminology {
  request: { singular: string; plural: string };
  manager: string;
  field: string;
  brigade: { singular: string; plural: string };
  newRequestAction: string;
}

export interface IndustryTemplate {
  code: string;
  name: string;
  /** Эмодзи или ключ Material Icons (например, 'cell_tower'). */
  icon: string;
  description: string;
  longDescription: string;
  /** Основной цвет акцентов интерфейса (HEX). */
  accentColor: string;
  /** Дополнительный цвет акцентов. */
  secondaryColor: string;
  terminology: IndustryTerminology;
  defaultWorkflowStates: IndustryWorkflowState[];
  defaultWorkflowTransitions: IndustryWorkflowTransition[];
  defaultRequestTypes: IndustryRequestType[];
  defaultCustomFields: IndustryCustomField[];
  suggestedRoles: IndustryRole[];
}

// =============================================================================
//  Вспомогательные наборы
// =============================================================================

const STANDARD_OPERATIONAL_PERMISSIONS = [
  'requests:request:read',
  'requests:request:create',
  'requests:request:update',
  'requests:request:transition',
  'requests:comment:write',
  'requests:attachment:write',
  'dispatch:assign',
  'dispatch:brigade:read',
];

const FIELD_PERMISSIONS = [
  'requests:request:read',
  'requests:request:transition',
  'requests:comment:write',
  'requests:attachment:write',
  'timing:entry:write',
];

// =============================================================================
//  Шаблоны отраслей
// =============================================================================

export const INDUSTRY_TEMPLATES: Record<string, IndustryTemplate> = {
  // ---------------------------------------------------------------------------
  telecom: {
    code: 'telecom',
    name: 'Операторы связи',
    icon: 'cell_tower',
    description: 'Аварии ВОЛС, подключения абонентов, профилактика магистралей и оборудования.',
    longDescription:
      'Платформа адаптируется для технических служб операторов фиксированной и мобильной связи: ' +
      'термины «технический выезд», поля «Клиентский ID» и «Оборудование», синие акценты.',
    accentColor: '#1E88E5',
    secondaryColor: '#0EA5E9',
    terminology: {
      request: { singular: 'Технический выезд', plural: 'Технические выезды' },
      manager: 'Диспетчер',
      field: 'Инженер',
      brigade: { singular: 'Бригада', plural: 'Бригады' },
      newRequestAction: 'Новый выезд',
    },
    defaultWorkflowStates: [
      { code: 'CREATED',        name: 'Создана',           color: '#90A4AE' },
      { code: 'ASSIGNED',       name: 'Назначена',         color: '#42A5F5' },
      { code: 'EN_ROUTE',       name: 'В пути',            color: '#5C6BC0' },
      { code: 'ON_SITE',        name: 'На объекте',        color: '#26A69A' },
      { code: 'IN_PROGRESS',    name: 'В работе',          color: '#FFA726' },
      { code: 'WAITING_CLIENT', name: 'Ожидает клиента',   color: '#FFCA28' },
      { code: 'COMPLETED',      name: 'Исполнена',         color: '#66BB6A' },
      { code: 'CLOSED',         name: 'Закрыта',           color: '#43A047', isFinal: true },
      { code: 'CANCELLED',      name: 'Отменена',          color: '#EF5350', isFinal: true },
    ],
    defaultWorkflowTransitions: [
      { fromState: 'CREATED', toState: 'ASSIGNED',  event: 'ASSIGN', requiredRoles: ['DISPATCHER'] },
      { fromState: 'ASSIGNED', toState: 'EN_ROUTE', event: 'DEPART' },
      { fromState: 'EN_ROUTE', toState: 'ON_SITE',  event: 'ARRIVE' },
      { fromState: 'ON_SITE', toState: 'IN_PROGRESS', event: 'START_WORK' },
      { fromState: 'IN_PROGRESS', toState: 'WAITING_CLIENT', event: 'WAIT_CLIENT' },
      { fromState: 'WAITING_CLIENT', toState: 'IN_PROGRESS', event: 'RESUME' },
      { fromState: 'IN_PROGRESS', toState: 'COMPLETED', event: 'COMPLETE' },
      { fromState: 'COMPLETED', toState: 'CLOSED', event: 'APPROVE_CLOSE', requiredRoles: ['DISPATCHER'] },
      { fromState: 'CREATED', toState: 'CANCELLED', event: 'CANCEL', requiredRoles: ['DISPATCHER'] },
      { fromState: 'ASSIGNED', toState: 'CANCELLED', event: 'CANCEL', requiredRoles: ['DISPATCHER'] },
    ],
    defaultRequestTypes: [
      { code: 'AVARY_VOLS',  name: 'Авария ВОЛС',         color: '#E53935', slaResponseMin: 15,  slaResolveMin: 240 },
      { code: 'INSTALL',     name: 'Подключение абонента', color: '#1E88E5', slaResponseMin: 120, slaResolveMin: 1440 },
      { code: 'MAINTENANCE', name: 'Профилактика',         color: '#43A047', slaResponseMin: 480, slaResolveMin: 2880 },
    ],
    defaultCustomFields: [
      { code: 'client_id',  label: 'Клиентский ID',         fieldType: 'text',   isRequired: true,
        helpText: 'Идентификатор абонента в биллинге' },
      { code: 'equipment',  label: 'Оборудование',          fieldType: 'text',   isRequired: false,
        helpText: 'ONT, маршрутизатор, медиаконвертер' },
      { code: 'connection', label: 'Тип подключения',       fieldType: 'select', isRequired: false,
        options: ['GPON', 'Ethernet', 'xDSL', 'Радиоканал'] },
    ],
    suggestedRoles: [
      { code: 'DISPATCHER',     name: 'Диспетчер',         description: 'Регистрирует и распределяет выезды', permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'BRIGADIER',      name: 'Старший инженер',   description: 'Руководитель технической бригады',   permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'FIELD',          name: 'Инженер',           description: 'Выезжает к клиенту и выполняет работы', permissions: FIELD_PERMISSIONS },
      { code: 'TENANT_ADMIN',   name: 'Администратор',     description: 'Полный доступ к организации',        permissions: ['*'] },
    ],
  },

  // ---------------------------------------------------------------------------
  fire: {
    code: 'fire',
    name: 'Пожарная служба',
    icon: 'local_fire_department',
    description: 'Экстренные вызовы, расчёты, ликвидация и локализация возгораний.',
    longDescription:
      'Адаптация под МЧС и пожарные подразделения: термин «вызов», поля «Уровень опасности», ' +
      '«Тип возгорания», красные акценты, жёсткие SLA на реагирование.',
    accentColor: '#D32F2F',
    secondaryColor: '#F57C00',
    terminology: {
      request: { singular: 'Вызов', plural: 'Вызовы' },
      manager: 'Диспетчер ЦППС',
      field: 'Пожарный',
      brigade: { singular: 'Расчёт', plural: 'Расчёты' },
      newRequestAction: 'Принять вызов',
    },
    defaultWorkflowStates: [
      { code: 'CALL_RECEIVED', name: 'Поступил вызов',     color: '#EF5350' },
      { code: 'DISPATCHED',    name: 'Расчёт выехал',      color: '#FB8C00' },
      { code: 'ON_SCENE',      name: 'На месте',           color: '#FFA726' },
      { code: 'LIQUIDATION',   name: 'Ликвидация',         color: '#FF7043' },
      { code: 'LOCALIZATION',  name: 'Локализация',        color: '#FFB74D' },
      { code: 'COMPLETED',     name: 'Завершено',          color: '#66BB6A' },
      { code: 'REPORT_SENT',   name: 'Отчёт отправлен',    color: '#43A047', isFinal: true },
      { code: 'CANCELLED',     name: 'Ложный вызов',       color: '#90A4AE', isFinal: true },
    ],
    defaultWorkflowTransitions: [
      { fromState: 'CALL_RECEIVED', toState: 'DISPATCHED',  event: 'DISPATCH' },
      { fromState: 'DISPATCHED',    toState: 'ON_SCENE',    event: 'ARRIVE' },
      { fromState: 'ON_SCENE',      toState: 'LIQUIDATION', event: 'START_LIQUIDATION' },
      { fromState: 'LIQUIDATION',   toState: 'LOCALIZATION', event: 'LOCALIZE' },
      { fromState: 'LOCALIZATION',  toState: 'COMPLETED',   event: 'COMPLETE' },
      { fromState: 'COMPLETED',     toState: 'REPORT_SENT', event: 'SEND_REPORT', requiredRoles: ['BRIGADIER'] },
      { fromState: 'CALL_RECEIVED', toState: 'CANCELLED',   event: 'MARK_FALSE',  requiredRoles: ['DISPATCHER'] },
    ],
    defaultRequestTypes: [
      { code: 'FIRE_RESIDENTIAL', name: 'Пожар в жилом секторе',      color: '#D32F2F', slaResponseMin: 3, slaResolveMin: 180 },
      { code: 'FIRE_INDUSTRIAL',  name: 'Пожар на промобъекте',       color: '#B71C1C', slaResponseMin: 5, slaResolveMin: 360 },
      { code: 'RESCUE',           name: 'Аварийно-спасательные работы', color: '#F57C00', slaResponseMin: 5, slaResolveMin: 240 },
    ],
    defaultCustomFields: [
      { code: 'danger_level', label: 'Уровень опасности (1–5)', fieldType: 'select', isRequired: true,
        options: ['1', '2', '3', '4', '5'], helpText: '1 — минимальный, 5 — максимальный ранг пожара' },
      { code: 'fire_type',    label: 'Тип возгорания',          fieldType: 'select', isRequired: true,
        options: ['Бытовой', 'Электропроводка', 'Газовое оборудование', 'ЛВЖ/ГЖ', 'Сухая трава', 'Другое'] },
      { code: 'need_medical', label: 'Требуется скорая помощь', fieldType: 'boolean', isRequired: false },
      { code: 'people_count', label: 'Людей на объекте',        fieldType: 'number',  isRequired: false },
    ],
    suggestedRoles: [
      { code: 'DISPATCHER',   name: 'Диспетчер ЦППС',   description: 'Принимает вызовы и направляет расчёты', permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'BRIGADIER',    name: 'Командир расчёта', description: 'Руководит работой расчёта на месте',     permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'FIELD',        name: 'Пожарный',         description: 'Боец расчёта, исполнитель',              permissions: FIELD_PERMISSIONS },
      { code: 'MEDIC',        name: 'Медик',            description: 'Оказывает доврачебную помощь',           permissions: FIELD_PERMISSIONS },
      { code: 'TENANT_ADMIN', name: 'Администратор',    description: 'Полный доступ',                          permissions: ['*'] },
    ],
  },

  // ---------------------------------------------------------------------------
  utilities: {
    code: 'utilities',
    name: 'Аварийные коммунальные службы',
    icon: 'water_drop',
    description: 'Заявки жильцов, протечки, отопление, аварии на сетях водоснабжения и электричества.',
    longDescription:
      'Адаптация для ЖКХ и аварийных служб: термин «аварийная заявка», поля «Тип аварии» ' +
      'и «Зона отключения», синие акценты.',
    accentColor: '#0288D1',
    secondaryColor: '#26A69A',
    terminology: {
      request: { singular: 'Аварийная заявка', plural: 'Аварийные заявки' },
      manager: 'Диспетчер',
      field: 'Аварийщик',
      brigade: { singular: 'Аварийная бригада', plural: 'Аварийные бригады' },
      newRequestAction: 'Зарегистрировать заявку',
    },
    defaultWorkflowStates: [
      { code: 'RECEIVED',  name: 'Принята',          color: '#90A4AE' },
      { code: 'ASSIGNED',  name: 'Назначена бригаде', color: '#42A5F5' },
      { code: 'EN_ROUTE',  name: 'Бригада в пути',    color: '#5C6BC0' },
      { code: 'ON_SITE',   name: 'На объекте',        color: '#26A69A' },
      { code: 'IN_WORK',   name: 'Устранение',        color: '#FFA726' },
      { code: 'DONE',      name: 'Авария устранена', color: '#66BB6A' },
      { code: 'CLOSED',    name: 'Закрыта',           color: '#43A047', isFinal: true },
      { code: 'CANCELLED', name: 'Отклонена',         color: '#EF5350', isFinal: true },
    ],
    defaultWorkflowTransitions: [
      { fromState: 'RECEIVED', toState: 'ASSIGNED', event: 'ASSIGN', requiredRoles: ['DISPATCHER'] },
      { fromState: 'ASSIGNED', toState: 'EN_ROUTE', event: 'DEPART' },
      { fromState: 'EN_ROUTE', toState: 'ON_SITE',  event: 'ARRIVE' },
      { fromState: 'ON_SITE', toState: 'IN_WORK',   event: 'START_WORK' },
      { fromState: 'IN_WORK', toState: 'DONE',      event: 'COMPLETE' },
      { fromState: 'DONE',    toState: 'CLOSED',    event: 'APPROVE_CLOSE', requiredRoles: ['DISPATCHER'] },
      { fromState: 'RECEIVED', toState: 'CANCELLED', event: 'REJECT', requiredRoles: ['DISPATCHER'] },
    ],
    defaultRequestTypes: [
      { code: 'WATER_LEAK', name: 'Протечка воды',        color: '#0288D1', slaResponseMin: 30, slaResolveMin: 240 },
      { code: 'HEATING',    name: 'Отсутствие отопления', color: '#E65100', slaResponseMin: 60, slaResolveMin: 480 },
      { code: 'POWER',      name: 'Отключение электричества', color: '#FBC02D', slaResponseMin: 20, slaResolveMin: 360 },
      { code: 'GAS',        name: 'Запах газа',           color: '#D32F2F', slaResponseMin: 5,  slaResolveMin: 120 },
    ],
    defaultCustomFields: [
      { code: 'incident_type', label: 'Тип аварии', fieldType: 'select', isRequired: true,
        options: ['Водопровод', 'Канализация', 'Электричество', 'Газ', 'Отопление', 'Лифт', 'Другое'] },
      { code: 'shutdown_zone', label: 'Зона отключения', fieldType: 'text', isRequired: false,
        helpText: 'Подъезд / стояк / квартал' },
      { code: 'apartment',     label: 'Номер квартиры',  fieldType: 'text', isRequired: false },
      { code: 'floor',         label: 'Этаж',            fieldType: 'number', isRequired: false },
    ],
    suggestedRoles: [
      { code: 'DISPATCHER',   name: 'Диспетчер',           description: 'Принимает заявки от жильцов',     permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'BRIGADIER',    name: 'Мастер участка',      description: 'Старший аварийной бригады',        permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'FIELD',        name: 'Аварийная бригада',   description: 'Сантехник, электрик, монтажник',   permissions: FIELD_PERMISSIONS },
      { code: 'PLUMBER',      name: 'Сантехник',           description: 'Узкая специализация — сантехника', permissions: FIELD_PERMISSIONS },
      { code: 'ELECTRICIAN',  name: 'Электрик',            description: 'Узкая специализация — электрика',  permissions: FIELD_PERMISSIONS },
      { code: 'TENANT_ADMIN', name: 'Администратор',       description: 'Полный доступ',                    permissions: ['*'] },
    ],
  },

  // ---------------------------------------------------------------------------
  construction: {
    code: 'construction',
    name: 'Строительные бригады',
    icon: 'construction',
    description: 'Планирование строительно-монтажных работ, контроль этапов и фотофиксация.',
    longDescription:
      'Адаптация под СМР: термин «наряд-задание», поля «Этап» и «Объект», оранжевые акценты, ' +
      'фотоприёмка работ.',
    accentColor: '#F57C00',
    secondaryColor: '#6D4C41',
    terminology: {
      request: { singular: 'Наряд-задание', plural: 'Наряды-задания' },
      manager: 'Прораб',
      field: 'Монтажник',
      brigade: { singular: 'Бригада', plural: 'Бригады' },
      newRequestAction: 'Новый наряд',
    },
    defaultWorkflowStates: [
      { code: 'PLANNED',     name: 'Запланировано',  color: '#90A4AE' },
      { code: 'IN_PROGRESS', name: 'В работе',       color: '#FFA726' },
      { code: 'BLOCKED',     name: 'Заблокировано',  color: '#EF5350' },
      { code: 'INSPECTION',  name: 'Приёмка',        color: '#26A69A' },
      { code: 'ACCEPTED',    name: 'Принято',        color: '#43A047', isFinal: true },
      { code: 'REJECTED',    name: 'Отклонено',      color: '#D32F2F', isFinal: true },
    ],
    defaultWorkflowTransitions: [
      { fromState: 'PLANNED',     toState: 'IN_PROGRESS', event: 'START_WORK' },
      { fromState: 'IN_PROGRESS', toState: 'BLOCKED',     event: 'BLOCK' },
      { fromState: 'BLOCKED',     toState: 'IN_PROGRESS', event: 'UNBLOCK' },
      { fromState: 'IN_PROGRESS', toState: 'INSPECTION',  event: 'COMPLETE' },
      { fromState: 'INSPECTION',  toState: 'ACCEPTED',    event: 'APPROVE_CLOSE', requiredRoles: ['BRIGADIER'] },
      { fromState: 'INSPECTION',  toState: 'REJECTED',    event: 'REJECT_RESULT', requiredRoles: ['BRIGADIER'] },
      { fromState: 'REJECTED',    toState: 'IN_PROGRESS', event: 'REWORK' },
    ],
    defaultRequestTypes: [
      { code: 'FOUNDATION', name: 'Фундамент', color: '#6D4C41', slaResponseMin: 720, slaResolveMin: 10080 },
      { code: 'FRAME',      name: 'Каркас',    color: '#795548', slaResponseMin: 720, slaResolveMin: 14400 },
      { code: 'FACADE',     name: 'Фасад',     color: '#8D6E63', slaResponseMin: 720, slaResolveMin: 14400 },
      { code: 'INTERIOR',   name: 'Отделка',   color: '#A1887F', slaResponseMin: 1440, slaResolveMin: 20160 },
    ],
    defaultCustomFields: [
      { code: 'site',     label: 'Объект',     fieldType: 'text', isRequired: true,
        helpText: 'Название площадки или адрес' },
      { code: 'stage',    label: 'Этап',       fieldType: 'text', isRequired: false },
      { code: 'volume',   label: 'Объём работ', fieldType: 'text', isRequired: false,
        helpText: 'Например: 120 м² штукатурки' },
      { code: 'has_photo', label: 'Фотоприёмка', fieldType: 'boolean', isRequired: false },
    ],
    suggestedRoles: [
      { code: 'DISPATCHER',   name: 'Прораб',         description: 'Планирует и выдаёт наряды',          permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'BRIGADIER',    name: 'Бригадир',       description: 'Старший бригады на объекте',          permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'FIELD',        name: 'Монтажник',      description: 'Исполнитель строительных работ',     permissions: FIELD_PERMISSIONS },
      { code: 'TENANT_ADMIN', name: 'Администратор',  description: 'Полный доступ',                       permissions: ['*'] },
    ],
  },

  // ---------------------------------------------------------------------------
  service: {
    code: 'service',
    name: 'Сервисные инженеры',
    icon: 'engineering',
    description: 'Ремонт техники и обслуживание оборудования у клиентов.',
    longDescription:
      'Универсальная конфигурация для выездного сервиса: термин «сервисный выезд», ' +
      'фиксация оборудования и серийных номеров, зелёные акценты.',
    accentColor: '#2E7D32',
    secondaryColor: '#00897B',
    terminology: {
      request: { singular: 'Сервисный выезд', plural: 'Сервисные выезды' },
      manager: 'Координатор',
      field: 'Сервисный инженер',
      brigade: { singular: 'Бригада', plural: 'Бригады' },
      newRequestAction: 'Новый выезд',
    },
    defaultWorkflowStates: [
      { code: 'CREATED',     name: 'Создана',     color: '#90A4AE' },
      { code: 'ASSIGNED',    name: 'Назначена',   color: '#42A5F5' },
      { code: 'IN_PROGRESS', name: 'В работе',    color: '#FFA726' },
      { code: 'COMPLETED',   name: 'Исполнена',   color: '#66BB6A' },
      { code: 'CLOSED',      name: 'Закрыта',     color: '#43A047', isFinal: true },
      { code: 'CANCELLED',   name: 'Отменена',    color: '#EF5350', isFinal: true },
    ],
    defaultWorkflowTransitions: [
      { fromState: 'CREATED', toState: 'ASSIGNED', event: 'ASSIGN', requiredRoles: ['DISPATCHER'] },
      { fromState: 'ASSIGNED', toState: 'IN_PROGRESS', event: 'START_WORK' },
      { fromState: 'IN_PROGRESS', toState: 'COMPLETED', event: 'COMPLETE' },
      { fromState: 'COMPLETED', toState: 'CLOSED', event: 'APPROVE_CLOSE', requiredRoles: ['DISPATCHER'] },
      { fromState: 'CREATED', toState: 'CANCELLED', event: 'CANCEL', requiredRoles: ['DISPATCHER'] },
    ],
    defaultRequestTypes: [
      { code: 'REPAIR',     name: 'Ремонт',         color: '#2E7D32', slaResponseMin: 240, slaResolveMin: 2880 },
      { code: 'MAINTENANCE', name: 'Обслуживание',  color: '#00897B', slaResponseMin: 480, slaResolveMin: 4320 },
      { code: 'INSTALL',    name: 'Установка',      color: '#1B5E20', slaResponseMin: 240, slaResolveMin: 1440 },
    ],
    defaultCustomFields: [
      { code: 'equipment_model', label: 'Модель оборудования', fieldType: 'text',   isRequired: true },
      { code: 'serial_number',   label: 'Серийный номер',      fieldType: 'text',   isRequired: false },
      { code: 'warranty',        label: 'Гарантийный случай',  fieldType: 'boolean', isRequired: false },
    ],
    suggestedRoles: [
      { code: 'DISPATCHER',   name: 'Координатор',         description: 'Распределяет выезды',            permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'BRIGADIER',    name: 'Старший инженер',     description: 'Старший в бригаде',              permissions: STANDARD_OPERATIONAL_PERMISSIONS },
      { code: 'FIELD',        name: 'Сервисный инженер',   description: 'Выполняет работы у клиента',     permissions: FIELD_PERMISSIONS },
      { code: 'TENANT_ADMIN', name: 'Администратор',       description: 'Полный доступ',                  permissions: ['*'] },
    ],
  },
};

/** Терминология по умолчанию (общая, до выбора отрасли). */
export const DEFAULT_TERMINOLOGY: IndustryTerminology = {
  request: { singular: 'Заявка', plural: 'Заявки' },
  manager: 'Менеджер',
  field: 'Исполнитель',
  brigade: { singular: 'Подразделение', plural: 'Подразделения' },
  newRequestAction: 'Новая заявка',
};

/** Цвет акцента и доп. цвет по умолчанию. */
export const DEFAULT_ACCENT_COLOR = '#1E3A8A';
export const DEFAULT_SECONDARY_COLOR = '#0EA5E9';
