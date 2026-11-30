import { z } from 'zod';
import type { CaseRecord, DocumentRecord, Finding, Passage } from '@/core/types';
import type { JsonSchema } from './hybrid';

/**
 * Every AI task: a lane (where it should run), a JSON schema (sent to both Nano and Gemini),
 * a zod validator (checked before anything renders) and a prompt built only from passages
 * that are allowed to leave the device.
 */
export interface TaskSpec<T> {
  name: 'summarize' | 'extract' | 'compare' | 'fairness' | 'report';
  title: string;
  lane: 'local' | 'cloud';
  schemaId: string;
  schema: JsonSchema;
  system: string;
  validator: z.ZodType<T>;
  passages: Passage[]; // candidates; the Privacy Gate may reduce this list for cloud calls
  build: (selected: Passage[]) => string;
  whyNotLocal?: string;
}

const GUARD =
  'You assist a defence-side legal reviewer with a FICTIONAL case. Never assess guilt, innocence, credibility or truthfulness, never predict outcomes and never recommend law-enforcement action. ' +
  'Use ONLY the passages provided. Every quote must be copied character-for-character from the passage it cites, using that passage id. If something is not in the passages, do not state it.';

const fmtPassages = (ps: Passage[]) => ps.map((p) => `[${p.id}] ${p.text}`).join('\n');

const refSchema = {
  type: 'object',
  properties: { passageId: { type: 'string' }, quote: { type: 'string' } },
  required: ['passageId', 'quote'],
};
const zRef = z.object({ passageId: z.string(), quote: z.string().min(3) });

/* ---------------- LOCAL: per-document summary ---------------- */
export const zSummary = z.object({
  claims: z.array(z.object({ text: z.string().min(3), passageId: z.string(), quote: z.string().min(3) })).min(1).max(6),
});
export function summarizeTask(doc: DocumentRecord, passages: Passage[]): TaskSpec<z.infer<typeof zSummary>> {
  return {
    name: 'summarize',
    title: `Summarise ${doc.code}`,
    lane: 'local',
    schemaId: 'summary',
    schema: {
      type: 'object',
      properties: {
        claims: {
          type: 'array',
          minItems: 1,
          maxItems: 5,
          items: {
            type: 'object',
            properties: { text: { type: 'string' }, passageId: { type: 'string' }, quote: { type: 'string' } },
            required: ['text', 'passageId', 'quote'],
          },
        },
      },
      required: ['claims'],
    },
    system: GUARD,
    validator: zSummary,
    passages,
    build: (sel) =>
      `Summarise document ${doc.code} (${doc.title}) as 3 to 5 short factual claims of what the document SAYS. ` +
      `For each claim give the passage id and an exact quote supporting it.\n\nPASSAGES:\n${fmtPassages(sel)}\n\nReturn JSON only.`,
  };
}

/* ---------------- LOCAL: event / entity / record extraction per chunk ---------------- */
export const zExtract = z.object({
  events: z.array(
    z.object({
      label: z.string(),
      kind: z.enum(['incident', 'call', 'dispatch', 'arrival', 'detention', 'other']),
      timeText: z.string(),
      passageId: z.string(),
      quote: z.string().min(3),
    }),
  ),
  entities: z.array(
    z.object({ name: z.string().min(2), type: z.enum(['person', 'place', 'vehicle', 'object']), passageId: z.string(), quote: z.string().min(2) }),
  ),
  records: z.array(z.object({ name: z.string().min(2), passageId: z.string(), quote: z.string().min(3) })),
});
export function extractTask(doc: DocumentRecord, chunk: Passage[], chunkNo: number): TaskSpec<z.infer<typeof zExtract>> {
  return {
    name: 'extract',
    title: `Extract events · ${doc.code}${chunkNo > 1 ? ` (part ${chunkNo})` : ''}`,
    lane: 'local',
    schemaId: 'extract',
    schema: {
      type: 'object',
      properties: {
        events: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              kind: { type: 'string', enum: ['incident', 'call', 'dispatch', 'arrival', 'detention', 'other'] },
              timeText: { type: 'string' },
              passageId: { type: 'string' },
              quote: { type: 'string' },
            },
            required: ['label', 'kind', 'timeText', 'passageId', 'quote'],
          },
        },
        entities: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              type: { type: 'string', enum: ['person', 'place', 'vehicle', 'object'] },
              passageId: { type: 'string' },
              quote: { type: 'string' },
            },
            required: ['name', 'type', 'passageId', 'quote'],
          },
        },
        records: {
          type: 'array',
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, passageId: { type: 'string' }, quote: { type: 'string' } },
            required: ['name', 'passageId', 'quote'],
          },
        },
      },
      required: ['events', 'entities', 'records'],
    },
    system: GUARD,
    validator: zExtract,
    passages: chunk,
    build: (sel) =>
      `From the passages of ${doc.code}, extract:\n` +
      `1. events: things that happened with a stated clock time. timeText must be the time exactly as written (e.g. "around 9:40 PM"). Skip events with no time.\n` +
      `2. entities: named people, places, and vehicles mentioned.\n` +
      `3. records: recordings, footage, photos, logs or other items the text says exist (e.g. "Unit 14 dashcam recording").\n` +
      `Each item needs its passage id and an exact quote.\n\nPASSAGES:\n${fmtPassages(sel)}\n\nReturn JSON only.`,
  };
}

