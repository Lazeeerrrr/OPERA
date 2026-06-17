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
  await page.waitForURL('**/dashboard', { timeout: 15000 });
  await page.waitForTimeout(2500);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});

// 1) Login screen — fresh context, no auth
const loginCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const loginPage = await loginCtx.newPage();
console.log('Capturing 01-login (fresh context)...');
await loginPage.goto('http://localhost:5173/login', { waitUntil: 'domcontentloaded' });
await loginPage.waitForTimeout(2500);
await loginPage.screenshot({ path: path.join(OUT_DIR, '01-login.png'), fullPage: false });
console.log('  -> 01-login.png');
await loginCtx.close();

// 2) Calendar + first request detail (after auth)
const page = await context.newPage();
console.log('Logging in...');
await login(page);

console.log('Capturing 15-calendar...');
await page.goto('http://localhost:5173/calendar');
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(OUT_DIR, '15-calendar.png'), fullPage: false });
console.log('  -> 15-calendar.png');

console.log('Capturing 16-request-detail...');
await page.goto('http://localhost:5173/requests');
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(2000);
const firstRow = await page.$('div[role="row"]:nth-child(2), .MuiDataGrid-row');
if (firstRow) {
  await firstRow.click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT_DIR, '16-request-detail.png'), fullPage: false });
  console.log('  -> 16-request-detail.png');
} else {
  console.log('  no rows found, skipping detail');
}

await browser.close();
console.log('Done.');
