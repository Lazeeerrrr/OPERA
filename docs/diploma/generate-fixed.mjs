// generate-fixed.mjs — сборка документа «VKR Fixed.docx».
//
// Поддерживаемые типы блоков см. в content-fixed.mjs.
import {
  Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType, PageNumber, Footer,
  BorderStyle, ShadingType, TabStopType, PageBreak,
  Table, TableRow, TableCell, WidthType, HeadingLevel,
  TableOfContents, StyleLevel,
  convertMillimetersToTwip,
} from 'docx';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

import {
  TITLE_INFO, INTRODUCTION, CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4,
  CONCLUSION, REFERENCES,
} from './content-fixed.mjs';
import { ABSTRACT } from './abstract.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');

const FONT = 'Times New Roman';
const FONT_SIZE = 28;       // 14 pt
const SMALL_SIZE = 24;      // 12 pt
const LINE_SPACING = 360;   // полуторный интервал
const FIRST_LINE_INDENT = 709; // 1.25 см
const MARGIN_TOP = convertMillimetersToTwip(20);
const MARGIN_BOTTOM = convertMillimetersToTwip(20);
const MARGIN_LEFT = convertMillimetersToTwip(30);
const MARGIN_RIGHT = convertMillimetersToTwip(15);

let figureCounter = 0;
let tableCounter = 0;

// ---------------------------------------------------------------------------
//  Базовые конструкторы абзацев
// ---------------------------------------------------------------------------
const justified = (text, opts = {}) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED,
  spacing: { line: LINE_SPACING, before: 0, after: 0 },
  indent: opts.noIndent ? undefined : { firstLine: FIRST_LINE_INDENT },
  children: [new TextRun({ text, font: FONT, size: FONT_SIZE,
    bold: opts.bold, italics: opts.italics })],
});

// Заголовки помечаются стандартными уровнями Heading 1/2/3 — это позволяет
// Word автоматически собрать оглавление по реальным номерам страниц при F9.
const heading1 = (text) => new Paragraph({
  heading: HeadingLevel.HEADING_1,
  alignment: AlignmentType.CENTER,
  spacing: { line: LINE_SPACING, before: 240, after: 240 },
  pageBreakBefore: true,
  children: [new TextRun({ text: text.toUpperCase(), font: FONT, size: 32, bold: true,
    color: '000000' })],
});

const heading2 = (text) => new Paragraph({
  heading: HeadingLevel.HEADING_2,
  alignment: AlignmentType.LEFT,
  spacing: { line: LINE_SPACING, before: 240, after: 120 },
  children: [new TextRun({ text, font: FONT, size: 30, bold: true, color: '000000' })],
});

const heading3 = (text) => new Paragraph({
  heading: HeadingLevel.HEADING_3,
  alignment: AlignmentType.LEFT,
  spacing: { line: LINE_SPACING, before: 200, after: 100 },
  children: [new TextRun({ text, font: FONT, size: 28, bold: true, italics: true,
    color: '000000' })],
});

const bullet = (text) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED,
  spacing: { line: LINE_SPACING, before: 0, after: 0 },
  indent: { left: 709, hanging: 283 },
  children: [new TextRun({ text: '– ' + text, font: FONT, size: FONT_SIZE })],
});

const codeBlock = (text) => {
  const lines = String(text).split('\n');
  return lines.map((line) => new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 240, before: 0, after: 0 },
    shading: { type: ShadingType.SOLID, color: 'F3F4F6' },
    children: [new TextRun({ text: line || ' ', font: 'Courier New', size: 22 })],
  }));
};

function imageWithCaption(item) {
  if (!item.file) return [placeholder(item.text)];
  const file = path.join(SCREENSHOTS_DIR, item.file);
  if (!fs.existsSync(file)) return [placeholder(item.text)];
  figureCounter++;
  const data = fs.readFileSync(file);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_SPACING, before: 240, after: 120 },
      children: [new ImageRun({ data, transformation: { width: 560, height: 350 } })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_SPACING, before: 0, after: 240 },
      children: [new TextRun({ text: `Рисунок ${figureCounter} — ${item.text}`,
        font: FONT, size: FONT_SIZE })],
    }),
  ];
}

function placeholder(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 200, after: 200 },
    border: {
      top:    { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
      left:   { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
      right:  { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
    },
    shading: { type: ShadingType.SOLID, color: 'FFFBEB' },
    children: [new TextRun({ text: `[Скриншот: ${text}]`, font: FONT, size: FONT_SIZE,
      bold: true, color: '92400E' })],
  });
}

