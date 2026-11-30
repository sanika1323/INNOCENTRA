# INNOCENTRA

**Where evidence speaks, and the truth emerges.**

INNOCENTRA is a privacy-first, human-supervised case review workspace. It helps defence attorneys, public defenders, innocence projects and other authorised reviewers take a second look at a criminal case file: it rebuilds the timeline, surfaces contradictions between witnesses, flags records that were cited but never disclosed, and traces every finding back to the exact words in the original evidence.

It is built for the **#BuildHybridAI · Firebase AI Logic Hackathon 2026 (Web / Chrome)** and uses **Firebase AI Logic hybrid inference**: Gemini Nano on the device first, Gemini in the cloud only when needed and only with the reviewer's consent.

> **Decision support only.** Outputs require independent verification by a qualified legal professional. Not legal advice. *State v. Jordan Pike* and the demo cases are fictional. The two historical samples are short educational summaries of the public record written for this app; INNOCENTRA did not process the real investigations.

**Demo video:** [youtu.be/6KGhtzFl8Do](https://youtu.be/6KGhtzFl8Do) · **Project description:** [PROJECT_DESCRIPTION.pdf](PROJECT_DESCRIPTION.pdf)

![Home](docs/screenshots/01-home.webp)

| | |
| --- | --- |
| ![Story with a time conflict](docs/screenshots/02-story-conflict.webp) | ![Fairness Review](docs/screenshots/06-fairness-review.webp) |
| ![Evidence network](docs/screenshots/05-evidence-network.webp) | ![Privacy Gate](docs/screenshots/12-privacy-gate.webp) |

---

## Contents

1. [The problem and the value](#the-problem-and-the-value)
2. [Features](#features)
3. [Technology stack](#technology-stack)
4. [Architecture](#architecture)
5. [How Firebase AI Logic is used](#how-firebase-ai-logic-is-used)
6. [Prerequisites](#prerequisites)
7. [Installation](#installation)
8. [Environment configuration](#environment-configuration)
9. [Firebase setup](#firebase-setup)
10. [Running locally](#running-locally)
11. [Testing](#testing)
12. [Deployment](#deployment)
13. [Walkthrough: existing case and new case](#walkthrough-existing-case-and-new-case)
14. [Project structure](#project-structure)
15. [Security and privacy](#security-and-privacy)
16. [Limitations](#limitations)
17. [Team](#team)
18. [License](#license)

---

## The problem and the value

Wrongful convictions rarely come from a missing file. They come from a detail that was in the file all along and nobody connected: a witness time that doesn't match the 911 log, a dashcam recording that a report cites but the disclosure log never lists, a vehicle only one person mentions. Reviewers face thousands of pages with little time, and sensitive case material is a poor fit for sending wholesale to a cloud model.

INNOCENTRA's answer:

* **Deterministic checks first.** Time conflicts, missing records and single-source leads are found by code the moment files are added, with no AI and no network.
* **AI where it helps, on the device first.** Summaries, extraction and questions run on Gemini Nano in Chrome through Firebase AI Logic. Long or cross-document tasks go to Gemini in the cloud only after the reviewer sees and approves the exact passages.
* **Nothing without a source.** Every AI claim must quote a passage that exists; anything that doesn't is marked **UNVERIFIED** and can't be confirmed.
* **People decide.** Every finding is a question for a reviewer, with confirm / reject (rationale required) / needs review, stored in an append-only log.

## Features

| Area | What it does |
| --- | --- |
| **Home** | Featured cases, recent cases, all cases with search and filters, and a *Create a New Case* card. |
| **Create case** | Title, theory to test, case type and an **AI mode** chosen per case: *Local only*, *Ask before cloud* or *Auto hybrid*. |
| **Steps bar** | Shows the review workflow (Add files → AI analyse → AI compare → AI review → Ask AI → Decide & report), ticks steps from real activity and shows a live strip while an AI job runs: step, task, where it runs and elapsed time. |
| **Story** | The case on one storyline (incident → investigation → court → second look) with beat cards. Two accounts of the same moment become one **versus** card (e.g. *~21:40 vs ~22:10*), never merged. |
| **Evidence** | Evidence gallery, drag-and-drop intake (`.txt`, `.pdf` via pdf.js), a reader with exact-quote highlights, an **AI summary** card that shows where it ran (ON-DEVICE · Nano / IN-CLOUD · Gemini), and *People & accounts*: a who-said-what matrix with differences highlighted and side-by-side statement comparison. |
| **Network** | Link-analysis board of people, evidence, places and events. Links are typed (supports / contradicts / illustrative / AI-suggested); clicking a node or link shows the sourced facts behind it. |
| **Fairness Review** | The original theory against a second look, in four categories: overlooked evidence, contradictions, alternative explanations, unresolved questions. Each finding opens with its sources and **Open original**, which jumps to the exact highlighted quote. |
| **Ask the case** | Streamed, cited Q&A over the case. Retrieval runs on the device; every quote in the answer is checked against the cited passage. |
| **Report** | Choose findings and export HTML, Markdown or PDF. Citations are re-verified before export. |
| **Settings** | Enable local AI (downloads Gemini Nano with real progress), **Test AI now** (one-word prompt to each lane), backend status, Remote Config values, reduced motion. |

### Seeded issues in *State v. Jordan Pike* (found deterministically, golden-tested)

1. **Time conflict:** the clerk (WS-01) says *"Around 9:40 PM"*, the passer-by (WS-02) says *"maybe 10:10"*; WS-02's time also falls after the 911 call.
2. **Missing record:** IR-01 cites the *"Unit 14 dashcam recording"*, which is absent from the disclosure log DL-01.
3. **Open question, not proof:** only WS-02 mentions a grey pickup truck idling in the lot.

## Technology stack

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript, Vite 8, Tailwind CSS 4, framer-motion, Radix Dialog, @xyflow/react (network), three.js / react-three-fiber (intro only) |
| State and data | Dexie (IndexedDB) with live queries, zustand, TanStack Query, zod (schema validation of every model output) |
| Documents | pdf.js (`pdfjs-dist`) for text extraction; a paragraph segmenter assigns stable ids like `WS-01·p1·¶2` |
| AI | **Firebase AI Logic** (`firebase/ai`, SDK 12.19): `getAI` + `GoogleAIBackend`, `getGenerativeModel` with `InferenceMode` (on-device Gemini Nano via Chrome's Prompt API, cloud Gemini) |
| Firebase | App Check (reCAPTCHA Enterprise), Authentication (Anonymous + Google), Cloud Firestore, Remote Config, Hosting |
| Quality | Vitest (unit + golden tests), Playwright (browser end-to-end), oxlint, `tsc` strict type-check |

## Architecture

```
CHROME (on the reviewer's device)                                     FIREBASE / GOOGLE CLOUD
 Intake (pdf.js) ─► Segmenter (¶ ids) ─► Deterministic rules ─► Findings
                                    │     (time conflicts · missing records · single-source leads)
                                    ▼
                              Task Router  ── probes Nano, applies the case's AI mode,
                                    │          logs every call in the Route Ledger
          ┌─────────────────────────┴──────────────────────────┐
  LOCAL LANE                                            CLOUD LANE
  Firebase AI Logic · ONLY_ON_DEVICE                   Privacy Gate (preview + trim passages)
  Gemini Nano (Chrome Prompt API)                      Firebase AI Logic · PREFER_IN_CLOUD ──► App Check ─► Gemini
  summaries · extraction · short Q&A                   statement comparison · fairness review · long Q&A
          └────────────── fallback if Nano is unavailable or fails ──► Privacy Gate
                                    ▼
          zod validation (one retry) ─► Citation Verifier (quote must exist in the passage, else UNVERIFIED)
                                    ▼
  IndexedDB: case text, passages, events, findings, AI cache     Firestore: case metadata, reviewer decisions
  Review board · Report ─────── decisions (server-confirmed) ──► and audit (append-only) · Auth · Hosting
```

* **Case text stays on the device.** Firestore stores only case metadata and reviewer decisions; passages reach the cloud only through the Privacy Gate.
* **AI extracts, code compares.** Ordering and conflict checks are deterministic and run with or without AI.
* **Route Ledger.** Each AI call records the task, the requested lane, the SDK's own `response.inferenceSource`, the reason, latency and how many passages were sent.

## How Firebase AI Logic is used

Firebase AI Logic is imported from the real SDK and called at runtime; there is no mock in the application code. (The `e2e:ai` test stubs only the network edges, in the test script.)

| File | What it does |
| --- | --- |
| `src/services/firebase.ts` | `initializeApp`, `initializeAppCheck(ReCaptchaEnterpriseProvider)`, then **`getAI(app, { backend: new GoogleAIBackend() })`**. |
| `src/ai/hybrid.ts` | **`getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })`** for structured tasks (JSON Schema passed to both lanes: `responseConstraint` on device, `responseJsonSchema` in the cloud) and a free-text model for streaming. Also `initializeDeviceModel(onProgress)` for the *Enable local AI* button. |
| `src/ai/runtime.ts` | Executes a task with **`model.generateContent(prompt)`** and reads **`response.inferenceSource`** (`on_device` / `in_cloud`). |
| `src/ai/router.ts` | Routing policy: local first, Privacy Gate before any cloud call, offline queue, error classification (quota, App Check, unavailable), validation retry, cache, ledger. |
| `src/ai/tasks.ts` | The task prompts and zod schemas: summarise, extract events/entities/records, compare statements, fairness review, report. |
| `src/ai/ask.ts` | *Ask the case*: on-device retrieval, **`generateContentStream`**, citation checking, and an on-device → Privacy Gate → cloud fallback. |
| `src/ai/selfTest.ts` | *Test AI now*: one-word prompt with `ONLY_ON_DEVICE` and with `ONLY_IN_CLOUD`. |
| `src/ai/probe.ts` | Checks Gemini Nano availability (`LanguageModel.availability`) and explains why it is unavailable. |
| `src/services/remoteConfig.ts` | Remote Config: `cloud_model`, `local_char_limit`, `ask_top_k`, `ask_enabled`. |

**Inference modes by the case's AI mode**

| AI mode | Short input (≤ `local_char_limit`) | Long or cross-document input |
| --- | --- | --- |
| **Auto hybrid** (public or synthetic material) | `PREFER_ON_DEVICE`: Nano when available, otherwise the cloud | `PREFER_IN_CLOUD` |
| **Ask before cloud** (default for new cases) | `ONLY_ON_DEVICE` | Privacy Gate → `PREFER_IN_CLOUD` |
| **Local only** | `ONLY_ON_DEVICE` | refused, with the reason shown |

Switch the mode any time from the AI-mode button in the case header. The route badge on every AI result shows what the SDK actually used.

## Prerequisites

* **Node.js** 20.19+ or 22.12+ and npm.
* **Chrome desktop** for on-device AI. Gemini Nano needs Chrome's Prompt API and capable hardware (Google's published requirements: a GPU with more than 4 GB VRAM, or 16 GB RAM and 4+ CPU cores; about 22 GB free disk for the model). If the Prompt API is not enabled by default in your Chrome version, enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`.
* A **Firebase project** (Blaze plan not required for the Gemini Developer API) for AI features, sign-in and decision sync. The app also runs without Firebase in device-only mode.
* **Firebase CLI** (`npm i -g firebase-tools`) for deployment.

## Installation

```bash
git clone https://github.com/sanika1323/INNOCENTRA.git
cd INNOCENTRA
npm install
```

## Environment configuration

Copy the template and fill in your Firebase web app values:

```bash
cp .env.example .env
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | for AI and sync | Firebase web app config (Project settings → Your apps). |
| `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` | for hosted builds | App Check provider key for your Hosting domain. |
| `VITE_APPCHECK_DEBUG` | local dev only | `true` prints an App Check debug token in the console to register. |
| `VITE_APPCHECK_DEBUG_TOKEN` | local dev only | Optional fixed debug token registered in App Check. **Never commit it.** Used only in development builds. |
| `VITE_CLOUD_MODEL` | optional | Default cloud model (Remote Config `cloud_model` overrides it). Default `gemini-3.5-flash-lite`. |

`.env` is git-ignored. `.env.e2e` holds dummy values used only by the `e2e:ai` test build.

## Firebase setup

1. **Create a project** in the Firebase console.
2. **AI Logic:** *AI Services → AI Logic → Get started*, choose the **Gemini Developer API**.
3. **Web app:** add a Web app and copy its config into `.env`.
4. **App Check:** register a **reCAPTCHA Enterprise** key for your Hosting domain (`VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`) and enforce App Check for AI Logic. For local development add a debug token under *App Check → Apps → Manage debug tokens*.
5. **Authentication:** enable the *Anonymous* and *Google* providers; add `localhost` and your Hosting domain to authorised domains.
6. **Firestore:** create a database, then deploy the rules: `firebase deploy --only firestore:rules`. Decisions and audit entries are create-only, by the case owner.
7. **Remote Config (optional):** publish `cloud_model`, `local_char_limit` (e.g. `3500` to make the on-device → cloud hand-off easy to see), `ask_top_k` and `ask_enabled`. In-code defaults apply otherwise.
8. **CLI:** `firebase login`, then `firebase use <your-project-id>` (this writes `.firebaserc`).

## Running locally

```bash
npm run dev          # http://localhost:5173
```

* Without `.env`, the app runs fully on the device: intake, rules, Story, Network, Fairness Review and reports work, and AI actions say *"AI not configured"* instead of pretending.
* With Firebase configured, open **Settings → Enable local AI** to download Gemini Nano, then **Test AI now** to check both lanes.
* Try the demo cases in `demo-case/` (see `demo-case/simple/README.md` and `demo-case/how-to-run.png`).

## Testing

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript strict type-check. |
| `npm run lint` | oxlint over `src`, `tests` and `scripts`. |
| `npm test` | Vitest: segmenter ids/offsets, citation verifier, time extraction, timeline order, golden test of the three Pike issues, router policy (local, fallback, local-only, gate trimming, decline, offline queue, invalid-JSON retry, cache, quota / App Check errors), Ask retrieval and citations, report validation, case packs, DB migration. |
| `npm run build && npm run preview`, then `npm run e2e:local` | Playwright end to end without Firebase: home, sample case Story, Fairness Review (flag, note, confirm, open original → exact highlight), Network, People & accounts, new case + `.txt`/`.pdf` intake, report export, persistence. |
| `npm run build:e2e && npm run preview:e2e`, then `npm run e2e:ai` | Playwright end to end of the real Firebase AI Logic SDK code paths, with only the network edges stubbed: on-device route, Privacy Gate sends only approved passages, schema sent to Gemini, fabricated quotes become UNVERIFIED, quota fallback to Nano, offline queue, Firestore failure never shown as saved. |
| `npm run verify` | typecheck + lint + unit tests + production build in one go. |

Playwright tests need a Chromium browser (`npx playwright install chromium`).

## Deployment

```bash
npm run deploy       # vite production build, then firebase deploy --only hosting,firestore:rules
```

Hosting serves `dist/` with SPA rewrites and security headers (see `firebase.json`). Hosted builds use reCAPTCHA Enterprise for App Check; debug tokens are never used in production builds.

## Walkthrough: existing case and new case

**Existing case — State v. Jordan Pike**
1. Home → open *State v. Jordan Pike*.
2. **Story:** the storyline shows the conflict beat *~21:40 vs ~22:10*; **Compare** shows both statements side by side.
3. **Evidence → People:** the account matrix highlights where witnesses differ.
4. **Network:** search *Jordan Pike* to see the node's sourced facts.
5. **Fairness:** open *Incident time differs by ~30 min* → **open original** jumps to the highlighted quote.

**New case — State v. Leo Grant** (`demo-case/simple/`)
1. Sidebar **+** → title, theory, AI mode → *Create and add evidence*.
2. Drop the four files. **Fairness** shows three findings at once, before any AI: ~30 min time difference, *CCTV camera 2* cited but not disclosed, a white van seen by one witness.
3. **✦ Analyse all** (Evidence) runs AI summaries; the Steps bar shows progress and where each call runs. In *Ask before cloud* mode the **Privacy Gate** lists exactly which passages would be sent.
4. **Evidence → People → AI compare**, **Fairness → AI review**, **Ask AI**: try *What time did the theft happen, according to each witness?*
5. Confirm a finding, then **Report** → export.

## Project structure

```
src/
  ai/           Firebase AI Logic models (hybrid.ts), routing policy (router.ts), task prompts and schemas (tasks.ts),
                runtime binding (runtime.ts), Ask the case (ask.ts), Nano probe (probe.ts), self-test (selfTest.ts)
  app/          App shell and routes
  core/         Deterministic engine: segmenter, citation verifier, time extraction, timeline, missing records, leads, types
  data/         Dexie database and live-query hooks
  services/     Firebase init, auth, Firestore sync, Remote Config, intake (pdf.js), case packs, analysis, review, report
  components/   Shell (sidebar, case header, steps bar, Privacy Gate, settings, dialogs), shared UI, art, effects
  features/     home, discovery, story, evidence, case-desk (reader), witnesses, network, fairness, review-board,
                reports, ask, settings, intro
  store/        zustand stores (runtime state, investigation state)
  styles/       Design tokens
public/         Brand art, icons, and case packs (pike: fictional; central-park-five, norfolk-four: educational summaries)
tests/          Vitest unit and golden tests, fixtures
scripts/        Playwright end-to-end scripts (e2e-local, e2e-ai, smoke)
demo-case/      Demo cases to upload from scratch, with a step-by-step guide
docs/           Screenshots used in this README
PROJECT_DESCRIPTION.pdf   Project description (problem, features, Firebase AI Logic integration)
LICENSE, NOTICE           Apache License 2.0
```

## Security and privacy

* No secrets are committed: `.env` is git-ignored and `.env.example` holds empty placeholders. The Firebase web config is not secret, but App Check debug tokens are; they are read only in development builds.
* App Check protects AI Logic calls; Firestore rules are least-privilege (owner-only reads, create-only decisions and audit).
* Case text stays in IndexedDB on the device. The cloud lane sends only passages the reviewer approves in the Privacy Gate.
* Model output with guilt, credibility or verdict language is filtered; findings are phrased as questions for a person.

## Limitations

* On-device inference is text only. Scanned PDFs without a text layer are not OCR'd.
* Inputs over the on-device limit (Remote Config `local_char_limit`, default 6,000 characters) are chunked or routed through the Privacy Gate.
* Time normalisation assumes a single incident day; times are shown as written.
* Gemini Nano availability depends on Chrome version, hardware and model download; *Settings* explains the current state.
* The historical sample cases are paraphrased summaries; their *hypothesis* findings were written for the demo.

## Team

* **Sanika Satpute**
* **Chirag Deshmukh**

## License

Copyright 2026 Sanika Satpute and Chirag Deshmukh. Licensed under the [Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE).
