# INNOCENTRA

**Find what was overlooked. Show the source. Leave the judgment to people.**

INNOCENTRA is a human-supervised legal evidence review workbench. It helps defence attorneys, public defenders and authorised reviewers examine a (fictional) criminal case for overlooked, contradictory or potentially exculpatory information. It is built for the **#BuildHybridAI · Firebase AI Logic Hackathon 2026**.

> Decision support only. Outputs require independent verification by a qualified legal professional. Not legal advice. The two historical sample cases are educational summaries of the public record, written for this app. INNOCENTRA did not process the real investigations.

![Home](docs/screenshots/01-home.png)
![Story](docs/screenshots/04-story-conflict.png)
![Fairness Review](docs/screenshots/05-fairness.png)
![Evidence Network](docs/screenshots/06-network.png)

## What it does

A vivid, Netflix-style theme: a left sidebar (Home · My Cases · Explore · Fairness Review · Settings) with a red active state, a courthouse hero, colour-coded tiles (green, red, gold, purple) and colourful cards on a near-black background. Four places, icon-first, almost no text (Story · Evidence · Network · Fairness, with the Report inside Fairness):

| Surface | What it does |
| --- | --- |
| **Intro** | ~4.5 s cinematic launch on **every app open** (skip with Esc/Enter, toggle in Settings, skipped for OS reduced-motion). |
| **Home** (`/`) | Says what the product is in five seconds ("Every Piece of Evidence Deserves a Second Look.", *Add case files → AI cross-checks every source → You decide*), shows a rotating featured case, four feature tiles, then Netflix-style rows: *Continue reviewing*, *Featured investigations*, *All cases* (search, kind filter, create). |
| **Story** (case home) | The case told visually. A cinematic hero with the original theory and a support-vs-challenge bar, four numbers, then the **storyline**: the whole case on one band coloured by phase (Incident → Investigation → Court → Second look), with conflicts shown as ⚡. Below it is a reel of beat cards (time or date, what happened, who was involved, which evidence). Two accounts of the same moment become one **"versus" card** (for example *Dana Whitfield ~21:40 vs Luis Ortega ~22:10*); they are never merged. Selecting a beat shows the quotes, people, evidence and the questions it raises. |
| **Evidence** | A gallery of evidence cards (kind, established/disputed, people, finding dots, analyse). Opening one goes to the reader: source document, exact-quote highlights and the AI inspector. **People & accounts** has person cards and a *who said what* matrix, with differing values highlighted and side-by-side comparison. Drag and drop to add files. |
| **Network** | A link-analysis board rebuilt from scratch. People, evidence and places, and events sit in lanes (events in time order). A barycentre layout keeps crossings down. Card nodes are coloured by type and show a contradiction badge. Links are curved and directional: **supports** solid cyan, **contradicts** dashed coral, **illustrative** dotted, **AI-suggested** animated. The *Supports theory* and *Challenges* lenses, click-to-trace paths and shift-click routes, hover labels, search, filters and a minimap are included. Clicking a node or link explains it, with sources. |
| **Fairness Review** | The signature page: **Original investigation vs Independent review**, split screen with a VS orb. The theory and the links it rests on are on one side and the four categories (Overlooked evidence · Contradictions · Alternative explanations · Unresolved questions) on the other, with a balance bar below. Then comes an insight board of colour-coded cards. Each card opens a detail panel with the explanation, sources and *open original*, plus confirm / reject (rationale required) / needs review / resolved, flag and notes, all stored in an append-only log. |
| **Report** (Fairness → Report) | A visual report studio with a scales banner, category tiles and colour-coded finding cards with quotes. Include or exclude findings. Every citation is re-verified before export to HTML, Markdown or PDF. |

Every sample and user case uses the same components and data. Facts, disputed claims and AI hypotheses are labelled distinctly everywhere.

### The three seeded issues in *State v. Jordan Pike* (all found deterministically, golden-tested)

