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

console.log('Logging in...');
await login(page);

// После логина онбординг должен открыться автоматически
await page.waitForURL((url) => /onboarding|dashboard/.test(url.toString()), { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(2500);
console.log('URL after login:', page.url());
await page.screenshot({ path: path.join(OUT_DIR, '17-onboarding.png'), fullPage: false });
console.log('  -> 17-onboarding.png');

// Если онбординг — выберем "Пожарная служба" и нажмём Продолжить
if (page.url().includes('/onboarding')) {
  console.log('On onboarding page, selecting fire industry...');
  // карточки с MuiCardActionArea, ищем по тексту
  const fireCard = await page.getByText('Пожарная служба').first();
  await fireCard.click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT_DIR, '17b-onboarding-selected.png'), fullPage: false });
  console.log('  -> 17b-onboarding-selected.png');

  // Нажимаем "Продолжить"
  const btn = await page.getByRole('button', { name: /Продолжить/ });
  await btn.click();
  await page.waitForTimeout(3500);
  console.log('After apply, URL:', page.url());

  await page.screenshot({ path: path.join(OUT_DIR, '18-after-onboarding-dashboard.png'), fullPage: false });
  console.log('  -> 18-after-onboarding-dashboard.png');

  // Зайдём в "Заявки" (теперь должно быть "Вызовы" для пожарных)
  await page.goto('http://localhost:5173/requests');
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUT_DIR, '19-requests-fire.png'), fullPage: false });
  console.log('  -> 19-requests-fire.png');

  // Откроем настройки
  await page.goto('http://localhost:5173/settings');
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUT_DIR, '20-settings-industry.png'), fullPage: false });
  console.log('  -> 20-settings-industry.png');
}

await browser.close();
console.log('Done.');
