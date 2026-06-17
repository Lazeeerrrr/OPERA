// Скриншоты для нового раздела ВКР: онбординг и адаптация интерфейса.
// Запускается на работающем стенде (frontend + backend в Docker).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('./screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function login(page) {
  await page.goto('http://localhost:5173/login');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1500);
  await page.fill('input[type="email"]', 'admin@opera.local');
  await page.fill('input[type="password"]', 'Admin1234!');
  await page.click('button[type="submit"]');
  await page.waitForTimeout(3000);
}

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
const page = await ctx.newPage();

console.log('Login...');
await login(page);

// На случай если редирект ушёл на /onboarding — это и нужно для первого скриншота.
console.log('Capturing 17-onboarding...');
await page.goto('http://localhost:5173/onboarding');
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(OUT_DIR, '17-onboarding.png'), fullPage: false });
console.log('  -> 17-onboarding.png');

// Кликаем по карточке "Пожарная служба" чтобы показать раскрытое описание
console.log('Capturing 18-onboarding-selected...');
const fireCard = await page.getByText('Пожарная служба', { exact: false }).first();
if (fireCard) {
  await fireCard.click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT_DIR, '18-onboarding-selected.png'), fullPage: false });
  console.log('  -> 18-onboarding-selected.png');
}

// Применяем шаблон через UI (нажимаем «Продолжить»)
console.log('Applying fire template...');
const continueBtn = await page.getByRole('button', { name: /Продолжить/i }).first();
if (continueBtn) {
  await continueBtn.click();
  await page.waitForTimeout(4000);
}

// Скриншот настроек с активной пожарной отраслью
console.log('Capturing 19-settings-industry...');
await page.goto('http://localhost:5173/settings');
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(OUT_DIR, '19-settings-industry.png'), fullPage: false });
console.log('  -> 19-settings-industry.png');

// Скриншот пустого списка заявок с новой терминологией
console.log('Capturing 20-requests-fire...');
await page.goto('http://localhost:5173/requests');
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(OUT_DIR, '20-requests-fire.png'), fullPage: false });
console.log('  -> 20-requests-fire.png');

await browser.close();
console.log('Done.');