1. **Time conflict**: the clerk (WS-01) says *“Around 9:40 PM”*; the passer-by (WS-02) says *“maybe 10:10”*. A second sequence conflict: WS-02's time falls after the 911 call logged at 21:52:07.
2. **Missing record**: IR-01 ¶6 cites the *“Unit 14 dashcam recording”*, but it is absent from the disclosure log DL-01.
3. **Open question, not proof**: only WS-02 mentions a *grey pickup truck idling* in the lot.

## Architecture

```
CHROME (on device)                                                        FIREBASE / GOOGLE CLOUD
Case Desk UI ─► Intake + Segmenter ─► Task Router ─► Route Ledger
                 (pdf.js → ¶ ids)      │ probe Nano · policy
           ┌───────────────────────────┴──────────────────────────┐
   LOCAL LANE (ONLY_ON_DEVICE)                     CLOUD LANE (PREFER_IN_CLOUD)
   AI Logic SDK → Gemini Nano (Prompt API)         Privacy Gate (consent + trim passages)
   summaries · event/entity/record extraction      → AI Logic SDK ──HTTPS──► App Check → AI Logic proxy → Gemini
           └──── fallback (unavailable/failed) ──► Privacy Gate                       statement diff · fairness review · report
                                   ▼
   zod validator (retry once) → Citation Verifier (quote ∈ passage, else UNVERIFIED) → deterministic rules
                                   ▼
   IndexedDB (Dexie): case text, passages, events, findings, cache          Firestore: case metadata + append-only
   Review Board / Reports ── decisions (server-confirmed) ──────────────────► decisions + audit · Auth · Hosting
```

* **Case text never leaves the device** unless the reviewer approves specific passages in the Privacy Gate. Firestore stores metadata and reviewer decisions only.
* **AI extracts, code compares.** Timeline ordering, time-conflict, missing-record and single-source checks are deterministic. They run with or without AI and are covered by golden tests.
* **Nothing renders without a verified quote.** Every model output is schema-validated (zod), and every quote must be found in the cited passage. A quote that is not found produces an **UNVERIFIED** finding, which cannot be confirmed until a reviewer attaches a source by selecting text in the viewer.
* **Route Ledger.** Every AI call logs the task, requested lane, the SDK's own `response.inferenceSource`, reason, latency and number of passages sent. Cached results are labelled `cached · originally ON_DEVICE/IN_CLOUD`.

### How Firebase AI Logic is used (`src/ai/hybrid.ts`, `src/ai/router.ts`)

* `getAI(app, { backend: new GoogleAIBackend() })`, then `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })` with SDK `firebase@12.19` (≥ 12.5 required).
* **Local tasks** use `InferenceMode.ONLY_ON_DEVICE` with `onDeviceParams.promptOptions.responseConstraint` (JSON Schema), so failures are explicit and the UI can state why before offering the cloud.
* **Cloud tasks** use `InferenceMode.PREFER_IN_CLOUD` with `inCloudParams.generationConfig.responseJsonSchema`. If the cloud fails (for example with quota) and Nano is ready, the SDK degrades to on-device. The ledger shows what actually happened.
* `model.initializeDeviceModel(onProgress)` runs from the **Enable local AI** button (user gesture) with real download progress.
* The route pill and ledger display `result.response.inferenceSource` (`on_device` / `in_cloud`).
* App Check uses reCAPTCHA Enterprise for hosted builds and a debug token for local development.
* **All four SDK modes are used, each for a reason.** A per-case privacy mode picks between them:

  | Case privacy mode | Short input (≤ Remote Config `local_char_limit`) | Long input |
  | --- | --- | --- |
  | **Auto hybrid** (default for the public-record samples) | `PREFER_ON_DEVICE`: Nano when available, otherwise the SDK uses the cloud | `PREFER_IN_CLOUD` |
  | **Ask before cloud** (default for user cases and Pike) | `ONLY_ON_DEVICE` | Privacy Gate (preview and trim passages) → `PREFER_IN_CLOUD` |
  | **Local only** | `ONLY_ON_DEVICE` | refused, with the reason stated |

