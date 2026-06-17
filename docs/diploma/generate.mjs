// generate.mjs — Генератор .docx файла дипломной работы OPERA
import {
  Document, Packer, Paragraph, TextRun, ImageRun, HeadingLevel, AlignmentType,
  PageNumber, Footer, Header, BorderStyle, ShadingType, TabStopType,
  TabStopPosition, NumberFormat, PageBreak, LevelFormat,
  convertInchesToTwip, convertMillimetersToTwip,
} from 'docx';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');

// Sequential figure numbering across the whole document
let figureCounter = 0;
import {
  TITLE_INFO, INTRO, CH1_1, CH1_2, CH1_3, CH1_4, CH1_5,
  CH2_1, CH2_2, CH2_3, CH2_4, CH2_5, CH2_6, CH2_7,
  CONCLUSION, REFERENCES, APPENDICES,
} from './content.mjs';

const FONT = 'Times New Roman';
const FONT_SIZE = 28; // 14pt in half-points
const LINE_SPACING = 360; // 1.5 line spacing
const FIRST_LINE_INDENT = 709; // 1.25cm in twips
const MARGIN_TOP = convertMillimetersToTwip(20);
const MARGIN_BOTTOM = convertMillimetersToTwip(20);
const MARGIN_LEFT = convertMillimetersToTwip(30);
const MARGIN_RIGHT = convertMillimetersToTwip(15);

function createParagraph(text, options = {}) {
  return new Paragraph({
    alignment: options.alignment || AlignmentType.JUSTIFIED,
    spacing: { line: LINE_SPACING, after: 0, before: 0 },
    indent: options.noIndent ? undefined : { firstLine: FIRST_LINE_INDENT },
    ...options.paragraphOptions,
    children: [
      new TextRun({
        text: text,
        font: FONT,
        size: FONT_SIZE,
        bold: options.bold || false,
        italics: options.italics || false,
      }),
    ],
  });
}

function createHeading1(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 240, after: 240 },
    children: [
      new TextRun({
        text: text.toUpperCase(),
        font: FONT,
        size: 32, // 16pt
        bold: true,
      }),
    ],
  });
}

function createHeading2(text) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: LINE_SPACING, before: 240, after: 120 },
    children: [
      new TextRun({
        text: text,
        font: FONT,
        size: 30, // 15pt
        bold: true,
      }),
    ],
  });
}

function createBulletItem(text) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINE_SPACING, after: 0, before: 0 },
    indent: { left: 709, hanging: 283 },
    children: [
      new TextRun({
        text: '– ' + text,
        font: FONT,
        size: FONT_SIZE,
      }),
    ],
  });
}

function createCodeBlock(text) {
  const lines = text.split('\n');
  const paragraphs = lines.map(line =>
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { line: 240, after: 0, before: 0 },
      shading: { type: ShadingType.SOLID, color: 'F3F4F6' },
      children: [
        new TextRun({
          text: line || ' ',
          font: 'Courier New',
          size: 22, // 11pt
        }),
      ],
    })
  );
  return paragraphs;
}

function createScreenshotElements(item) {
  // If file is provided and exists, embed real image with caption
  if (item.file) {
    const filePath = path.join(SCREENSHOTS_DIR, item.file);
    if (fs.existsSync(filePath)) {
      figureCounter++;
      const imageData = fs.readFileSync(filePath);
      const imagePara = new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { line: LINE_SPACING, before: 240, after: 120 },
        children: [
          new ImageRun({
            data: imageData,
            transformation: { width: 560, height: 350 },
          }),
        ],
      });
      const captionPara = new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { line: LINE_SPACING, before: 0, after: 240 },
        children: [
          new TextRun({
            text: `Рисунок ${figureCounter} — ${item.text}`,
            font: FONT,
            size: FONT_SIZE,
          }),
        ],
      });
      return [imagePara, captionPara];
    }
  }
  // Fallback: yellow placeholder
  return [new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 200, after: 200 },
    border: {
      top: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
      left: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
      right: { style: BorderStyle.SINGLE, size: 6, color: 'F59E0B' },
    },
    shading: { type: ShadingType.SOLID, color: 'FFFBEB' },
    children: [
      new TextRun({
        text: `[СЮДА ВСТАВЬТЕ СКРИНШОТ: ${item.text}]`,
        font: FONT,
        size: FONT_SIZE,
        bold: true,
        color: '92400E',
      }),
    ],
  })];
}

