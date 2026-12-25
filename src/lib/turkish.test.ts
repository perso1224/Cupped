import { describe, expect, it, vi } from 'vitest';
import { tr } from '../i18n/tr';
import { normalizeEntry, parseEntries } from './entries';
import { entryHash, planMerge } from './syncMerge';
import { lastHomeNote, lastSugar, sugarAverage, sugarOf, withSugar } from './turkish';
import type { CupEntry } from './types';

let store: CupEntry[] = [];
vi.mock('./reminders', () => ({ refreshReminder: () => {} }));
vi.mock('./storage', () => ({
  loadEntries: async () => store,
  loadMetrics: async () => ({ trialStartedAt: 'x', celebratedBadges: [] }),
  updateMetrics: async () => {},
  newId: () => 'yeni',
  saveEntry: async (e: CupEntry) => void (store = [e, ...store]),
  updateEntry: async (e: CupEntry) => void (store = store.map((x) => (x.id === e.id ? e : x))),
}));
const { createCup, editCup } = await import('./cupSave');

let n = 0;
const cup = (o: Partial<CupEntry> = {}): CupEntry =>
  normalizeEntry({ id: `c${n++}`, createdAt: '2026-12-01T09:00:00.000Z', method: 'turkish', venueKind: 'home', notes: [], score: 60, parts: { base: 40, effort: 20 }, palateTypeId: 'classic_master', ...o })!;
const form = (o: object = {}) => ({ method: 'turkish' as const, where: { kind: 'home' as const }, notes: [], origin: '', dose: '', water: '', grind: null, note: '', rating: null, when: 'now' as const, photo: null, photoWidth: undefined, photoCheck: null, openedAt: Date.now(), ...o });
const editForm = (o: object = {}) => ({ ...form(o), photoChanged: false, dateChanged: false });
const raw = (e: CupEntry) => (e as { sugar?: unknown }).sugar;

describe('Türk kahvesinin şekeri', () => {
  it('eski fincana alan eklenmez, özeti değişmez', () => {
    const old = { id: 'eski', createdAt: '2026-11-03T06:00:00.000Z', method: 'turkish', venueKind: 'home', notes: [], score: 60, palateTypeId: 'classic_master' };
    const [e] = parseEntries(JSON.stringify([old]));
    expect('sugar' in e).toBe(false);
    expect(entryHash(e)).toBe('1tkssub.9a');
    expect(entryHash(withSugar(e, null))).toBe(entryHash(e));
  });

  it('yedek ve hesaptan olduğu gibi döner; iki taraf aynıysa yazma olmaz', () => {
    const e = cup({ sugar: 'none' });
    const [back] = parseEntries(JSON.stringify([e]));
    expect(sugarOf(back)).toBe('none');
    const plan = planMerge([e], [{ id: e.id, data: back, deleted: false }], {});
    expect([plan.upload, plan.download]).toEqual([[], []]);
  });

  it('bozuk değer ekranı bozmaz; yöntem değiştiyse gösterilmez', () => {
    for (const sugar of [null, 3, 'çok', [], {}]) expect(sugarOf({ method: 'turkish', sugar })).toBeNull();
    expect(sugarOf({ method: 'espresso', sugar: 'none' })).toBeNull();
  });

  it('daha yeni sürümün tanınmayan değeri düzenlemede korunur', () => {
    const e = cup({ sugar: 'balli' as never });
    expect(raw(withSugar(e, null))).toBe('balli');
    expect(raw(withSugar(e, 'none'))).toBe('none');
  });

  it('kayıt: seçim yazılır, puan değişmez; seçim yoksa ya da yöntem başkaysa alan yok', async () => {
    store = [];
    await createCup(form({ sugar: 'none' }));
    const a = store[0];
    store = [];
    await createCup(form());
    const b = store[0];
    expect(raw(a)).toBe('none');
    expect('sugar' in b).toBe(false);
    expect([a.score, a.parts]).toEqual([b.score, b.parts]);
    store = [];
    await createCup(form({ method: 'espresso', sugar: 'none' }));
    expect('sugar' in store[0]).toBe(false);
  });

  it('düzenleme: değişir, kaldırılır, yöntem değişince silinir', async () => {
    const e = cup({ sugar: 'none' });
    store = [e];
    await editCup(e, editForm({ sugar: 'medium' }));
    expect(raw(store[0])).toBe('medium');
    expect(store[0].score).toBe(e.score);
    await editCup(store[0], editForm({ rating: 4 }));
    expect(raw(store[0])).toBe('medium');
    await editCup(store[0], editForm({ sugar: null }));
    expect('sugar' in store[0]).toBe(false);
    store = [e];
    await editCup(e, editForm({ method: 'filter', sugar: null }));
    expect('sugar' in store[0]).toBe(false);
  });

  it('hatırlama: şeker son Türk kahvesinden', () => {
    expect(lastSugar([cup({ method: 'filter' }), cup({ sugar: 'medium' }), cup({ sugar: 'none' })])).toBe('medium');
    expect(lastSugar([cup(), cup({ sugar: 'none' })])).toBeNull();
    expect(lastSugar([])).toBeNull();
  });

  it('ortalama: yalnız aynı şekerdeki yıldızlı fincanlar, en az 5', () => {
    const none = [5, 4, 4, 5].map((rating) => cup({ rating, sugar: 'none' }));
    const noise = [cup({ rating: 1, sugar: 'sweet' }), cup({ rating: 1 }), cup({ sugar: 'none' }), cup({ rating: 1, method: 'filter', sugar: 'none' })];
    expect(sugarAverage(none[0], [...none, ...noise])).toBeNull();
    const five = [...none, cup({ rating: 4, sugar: 'none' }), ...noise];
    expect(sugarAverage(none[0], five)).toEqual({ sugar: 'none', cups: 5, avg: 4.4 });
    expect(sugarAverage(noise[1], five)).toBeNull();
  });

  it('son not: evde aynı yöntemle yapılan son fincandan; notu yoksa daha eskiye bakılmaz', () => {
    const h = [cup({ venueKind: 'office', note: 'ofis' }), cup({ method: 'filter', note: ' daha ince\nöğüt ', rating: 3, brew: { doseG: 18, waterMl: null, grind: null } }), cup(), cup({ note: 'eski' })];
    expect(lastHomeNote(h, 'filter')).toEqual({ doseG: 18, rating: 3, note: 'daha ince öğüt' });
    expect(lastHomeNote(h, 'turkish')).toBeNull();
    expect(lastHomeNote(h, null)).toBeNull();
  });

  it('eski sürümde yöntemi değiştirilen fincanda kalan şeker, yöntem geri alınınca kendiliğinden dönmez', async () => {
    const e = { ...cup({ sugar: 'sweet' }), method: 'espresso' as const };
    store = [e];
    await editCup(e, editForm({ sugar: null }));
    expect(store[0].method).toBe('turkish');
    expect('sugar' in store[0]).toBe(false);
  });

  it('öğütme "Orta" kalır; şeker adı başka alana karışmaz', () => {
    expect(tr.capture.grind).toEqual({ fine: 'İnce', medium: 'Orta', coarse: 'İri' });
  });
});
