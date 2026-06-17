/* eslint-disable no-console */
/**
 * OPERA — seed-скрипт.
 *
 * Создаёт:
 *  - системные роли и базовые permissions;
 *  - демо-тенант "telecom-demo" с шаблоном telecom;
 *  - тестовых пользователей (admin / dispatcher / brigadier / field);
 *  - типовой workflow заявки (Создана → … → Закрыта);
 *  - две бригады и одну геозону;
 *  - 5 демо-заявок разного приоритета и статуса.
 */
import { PrismaClient, UserStatus, RequestPriority, BrigadeStatus } from '@prisma/client';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';

const prisma = new PrismaClient();

// ----------------------------------------------------------------------------
// Системные права (минимальный, но достаточный набор).
// ----------------------------------------------------------------------------
const PERMISSIONS = [
  ['security:user:read', 'Чтение пользователей'],
  ['security:user:write', 'Создание и редактирование пользователей'],
  ['security:role:assign', 'Назначение ролей'],
  ['security:audit:read', 'Чтение журнала аудита'],
  ['catalog:type:write', 'Управление типами заявок'],
  ['workflow:definition:write', 'Редактирование workflow'],
  ['requests:request:create', 'Создание заявок'],
  ['requests:request:read', 'Просмотр заявок'],
  ['requests:request:update', 'Изменение заявок'],
  ['requests:request:delete', 'Удаление заявок'],
  ['requests:request:transition', 'Смена статуса заявок'],
  ['requests:comment:write', 'Комментирование заявок'],
  ['requests:attachment:write', 'Загрузка вложений'],
  ['dispatch:brigade:read', 'Просмотр бригад'],
  ['dispatch:brigade:write', 'Управление бригадами'],
  ['dispatch:assign', 'Назначение бригад на заявки'],
  ['gis:zone:write', 'Управление геозонами'],
  ['reports:report:run', 'Генерация отчётов'],
  ['analytics:dashboard:read', 'Просмотр аналитики'],
  ['timing:entry:write', 'Учёт времени'],
] as const;

// ----------------------------------------------------------------------------
// Системные роли с привязкой permission-кодов.
// ----------------------------------------------------------------------------
const ROLES: Record<string, { name: string; permissions: string[] }> = {
  SYSTEM_ADMIN: {
    name: 'Системный администратор',
    permissions: PERMISSIONS.map((p) => p[0]),
  },
  TENANT_ADMIN: {
    name: 'Администратор организации',
    permissions: PERMISSIONS.map((p) => p[0]).filter(
      (p) => !p.startsWith('security:audit'),
    ),
  },
  DISPATCHER: {
    name: 'Диспетчер',
    permissions: [
      'requests:request:create',
      'requests:request:read',
      'requests:request:update',
      'requests:request:transition',
      'requests:comment:write',
      'requests:attachment:write',
      'dispatch:brigade:read',
      'dispatch:assign',
      'gis:zone:write',
      'reports:report:run',
      'analytics:dashboard:read',
    ],
  },
  BRIGADIER: {
    name: 'Бригадир',
    permissions: [
      'requests:request:read',
      'requests:request:update',
      'requests:request:transition',
      'requests:comment:write',
      'requests:attachment:write',
      'dispatch:brigade:read',
      'timing:entry:write',
    ],
  },
  FIELD: {
    name: 'Полевой сотрудник',
    permissions: [
      'requests:request:read',
      'requests:request:transition',
      'requests:comment:write',
      'requests:attachment:write',
      'timing:entry:write',
    ],
  },
  OBSERVER: {
    name: 'Наблюдатель',
    permissions: [
      'requests:request:read',
      'dispatch:brigade:read',
      'analytics:dashboard:read',
    ],
  },
};