* **Ask the case** (`src/ai/ask.ts`, *Ask AI* button in every case) is streamed, cited Q&A with `generateContentStream`. Retrieval (BM25 over passages) runs on the device. The *Relevant passages* scope fits Gemini Nano. The *Whole case* scope is handed to Gemini in the cloud once it exceeds the on-device limit, which is the "summarise on-device, hand long documents to the cloud" pattern. Each answer shows the SDK's `inferenceSource` (ON-DEVICE · Gemini Nano / IN-CLOUD · Gemini), the SDK mode and the reason. Every quote is then checked against the cited passage and marked as verified or not.
* **Remote Config** (`src/services/remoteConfig.ts`) tunes the hybrid policy without a redeploy. Parameters: `cloud_model`, `local_char_limit` (the on-device → cloud hand-off threshold), `ask_top_k`, and `ask_enabled` (kill switch). In-code defaults apply when no template is published. Settings shows the active values.
* Firebase products used: **AI Logic** (hybrid), **App Check**, **Authentication** (anonymous and Google), **Firestore** (append-only, server-confirmed decisions and audit), **Remote Config** and **Hosting**.

### Data model

`Case → Document → Passage (id = CODE·pN·¶M, char offsets) → Event | Finding (SourceRef{passageId, quote, offsets, verified}) → Decision (append-only)`

Finding labels: `FACT` (all quotes verified) · `DISPUTED` (claim contested in the record) · `HYPOTHESIS` (question, not proof) · `MISSING` (not in materials) · `UNVERIFIED`.
Relations (Evidence Network edges): `supports | contradicts | neutral` × `documented | ai_suggested | illustrative`, each with source refs.
Passages, events, findings and relations are keyed by `[caseId+id]`, so ids like `WS-01·p1·¶2` never collide between cases.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173. Works fully without Firebase: rules, review, reports and intake
npm test               # 48 unit/golden tests: segmenter, verifier, time extraction, timeline, router, report, case packs, DB migration
```

Without a Firebase project, the app runs in **device mode**. Everything is stored in IndexedDB, and AI routes report *“AI not configured”* in the ledger rather than pretending.

### Connect Firebase (enables Gemini Nano + Gemini cloud, Auth, Firestore)

1. Create a Firebase project. In **AI Services → AI Logic → Get started**, choose the **Gemini Developer API**. The guided setup enforces App Check for AI Logic.
2. Add a **Web app**, then copy its config into `.env` (see `.env.example`).
3. **App Check**: register a **reCAPTCHA Enterprise** key for your Hosting domain → `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. For local development, set `VITE_APPCHECK_DEBUG=true` and register the debug token printed in the console (*App Check → Apps → Manage debug tokens*). Never commit debug tokens.
4. **Authentication**: enable *Anonymous* and *Google* providers.
5. **Firestore**: create a database, then `firebase deploy --only firestore:rules`. The rules allow decisions and audit entries to be created only (no update or delete), by the case owner.
6. Set `VITE_CLOUD_MODEL` to a model available in your project (Firebase docs list `gemini-3.5-flash-lite` as the default; check before you deploy).
7. `npm run deploy` (Firebase Hosting + rules).

### Gemini Nano in Chrome

Chrome Desktop **139+**. Enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, restart, then open **Settings (avatar) → Enable local AI** to download the model with progress. The same panel explains why Nano is unavailable when it is.

### Limitations (stated honestly)

* On-device inference is single-turn text only. PDFs are converted to text with pdf.js first, and scanned/image-only PDFs have no text layer (no OCR).
* Inputs over ~6,000 characters are not sent to Nano. They are chunked by passage or routed through the Privacy Gate.
* Time normalisation assumes a single incident day. Timezones are not stated in the sources, so times are shown as written.
* The historical sample cases are short paraphrased summaries of the public record, not original case files. Their sources (Wikipedia, the Innocence Project, History.com, PBS Frontline) are listed on each case's Overview. Findings marked *AI hypothesis* in them are illustrative and were written for the demo, not produced by an analysis of the real files.
* Hosted demos need a real reCAPTCHA Enterprise key. Debug tokens only work on the registered machine.

## Verification