function tableBlock(item) {
  tableCounter++;
  const elements = [];
  if (item.caption) {
    elements.push(new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { line: LINE_SPACING, before: 200, after: 80 },
      children: [new TextRun({ text: `Таблица ${tableCounter} — ${item.caption}`,
        font: FONT, size: FONT_SIZE })],
    }));
  }
  const headerRow = new TableRow({
    tableHeader: true,
    children: item.headers.map((h) => new TableCell({
      shading: { type: ShadingType.SOLID, color: 'EEF2FF' },
      children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { line: 240 },
        children: [new TextRun({ text: String(h), font: FONT, size: SMALL_SIZE, bold: true })],
      })],
    })),
  });
  const bodyRows = item.rows.map((row) => new TableRow({
    children: row.map((cell, idx) => new TableCell({
      children: [new Paragraph({
        alignment: idx === 0 ? AlignmentType.LEFT : AlignmentType.CENTER,
        spacing: { line: 240 },
        children: [new TextRun({ text: String(cell), font: FONT, size: SMALL_SIZE })],
      })],
    })),
  }));
  elements.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...bodyRows],
  }));
  elements.push(new Paragraph({ spacing: { after: 200 }, children: [] }));
  return elements;
}

function mermaidBlock(item) {
  figureCounter++;
  const titlePara = new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: LINE_SPACING, before: 200, after: 80 },
    children: [new TextRun({ text: 'Листинг Mermaid:', font: FONT, size: FONT_SIZE, italics: true })],
  });
  const code = codeBlock(item.code);
  const captionPara = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 80, after: 240 },
    children: [new TextRun({
      text: `Рисунок ${figureCounter} — ${item.title}`,
      font: FONT, size: FONT_SIZE,
    })],
  });
  const blocks = [titlePara, ...code, captionPara];
  if (item.description) blocks.push(justified(item.description));
  return blocks;
}

function contentToElements(arr) {
  const out = [];
  for (const it of arr) {
    switch (it.type) {
      case 'h1':         out.push(heading1(it.text)); break;
      case 'h2':         out.push(heading2(it.text)); break;
      case 'h3':         out.push(heading3(it.text)); break;
      case 'p':          out.push(justified(it.text)); break;
      case 'list':       for (const li of it.items) out.push(bullet(li)); break;
      case 'code':       out.push(...codeBlock(it.text)); break;
      case 'screenshot': out.push(...imageWithCaption(it)); break;
      case 'mermaid':    out.push(...mermaidBlock(it)); break;
      case 'table':      out.push(...tableBlock(it)); break;
      case 'pageBreak':  out.push(new Paragraph({ children: [new PageBreak()] })); break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
//  Титульный лист и оглавление
// ---------------------------------------------------------------------------
function titlePage() {
  const center = AlignmentType.CENTER;
  const sp = { line: LINE_SPACING, before: 0, after: 0 };
  const line = (text, opts = {}) => new Paragraph({
    alignment: center, spacing: sp,
    children: [new TextRun({ text, font: FONT, size: opts.size ?? FONT_SIZE,
      bold: !!opts.bold })],
  });
  const blank = (before = 240) => new Paragraph({ spacing: { before, after: 0 }, children: [] });
  const left = (text) => new Paragraph({
    alignment: AlignmentType.LEFT, spacing: sp,
    indent: { left: convertMillimetersToTwip(80) },
    children: [new TextRun({ text, font: FONT, size: FONT_SIZE })],
  });

  const out = [
    line('МИНИСТЕРСТВО НАУКИ И ВЫСШЕГО ОБРАЗОВАНИЯ'),
    line('РОССИЙСКОЙ ФЕДЕРАЦИИ'),
    line('Федеральное государственное автономное образовательное учреждение'),
    line('высшего образования'),
    line(`«${TITLE_INFO.university.toUpperCase()}»`, { bold: true }),
    blank(120),
    line(TITLE_INFO.institute.toUpperCase()),
  ];
  if (TITLE_INFO.chair && TITLE_INFO.chair.trim()) {
    out.push(line(TITLE_INFO.chair));
  } else {
    out.push(line('Кафедра ___________________________________'));
  }
  out.push(
    blank(600),
    line('ВЫПУСКНАЯ КВАЛИФИКАЦИОННАЯ РАБОТА', { bold: true }),
    line('(БАКАЛАВРА)'),
    blank(600),
    line(TITLE_INFO.topic.toUpperCase(), { bold: true, size: 32 }),
    blank(800),
    left('Работу выполнил'),
    left('студент 4 курса ___________________'),
    left('Направление подготовки 09.03.03'),
    left('Прикладная информатика'),
    blank(240),
    left('Научный руководитель'),
    left('канд. техн. наук, доцент ___________________'),
    blank(240),
    left('Нормоконтролер'),
    left('канд. техн. наук, доцент ___________________'),
    blank(800),
    line(`${TITLE_INFO.city} ${TITLE_INFO.year}`),
  );
  return out;
}

// Динамическое оглавление: Word строит его на основе настоящих стилей
// Heading 1, Heading 2, Heading 3. После открытия документа нужно щёлкнуть
// правой кнопкой мыши по таблице оглавления → «Обновить поле» → «Обновить
// целиком», или нажать F9 при курсоре в TOC. Тогда страницы и заголовки
// заполнятся автоматически по реальной разбивке документа.
function tableOfContents() {
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_SPACING, before: 0, after: 400 },
      children: [new TextRun({ text: 'СОДЕРЖАНИЕ', font: FONT, size: 32, bold: true })],
    }),
    new TableOfContents('Содержание', {
      hyperlink: true,
      headingStyleRange: '1-3',
      stylesWithLevels: [
        new StyleLevel('Heading1', 1),
        new StyleLevel('Heading2', 2),
        new StyleLevel('Heading3', 3),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { line: LINE_SPACING, before: 240, after: 0 },
      children: [new TextRun({
        text: '※ Чтобы заполнить страницы, при первом открытии в Word щёлкните правой кнопкой по этому оглавлению и выберите «Обновить поле → Обновить целиком».',
        font: FONT, size: 22, italics: true, color: '94A3B8',
      })],
    }),
  ];
}

