import { db, nowIso } from '@/data/db';
import { guessKind, parseFrontMatter, segment, sha256 } from '@/core/segmenter';
import type { CaseRecord, CaseType, DocumentKind, DocumentRecord, PrivacyMode } from '@/core/types';
import { useRuntime } from '@/store/runtime.store';

export interface IntakeInput {
  name: string;
  text: string;
  format: 'txt' | 'pdf' | 'paste';
  code?: string;
  kind?: DocumentKind;
}

/** Extracts text from a PDF with pdf.js. Pages are separated by form feeds so passage ids keep page numbers. */
export async function pdfToText(file: File, onPage?: (page: number, total: number) => void): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines: { y: number; h: number; text: string }[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Math.round(item.transform[5]);
      const h = Math.abs(item.transform[3]) || 10;
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - y) < h * 0.5) last.text += (item.str.startsWith(' ') ? '' : ' ') + item.str;
      else lines.push({ y, h, text: item.str });
    }
    let out = '';
    for (let j = 0; j < lines.length; j++) {
      const gap = j > 0 ? lines[j - 1].y - lines[j].y : 0;
      if (j > 0 && gap > lines[j].h * 1.8) out += '\n';
      out += lines[j].text.trim() + '\n';
    }
    pages.push(out.trim());
    onPage?.(i, pdf.numPages);
  }
  return pages.join('\n\f\n');
}

function nextCode(kind: DocumentKind, existing: string[]): string {
  const prefix: Record<DocumentKind, string> = {
    incident_report: 'IR',
    witness_statement: 'WS',
    call_transcript: 'CT',
    forensic_summary: 'FS',
    disclosure_log: 'DL',
    record_summary: 'RS',
    interrogation_record: 'IN',
    court_record: 'CR',
    other: 'DOC',
  };
  let n = 1;
  while (existing.includes(`${prefix[kind]}-${String(n).padStart(2, '0')}`)) n++;
  return `${prefix[kind]}-${String(n).padStart(2, '0')}`;
}

/** Stores a document and its passages on this device. Returns the stored record. */
export async function addDocument(caseId: string, input: IntakeInput): Promise<DocumentRecord> {
  const rt = useRuntime.getState();
  const parsed = parseFrontMatter(input.text);
  const body = parsed.body;
  if (!body.trim()) throw new Error(`${input.name}: no extractable text`);
  const existing = await db.documents.where('caseId').equals(caseId).toArray();
  const kind = input.kind ?? parsed.kind ?? guessKind(input.name, body);
  let code = (input.code ?? parsed.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!code || existing.some((d) => d.code === code)) code = nextCode(kind, existing.map((d) => d.code));
  const hash = await sha256(body);
  const dup = existing.find((d) => d.sha256 === hash);
  if (dup) throw new Error(`${input.name} is identical to ${dup.code}`);
  const id = `${caseId}:${code}`;
  const passages = segment(caseId, id, code, body);
  const doc: DocumentRecord = {
    id,
    caseId,
    code,
    title: parsed.title ?? input.name.replace(/\.[a-z0-9]+$/i, ''),
    kind,
    author: parsed.author,
    date: parsed.date,
    sha256: hash,
    text: body,
    pageCount: Math.max(1, ...passages.map((p) => p.page)),
    sourceFormat: input.format,
    status: 'indexed',
    addedAt: nowIso(),
    basis: parsed.basis ?? 'user',
    eventDate: parsed.eventDate,
  };
  await db.transaction('rw', db.documents, db.passages, db.cases, async () => {
    await db.documents.put(doc);
    await db.passages.bulkPut(passages);
    await db.cases.update(caseId, { updatedAt: nowIso() });
  });
  rt.pulse('indexed', doc.id);
  return doc;
}

export async function createCase(input: {
  title: string;
  caseRef: string;
  caseType: CaseType;
  jurisdiction: string;
  workingTheory: string;
  isSynthetic: boolean;
  tagline?: string;
  location?: string;
  year?: string;
  id?: string;
  privacyMode?: PrivacyMode;
}): Promise<CaseRecord> {
  const id = input.id ?? `case-${Date.now().toString(36)}`;
  const { privacyMode = 'ask', ...rest } = input;
  const c: CaseRecord = { ...rest, id, privacyMode, createdAt: nowIso(), updatedAt: nowIso(), kind: 'user', theme: 'network', lastOpenedAt: nowIso() };
  await db.cases.put(c);
  return c;
}

/** Kept for compatibility: the demo case is now a sample pack. */
export async function loadDemoCase(): Promise<CaseRecord> {
  const { installPack } = await import('./packs');
  return installPack('pike');
}

export async function deleteCaseLocal(caseId: string) {
  await db.transaction('rw', [db.cases, db.documents, db.passages, db.events, db.findings, db.summaries, db.entities, db.relations, db.jobs, db.ledger], async () => {
    await db.cases.delete(caseId);
    for (const t of [db.documents, db.passages, db.events, db.findings, db.entities, db.relations, db.jobs, db.ledger] as const)
      await (t as typeof db.documents).where('caseId').equals(caseId).delete();
  });
}
