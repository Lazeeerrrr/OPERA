// generate-cheatsheet.mjs — сборка файла «Шпаргалка для защиты.docx».
import {
  Document, Packer, Paragraph, TextRun, AlignmentType, PageNumber, Footer,
  ShadingType, PageBreak, convertMillimetersToTwip,
} from 'docx';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

import { TITLE, SUBTITLE, SECTION_EASY, SECTION_MEDIUM } from './cheatsheet.mjs';
import { SECTION_HARD, SAFETY_PHRASES } from './cheatsheet-hard.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const FONT = 'Times New Roman';
const SIZE_BODY = 26;     // 13 pt — компактнее основного диплома
const SIZE_H1   = 32;     // 16 pt
const SIZE_H2   = 28;     // 14 pt
const SIZE_LEAD = 26;     // 13 pt
const LINE = 320;         // ~1.35
const MARGIN = {
  top: convertMillimetersToTwip(20),
  bottom: convertMillimetersToTwip(20),
  left: convertMillimetersToTwip(20),
  right: convertMillimetersToTwip(15),
};

const para = (text, opts = {}) => new Paragraph({
  alignment: opts.alignment ?? AlignmentType.JUSTIFIED,
  spacing: { line: LINE, before: opts.before ?? 0, after: opts.after ?? 0 },
  indent: opts.noIndent ? undefined : { firstLine: 567 },
  children: [new TextRun({ text, font: FONT, size: opts.size ?? SIZE_BODY,
    bold: !!opts.bold, italics: !!opts.italics })],
});

const h1 = (text) => new Paragraph({
  alignment: AlignmentType.CENTER,
  spacing: { line: LINE, before: 240, after: 200 },
  pageBreakBefore: true,
  children: [new TextRun({ text: text.toUpperCase(),
    font: FONT, size: SIZE_H1, bold: true })],
});

const h2 = (text) => new Paragraph({
  alignment: AlignmentType.LEFT,
  spacing: { line: LINE, before: 240, after: 80 },
  children: [new TextRun({ text, font: FONT, size: SIZE_H2, bold: true })],
});

const lead = (label, text) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED,
  spacing: { line: LINE, before: 80, after: 80 },
  indent: { left: 200 },
  children: [
    new TextRun({ text: label + ': ', font: FONT, size: SIZE_LEAD, bold: true }),
    new TextRun({ text, font: FONT, size: SIZE_LEAD }),
  ],
});

const bullet = (text) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED,
  spacing: { line: LINE, before: 0, after: 0 },
  indent: { left: 567, hanging: 283 },
  children: [new TextRun({ text: '• ' + text, font: FONT, size: SIZE_BODY })],
});

const codeBlock = (text) => {
  const lines = String(text).split('\n');
  return lines.map((line) => new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 240, before: 0, after: 0 },
    shading: { type: ShadingType.SOLID, color: 'F3F4F6' },
    indent: { left: 200 },
    children: [new TextRun({ text: line || ' ', font: 'Courier New', size: 20 })],
  }));
};

function blocksToElements(arr) {
  const out = [];
  for (const it of arr) {
    switch (it.type) {
      case 'h1':   out.push(h1(it.text)); break;
      case 'h2':   out.push(h2(it.text)); break;
      case 'p':    out.push(para(it.text, { noIndent: it.noIndent, bold: it.bold })); break;
      case 'lead': out.push(lead(it.label, it.text)); break;
      case 'list': for (const li of it.items) out.push(bullet(li)); break;
      case 'code':
        out.push(new Paragraph({ spacing: { before: 100 }, children: [] }));
        out.push(...codeBlock(it.text));
        out.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
        break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
//  Титульный блок
// ---------------------------------------------------------------------------
const titleBlock = [
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE, before: 480, after: 120 },
    children: [new TextRun({ text: TITLE.toUpperCase(),
      font: FONT, size: 36, bold: true })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE, before: 0, after: 240 },
    children: [new TextRun({ text: SUBTITLE, font: FONT, size: 28, italics: true })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE, before: 200, after: 200 },
    children: [new TextRun({
      text: 'Документ предназначен для устной защиты выпускной квалификационной работы. ' +
            'В каждом разделе вопросы упорядочены по нарастающей сложности; для каждого вопроса ' +
            'приведены краткий и развёрнутый варианты ответа.',
      font: FONT, size: SIZE_BODY,
    })],
  }),
];

// ---------------------------------------------------------------------------
//  Сборка
// ---------------------------------------------------------------------------
const allBody = [
  ...titleBlock,
  ...blocksToElements(SECTION_EASY),
  ...blocksToElements(SECTION_MEDIUM),
  ...blocksToElements(SECTION_HARD),
  ...blocksToElements(SAFETY_PHRASES),
];

const doc = new Document({
  creator: 'OPERA Diploma Generator',
  title: TITLE,
  description: SUBTITLE,
  styles: {
    default: {
      document: {
        run: { font: FONT, size: SIZE_BODY },
        paragraph: { spacing: { line: LINE } },
      },
    },
  },
  sections: [{
    properties: { page: { margin: MARGIN, pageNumbers: { start: 1 } } },
    footers: { default: new Footer({ children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT],
        font: FONT, size: SIZE_BODY })],
    })] }) },
    children: allBody,
  }],
});

const buffer = await Packer.toBuffer(doc);
const outFile = path.join(__dirname, 'Шпаргалка для защиты.docx');
fs.writeFileSync(outFile, buffer);
console.log(`Generated: ${outFile}`);
console.log(`Size: ${(buffer.length / 1024).toFixed(1)} KB`);
