# Demo cases

Two fictional cases to try INNOCENTRA from scratch. Every name, place and event is invented.

| Folder | Case | Files | Best for |
| --- | --- | --- | --- |
| [`simple/`](simple/README.md) | State v. Leo Grant | 4 short `.txt` | A quick demo: 3 findings appear instantly, AI steps run fast. See `how-to-run.png`. |
| `upload/` | State v. Marcus Hale | 5 `.txt` + 1 two-page `.pdf` | A fuller run, described below. |

## State v. Marcus Hale (`upload/`)

A small, made-up robbery case for trying INNOCENTRA from scratch: create the case, upload the files, run every AI step and watch the results appear. Every name, place and event is invented.

## 1. Create the case
Click **+ New case** and fill in:

| Field | Value |
|---|---|
| Case title | `State v. Marcus Hale` |
| One-line summary | `Two witnesses, two times, two hoodies.` |
| Case reference | `BC-2026-0414` |
| Case type | Robbery |
| Jurisdiction | `Brookfield County (fictional)` |
| Year | `2026` |
| Original theory | `Marcus Hale entered Lakeview Pharmacy alone at about 8:20 PM, demanded cash and medication, left on foot through the rear door and was detained nearby wearing the grey hoodie described by the clerk.` |

## 2. Upload the evidence
On the Evidence page, drop **all 6 files from `demo-case/upload/`** (5 × .txt + 1 two-page .pdf).

What happens instantly (on your device, no AI needed): the **Steps** bar ticks "Add files", and Fairness shows 4 findings:

| Finding | Why |
|---|---|
| Incident time differs by ~35 min | Nair says *about 8:20 PM*, Becker says *maybe 8:55* |
| Incident placed 24 min after 911 call | Becker's 8:55 is after the 911 call at 20:31 |
| Unit 9 bodycam cited, not disclosed | IR-01 says it was recorded; the disclosure log does not list it |
| Blue van seen by one source | Only Becker mentions it (a question, not proof) |

## 3. Run the AI (follow the Steps bar at the top of the case)

| Step | Where | What you should see |
|---|---|---|
| 2 · AI analyse | Evidence → ✦ on a card (or ✦ Analyse all) | AI summary per document; ON-DEVICE (Gemini Nano) or Privacy Gate → cloud |
| 3 · AI compare | Evidence → People → **AI compare** | New contradictions, e.g. **red hooded sweatshirt vs grey hoodie** and **5 ft 8 vs 6 ft 1** (Nair's statement vs how the report quotes her) |
| 4 · AI review | Fairness → **AI review** | Alternative explanations, e.g. the **size 11 shoe print vs Hale's size 9 shoes**, the **uncompared fingerprints**, the **second man in the blue van** |
| 5 · Ask AI | **Ask AI** button | Try: *What time did the robbery happen, according to each source?* · *What does the forensic evidence say about Hale?* · *Whole case* → *Summarize the case* |
| 6 · Decide & report | Fairness → open a card → Confirm → **Report** | Export HTML / MD / PDF |

This case is in **Ask before cloud** mode (new cases always are): anything sent to the cloud first shows the Privacy Gate so you can see and trim exactly which passages leave the device.
