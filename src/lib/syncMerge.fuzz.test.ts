import { describe, expect, it } from 'vitest';
import { entryHash, planMerge } from './syncMerge';
import type { CupEntry } from './types';

// İki telefon + bir hesap: rastgele ekleme/düzenleme/silme ve sırasız, kısmi eşitlemelerden sonra hepsi aynı kalmalı.
// sync.ts'deki sıra izlenir: çek → planla → yükle → sil → indir → bilinenleri sakla.

type Row = { id: string; data: CupEntry | null; deleted: boolean; at: number };
type Phone = { cups: Map<string, CupEntry>; known: Record<string, string>; pulled?: number };

function rng(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s >>> 8) % n;
  };
}
const cup = (id: string, score: number, photoUri: string | null): CupEntry =>
  ({ id, createdAt: '2026-12-01T08:00:00.000Z', photoUri, method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null, score, parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'fruity' }) as CupEntry;

function run(seed: number) {
  const r = rng(seed);
  const server = new Map<string, Row>();
  const phones: Phone[] = [0, 1].map(() => ({ cups: new Map(), known: {} }));
  let clock = 0;
  let next = 0;
  const everDeleted = new Set<string>();
  const everEdited = new Set<string>();

  const sync = (p: Phone, crashAfterUpload = false) => {
    const partial = p.pulled !== undefined;
    const now = ++clock;
    const rows = [...server.values()].filter((x) => !partial || x.at >= p.pulled! - 1);
    const local = [...p.cups.values()];
    const plan = planMerge(local, rows.map((x) => ({ id: x.id, data: x.data ?? {}, deleted: x.deleted })), p.known, partial);
    for (const e of plan.upload) {
      server.set(e.id, { id: e.id, data: e, deleted: false, at: ++clock });
      p.known[e.id] = plan.known[e.id];
    }
    if (crashAfterUpload) return;
    for (const id of plan.deleteRemote) server.set(id, { id, data: null, deleted: true, at: ++clock });
    for (const id of plan.deleteLocal) p.cups.delete(id);
    for (const e of plan.download) p.cups.set(e.id, e);
    p.known = plan.known;
    p.pulled = now;
  };

  for (let i = 0; i < 60; i++) {
    const p = phones[r(2)];
    const ids = [...p.cups.keys()];
    const op = r(10);
    if (op < 3 || !ids.length) {
      const id = `c${next++}`;
      p.cups.set(id, cup(id, r(100), r(2) ? `cups/${id}.jpg` : null));
    } else if (op < 5) {
      const id = ids[r(ids.length)];
      p.cups.set(id, { ...p.cups.get(id)!, score: r(100) });
      everEdited.add(id);
    } else if (op === 5) {
      const id = ids[r(ids.length)];
      p.cups.delete(id);
      everDeleted.add(id);
    } else sync(p, op === 9 && r(2) === 0);
  }
  for (let i = 0; i < 3; i++) phones.forEach((p) => sync(p));
  const view = (cups: Iterable<CupEntry>) => [...cups].map((e) => `${e.id}:${entryHash(e)}`).sort();
  return {
    a: view(phones[0].cups.values()),
    b: view(phones[1].cups.values()),
    s: view([...server.values()].filter((x) => !x.deleted).map((x) => x.data!)),
    lost: Array.from({ length: next }, (_, i) => `c${i}`).filter((id) => !everDeleted.has(id) && !phones[0].cups.has(id)),
    // Hiç düzenlenmemiş fincan silindiyse geri gelmemeli (düzenlenen, diğer telefondan bilerek geri gelebilir)
    back: [...everDeleted].filter((id) => !everEdited.has(id) && phones[0].cups.has(id)),
  };
}

describe('iki telefon, rastgele işlemler', () => {
  it('sonunda telefonlar ve hesap aynı; silinmemiş fincan kaybolmaz, silinen geri gelmez', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const { a, b, s, lost, back } = run(seed);
      expect({ seed, a, lost, back }).toEqual({ seed, a: s, lost: [], back: [] });
      expect({ seed, b }).toEqual({ seed, b: s });
    }
  }, 30_000); // 500 senaryo; meşgul makinede 5 sn'yi aşabiliyor
});
