// End-to-end workflow test WITHOUT a Firebase project: landing, discovery, sample cases, every workspace
// section, review actions, case creation, intake and report export.
// Usage: node scripts/e2e-local.mjs http://localhost:4173
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] ?? 'http://localhost:4173';
const fx = new URL('../tests/fixtures/', import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 960 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.setItem('innocentra.introEnabled', '0'); } catch {} });
const step = (s) => console.log('✓', s);
const countIs = async (loc, n) => { for (let i = 0; i < 40; i++) { if ((await loc.count()) === n) return; await page.waitForTimeout(150); } assert.equal(await loc.count(), n); };

/* ---------- home ---------- */
await page.goto(base);
await page.getByTestId('reviewer-name').fill('E2E Reviewer');
await page.getByTestId('sign-in').click();
await page.getByRole('heading', { name: /Every Piece of Evidence\s*Deserves a Second Look/ }).waitFor();
const featured = page.getByTestId('featured').getByTestId('case-card');
await featured.nth(2).waitFor({ timeout: 20000 });
assert.equal(await featured.count(), 3);
await page.getByTestId('all-cases').getByTestId('new-case-card').waitFor();
step('home: headline, featured investigations (3 preloaded) and all-cases grid with "create"');

await page.getByTestId('explore-cases').click();
await page.getByTestId('row-featured').getByRole('button', { name: 'Open The Central Park Five' }).click();
await page.waitForURL(/\/case\/central-park-five$/);
assert.match(await page.getByTestId('sample-disclaimer').innerText(), /did not process the real investigation/);
await page.getByTestId('story').waitFor();
assert.ok(Number(await page.getByTestId('metric-contradictions').locator('.font-display').innerText()) >= 2);
assert.ok((await page.getByTestId('story-beat').count()) >= 6);
assert.ok((await page.getByTestId('storyline-dot').count()) >= 7);
await page.getByTestId('story-beat').filter({ hasText: 'Convictions vacated' }).click();
await page.getByTestId('beat-detail').filter({ hasText: 'Convictions vacated' }).waitFor();
step('story: disclaimer, numbers, storyline band + beat reel; selecting a beat shows sources, people, evidence');
await page.getByTestId('privacy-toggle').filter({ hasText: /Auto hybrid/ }).waitFor();
await page.getByTestId('ask-open').click();
await page.getByTestId('ask-suggestion').first().click();
await page.getByTestId('ask-answer').filter({ hasText: /AI not configured/ }).waitFor();
await page.getByTestId('ask-close').click();
step('historical sample defaults to Auto hybrid; Ask the case reports honestly when AI is not configured');

/* ---------- fairness review ---------- */
await page.getByTestId('tab-fairness').click();
await page.getByTestId('fairness-review').waitFor();
for (const k of ['overlooked', 'contradiction', 'alternative', 'unresolved']) assert.ok(Number(await page.getByTestId(`cat-${k}`).locator('.font-display').innerText()) >= 1, k);
await page.getByTestId('theory-panel').waitFor();
await page.getByTestId('fairness-card').filter({ hasText: 'DNA excluded all five defendants' }).click();
const detail = page.getByTestId('fairness-detail');
await detail.getByTestId('flag-toggle').click();
await detail.getByText('Flagged').first().waitFor();
await detail.getByTestId('note-input').fill('Ask the lab for the 1990 exclusion report');
await detail.getByTestId('note-add').click();
await detail.getByTestId('note').first().waitFor();
await detail.getByTestId('decide-confirmed').click();
await detail.getByTestId('saved').waitFor();
await detail.getByTestId('detail-close').click();
await page.getByRole('button', { name: 'flagged', exact: true }).click();
await countIs(page.getByTestId('fairness-card'), 1);
step('fairness review: theory vs review, 4 categories; insight card → detail: flag, note, confirm; flagged filter');
await page.getByRole('button', { name: 'all', exact: true }).click();
assert.match(await page.getByTestId('fairness-card').filter({ hasText: 'Did the five take part alongside Reyes?' }).innerText(), /Disputed claim/i);
assert.match(await page.getByTestId('fairness-card').filter({ hasText: 'Long unrecorded questioning' }).innerText(), /AI hypothesis/i);
step('facts, disputed claims and AI hypotheses are labelled distinctly');
await page.getByTestId('cat-alternative').click();
await countIs(page.getByTestId('fairness-card'), 1);
await page.getByTestId('cat-alternative').click();
await page.getByTestId('fairness-card').filter({ hasText: 'DNA excluded all five defendants' }).click();
await detail.getByTestId('open-original').first().click();
await page.waitForURL(/\/evidence$/);
const mark = page.locator('[data-trace-target="1"]');
await mark.waitFor();
assert.match(await mark.innerText(), /did not match semen/);
await page.getByTestId('back-to-gallery').click();
await page.getByTestId('evidence-card').nth(4).waitFor();
step('open original evidence → exact quote highlighted in the reader; back to the evidence gallery');

