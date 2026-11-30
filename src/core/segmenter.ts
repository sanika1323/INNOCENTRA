import type { DocBasis, DocumentKind, Passage } from './types';

export interface ParsedDoc {
  code?: string;
  title?: string;
  kind?: DocumentKind;
  author?: string;
  date?: string;
  basis?: DocBasis;
  eventDate?: string;
  body: string;
}

const KINDS: DocumentKind[] = [
  'incident_report',
  'witness_statement',
  'call_transcript',
  'forensic_summary',
  'disclosure_log',
  'record_summary',
  'interrogation_record',
  'court_record',
  'other',
];

/** Parses an optional `KEY: value` front-matter block terminated by a `---` line. */
export function parseFrontMatter(raw: string): ParsedDoc {
  const text = raw.replace(/\r\n?/g, '\n');
  const m = text.match(/^((?:[A-Z_]+:[^\n]*\n)+)---\n/);
  if (!m) return { body: text.trim() };
  const meta: Record<string, string> = {};
  for (const line of m[1].trim().split('\n')) {
    const i = line.indexOf(':');
    meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  const kind = KINDS.includes(meta.kind as DocumentKind) ? (meta.kind as DocumentKind) : undefined;
  return {
    code: meta.code,
    title: meta.title,
    kind,
    author: meta.author,
    date: meta.date,
    basis: (['established', 'disputed', 'synthetic', 'user'] as const).find((b) => b === meta.basis),
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(meta.event_date ?? '') ? meta.event_date : undefined,
    body: text.slice(m[0].length).trim(),
  };
}

const PAGE_MARK = /^\s*(?:\[\[page (\d+)\]\]|\f)\s*$/i;

/**
 * Splits a document body into passages with stable ids `${code}·p${page}·¶${para}`.
 * Pages are delimited by `[[page N]]` lines or form feeds (pdf.js extraction inserts these).
 * Paragraph numbering restarts on each page. Offsets are into `body`.
 */
export function segment(caseId: string, documentId: string, code: string, body: string): Passage[] {
  const out: Passage[] = [];
  let page = 1;
  let para = 0;
  let offset = 0;
  const lines = body.split('\n');
  let buf: { text: string; start: number } | null = null;

  const flush = () => {
    if (!buf) return;
    const trimmed = buf.text.replace(/\s+$/, '');
    if (trimmed.trim().length) {
      para += 1;
      const lead = trimmed.length - trimmed.trimStart().length;
      out.push({
        id: passageId(code, page, para),
        caseId,
        documentId,
        code,
        page,
        para,
        text: trimmed.trimStart(),
        charStart: buf.start + lead,
        charEnd: buf.start + trimmed.length,
      });
    }
    buf = null;
  };

  for (const line of lines) {
    const pm = line.match(PAGE_MARK);
    if (pm) {
      flush();
      page = pm[1] ? Number(pm[1]) : page + 1;
      para = 0;
    } else if (line.trim() === '') {
      flush();
    } else if (buf) {
      buf.text += '\n' + line;
    } else {
      buf = { text: line, start: offset };
    }
    offset += line.length + 1;
  }
  flush();
  return out;
}

export const passageId = (code: string, page: number, para: number) => `${code}·p${page}·¶${para}`;

export async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function guessKind(name: string, body: string): DocumentKind {
  const s = (name + ' ' + body.slice(0, 400)).toLowerCase();
  if (/disclosure|discovery log|evidence log/.test(s)) return 'disclosure_log';
  if (/911|dispatcher|call transcript/.test(s)) return 'call_transcript';
  if (/forensic|laborator|latent|dna/.test(s)) return 'forensic_summary';
  if (/witness|statement/.test(s)) return 'witness_statement';
  if (/incident|officer|report/.test(s)) return 'incident_report';
  return 'other';
}