/* ---------------- CLOUD: statement comparison ---------------- */
export const zCompare = z.object({
  differences: z
    .array(
      z.object({
        topic: z.string().min(2),
        a: zRef,
        b: zRef,
        note: z.string(),
      }),
    )
    .max(12),
});
export function compareTask(passages: Passage[], docs: DocumentRecord[]): TaskSpec<z.infer<typeof zCompare>> {
  const codes = docs.map((d) => `${d.code} (${d.title})`).join('; ');
  return {
    name: 'compare',
    title: 'Compare statements',
    lane: 'cloud',
    schemaId: 'compare',
    whyNotLocal: `needs ${docs.length} documents at once`,
    schema: {
      type: 'object',
      properties: {
        differences: {
          type: 'array',
          items: {
            type: 'object',
            properties: { topic: { type: 'string' }, a: refSchema, b: refSchema, note: { type: 'string' } },
            required: ['topic', 'a', 'b', 'note'],
          },
        },
      },
      required: ['differences'],
    },
    system: GUARD,
    validator: zCompare,
    passages,
    build: (sel) =>
      `Documents: ${codes}.\nFind factual differences between accounts in DIFFERENT documents: descriptions, clothing, directions, times, counts, sequence. ` +
      `Do not judge which is correct. topic ≤ 6 words. a and b must quote passages from two different documents. note: one neutral sentence describing the difference.\n\n` +
      `PASSAGES:\n${fmtPassages(sel)}\n\nReturn JSON only.`,
  };
}

/* ---------------- CLOUD: fairness / overlooked-evidence review ---------------- */
export const zFairness = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(['alternative_lead', 'inconsistency', 'gap']),
        title: z.string().min(3),
        question: z.string().min(5),
        basis: z.array(zRef).max(4),
      }),
    )
    .max(10),
});
export function fairnessTask(c: CaseRecord, passages: Passage[]): TaskSpec<z.infer<typeof zFairness>> {
  return {
    name: 'fairness',
    title: 'Fairness review',
    lane: 'cloud',
    schemaId: 'fairness',
    whyNotLocal: 'needs the whole case pack and the working theory',
    schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['alternative_lead', 'inconsistency', 'gap'] },
              title: { type: 'string' },
              question: { type: 'string' },
              basis: { type: 'array', items: refSchema },
            },
            required: ['kind', 'title', 'question', 'basis'],
          },
        },
      },
      required: ['items'],
    },
    system: GUARD,
    validator: zFairness,
    passages,
    build: (sel) =>
      `WORKING THEORY (prosecution): ${c.workingTheory}\n\n` +
      `Review the passages for information that may be inconsistent with this working theory or that a fair review should follow up: ` +
      `alternative leads, unexplained details, gaps in the documented sequence. Phrase each as a neutral QUESTION for a human reviewer, never a conclusion. ` +
      `title ≤ 8 words. basis: exact quotes that raise the question (empty only if the item is about something absent).\n\n` +
      `PASSAGES:\n${fmtPassages(sel)}\n\nReturn JSON only.`,
  };
}

/* ---------------- CLOUD: report narrative from approved findings only ---------------- */
export const zReport = z.object({
  overview: z.string(),
  sections: z.array(z.object({ heading: z.string(), paragraphs: z.array(z.object({ text: z.string(), findingIds: z.array(z.string()) })) })),
  limitations: z.array(z.string()),
});
export function reportTask(c: CaseRecord, findings: Finding[], passages: Passage[]): TaskSpec<z.infer<typeof zReport>> {
  const list = findings
    .map((f) => `- id=${f.id} | ${f.type} | ${f.label} | ${f.title} | ${f.explanation} | cites ${f.refs.map((r) => r.passageId).join(', ')}`)
    .join('\n');
  return {
    name: 'report',
    title: 'Draft report narrative',
    lane: 'cloud',
    schemaId: 'report',
    whyNotLocal: 'long-form writing across all findings',
    schema: {
      type: 'object',
      properties: {
        overview: { type: 'string' },
        sections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              heading: { type: 'string' },
              paragraphs: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { text: { type: 'string' }, findingIds: { type: 'array', items: { type: 'string' } } },
                  required: ['text', 'findingIds'],
                },
              },
            },
            required: ['heading', 'paragraphs'],
          },
        },
        limitations: { type: 'array', items: { type: 'string' } },
      },
      required: ['overview', 'sections', 'limitations'],
    },
    system: GUARD,
    validator: zReport,
    passages,
    build: (sel) =>
      `Write a neutral review memo for ${c.title} (${c.caseRef}, fictional) using ONLY these reviewer-approved findings:\n${list}\n\n` +
      `Every paragraph must list the finding ids it relies on. Do not add facts. Include limitations (e.g. synthetic data, items not reviewed).\n\n` +
      `CITED PASSAGES:\n${fmtPassages(sel)}\n\nReturn JSON only.`,
  };
}

/** Splits passages into chunks under `limit` characters, never splitting a passage. */
export function chunkPassages(ps: Passage[], limit = 2400): Passage[][] {
  const out: Passage[][] = [];
  let cur: Passage[] = [];
  let size = 0;
  for (const p of ps) {
    if (size + p.text.length > limit && cur.length) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(p);
    size += p.text.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

export const estimateTokens = (s: string) => Math.ceil(s.length / 4);