/* ---------- evidence network ---------- */
await page.getByTestId('tab-network').click();
await page.getByTestId('evidence-network').waitFor();
await page.locator('[data-net-node="central-park-five:person:matias reyes"]').waitFor();
await page.getByTestId('network-search').fill('Matias Reyes');
await page.getByTestId('network-search').press('Enter');
await page.getByTestId('network-inspector').waitFor();
assert.match(await page.getByTestId('network-inspector').innerText(), /DNA comparison[\s\S]*Match/i);
await page.getByTestId('network-inspector').getByRole('button', { name: /DNA match \(2002\)/ }).click();
await page.getByTestId('edge-why').waitFor();
assert.match(await page.getByTestId('edge-why').innerText(), /Contradicts original theory[\s\S]*Documented in the cited source/i);
await page.getByTestId('lens-challenges').click();
await page.getByTestId('lens-all').click();
await page.getByTestId('network-filters').click();
await page.getByTestId('filter-supports').click();
await page.getByTestId('filter-supports').click();
step('network: search → node inspector with sourced facts → edge "why linked" with provenance; lens + filters');

/* ---------- people & accounts ---------- */
await page.getByTestId('tab-evidence').click();
await page.getByTestId('view-people').click();
await page.getByTestId('account-matrix').waitFor();
assert.ok((await page.getByTestId('cell-differs').count()) >= 1);
await page.getByTestId('compare-topic').first().click();
await page.getByTestId('statement-compare').waitFor();
step('people & accounts: account matrix highlights differing values; side-by-side comparison');

/* ---------- fictional sample: conflict beat + rationale rule ---------- */
await page.goto(`${base}/case/pike/fairness`);
await page.getByTestId('fairness-card').filter({ hasText: '~30 min' }).click();
await detail.getByTestId('decide-rejected').click();
await detail.getByText('Add a short rationale').waitFor();
await detail.getByTestId('decide-confirmed').click();
await detail.getByTestId('saved').waitFor();
await detail.getByTestId('detail-close').click();
await page.getByTestId('tab-story').click();
const conflict = page.getByTestId('conflict-beat');
await conflict.waitFor();
assert.match(await conflict.innerText(), /~21:40[\s\S]*~22:10/);
await conflict.getByTestId('compare-accounts').click();
await page.getByTestId('statement-compare').waitFor();
step('Pike: conflict confirmed (reject needs rationale); story shows the two accounts as one "versus" beat → compare');

/* ---------- create a new case + intake ---------- */
await page.getByTestId('nav-create-case').click();
await page.getByTestId('new-case-title').fill('State v. Test Upload');
await page.getByTestId('new-case-theory').fill('The defendant robbed the store at about 9:40 PM.');
await page.getByTestId('create-case-submit').click();
await page.waitForURL(/\/case\/case-[a-z0-9]+\/evidence$/);
await page.getByTestId('dropzone').waitFor();
await page.getByTestId('file-input').setInputFiles([`${fx}WS-04.txt`, `${fx}WS-03-Kim.pdf`]);
await page.getByTestId('doc-WS-04').waitFor();
await page.getByTestId('analyze-WS-04').click();
await page.getByTestId('toast').filter({ hasText: /AI not configured/ }).waitFor();
const pdfDoc = page.locator('[data-testid^="doc-"]:not([data-testid="doc-WS-04"])').first();
await pdfDoc.click();
await page.getByText('p 1 / 2').waitFor();
await page.getByTestId('tab-fairness').click();
await page.getByTestId('fairness-card').filter({ hasText: /white van/i }).waitFor();
step('new case → dropzone → .txt + 2-page .pdf intake → rules find a single-source lead; honest "AI not configured"');
await page.getByTestId('tab-network').click();
await page.locator('[data-net-node]').first().waitFor();
await page.getByTestId('tab-story').click();
await page.getByTestId('story-timeline').waitFor();
step('new case uses the same Story and Evidence Network');
await page.goto(`${base}/`);
await page.getByTestId('row-continue').getByRole('button', { name: 'Open State v. Test Upload' }).waitFor();
step('home: new case appears in Continue reviewing');

/* ---------- report ---------- */
await page.goto(`${base}/case/pike/fairness?view=report`);
await page.getByTestId('validation-ok').waitFor();
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-html').click()]);
const html = readFileSync(await dl.path(), 'utf8');
assert.match(html, /Around 9:40 PM a man came in/);
assert.match(html, /Confirmed \(relevant\) by E2E Reviewer/);
step('report validates citations and exports HTML with reviewer decisions');

/* ---------- persistence ---------- */
await page.reload();
await page.goto(`${base}/case/central-park-five/fairness`);
await page.getByRole('button', { name: 'flagged', exact: true }).click();
await countIs(page.getByTestId('fairness-card'), 1);
step('flags, notes and decisions persist across reload');

assert.deepEqual(errors, [], 'page errors: ' + errors.join('\n'));
console.log('\nE2E local: all checks passed');
await browser.close();
