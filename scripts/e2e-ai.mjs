// End-to-end test of the REAL Firebase AI Logic SDK code paths in the browser.
// The network edges are stubbed: Gemini endpoint + Identity Toolkit via Playwright routes, and
// Chrome's Prompt API via a window.LanguageModel stub. Everything between (SDK routing,
// inferenceSource, Privacy Gate, validation, citation verification, ledger, UI) is the production code.
// Usage: node scripts/e2e-ai.mjs http://localhost:4174   (serve a build made with --mode e2e)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:4174';
const step = (s) => console.log('✓', s);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const jwt = `${b64({ alg: 'none' })}.${b64({ iss: 'https://securetoken.google.com/innocentra-e2e', aud: 'innocentra-e2e', sub: 'uid-e2e', user_id: 'uid-e2e', iat: now, exp: now + 3600, auth_time: now, firebase: { sign_in_provider: 'anonymous', identities: {} } })}.sig`;

const cloudCalls = [];
let quota = false;
async function mockNetwork(ctx) {
  await ctx.route(/identitytoolkit\.googleapis\.com\/v1\/accounts:signUp/, (r) =>
    r.fulfill({ json: { kind: 'identitytoolkit#SignupNewUserResponse', idToken: jwt, refreshToken: 'refresh', expiresIn: '3600', localId: 'uid-e2e' } }),
  );
  await ctx.route(/identitytoolkit\.googleapis\.com\/v1\/accounts:lookup/, (r) =>
    r.fulfill({ json: { users: [{ localId: 'uid-e2e', lastLoginAt: String(Date.now()), createdAt: String(Date.now()), providerUserInfo: [] }] } }),
  );
  await ctx.route(/firestore\.googleapis\.com/, (r) => r.abort()); // Firestore unreachable on purpose
  await ctx.route(/firebasevertexai\.googleapis\.com/, async (r) => {
    const body = r.request().postDataJSON();
    const text = body.contents.map((c) => c.parts.map((p) => p.text).join('')).join('\n');
    cloudCalls.push({ url: r.request().url(), text, body });
    if (quota) return r.fulfill({ status: 429, json: { error: { code: 429, message: 'Resource has been exhausted (e.g. check quota).', status: 'RESOURCE_EXHAUSTED' } } });
    if (r.request().url().includes('streamGenerateContent')) {
      // "Ask the case" in the cloud: Server-Sent Events, two chunks
      const parts = ['Passer-by Luis Ortega puts it later than the clerk [WS-02·p1·¶2] ', '"walking past the lot just after ten".'];
      const sse = parts.map((t) => `data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: t }] }, index: 0 }] })}\r\n\r\n`).join('');
      return r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse });
    }
    let out;
    if (text.includes('Find factual differences'))
      out = {
        differences: [
          { topic: "Suspect's jacket colour", a: { passageId: 'WS-01·p1·¶3', quote: 'dark green hooded jacket' }, b: { passageId: 'IR-01·p1·¶3', quote: 'wearing a black jacket' }, note: 'The clerk describes a dark green hooded jacket; the report records a black jacket.' },
          { topic: 'Weapon', a: { passageId: 'WS-01·p1·¶2', quote: 'he pointed a knife at me' }, b: { passageId: 'IR-01·p1·¶2', quote: 'no weapon was seen' }, note: 'fabricated by the stub to test the verifier' },
        ],
      };
    else if (text.includes('WORKING THEORY'))
      out = {
        items: [
          { kind: 'alternative_lead', title: 'Unidentified grey pickup in the lot', question: 'Was the grey pickup truck or its driver identified?', basis: [{ passageId: 'WS-02·p1·¶5', quote: 'grey pickup truck idling at the far end of the lot' }] },
          { kind: 'gap', title: 'Witness credibility concerns', question: 'Is the clerk lying?', basis: [] },
        ],
      };
    else if (text.includes('Summarise document'))
      out = { claims: [{ text: 'The witness walked past the lot just after ten.', passageId: 'WS-02·p1·¶2', quote: 'walking past the lot just after ten' }] };
    else if (text.includes('extract:')) out = { events: [], entities: [], records: [] };
    else out = { overview: 'n/a', sections: [], limitations: [] };
    await r.fulfill({ json: { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(out) }] }, finishReason: 'STOP', index: 0 }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 } } });
  });
}

