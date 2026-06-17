// Генерация отзыва научного руководителя по образцу Otzyv_Kerimov.docx.
import {
  Document, Packer, Paragraph, TextRun, AlignmentType,
  convertMillimetersToTwip,
} from 'docx';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const FONT = 'Times New Roman';
const SIZE = 28;             // 14 pt
const LINE = 360;            // 1.5
const FIRST_LINE = 709;      // 1.25 cm

const para = (text, opts = {}) => new Paragraph({
  alignment: opts.alignment ?? AlignmentType.JUSTIFIED,
  spacing: { line: LINE, before: opts.before ?? 0, after: opts.after ?? 0 },
  indent: opts.noIndent ? undefined : { firstLine: FIRST_LINE },
  children: [new TextRun({
    text, font: FONT, size: SIZE, bold: !!opts.bold, italics: !!opts.italics,
  })],
});

const center = (text, opts = {}) => new Paragraph({
  alignment: AlignmentType.CENTER,
  spacing: { line: LINE, before: opts.before ?? 0, after: opts.after ?? 0 },
  children: [new TextRun({
    text, font: FONT, size: opts.size ?? SIZE, bold: !!opts.bold,
  })],
});

const captionUnderLine = (text) => new Paragraph({
  alignment: AlignmentType.CENTER,
  spacing: { line: LINE, before: 0, after: 80 },
  children: [new TextRun({ text, font: FONT, size: 22, italics: true })],
});

const blank = (before = 240) => new Paragraph({ spacing: { before, after: 0 }, children: [] });

const STUDENT = 'Полевича Филиппа Сергеевича';
const STUDENT_SHORT = 'Полевич Ф. С.';
const GROUP = 'ПИ-б-о-222(2)';
const SPECIALTY = '09.03.04 – «Программная инженерия»';
const KAFEDRA = 'Компьютерной инженерии и моделирования';
const INSTITUTE = 'Физико-технический институт Крымского Федерального Университета им. В. И. Вернадского';
const TOPIC = 'Разработка современного веб-приложения для информационной системы оперативного планирования';
const SUPERVISOR = 'Высочин Сергей Владимирович';
const SUPERVISOR_TITLE = 'Научный руководитель, к.ф.-м.н., доцент кафедры компьютерной инженерии и моделирования Физико-технического института';

