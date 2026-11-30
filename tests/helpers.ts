import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontMatter, segment } from '../src/core/segmenter';
import type { DocumentRecord, Passage } from '../src/core/types';

export function loadPike(): { docs: DocumentRecord[]; passages: Passage[] } {
  const dir = join(__dirname, '..', 'public', 'cases', 'pike');
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const docs: DocumentRecord[] = [];
  const passages: Passage[] = [];
  for (const f of manifest.documents as string[]) {
    const parsed = parseFrontMatter(readFileSync(join(dir, f), 'utf8'));
    const id = `pike:${parsed.code}`;
    docs.push({
      id, caseId: 'pike', code: parsed.code!, title: parsed.title!, kind: parsed.kind!, author: parsed.author,
      date: parsed.date, sha256: 'x', text: parsed.body, pageCount: 1, sourceFormat: 'txt', status: 'indexed', addedAt: '',
    });
    passages.push(...segment('pike', id, parsed.code!, parsed.body));
  }
  return { docs, passages };
}
