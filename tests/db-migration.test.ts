import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';

describe('db v3: per-case keys', () => {
  it('migrates v2 rows and lets two cases share a passage id', async () => {
    const old = new Dexie('innocentra');
    old.version(2).stores({
      cases: 'id, updatedAt', documents: 'id, caseId, code, status', passages: 'id, caseId, documentId',
      events: 'id, caseId, documentId, minutes', findings: 'id, caseId, type, label', decisions: 'id, caseId, targetId, createdAt',
      summaries: 'documentId', entities: 'id, caseId, type', ledger: 'id, caseId, at', jobs: 'id, caseId, status, startedAt',
      cache: 'key, task', settings: 'key', relations: 'id, caseId, source, target',
    });
    await old.table('cases').put({ id: 'pike', packVersion: 2 });
    await old.table('passages').put({ id: 'WS-01·p1·¶2', caseId: 'pike', documentId: 'pike:WS-01', text: 'pike text' });
    await old.table('findings').put({ id: 'TIME:x', caseId: 'pike', type: 'TIME' });
    old.close();

    const { db } = await import('@/data/db');
    await db.open();
    expect((await db.passages.where('caseId').equals('pike').toArray())[0].text).toBe('pike text');
    expect((await db.findings.where('caseId').equals('pike').count())).toBe(1);
    expect((await db.cases.get('pike'))!.packVersion).toBe(-1); // sample pack will reinstall

    await db.passages.put({ id: 'WS-01·p1·¶2', caseId: 'case-new', documentId: 'case-new:WS-01', text: 'other' } as never);
    expect((await db.passages.where('caseId').equals('pike').toArray())[0].text).toBe('pike text');
    expect(await db.passages.count()).toBe(2);
  });
});