// ----------------------------------------------------------------------------
// Типовой workflow заявки.
// ----------------------------------------------------------------------------
// OPERA workflow v2 — упорядоченный FSM без избыточных состояний.
// CHANGE_BRIGADE/COMPLETED/PENDING_CLOSURE удалены; REASSIGN реализован как action,
// PAUSED/WAITING_CLIENT — parking-состояния c history-return через Request.statePausedFrom.
const DEFAULT_WORKFLOW_STATES = [
  { code: 'CREATED',         name: 'Создана',                color: '#90A4AE', isFinal: false },
  { code: 'ASSIGNED',        name: 'Назначена',              color: '#42A5F5', isFinal: false },
  { code: 'ACCEPTED',        name: 'Принята в работу',       color: '#1E88E5', isFinal: false },
  { code: 'EN_ROUTE',        name: 'В пути',                 color: '#5C6BC0', isFinal: false },
  { code: 'ON_SITE',         name: 'На объекте',             color: '#7E57C2', isFinal: false },
  { code: 'IN_PROGRESS',     name: 'Выполняется',            color: '#FFA726', isFinal: false },
  { code: 'PAUSED',          name: 'Приостановлена',         color: '#BDBDBD', isFinal: false },
  { code: 'WAITING_CLIENT',  name: 'Ожидает клиента',        color: '#FFCA28', isFinal: false },
  { code: 'DONE_BY_FIELD',   name: 'Готово (на проверке)',   color: '#66BB6A', isFinal: false },
  { code: 'CLOSED',          name: 'Закрыта',                color: '#43A047', isFinal: true  },
  { code: 'CANCELLED',       name: 'Отменена',               color: '#EF5350', isFinal: true  },
];

const DEFAULT_TRANSITIONS: Array<{ from: string; to: string; event: string }> = [
  { from: 'CREATED',         to: 'ASSIGNED',       event: 'ASSIGN' },

  { from: 'ASSIGNED',        to: 'ACCEPTED',       event: 'ACCEPT' },
  { from: 'ASSIGNED',        to: 'CANCELLED',      event: 'CANCEL' },

  { from: 'ACCEPTED',        to: 'EN_ROUTE',       event: 'DEPART' },
  { from: 'ACCEPTED',        to: 'PAUSED',         event: 'PAUSE' },
  { from: 'ACCEPTED',        to: 'CANCELLED',      event: 'CANCEL' },

  { from: 'EN_ROUTE',        to: 'ON_SITE',        event: 'ARRIVE' },
  { from: 'EN_ROUTE',        to: 'PAUSED',         event: 'PAUSE' },
  { from: 'EN_ROUTE',        to: 'CANCELLED',      event: 'CANCEL' },

  { from: 'ON_SITE',         to: 'IN_PROGRESS',    event: 'START_WORK' },
  { from: 'ON_SITE',         to: 'PAUSED',         event: 'PAUSE' },
  { from: 'ON_SITE',         to: 'CANCELLED',      event: 'CANCEL' },

  { from: 'IN_PROGRESS',     to: 'WAITING_CLIENT', event: 'WAIT_CLIENT' },
  { from: 'IN_PROGRESS',     to: 'PAUSED',         event: 'PAUSE' },
  { from: 'IN_PROGRESS',     to: 'DONE_BY_FIELD',  event: 'COMPLETE' },
  { from: 'IN_PROGRESS',     to: 'CANCELLED',      event: 'CANCEL' },

  // PAUSED — выбор куда возвращаться (4 явных RESUME-перехода)
  { from: 'PAUSED',          to: 'ACCEPTED',       event: 'RESUME_TO_ACCEPTED' },
  { from: 'PAUSED',          to: 'EN_ROUTE',       event: 'RESUME_TO_EN_ROUTE' },
  { from: 'PAUSED',          to: 'ON_SITE',        event: 'RESUME_TO_ON_SITE' },
  { from: 'PAUSED',          to: 'IN_PROGRESS',    event: 'RESUME' },
  { from: 'PAUSED',          to: 'CANCELLED',      event: 'CANCEL' },

  { from: 'WAITING_CLIENT',  to: 'IN_PROGRESS',    event: 'RESUME' },
  { from: 'WAITING_CLIENT',  to: 'PAUSED',         event: 'PAUSE' },
  { from: 'WAITING_CLIENT',  to: 'CANCELLED',      event: 'CANCEL' },

  { from: 'DONE_BY_FIELD',   to: 'CLOSED',         event: 'APPROVE_CLOSE' },
  { from: 'DONE_BY_FIELD',   to: 'IN_PROGRESS',    event: 'REJECT_RESULT' },
  { from: 'DONE_BY_FIELD',   to: 'CANCELLED',      event: 'CANCEL' },

  // CLOSED и CANCELLED — финальные, переходов нет.
];