// ---------------------------------------------------------------------------
//  Сборка
// ---------------------------------------------------------------------------
const abstractElements = contentToElements(ABSTRACT);
const body = [
  ...contentToElements(INTRODUCTION),
  ...contentToElements(CHAPTER_1),
  ...contentToElements(CHAPTER_2),
  ...contentToElements(CHAPTER_3),
  ...contentToElements(CHAPTER_4),
  ...contentToElements(CONCLUSION),
  ...contentToElements(REFERENCES),
];

const doc = new Document({
  creator: 'OPERA Diploma Generator',
  title: 'Выпускная квалификационная работа',
  description: TITLE_INFO.topic,
  styles: {
    default: {
      document: {
        run: { font: FONT, size: FONT_SIZE },
        paragraph: { spacing: { line: LINE_SPACING } },
      },
    },
  },
  sections: [
    {
      properties: { page: { margin: { top: MARGIN_TOP, bottom: MARGIN_BOTTOM,
        left: MARGIN_LEFT, right: MARGIN_RIGHT } } },
      children: titlePage(),
    },
    {
      properties: { page: { margin: { top: MARGIN_TOP, bottom: MARGIN_BOTTOM,
        left: MARGIN_LEFT, right: MARGIN_RIGHT }, pageNumbers: { start: 2 } } },
      footers: { default: new Footer({ children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: FONT_SIZE })],
      })] }) },
      children: abstractElements,
    },
    {
      properties: { page: { margin: { top: MARGIN_TOP, bottom: MARGIN_BOTTOM,
        left: MARGIN_LEFT, right: MARGIN_RIGHT }, pageNumbers: { start: 4 } } },
      footers: { default: new Footer({ children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: FONT_SIZE })],
      })] }) },
      children: tableOfContents(),
    },
    {
      properties: { page: { margin: { top: MARGIN_TOP, bottom: MARGIN_BOTTOM,
        left: MARGIN_LEFT, right: MARGIN_RIGHT }, pageNumbers: { start: 5 } } },
      footers: { default: new Footer({ children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: FONT_SIZE })],
      })] }) },
      children: body,
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
const outFile = path.join(__dirname, 'VKR Fixed.docx');
fs.writeFileSync(outFile, buffer);
console.log(`Generated: ${outFile}`);
console.log(`Size: ${(buffer.length / 1024).toFixed(1)} KB`);
console.log(`Figures: ${figureCounter}, Tables: ${tableCounter}`);