| Command | What it proves |
| --- | --- |
| `npm test` | Segmenter ids/offsets, verifier accept/reject/re-anchor, label rules, time extraction, timeline order, **golden 3/3 seeded issues**, router policy (local, fallback, local-only, gate trimming, decline, offline queue, invalid JSON retry, cache, quota/App Check classification), report validation |
| `npm run build && npm run preview` then `npm run e2e:local` | Browser E2E without Firebase: home → historical case, disclaimer, Story (storyline, beats, beat detail), Fairness Review (theory vs review, categories, detail panel: flag, note, confirm; flagged filter; label distinction; open original → exact highlight), Evidence Network (search, node inspector, edge "why linked", lenses, filters), people & accounts matrix, Pike "versus" conflict beat → compare, rejection-needs-rationale, new case + dropzone + .txt/.pdf intake, report validation + HTML export, persistence across reload |
| `npm run build:e2e && npm run preview:e2e` then `npm run e2e:ai` | Browser E2E of the **real Firebase AI Logic SDK paths**, with only the network edges stubbed (Gemini endpoint, Identity Toolkit, Prompt API stub). It checks the ONLY_ON_DEVICE route, the Privacy Gate sending only approved passages, JSON schema sent to Gemini, fabricated quotes turning UNVERIFIED and not confirmable, fairness review decline/accept, credibility-language filter, a 429 degrading to Nano, a 429 without Nano reporting quota, no Prompt API falling back through the gate, offline queueing, and Firestore unreachable meaning a decision is never shown as saved |

## Project structure

```
src/
  app/            App, routes
  ai/             hybrid.ts (Firebase AI Logic models), router.ts (policy), tasks.ts (schemas+prompts), probe.ts, runtime.ts
  core/           segmenter, verifier, timeExtract, timeline, missingRefs, leads, pipeline, types
  data/           Dexie DB + live-query hooks
  services/       firebase, auth, firestore, intake (pdf.js), packs, analysis, review, report
  components/     shell (rail, top bar, gate, activity, settings), effects (SourceTrace), shared
  features/       intro, home, story (storyline model + reel), evidence (gallery hub), case-desk (reader), witnesses
                  (people & accounts), network (lane layout + graph), fairness (Fairness Review), reports, settings
  caseTypes.ts    case-type kits (robbery, assault, homicide, DUI)
public/cases/    case packs: central-park-five, norfolk-four (historical, educational), pike (fictional)
tests/            vitest unit + golden tests, fixtures
scripts/          e2e-local.mjs, e2e-ai.mjs, smoke.mjs (Playwright)
firestore.rules · firebase.json · LICENSE (Apache-2.0)
```

## Ethics guardrails built in

No guilt, credibility or verdict output; model output containing such language is filtered. Questions are phrased as questions. Every finding is traceable to a source passage or labelled unverified. Human decisions are explicit, reversible and audited. Animations reflect real state only: no fake progress or fake saves. Reduced-motion mode, keyboard alternatives and a 2D/list graph are available.

Licensed under the Apache License 2.0.

## Hackathon submission checklist (#BuildHybridAI · Web / Chrome)

1. **Firebase project**: enable AI Logic (Gemini Developer API), App Check (reCAPTCHA Enterprise key for the Hosting domain), Auth (Anonymous and Google), Firestore and Remote Config. Put the web config in `.env`.
2. **Remote Config template**: publish `local_char_limit = 3500` so the *Whole case* question in *Ask the case* visibly hands off to the cloud, while *Relevant passages* stay on Gemini Nano.
3. **Deploy**: `npm run build && firebase deploy` (Hosting + rules). Submit the hosted URL. Judges need Chrome Desktop 139+ with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` enabled, then **Settings → Enable local AI**.
4. **Demo video (≤ 3 min)**:
   1. Home.
   2. A sample case's Story.
   3. *Ask AI*, relevant question → **ON-DEVICE · Gemini Nano**, streaming, quotes verified.
   4. *Whole case* → **IN-CLOUD · Gemini** with the reason.
   5. Switch the case to *Local only* and ask the whole-case question → refused with the reason.
   6. Fairness Review → *Run independent AI review*.
   7. Network.
   8. Report export.
   9. DevTools offline → on-device answers still work.
5. **Public repo** with this README, LICENSE (Apache-2.0) and the e2e scripts.
