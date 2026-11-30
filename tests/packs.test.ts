import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildPack, SAMPLE_PACKS, type PackManifest } from '../src/services/packs';
import { runRules } from '../src/core/pipeline';

const dir = (id: string) => join(__dirname, '..', 'public', 'cases', id);
async function load(id: string) {
  const m = JSON.parse(readFileSync(join(dir(id), 'manifest.json'), 'utf8')) as PackManifest;
  const texts = Object.fromEntries(m.documents.map((f) => [f, readFileSync(join(dir(id), f), 'utf8')]));
  return { m, rec: await buildPack(m, texts, '2026-01-01T00:00:00Z') };
}
const BANNED = /\b(guilty of|innocent of|lying|liar|credib\w*|verdict should|proves? (?:he|she|they))\b/i;

describe.each(SAMPLE_PACKS)('sample pack %s', (id) => {
  it('every claim, relation, milestone and finding is grounded in a verified quote', async () => {
    const { rec } = await load(id);
    expect(rec.dropped).toEqual([]);
    for (const r of rec.relations) {
      if (r.provenance !== 'illustrative') expect(r.refs.length).toBeGreaterThan(0);
      r.refs.forEach((x) => expect(x.verified).toBe(true));
    }
    for (const f of rec.findings) {
      expect(f.label).not.toBe('UNVERIFIED');
      expect(f.category).toBeTruthy();
    }
  });
  it('labels sample analysis honestly and avoids verdict language', async () => {
    const { m, rec } = await load(id);
    expect(m.disclaimer).toBeTruthy();
    for (const f of rec.findings) {
      expect(`${f.title} ${f.explanation}`).not.toMatch(BANNED);
      if (f.label === 'HYPOTHESIS') expect(f.explanation).toMatch(/Illustrative analysis/);
    }
  });
  it('rules engine runs cleanly on the pack documents', async () => {
    const { rec } = await load(id);
    const out = runRules(id, rec.documents, rec.passages);
    for (const f of out.findings) expect(f.refs.every((r) => r.verified)).toBe(true);
  });
});

describe('historical packs', () => {
  it('distinguish established and disputed documents', async () => {
    for (const id of ['central-park-five', 'norfolk-four']) {
      const { rec } = await load(id);
      const bases = new Set(rec.documents.map((d) => d.basis));
      expect(bases.has('established')).toBe(true);
      expect(bases.has('disputed')).toBe(true);
      expect(rec.findings.some((f) => f.label === 'DISPUTED')).toBe(true);
      expect(rec.events.length).toBeGreaterThan(4);
    }
  });
});