function createPageBreak() {
  return new Paragraph({
    children: [new PageBreak()],
  });
}

function contentToDocElements(contentArray) {
  const elements = [];
  for (const item of contentArray) {
    switch (item.type) {
      case 'h1':
        elements.push(createPageBreak());
        elements.push(createHeading1(item.text));
        break;
      case 'h2':
        elements.push(createHeading2(item.text));
        break;
      case 'p':
        elements.push(createParagraph(item.text));
        break;
      case 'list':
        for (const li of item.items) {
          elements.push(createBulletItem(li));
        }
        break;
      case 'code':
        elements.push(new Paragraph({ spacing: { before: 120 }, children: [] }));
        elements.push(...createCodeBlock(item.text));
        elements.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
        break;
      case 'screenshot':
        elements.push(...createScreenshotElements(item));
        break;
      case 'pageBreak':
        elements.push(createPageBreak());
        break;
    }
  }
  return elements;
}

function createTitlePage() {
  const spacing = { line: LINE_SPACING, after: 0, before: 0 };
  const center = AlignmentType.CENTER;

  return [
    new Paragraph({ alignment: center, spacing: { ...spacing, before: 0 }, children: [
      new TextRun({ text: 'МИНИСТЕРСТВО НАУКИ И ВЫСШЕГО ОБРАЗОВАНИЯ', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'РОССИЙСКОЙ ФЕДЕРАЦИИ', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'Федеральное государственное бюджетное образовательное учреждение', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'высшего образования', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: '«КУБАНСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ»', font: FONT, size: FONT_SIZE, bold: true }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: '(ФГБОУ ВО «КубГУ»)', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ spacing: { before: 120, after: 0 }, children: [] }),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'Факультет компьютерных технологий и прикладной математики', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'Кафедра информационных технологий', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ spacing: { before: 600, after: 0 }, children: [] }),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'ВЫПУСКНАЯ КВАЛИФИКАЦИОННАЯ РАБОТА', font: FONT, size: FONT_SIZE, bold: true }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: '(БАКАЛАВРА)', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ spacing: { before: 600, after: 0 }, children: [] }),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'РАЗРАБОТКА МУЛЬТИОТРАСЛЕВОЙ ВЕБ-ПЛАТФОРМЫ', font: FONT, size: 32, bold: true }),
    ]}),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'ОПЕРАТИВНОГО ПЛАНИРОВАНИЯ И ДИСПЕТЧЕРИЗАЦИИ «OPERA»', font: FONT, size: 32, bold: true }),
    ]}),
    new Paragraph({ spacing: { before: 800, after: 0 }, children: [] }),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'Работу выполнил', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'студент 4 курса ___________________', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'Направление подготовки 09.03.03', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'Прикладная информатика', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ spacing: { before: 240, after: 0 }, children: [] }),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'Научный руководитель', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'канд. техн. наук, доцент ___________________', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ spacing: { before: 240, after: 0 }, children: [] }),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'Нормоконтролер', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ alignment: AlignmentType.LEFT, spacing, indent: { left: convertMillimetersToTwip(80) }, children: [
      new TextRun({ text: 'канд. техн. наук, доцент ___________________', font: FONT, size: FONT_SIZE }),
    ]}),
    new Paragraph({ spacing: { before: 800, after: 0 }, children: [] }),
    new Paragraph({ alignment: center, spacing, children: [
      new TextRun({ text: 'Краснодар 2026', font: FONT, size: FONT_SIZE }),
    ]}),
  ];
}