async function main() {
  console.log('🌱 OPERA seed: старт.');

  // 1. Permissions
  for (const [code, description] of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code },
      update: { description },
      create: { code, description },
    });
  }
  console.log(`✓ Permissions: ${PERMISSIONS.length}`);

  // 2. Roles
  for (const [code, def] of Object.entries(ROLES)) {
    const role = await prisma.role.upsert({
      where: { code },
      update: { name: def.name },
      create: { code, name: def.name, isSystem: true },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    const perms = await prisma.permission.findMany({
      where: { code: { in: def.permissions } },
    });
    for (const p of perms) {
      await prisma.rolePermission.create({
        data: { roleId: role.id, permissionId: p.id },
      });
    }
  }
  console.log(`✓ Roles: ${Object.keys(ROLES).length}`);

  // 3. Tenant
  const tenant = await prisma.tenant.upsert({
    where: { slug: 'telecom-demo' },
    update: {},
    create: {
      slug: 'telecom-demo',
      name: 'ООО «Связь-Крым» (демо)',
      industryTemplate: 'telecom',
      settings: { numberFormat: 'REQ-{YYYY}-{seq:6}', timezone: 'Europe/Simferopol' },
    },
  });
  console.log(`✓ Tenant: ${tenant.slug}`);

  // 4. Workflow
  let workflow = await prisma.workflowDefinition.findFirst({
    where: { tenantId: tenant.id, code: 'default' },
  });
  if (!workflow) {
    workflow = await prisma.workflowDefinition.create({
      data: {
        tenantId: tenant.id,
        code: 'default',
        name: 'Стандартный жизненный цикл заявки',
        initialStateCode: 'CREATED',
        definition: { engine: 'xstate', version: 1 },
      },
    });
    const stateIds: Record<string, string> = {};
    for (const s of DEFAULT_WORKFLOW_STATES) {
      const created = await prisma.workflowState.create({
        data: { ...s, workflowId: workflow.id },
      });
      stateIds[s.code] = created.id;
    }
    for (const t of DEFAULT_TRANSITIONS) {
      await prisma.workflowTransition.create({
        data: {
          workflowId: workflow.id,
          fromStateId: stateIds[t.from],
          toStateId: stateIds[t.to],
          eventCode: t.event,
        },
      });
    }
  }
  console.log('✓ Workflow: default');

  // 5. Request types
  const typeAvariya = await prisma.requestType.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'AVARY_VOLS' } },
    update: {},
    create: {
      tenantId: tenant.id,
      code: 'AVARY_VOLS',
      name: 'Авария ВОЛС',
      color: '#E53935',
      icon: 'cable',
      workflowId: workflow.id,
      slaResponseMin: 15,
      slaResolveMin: 240,
    },
  });
  const typeInstall = await prisma.requestType.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'INSTALL' } },
    update: {},
    create: {
      tenantId: tenant.id,
      code: 'INSTALL',
      name: 'Подключение абонента',
      color: '#1E88E5',
      icon: 'router',
      workflowId: workflow.id,
      slaResponseMin: 120,
      slaResolveMin: 1440,
    },
  });
  console.log('✓ RequestTypes: 2');

  // 6. Users
  const passwords = {
    admin: 'Admin1234!',
    dispatcher: 'Disp1234!',
    brigadier: 'Brig1234!',
    field: 'Field1234!',
  };
  const hash = (p: string) => bcrypt.hash(p, 12);

  const usersData = [
    { email: 'admin@opera.local', name: 'Системный администратор', role: 'SYSTEM_ADMIN', pwd: passwords.admin },
    { email: 'dispatcher@opera.local', name: 'Анна Петрова', role: 'DISPATCHER', pwd: passwords.dispatcher },
    { email: 'brigadier@opera.local', name: 'Иван Иванов', role: 'BRIGADIER', pwd: passwords.brigadier },
    { email: 'field@opera.local', name: 'Сергей Сидоров', role: 'FIELD', pwd: passwords.field },
  ];

  const users: Record<string, { id: string }> = {};
  for (const u of usersData) {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: u.role } });
    const user = await prisma.user.upsert({
      where: { tenantId_email: { tenantId: tenant.id, email: u.email } },
      update: { fullName: u.name },
      create: {
        tenantId: tenant.id,
        email: u.email,
        fullName: u.name,
        status: UserStatus.ACTIVE,
        passwordHash: await hash(u.pwd),
      },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id },
    });
    users[u.role] = user;
  }
  console.log(`✓ Users: ${usersData.length}`);

  // 7. GeoZone (Симферополь, грубая граница)
  await prisma.$executeRawUnsafe(`
    INSERT INTO "GeoZone" (id, "tenantId", code, name, area, "createdAt", "updatedAt")
    SELECT '${randomUUID()}', '${tenant.id}', 'SIMF-CENTER', 'Симферополь — центр',
           ST_Multi(ST_GeomFromText('POLYGON((33.99 44.93, 34.15 44.93, 34.15 45.00, 33.99 45.00, 33.99 44.93))', 4326))::geography,
           NOW(), NOW()
    WHERE NOT EXISTS (
      SELECT 1 FROM "GeoZone" WHERE "tenantId" = '${tenant.id}' AND code = 'SIMF-CENTER'
    );
  `);
  const zone = await prisma.geoZone.findFirstOrThrow({
    where: { tenantId: tenant.id, code: 'SIMF-CENTER' },
  });
  console.log('✓ GeoZone: SIMF-CENTER');

  // 8. Brigades
  const brigade1 = await prisma.brigade.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'BR-01' } },
    update: {},
    create: {
      tenantId: tenant.id,
      code: 'BR-01',
      name: 'Бригада №1 (центр)',
      status: BrigadeStatus.AVAILABLE,
      homeZoneId: zone.id,
      capacity: 3,
    },
  });
  await prisma.brigadeMember.upsert({
    where: { brigadeId_userId: { brigadeId: brigade1.id, userId: users.BRIGADIER.id } },
    update: {},
    create: { brigadeId: brigade1.id, userId: users.BRIGADIER.id, role: 'BRIGADIER' },
  });
  await prisma.brigadeMember.upsert({
    where: { brigadeId_userId: { brigadeId: brigade1.id, userId: users.FIELD.id } },
    update: {},
    create: { brigadeId: brigade1.id, userId: users.FIELD.id, role: 'MEMBER' },
  });
  console.log('✓ Brigade: BR-01');

  // 9. Демо-заявки
  const seedRequests = [
    { number: 'REQ-2026-000001', title: 'Авария ВОЛС, ул. Ленина 12', type: typeAvariya, priority: RequestPriority.CRITICAL, state: 'ASSIGNED' },
    { number: 'REQ-2026-000002', title: 'Авария ВОЛС, ул. Кирова 45', type: typeAvariya, priority: RequestPriority.HIGH, state: 'EN_ROUTE' },
    { number: 'REQ-2026-000003', title: 'Подключение абонента, пр. Победы 8', type: typeInstall, priority: RequestPriority.NORMAL, state: 'CREATED' },
    { number: 'REQ-2026-000004', title: 'Подключение абонента, ул. Гагарина 22', type: typeInstall, priority: RequestPriority.LOW, state: 'IN_PROGRESS' },
    { number: 'REQ-2026-000005', title: 'Профилактика магистрали Симферополь–Севастополь', type: typeAvariya, priority: RequestPriority.NORMAL, state: 'CLOSED' },
  ];

  for (const r of seedRequests) {
    const exists = await prisma.request.findFirst({
      where: { tenantId: tenant.id, number: r.number },
    });
    if (exists) continue;
    await prisma.request.create({
      data: {
        tenantId: tenant.id,
        number: r.number,
        title: r.title,
        typeId: r.type.id,
        priority: r.priority,
        workflowId: workflow.id,
        currentStateCode: r.state,
        reporterId: users.DISPATCHER.id,
        assigneeId: r.state === 'CREATED' ? null : users.BRIGADIER.id,
        brigadeId: r.state === 'CREATED' ? null : brigade1.id,
        geoZoneId: zone.id,
        addressText: r.title.split(',').slice(1).join(',').trim(),
      },
    });
  }
  console.log(`✓ Demo requests: ${seedRequests.length}`);

  console.log('🎉 OPERA seed: завершено.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