const children = [
  // Заголовок
  center('ОТЗЫВ', { bold: true, size: 32, before: 0, after: 120 }),
  center('на выпускную квалификационную работу', { after: 360 }),

  // Реквизиты студента
  para(`Студента ${STUDENT}`, { noIndent: true }),
  captionUnderLine('(фамилия, имя, отчество)'),

  para(`группы ${GROUP} кафедры ${KAFEDRA}`, { noIndent: true }),
  captionUnderLine('(полное название кафедры)'),

  para(`Направление (специальность) ${SPECIALTY}`, { noIndent: true }),

  para(`Название учебного заведения ${INSTITUTE}`, { noIndent: true }),

  para(`Тема ВКР: ${TOPIC}`, { noIndent: true, before: 120 }),
  captionUnderLine('(полное название темы согласно приказу)'),

  blank(240),

  // Содержательная часть отзыва
  para(
    `В выпускной квалификационной работе ${STUDENT_SHORT} рассматриваются вопросы проектирования и реализации ` +
    'распределённого мульти-отраслевого веб-приложения для информационных систем оперативного планирования. ' +
    'Актуальность работы обусловлена ростом рынка систем выездного обслуживания, потребностью в импортозамещающих ' +
    'решениях с локальным развёртыванием и необходимостью адаптации платформы под специфику разных отраслей: ' +
    'операторов связи, пожарных служб, аварийных коммунальных подразделений, строительных бригад и сервисных инженеров.',
  ),

  para(
    'В ходе выполнения работы был проведён анализ предметной области и обзор существующих программных решений ' +
    '(Jira Service Management, ServiceNow, Битрикс24, Окдеск); выполнен сравнительный анализ инструментов реализации ' +
    'клиентской и серверной частей с балльной оценкой по пяти критериям. Спроектирована архитектура распределённого ' +
    'веб-приложения по принципам гексагональной архитектуры; разработана реляционная модель данных, включающая более ' +
    'двадцати сущностей; представлены ключевые UML-диаграммы вариантов использования, классов и состояний.',
  ),

  para(
    `Практической частью исследования стала разработка программного комплекса на стеке React и NestJS с использованием ` +
    'PostgreSQL и расширения PostGIS. Студентом реализован модуль конечного автомата жизненного цикла заявки с ' +
    'одиннадцатью состояниями и девятнадцатью переходами, в том числе с применением шаблона UML history-state для ' +
    'парковочных состояний. Разработан механизм мульти-отраслевой адаптации интерфейса с экраном онбординга и пятью ' +
    'встроенными шаблонами отраслей; реализованы интерактивная карта с геозонами, календарь выездов, конструктор ' +
    'Workflow, отчётность с архивацией в S3-совместимом хранилище MinIO. Асинхронное взаимодействие компонентов ' +
    'обеспечено брокером сообщений RabbitMQ; обновления интерфейса в реальном времени реализованы через WebSocket.',
  ),

  para(
    'Выполнена контейнеризация приложения средствами Docker и Docker Compose; подготовлена инструкция по развёртыванию ' +
    'на VPS-сервере с автоматическим получением TLS-сертификатов. Проведено тестирование разработанной системы на трёх ' +
    'уровнях (модульное на Jest и Vitest, интеграционное серверного API, сценарное на Playwright); покрытие критичных ' +
    'модулей серверной части превысило целевой показатель и составило 72 % строк, все интеграционные сценарии успешно пройдены.',
  ),

  para(
    `В процессе работы над проектом ${STUDENT_SHORT} проявил самостоятельность, ответственность и способность применять ` +
    'современные методы программной инженерии при решении нетривиальных технических задач, включая проектирование ' +
    'формального конечного автомата с разграничением переходов по ролям, организацию мульти-арендной архитектуры и ' +
    'обеспечение требований 152-ФЗ к защите персональных данных.',
  ),

  para(
    'Квалификационная работа выполнена в полном объёме, отвечает требованиям квалификационной характеристики уровня ' +
    `«бакалавр» по направлению ${SPECIALTY}, а её автор может быть допущен к защите и заслуживает оценки «отлично».`,
  ),

  blank(360),

  para(`${SUPERVISOR_TITLE} ${SUPERVISOR}.`, { noIndent: true }),

  blank(720),

  // Подвал с подписями
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINE, before: 0, after: 0 },
    children: [new TextRun({
      text: '____________________   ____________________   ____________________',
      font: FONT, size: SIZE,
    })],
  }),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINE, before: 0, after: 0 },
    children: [new TextRun({
      text: '          (Дата)                                          (Подпись)                                       (Ф. И. О.)',
      font: FONT, size: 22, italics: true,
    })],
  }),
];

const doc = new Document({
  creator: 'OPERA Diploma Generator',
  title: 'Отзыв научного руководителя',
  styles: {
    default: {
      document: {
        run: { font: FONT, size: SIZE },
        paragraph: { spacing: { line: LINE } },
      },
    },
  },
  sections: [{
    properties: {
      page: {
        margin: {
          top: convertMillimetersToTwip(20),
          bottom: convertMillimetersToTwip(20),
          left: convertMillimetersToTwip(30),
          right: convertMillimetersToTwip(15),
        },
      },
    },
    children,
  }],
});

const buffer = await Packer.toBuffer(doc);
const outFile = path.join(__dirname, 'Отзыв научного руководителя.docx');
fs.writeFileSync(outFile, buffer);
console.log(`Generated: ${outFile}`);
console.log(`Size: ${(buffer.length / 1024).toFixed(1)} KB`);