function createTableOfContents() {
  const tocEntries = [
    { text: 'ВВЕДЕНИЕ', page: '3' },
    { text: 'ГЛАВА 1 ТЕОРЕТИЧЕСКИЕ СВЕДЕНИЯ', page: '7' },
    { text: '1.1 Анализ предметной области', page: '7' },
    { text: '1.2 Обзор существующих решений', page: '12' },
    { text: '1.3 Архитектурные подходы', page: '16' },
    { text: '1.4 Технологии серверной части', page: '21' },
    { text: '1.5 Технологии клиентской части', page: '28' },
    { text: 'ГЛАВА 2 ПРАКТИЧЕСКАЯ ЧАСТЬ', page: '33' },
    { text: '2.1 Требования к системе', page: '33' },
    { text: '2.2 Установка средств разработки', page: '37' },
    { text: '2.3 Проектирование базы данных', page: '41' },
    { text: '2.4 Разработка серверной части', page: '46' },
    { text: '2.5 Разработка клиентской части', page: '54' },
    { text: '2.6 Конструктор Workflow и роли', page: '61' },
    { text: '2.7 Сборка и развёртывание', page: '65' },
    { text: 'ЗАКЛЮЧЕНИЕ', page: '68' },
    { text: 'ПРИЛОЖЕНИЯ', page: '71' },
    { text: 'СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ', page: '85' },
  ];

  const elements = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_SPACING, before: 0, after: 400 },
      children: [
        new TextRun({ text: 'СОДЕРЖАНИЕ', font: FONT, size: 32, bold: true }),
      ],
    }),
  ];

  for (const entry of tocEntries) {
    const isChapter = entry.text.startsWith('ГЛАВА') || entry.text === 'ВВЕДЕНИЕ' || entry.text === 'ЗАКЛЮЧЕНИЕ' || entry.text.startsWith('СПИСОК') || entry.text === 'ПРИЛОЖЕНИЯ';
    elements.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { line: LINE_SPACING, after: 0, before: 0 },
        tabStops: [
          { type: TabStopType.RIGHT, position: convertMillimetersToTwip(155), leader: 'dot' },
        ],
        indent: isChapter ? undefined : { left: 567 },
        children: [
          new TextRun({
            text: entry.text,
            font: FONT,
            size: FONT_SIZE,
            bold: isChapter,
          }),
          new TextRun({
            text: '\t',
            font: FONT,
            size: FONT_SIZE,
          }),
          new TextRun({
            text: entry.page,
            font: FONT,
            size: FONT_SIZE,
          }),
        ],
      })
    );
  }

  return elements;
}

// Build the document
const allContent = [
  ...contentToDocElements(INTRO),
  ...contentToDocElements(CH1_1),
  ...contentToDocElements(CH1_2),
  ...contentToDocElements(CH1_3),
  ...contentToDocElements(CH1_4),
  ...contentToDocElements(CH1_5),
  ...contentToDocElements(CH2_1),
  ...contentToDocElements(CH2_2),
  ...contentToDocElements(CH2_3),
  ...contentToDocElements(CH2_4),
  ...contentToDocElements(CH2_5),
  ...contentToDocElements(CH2_6),
  ...contentToDocElements(CH2_7),
  ...contentToDocElements(CONCLUSION),
  ...contentToDocElements(APPENDICES),
  ...contentToDocElements(REFERENCES),
];

const doc = new Document({
  styles: {
    default: {
      document: {
        run: {
          font: FONT,
          size: FONT_SIZE,
        },
        paragraph: {
          spacing: { line: LINE_SPACING },
        },
      },
    },
  },
  sections: [
    {
      properties: {
        page: {
          margin: {
            top: MARGIN_TOP,
            bottom: MARGIN_BOTTOM,
            left: MARGIN_LEFT,
            right: MARGIN_RIGHT,
          },
          pageNumbers: { start: 1 },
        },
      },
      children: createTitlePage(),
    },
    {
      properties: {
        page: {
          margin: {
            top: MARGIN_TOP,
            bottom: MARGIN_BOTTOM,
            left: MARGIN_LEFT,
            right: MARGIN_RIGHT,
          },
          pageNumbers: { start: 2 },
        },
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  children: [PageNumber.CURRENT],
                  font: FONT,
                  size: FONT_SIZE,
                }),
              ],
            }),
          ],
        }),
      },
      children: createTableOfContents(),
    },
    {
      properties: {
        page: {
          margin: {
            top: MARGIN_TOP,
            bottom: MARGIN_BOTTOM,
            left: MARGIN_LEFT,
            right: MARGIN_RIGHT,
          },
          pageNumbers: { start: 3 },
        },
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  children: [PageNumber.CURRENT],
                  font: FONT,
                  size: FONT_SIZE,
                }),
              ],
            }),
          ],
        }),
      },
      children: allContent,
    },
  ],
});

// Generate and write file
const buffer = await Packer.toBuffer(doc);
fs.writeFileSync('VKR_OPERA.docx', buffer);
console.log('Document generated: VKR_OPERA.docx');
console.log(`File size: ${(buffer.length / 1024).toFixed(1)} KB`);
