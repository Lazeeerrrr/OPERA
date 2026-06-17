// Генерация .pptx-файла презентации защиты ВКР через pptxgenjs.
import pptxgen from 'pptxgenjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLIDES } from './slides-content.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');

// ---------------------------------------------------------------------------
//  Цвета и константы дизайна
// ---------------------------------------------------------------------------
const ACCENT       = '1E3A8A'; // основной акцент (синий)
const ACCENT_LIGHT = 'EEF2FF'; // светлый фон
const TEXT_DARK    = '0F172A';
const TEXT_GRAY    = '64748B';
const BG_WHITE     = 'FFFFFF';
const SUCCESS      = '16A34A';

const FONT_FACE = 'Calibri';

const pptx = new pptxgen();
pptx.layout = 'LAYOUT_WIDE';   // 13.33 x 7.5 дюймов, 16:9
pptx.author = 'OPERA Diploma Generator';
pptx.title  = 'Презентация защиты ВКР';

const W = 13.33;
const H = 7.5;

// ---------------------------------------------------------------------------
//  Универсальный фон / шапка / номер
// ---------------------------------------------------------------------------
function addPageFrame(slide, slideIndex, total) {
  // Верхняя цветная полоска
  slide.addShape(pptx.ShapeType.rect, {
    x: 0, y: 0, w: W, h: 0.12,
    fill: { color: ACCENT }, line: { color: ACCENT },
  });
  // Номер слайда внизу справа
  slide.addText(`${slideIndex} / ${total}`, {
    x: W - 1.2, y: H - 0.4, w: 1.0, h: 0.3,
    fontFace: FONT_FACE, fontSize: 10, color: TEXT_GRAY,
    align: 'right',
  });
  // Краткое название работы внизу слева
  slide.addText('ВКР · Информационная система оперативного планирования', {
    x: 0.4, y: H - 0.4, w: 9, h: 0.3,
    fontFace: FONT_FACE, fontSize: 10, color: TEXT_GRAY,
    align: 'left',
  });
}

function addTitle(slide, text) {
  slide.addText(text, {
    x: 0.5, y: 0.4, w: W - 1.0, h: 0.9,
    fontFace: FONT_FACE, fontSize: 28, bold: true, color: TEXT_DARK,
    align: 'left', valign: 'middle',
  });
  slide.addShape(pptx.ShapeType.line, {
    x: 0.5, y: 1.35, w: 1.5, h: 0,
    line: { color: ACCENT, width: 3 },
  });
}

function addSubtitle(slide, text, y = 1.5) {
  slide.addText(text, {
    x: 0.5, y, w: W - 1.0, h: 0.4,
    fontFace: FONT_FACE, fontSize: 14, italic: true, color: TEXT_GRAY,
    align: 'left',
  });
}

function bulletList(slide, items, x, y, w, h, fontSize = 16) {
  slide.addText(
    items.map((t) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: true } })),
    {
      x, y, w, h,
      fontFace: FONT_FACE, fontSize, color: TEXT_DARK,
      paraSpaceAfter: 8, valign: 'top',
    },
  );
}