// Chrome Prompt API stub (Gemini Nano). Answers summary/extraction prompts from the prompt text itself.
const nanoStub = () => {
  window.__nanoPrompts = [];
  const firstPassage = (t) => {
    const m = t.match(/\[([A-Z0-9-]+·p\d+·¶\d+)\] ([^\n]+)/);
    return m ? { id: m[1], text: m[2] } : null;
  };
  window.LanguageModel = {
    availability: async () => 'available',
    create: async () => ({
      prompt: async (contents) => {
        const t = (Array.isArray(contents) ? contents : [contents])
          .map((c) => (typeof c === 'string' ? c : Array.isArray(c.content) ? c.content.map((x) => x.value).join('') : c.content))
          .join('\n');
        window.__nanoPrompts.push(t);
        await new Promise((r) => setTimeout(r, 150));
        const p = firstPassage(t);
        if (t.includes('Summarise document'))
          return JSON.stringify({ claims: [{ text: 'First paragraph of the document.', passageId: p.id, quote: p.text.slice(0, 40) }, { text: 'Invented claim.', passageId: p.id, quote: 'this sentence does not exist anywhere' }] });
        if (t.includes('Find factual differences')) return JSON.stringify({ differences: [] });
        const ents = t.includes('Harbor Street') ? [{ name: 'Harbor Street', type: 'place', passageId: p.id, quote: 'Harbor Street' }] : [];
        return JSON.stringify({ events: [], entities: ents, records: [] });
      },
        promptStreaming: (contents) => {
        const t = (Array.isArray(contents) ? contents : [contents])
          .map((c) => (typeof c === 'string' ? c : Array.isArray(c.content) ? c.content.map((x) => x.value).join('') : c.content))
          .join('\n');
        window.__nanoPrompts.push(t);
        const p = firstPassage(t);
        const chunks = [`On the record [${p.id}] `, `"${p.text.slice(0, 36)}".`];
        return new ReadableStream({
          async start(ctrl) {
            for (const c of chunks) {
              await new Promise((r) => setTimeout(r, 120));
              ctrl.enqueue(c);
            }
            ctrl.close();
          },
        });
      },
      destroy() {},
    }),
  };
};

// Remote Config: Firebase Installations + fetch endpoint. Lowers the on-device limit so a whole-case question goes to the cloud.
async function mockRemoteConfig(ctx) {
  await ctx.route(/firebaseinstallations\.googleapis\.com/, (r) =>
    r.fulfill({ json: { name: 'projects/innocentra-e2e/installations/cAAAAAAAAAAAAAAAAAAAAA', fid: 'cAAAAAAAAAAAAAAAAAAAAA', refreshToken: 'rt', authToken: { token: 'at', expiresIn: '604800s' } } }),
  );
  await ctx.route(/firebaseremoteconfig\.googleapis\.com/, (r) =>
    r.fulfill({ headers: { ETag: 'etag-7', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'ETag' }, json: { entries: { local_char_limit: '3500', ask_top_k: '6', ask_enabled: 'true' }, state: 'UPDATE', templateVersion: '7' } }),
  );
}

const browser = await chromium.launch();

