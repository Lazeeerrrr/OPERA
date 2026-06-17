import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('./screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PAGES = [
  { name: '01-login', url: 'http://localhost:5173/login', auth: false, wait: 1500 },
  { name: '02-dashboard', url: 'http://localhost:5173/dashboard', auth: true, wait: 3000 },
  { name: '03-requests-list', url: 'http://localhost:5173/requests', auth: true, wait: 2500 },
  { name: '04-request-create', url: 'http://localhost:5173/requests/new', auth: true, wait: 2000 },
  { name: '05-map', url: 'http://localhost:5173/map', auth: true, wait: 4000 },
  { name: '06-workflow', url: 'http://localhost:5173/workflow', auth: true, wait: 3000 },
  { name: '07-brigades', url: 'http://localhost:5173/brigades', auth: true, wait: 2000 },
  { name: '08-users', url: 'http://localhost:5173/users', auth: true, wait: 2000 },
  { name: '09-employees', url: 'http://localhost:5173/employees', auth: true, wait: 2000 },
  { name: '10-profile', url: 'http://localhost:5173/profile', auth: true, wait: 2000 },
  { name: '11-analytics', url: 'http://localhost:5173/analytics', auth: true, wait: 3000 },
  { name: '12-reports', url: 'http://localhost:5173/reports', auth: true, wait: 2000 },
  { name: '13-settings', url: 'http://localhost:5173/settings', auth: true, wait: 2000 },
];

async function login(page) {
  await page.goto('http://localhost:5173/login');
  await page.waitForLoadState('networkidle');
  await page.fill('input[type="email"]', 'admin@opera.local');
  await page.fill('input[type="password"]', 'Admin1234!');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard', { timeout: 10000 });
  await page.waitForTimeout(2000);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();

console.log('Logging in...');
await login(page);
console.log('OK');

for (const p of PAGES) {
  try {
    console.log(`Capturing ${p.name}: ${p.url}`);
    if (p.url.includes('/login') && p.name === '01-login') {
      await context.clearCookies();
      const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
      const page2 = await ctx2.newPage();
      await page2.goto(p.url);
      await page2.waitForLoadState('networkidle');
      await page2.waitForTimeout(p.wait);
      await page2.screenshot({ path: path.join(OUT_DIR, `${p.name}.png`), fullPage: false });
      await ctx2.close();
      // re-login on the main page
      await login(page);
    } else {
      await page.goto(p.url);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(p.wait);
      await page.screenshot({ path: path.join(OUT_DIR, `${p.name}.png`), fullPage: false });
    }
    console.log(`  -> screenshots/${p.name}.png`);
  } catch (e) {
    console.error(`  FAILED ${p.name}: ${e.message}`);
  }
}

// Bonus: dark theme dashboard
try {
  console.log('Capturing dark theme dashboard...');
  await page.goto('http://localhost:5173/dashboard');
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2000);
  // Toggle theme via store (set localStorage)
  await page.evaluate(() => {
    const raw = localStorage.getItem('opera.theme');
    const cur = raw ? JSON.parse(raw) : { state: { mode: 'light' }, version: 0 };
    cur.state.mode = 'dark';
    localStorage.setItem('opera.theme', JSON.stringify(cur));
  });
  await page.reload();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(OUT_DIR, '14-dashboard-dark.png'), fullPage: false });
  console.log('  -> screenshots/14-dashboard-dark.png');
} catch (e) {
  console.error(`  FAILED dark: ${e.message}`);
}

await browser.close();
console.log('\nDone.');