// ---------------------------------------------------------------------------
//  Отрисовка слайдов по типу
// ---------------------------------------------------------------------------
const renderers = {
  // ----- титульный -----
  title(slide, s) {
    slide.background = { color: BG_WHITE };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0, y: 0, w: W, h: 1.5,
      fill: { color: ACCENT }, line: { color: ACCENT },
    });
    slide.addText('OPERA', {
      x: 0.5, y: 0.35, w: 5, h: 0.7,
      fontFace: FONT_FACE, fontSize: 36, bold: true, color: BG_WHITE,
    });
    slide.addText('ВЫПУСКНАЯ КВАЛИФИКАЦИОННАЯ РАБОТА', {
      x: 0.5, y: 0.95, w: 12, h: 0.4,
      fontFace: FONT_FACE, fontSize: 12, color: BG_WHITE, charSpacing: 4,
    });
    slide.addText(s.title, {
      x: 0.5, y: 2.2, w: W - 1, h: 2.5,
      fontFace: FONT_FACE, fontSize: 32, bold: true, color: TEXT_DARK,
      align: 'left', valign: 'top',
    });
    slide.addText(s.subtitle, {
      x: 0.5, y: 4.6, w: W - 1, h: 0.5,
      fontFace: FONT_FACE, fontSize: 18, italic: true, color: TEXT_GRAY,
    });
    slide.addText(s.footerLines.join('\n'), {
      x: 0.5, y: 5.4, w: W - 1, h: 1.6,
      fontFace: FONT_FACE, fontSize: 14, color: TEXT_DARK,
      paraSpaceAfter: 4,
    });
  },

  // ----- маркированный список -----
  bullets(slide, s) {
    addTitle(slide, s.title);
    bulletList(slide, s.bullets, 0.5, 1.7, W - 1, H - 2.5, 17);
  },

  // ----- цель и задачи -----
  goalsTasks(slide, s) {
    addTitle(slide, s.title);
    slide.addText('Цель', {
      x: 0.5, y: 1.6, w: 1.5, h: 0.4,
      fontFace: FONT_FACE, fontSize: 16, bold: true, color: ACCENT,
    });
    slide.addText(s.goal, {
      x: 0.5, y: 2.0, w: W - 1, h: 1.0,
      fontFace: FONT_FACE, fontSize: 15, color: TEXT_DARK,
      align: 'justify',
    });
    slide.addText('Задачи', {
      x: 0.5, y: 3.1, w: 2, h: 0.4,
      fontFace: FONT_FACE, fontSize: 16, bold: true, color: ACCENT,
    });
    const items = s.tasks.map((t, i) => `${i + 1}. ${t}`);
    bulletList(slide, items, 0.5, 3.55, W - 1, H - 4.3, 14);
  },

  // ----- три раздела -----
  sections(slide, s) {
    addTitle(slide, s.title);
    let y = 1.7;
    const blockH = (H - 2.4) / s.sections.length;
    for (const sec of s.sections) {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.5, y, w: 0.1, h: blockH - 0.15,
        fill: { color: ACCENT }, line: { color: ACCENT },
      });
      slide.addText(sec.heading, {
        x: 0.7, y, w: W - 1.2, h: 0.4,
        fontFace: FONT_FACE, fontSize: 16, bold: true, color: ACCENT,
      });
      slide.addText(sec.text, {
        x: 0.7, y: y + 0.45, w: W - 1.2, h: blockH - 0.6,
        fontFace: FONT_FACE, fontSize: 14, color: TEXT_DARK,
        align: 'justify',
      });
      y += blockH;
    }
  },

  // ----- сравнительная таблица решений -----
  compareTable(slide, s) {
    addTitle(slide, s.title);
    const cols = s.headers.length;
    const totalW = W - 1;
    const firstColW = 3.2;
    const otherColW = (totalW - firstColW) / (cols - 1);
    const colW = [firstColW, ...Array(cols - 1).fill(otherColW)];
    const rows = [
      s.headers.map((h, i) => ({
        text: h,
        options: {
          bold: true, color: BG_WHITE, fill: { color: ACCENT },
          fontSize: 13, align: 'center', fontFace: FONT_FACE,
          valign: 'middle',
        },
      })),
      ...s.rows.map((r) => r.map((cell, i) => ({
        text: cell,
        options: {
          fontSize: 12, fontFace: FONT_FACE, color: TEXT_DARK,
          align: i === 0 ? 'left' : 'center', valign: 'middle',
          fill: { color: i === 0 ? ACCENT_LIGHT : BG_WHITE },
        },
      }))),
    ];
    slide.addTable(rows, {
      x: 0.5, y: 1.6, w: totalW, colW,
      rowH: 0.42, border: { type: 'solid', color: 'CBD5E1', pt: 0.5 },
    });
    slide.addText(s.conclusion, {
      x: 0.5, y: H - 1.4, w: W - 1, h: 0.7,
      fontFace: FONT_FACE, fontSize: 13, italic: true, color: TEXT_DARK,
      fill: { color: ACCENT_LIGHT }, align: 'justify',
    });
  },

  // ----- две колонки требований -----
  twoColumns(slide, s) {
    addTitle(slide, s.title);
    const colW = (W - 1.2) / 2;
    // Левая
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.5, y: 1.6, w: colW, h: 0.5,
      fill: { color: ACCENT }, line: { color: ACCENT },
    });
    slide.addText(s.leftHeading, {
      x: 0.5, y: 1.6, w: colW, h: 0.5,
      fontFace: FONT_FACE, fontSize: 14, bold: true, color: BG_WHITE,
      align: 'center', valign: 'middle',
    });
    bulletList(slide, s.leftBullets, 0.5, 2.2, colW, H - 3.0, 13);
    // Правая
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.5 + colW + 0.2, y: 1.6, w: colW, h: 0.5,
      fill: { color: SUCCESS }, line: { color: SUCCESS },
    });
    slide.addText(s.rightHeading, {
      x: 0.5 + colW + 0.2, y: 1.6, w: colW, h: 0.5,
      fontFace: FONT_FACE, fontSize: 14, bold: true, color: BG_WHITE,
      align: 'center', valign: 'middle',
    });
    bulletList(slide, s.rightBullets, 0.5 + colW + 0.2, 2.2, colW, H - 3.0, 13);
  },

  // ----- выбор стека (3 варианта) -----
  stackChoice(slide, s) {
    addTitle(slide, s.title);
    addSubtitle(slide, s.subtitle, 1.5);
    const colW = (W - 1.2) / 3;
    let x = 0.5;
    for (const c of s.choices) {
      const fillColor = c.accent ? ACCENT : 'F1F5F9';
      const textColor = c.accent ? BG_WHITE : TEXT_DARK;
      const subColor  = c.accent ? 'CBD5E1' : TEXT_GRAY;
      slide.addShape(pptx.ShapeType.rect, {
        x, y: 2.2, w: colW, h: 4.2,
        fill: { color: fillColor }, line: { color: c.accent ? ACCENT : 'CBD5E1', width: 1 },
      });
      slide.addText(c.name, {
        x, y: 2.4, w: colW, h: 0.6,
        fontFace: FONT_FACE, fontSize: 22, bold: true, color: textColor,
        align: 'center',
      });
      slide.addText(`${c.score} / 25`, {
        x, y: 3.1, w: colW, h: 1.0,
        fontFace: FONT_FACE, fontSize: 48, bold: true, color: textColor,
        align: 'center',
      });
      slide.addText(c.accent ? 'выбрано' : '', {
        x, y: 4.2, w: colW, h: 0.4,
        fontFace: FONT_FACE, fontSize: 12, italic: true, color: subColor,
        align: 'center',
      });
      slide.addText(c.note, {
        x: x + 0.2, y: 4.7, w: colW - 0.4, h: 1.4,
        fontFace: FONT_FACE, fontSize: 11, color: textColor,
        align: 'center', valign: 'top',
      });
      x += colW + 0.1;
    }
    slide.addText(s.conclusion, {
      x: 0.5, y: H - 0.85, w: W - 1, h: 0.5,
      fontFace: FONT_FACE, fontSize: 12, italic: true, color: TEXT_GRAY,
      align: 'center',
    });
  },

  // ----- большая картинка -----
  image(slide, s) {
    addTitle(slide, s.title);
    const imgPath = path.join(SCREENSHOTS_DIR, s.image);
    if (fs.existsSync(imgPath)) {
      slide.addImage({
        path: imgPath, x: 1.5, y: 1.6, w: 10.3, h: 4.6,
        sizing: { type: 'contain', w: 10.3, h: 4.6 },
      });
    }
    slide.addText(s.caption, {
      x: 0.5, y: H - 1.4, w: W - 1, h: 0.85,
      fontFace: FONT_FACE, fontSize: 12, color: TEXT_DARK,
      align: 'justify', italic: true,
    });
  },

  // ----- картинка + буллеты -----
  imageWithBullets(slide, s) {
    addTitle(slide, s.title);
    const imgPath = path.join(SCREENSHOTS_DIR, s.image);
    if (fs.existsSync(imgPath)) {
      slide.addImage({
        path: imgPath, x: 0.5, y: 1.6, w: 7.0, h: 5.2,
        sizing: { type: 'contain', w: 7.0, h: 5.2 },
      });
    }
    bulletList(slide, s.bullets, 7.7, 1.7, W - 8.2, H - 2.5, 13);
  },

  // ----- сетка отраслей -----
  industryGrid(slide, s) {
    addTitle(slide, s.title);
    addSubtitle(slide, s.subtitle, 1.5);
    const cardW = 2.4;
    const cardH = 1.6;
    const gap = 0.15;
    const totalW = cardW * 5 + gap * 4;
    let x = (W - totalW) / 2;
    const y = 2.2;
    for (const ind of s.industries) {
      slide.addShape(pptx.ShapeType.rect, {
        x, y, w: cardW, h: cardH,
        fill: { color: ind.color }, line: { color: ind.color },
      });
      slide.addText(ind.name, {
        x: x + 0.15, y: y + 0.2, w: cardW - 0.3, h: 0.6,
        fontFace: FONT_FACE, fontSize: 14, bold: true, color: BG_WHITE,
        align: 'center', valign: 'middle',
      });
      slide.addText(`«${ind.term}»`, {
        x: x + 0.15, y: y + 0.85, w: cardW - 0.3, h: 0.5,
        fontFace: FONT_FACE, fontSize: 12, italic: true, color: BG_WHITE,
        align: 'center',
      });
      x += cardW + gap;
    }
    slide.addText(s.conclusion, {
      x: 0.5, y: 4.2, w: W - 1, h: 2.4,
      fontFace: FONT_FACE, fontSize: 14, color: TEXT_DARK,
      align: 'justify',
    });
  },

  // ----- две картинки рядом -----
  twoImages(slide, s) {
    addTitle(slide, s.title);
    const imgW = (W - 1.2) / 2;
    const imgH = 4.2;
    const leftPath  = path.join(SCREENSHOTS_DIR, s.leftImage);
    const rightPath = path.join(SCREENSHOTS_DIR, s.rightImage);
    if (fs.existsSync(leftPath)) {
      slide.addImage({ path: leftPath,  x: 0.5,           y: 1.6, w: imgW, h: imgH,
        sizing: { type: 'contain', w: imgW, h: imgH } });
    }
    if (fs.existsSync(rightPath)) {
      slide.addImage({ path: rightPath, x: 0.7 + imgW,    y: 1.6, w: imgW, h: imgH,
        sizing: { type: 'contain', w: imgW, h: imgH } });
    }
    slide.addText(s.leftCaption, {
      x: 0.5, y: 5.85, w: imgW, h: 0.7,
      fontFace: FONT_FACE, fontSize: 11, italic: true, color: TEXT_DARK, align: 'left',
    });
    slide.addText(s.rightCaption, {
      x: 0.7 + imgW, y: 5.85, w: imgW, h: 0.7,
      fontFace: FONT_FACE, fontSize: 11, italic: true, color: TEXT_DARK, align: 'left',
    });
    slide.addText(s.conclusion, {
      x: 0.5, y: 6.6, w: W - 1, h: 0.5,
      fontFace: FONT_FACE, fontSize: 12, color: ACCENT, bold: true,
      align: 'center',
    });
  },

  // ----- таблица тестов -----
  testTable(slide, s) {
    addTitle(slide, s.title);
    addSubtitle(slide, s.subtitle, 1.5);
    const totalW = W - 1;
    const colW = [3.2, 2.6, 2.0, 1.8, totalW - 9.6];
    const rows = [
      s.headers.map((h) => ({
        text: h,
        options: {
          bold: true, color: BG_WHITE, fill: { color: ACCENT },
          fontSize: 13, align: 'center', fontFace: FONT_FACE, valign: 'middle',
        },
      })),
      ...s.rows.map((r) => r.map((cell, i) => ({
        text: cell,
        options: {
          fontSize: 12, fontFace: FONT_FACE, color: TEXT_DARK,
          align: i === 0 ? 'left' : 'center', valign: 'middle',
          fill: { color: i === 0 ? ACCENT_LIGHT : BG_WHITE },
        },
      }))),
    ];
    slide.addTable(rows, {
      x: 0.5, y: 2.1, w: totalW, colW,
      rowH: 0.5, border: { type: 'solid', color: 'CBD5E1', pt: 0.5 },
    });
    slide.addText(s.conclusion, {
      x: 0.5, y: H - 1.4, w: W - 1, h: 0.7,
      fontFace: FONT_FACE, fontSize: 13, italic: true, color: TEXT_DARK,
      fill: { color: ACCENT_LIGHT }, align: 'justify',
    });
  },

  // ----- финальный «спасибо» -----
  thankYou(slide, s) {
    const bgPath = path.join(SCREENSHOTS_DIR, s.background);
    if (fs.existsSync(bgPath)) {
      slide.addImage({
        path: bgPath, x: 0, y: 0, w: W, h: H,
        sizing: { type: 'cover', w: W, h: H },
        transparency: 70,
      });
    }
    slide.addShape(pptx.ShapeType.rect, {
      x: 0, y: 0, w: W, h: H,
      fill: { color: ACCENT, transparency: 30 }, line: { color: ACCENT },
    });
    slide.addText(s.title, {
      x: 0, y: 2.5, w: W, h: 1.5,
      fontFace: FONT_FACE, fontSize: 64, bold: true, color: BG_WHITE,
      align: 'center', valign: 'middle',
    });
    slide.addText(s.subtitle, {
      x: 0, y: 4.5, w: W, h: 0.7,
      fontFace: FONT_FACE, fontSize: 22, italic: true, color: BG_WHITE,
      align: 'center',
    });
  },

  // ----- backup -----
  backup(slide, s) {
    slide.addShape(pptx.ShapeType.rect, {
      x: 0, y: 0, w: W, h: 0.9,
      fill: { color: '94A3B8' }, line: { color: '94A3B8' },
    });
    slide.addText('РЕЗЕРВНЫЙ СЛАЙД (для ответов на вопросы)', {
      x: 0.5, y: 0.2, w: W - 1, h: 0.5,
      fontFace: FONT_FACE, fontSize: 12, bold: true, color: BG_WHITE,
      charSpacing: 3,
    });
    slide.addText(s.title, {
      x: 0.5, y: 1.1, w: W - 1, h: 0.8,
      fontFace: FONT_FACE, fontSize: 26, bold: true, color: TEXT_DARK,
    });
    bulletList(slide, s.bullets, 0.5, 2.2, W - 1, H - 3.0, 16);
  },
};

// ---------------------------------------------------------------------------
//  Сборка
// ---------------------------------------------------------------------------
const total = SLIDES.length;
SLIDES.forEach((s, idx) => {
  const slide = pptx.addSlide();
  slide.background = { color: BG_WHITE };
  const renderer = renderers[s.type];
  if (!renderer) {
    console.warn(`Unknown slide type: ${s.type}`);
    return;
  }
  renderer(slide, s);
  // Не ставим номер на титульный и финальный
  if (s.type !== 'title' && s.type !== 'thankYou') {
    addPageFrame(slide, idx + 1, total);
  }
});

const outFile = path.join(__dirname, 'Презентация защиты.pptx');
await pptx.writeFile({ fileName: outFile });
console.log(`Generated: ${outFile}`);
const sizeKB = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Size: ${sizeKB} KB, slides: ${total}`);
