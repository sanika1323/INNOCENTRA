// Visual smoke: walks every screen and saves screenshots. Usage: node scripts/smoke.mjs [baseUrl] [outDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? '/tmp/shots';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
const errors = [];
page.on('pageerror', (e) => errors.push(page.url() + ' pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
await page.addInitScript(() => { try { localStorage.setItem('innocentra.introEnabled', '0'); } catch {} });
await page.goto(base);
await page.getByTestId('reviewer-name').fill('A. Reviewer');
await page.getByTestId('sign-in').click();
await page.getByTestId('featured').locator('[data-testid=case-card]').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/r-01-landing.png` });
await page.evaluate(() => document.querySelector('#main')?.scrollTo(0, 900)); await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/r-02-home-rows.png` });
for (const id of ['central-park-five', 'norfolk-four', 'pike']) {
  for (const [path, name] of [['', 'story'], ['evidence', 'evidence'], ['evidence?view=people', 'people'], ['network', 'network'], ['fairness', 'fairness'], ['fairness?view=report', 'report']]) {
    await page.goto(`${base}/case/${id}${path ? '/' + path : ''}`);
    await page.waitForTimeout(path === 'network' ? 2500 : 1400);
    await page.screenshot({ path: `${out}/r-${id}-${name}.png` });
    if (name === 'story') {
      await page.evaluate(() => document.querySelector('[data-testid=story]')?.scrollTo(0, 560)); await page.waitForTimeout(900);
      await page.screenshot({ path: `${out}/r-${id}-story2.png` });
    }
    if (name === 'fairness') {
      await page.getByTestId('fairness-card').first().click(); await page.waitForTimeout(800);
      await page.screenshot({ path: `${out}/r-${id}-fairness-detail.png` });
    }
    if (name === 'network') {
      await page.locator('[data-net-node]').nth(2).click(); await page.waitForTimeout(900);
      await page.screenshot({ path: `${out}/r-${id}-network-focus.png` });
    }
  }
}
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