/* ---------- 1. Chrome with Nano available ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 940 }, acceptDownloads: true });
  await mockNetwork(ctx);
  await mockRemoteConfig(ctx);
  await ctx.addInitScript(nanoStub);
  await ctx.addInitScript(() => { try { localStorage.setItem('innocentra.introEnabled', '0'); localStorage.setItem('innocentra.reduceFx', '1'); } catch {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.getByTestId('reviewer-name').fill('AI Reviewer');
  await page.getByTestId('sign-in').click();
  await page.getByTestId('featured').getByTestId('case-card').nth(2).waitFor({ timeout: 20000 }); // sample packs seeded
  await page.goto(`${base}/case/pike`);
  await page.getByTestId('story').waitFor();
  step('Firebase Auth (anonymous) sign-in via SDK');

  await page.goto(`${base}/case/pike/evidence`);
  await page.getByTestId('evidence-card').first().waitFor();
  await page.getByTestId('analyze-WS-02').click();
  await page.getByTestId('toast').waitFor();
  assert.match(await page.getByTestId('toast').innerText(), /summary claim\(s\) dropped/);
  await page.getByTestId('doc-WS-02').click();
  await page.getByText('AI summary').waitFor();
  assert.match(await page.getByTestId('route-pill').innerText(), /LOCAL · Nano/);
  assert.equal(cloudCalls.length, 0, 'local task must not touch the cloud');
  const prompts = await page.evaluate(() => window.__nanoPrompts.length);
  assert.ok(prompts >= 2);
  assert.match(await page.getByTestId('doc-WS-02').innerText(), /analyzed/);
  step(`local lane: ${prompts} Prompt API calls via SDK ONLY_ON_DEVICE, inferenceSource=on_device, fabricated claim dropped`);

  // Cloud: statement comparison through the Privacy Gate, trimming passages
  await page.goto(`${base}/case/pike/witnesses`);
  await page.getByTestId('run-compare').click();
  await page.getByTestId('privacy-gate').waitFor();
  await page.getByRole('button', { name: /Preview text/ }).click();
  const boxes = page.getByTestId('privacy-gate').locator('input[type=checkbox]');
  const total = await boxes.count();
  await boxes.nth(total - 1).uncheck();
  await boxes.nth(total - 2).uncheck();
  const excluded = await page.getByTestId('privacy-gate').locator('label').nth(total - 1).locator('.mono').innerText();
  await page.getByTestId('gate-send').click();
  await page.getByTestId('toast').filter({ hasText: /statement comparison/ }).waitFor();
  const call = cloudCalls.at(-1);
  assert.match(call.url, /models\/gemini-test:generateContent/);
  assert.ok(!call.text.includes(`[${excluded}]`), 'deselected passage must not be sent');
  assert.equal((call.text.match(/\[[A-Z0-9-]+·p\d+·¶\d+\]/g) || []).length, total - 2);
  assert.equal(call.body.generationConfig.responseMimeType, 'application/json');
  assert.ok(call.body.generationConfig.responseJsonSchema, 'JSON schema sent to Gemini');
  assert.match(await page.getByTestId('route-pill').innerText(), /CLOUD · Gemini/);
  step(`cloud lane: gate sent ${total - 2}/${total} passages; excluded ${excluded} never left the device`);

  await page.getByTestId('tab-fairness').click();
  const q = page.getByTestId('fairness-list');
  const card = (re) => q.getByTestId('fairness-card').filter({ hasText: re });
  await card(/jacket colour/i).waitFor();
  assert.match(await card(/jacket colour/i).innerText(), /Established fact/i);
  assert.match(await card(/Weapon/).innerText(), /Unverified/i);
  const detail = page.getByTestId('fairness-detail');
  await card(/Weapon/).click();
  assert.ok(await detail.getByTestId('decide-confirmed').isDisabled(), 'unverified finding cannot be confirmed');
  await detail.getByTestId('detail-close').click();
  step('verifier: real quotes → SOURCE FACT; fabricated quotes → UNVERIFIED and not confirmable');

  // Fairness review: decline first, then send
  await page.getByTestId('run-fairness').click();
  await page.getByTestId('gate-cancel').click();
  await page.getByTestId('toast').filter({ hasText: /declined/ }).waitFor();
  const before = cloudCalls.length;
  await page.getByTestId('run-fairness').click();
  await page.getByTestId('gate-send').click();
  await page.getByTestId('toast').filter({ hasText: /fairness review/ }).waitFor();
  assert.equal(cloudCalls.length, before + 1);
  assert.match(cloudCalls.at(-1).text, /WORKING THEORY/);
  await card(/Unidentified grey pickup/).waitFor();
  assert.equal(await card(/credibility/i).count(), 0, 'credibility language filtered');
  step('fairness review: decline keeps data local; accepted run adds a question-not-proof lead; verdict/credibility language filtered');

  // Ask the case: streamed, cited answers. Relevant passages → Gemini Nano; whole case (> Remote Config limit) → gate → cloud
  await page.getByTestId('ask-open').click();
  const panel = page.getByTestId('ask-panel');
  await panel.getByTestId('ask-input').fill('What time did the clerk say the man came in?');
  await panel.getByTestId('ask-send').click();
  const a1 = panel.getByTestId('ask-answer').first();
  await a1.getByTestId('ask-check').waitFor();
  assert.match(await a1.innerText(), /ON-DEVICE · Gemini Nano[\s\S]*ONLY_ON_DEVICE/);
  assert.match(await a1.getByTestId('ask-check').innerText(), /1\/1 quotes verified/);
  const nCloud = cloudCalls.length;
  await panel.getByTestId('ask-scope-case').click();
  await panel.getByTestId('ask-input').fill('Summarize the whole case.');
  await panel.getByTestId('ask-send').click();
  await page.getByTestId('privacy-gate').waitFor();
  assert.match(await page.getByTestId('privacy-gate').innerText(), /3,500 on-device limit/);
  await page.getByTestId('gate-send').click();
  const a2 = panel.getByTestId('ask-answer').nth(1);
  await a2.getByTestId('ask-check').waitFor();
  assert.match(await a2.innerText(), /IN-CLOUD · Gemini[\s\S]*PREFER_IN_CLOUD/);
  assert.match(await a2.getByTestId('ask-check').innerText(), /1\/1 quotes verified/);
  assert.ok(cloudCalls.at(-1).url.includes('streamGenerateContent'));
  assert.equal(cloudCalls.length, nCloud + 1);
  await panel.getByTestId('ask-close').click();
  step('Ask the case: streamed answer ON_DEVICE (Nano); whole case over the Remote Config limit (3,500) → Privacy Gate → streamed IN_CLOUD; quotes verified');

  // Server-confirmed decisions: Firestore unreachable → never shows "saved"
  await card(/jacket colour/i).click();
  await detail.getByTestId('decide-confirmed').click();
  await page.getByText('saving…').first().waitFor();
  await page.waitForTimeout(2500);
  assert.equal(await page.getByTestId('saved').count(), 0, 'must not claim saved without server ack');
  step('decision with unreachable Firestore stays "saving…" (no fake success)');

  // Quota error classification
  quota = true;
  await page.goto(`${base}/case/pike/witnesses`);
  await page.getByTestId('run-compare').click(); // the earlier trimmed run was not cached, so this calls Gemini
  await page.getByTestId('gate-send').click();
  await page.getByTestId('toast').filter({ hasText: /statement comparison/ }).waitFor();
  quota = false;
  await page.getByRole('button', { name: 'Activity', exact: true }).first().click();
  const top = page.getByTestId('ledger-entry').first();
  assert.match(await top.innerText(), /Compare statements[\s\S]*ON_DEVICE/);
  step('Gemini 429 with Nano ready → SDK PREFER_IN_CLOUD degrades to on-device; ledger shows ON_DEVICE');
  assert.deepEqual(errors, [], errors.join('\n'));
  await ctx.close();
}

/* ---------- 2. Browser without the Prompt API (fallback + offline) ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 940 } });
  await mockNetwork(ctx);
  // Simulate a non-Chrome browser: remove the Prompt API entirely.
  await ctx.addInitScript(() => { try { Object.defineProperty(window, 'LanguageModel', { value: undefined, configurable: true, writable: true }); } catch {} });
  await ctx.addInitScript(() => { try { localStorage.setItem('innocentra.introEnabled', '0'); localStorage.setItem('innocentra.reduceFx', '1'); } catch {} });
  const page = await ctx.newPage();
  await page.goto(base);
  await page.getByTestId('reviewer-name').fill('Fallback Reviewer');
  await page.getByTestId('sign-in').click();
  await page.getByTestId('featured').getByTestId('case-card').nth(2).waitFor({ timeout: 20000 }); // sample packs seeded
  await page.goto(`${base}/case/pike`);
  await page.getByTestId('story').waitFor();
  await page.goto(`${base}/case/pike/evidence`);
  await page.getByTestId('evidence-card').first().waitFor();
  const n0 = cloudCalls.length;
  await page.getByTestId('analyze-WS-01').click();
  await page.getByTestId('privacy-gate').waitFor();
  assert.match(await page.getByTestId('privacy-gate').innerText(), /no Prompt API/);
  await page.getByTestId('gate-send').click();
  // two local tasks (summary + 1 extraction chunk) fall back through the gate one at a time
  await page.getByTestId('privacy-gate').waitFor();
  await page.getByTestId('gate-send').click();
  await page.getByTestId('toast').waitFor();
  assert.equal(cloudCalls.length, n0 + 2);
  await page.getByRole('button', { name: 'Activity', exact: true }).first().click();
  const act = await page.getByTestId('activity').innerText();
  assert.match(act, /IN_CLOUD/);
  assert.match(act, /no Prompt API/);
  step('no Prompt API → stated reason → Privacy Gate → cloud fallback (IN_CLOUD in ledger)');

  await page.goto(`${base}/case/pike/witnesses`);
  quota = true;
  await page.getByTestId('run-compare').click();
  await page.getByTestId('gate-send').click();
  await page.getByTestId('toast').filter({ hasText: /quota/i }).waitFor();
  quota = false;
  step('Gemini 429 without Nano → "Cloud quota exceeded", no finding created');
  await page.waitForTimeout(4500);
  await ctx.setOffline(true);
  await page.getByTestId('run-compare').click();
  await page.getByTestId('toast').filter({ hasText: /Offline · queued/ }).waitFor();
  step('offline without Nano → task queued with banner, nothing sent');
  await ctx.close();
}

console.log('\nE2E AI (Firebase AI Logic SDK paths): all checks passed');
await browser.close();
