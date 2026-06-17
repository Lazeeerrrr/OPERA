import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await page.goto('http://localhost:5173/login');
await page.waitForLoadState('networkidle').catch(() => {});
await page.waitForTimeout(3000);
await page.screenshot({ path: './screenshots/01-login.png' });
console.log('Login screenshot saved');
await browser.close();
