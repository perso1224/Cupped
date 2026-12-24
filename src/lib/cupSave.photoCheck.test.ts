import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SCORING } from '../config/scoring.config';
import type { CupEntry } from './types';

const db = vi.hoisted(() => ({ list: [] as CupEntry[], failPhoto: false, metrics: { celebratedBadges: [] as string[], lastEvolutionAt: null as string | null, trialStartedAt: null as string | null } }));

vi.mock('./storage', () => ({
  loadEntries: async () => [...db.list],
  newId: () => `id${db.list.length + 1}`,
  persistPhoto: async (_uri: string, id: string) => {
    if (db.failPhoto) throw new Error('disk');
    return `cups/${id}.jpg`;
  },
  saveEntry: async (e: CupEntry) => {
    db.list.unshift(e);
  },
  updateEntry: async (e: CupEntry) => {
    db.list = db.list.map((x) => (x.id === e.id ? e : x));
  },
  discardPhoto: () => {},
  loadMetrics: async () => ({ ...db.metrics }),
  updateMetrics: async (fn: (m: typeof db.metrics) => void) => fn(db.metrics),
}));
vi.mock('./reminders', () => ({ refreshReminder: () => {} }));

const { createCup, editCup } = await import('./cupSave');

const form = (over: Partial<Parameters<typeof createCup>[0]> = {}) => ({
  method: 'filter' as const,
  where: { kind: 'home' as const },
  notes: [],
  origin: '',
  dose: '',
  water: '',
  grind: null,
  note: '',
  rating: null,
  when: 'now' as const,
  photo: null,
  photoWidth: undefined,
  photoCheck: null,
  openedAt: Date.now(),
  ...over,
});

beforeEach(() => {
  db.list = [];
  db.failPhoto = false;
  db.metrics = { celebratedBadges: [], lastEvolutionAt: null, trialStartedAt: null };
});

describe('deneme başlangıcı', () => {
  it('ilk fincanda "şimdi" yazılır', async () => {
    const t0 = Date.now();
    await createCup(form());
    expect(Date.parse(db.metrics.trialStartedAt!)).toBeGreaterThanOrEqual(t0);
  });
  it('kaydı olmayan eski kurulumda en eski fincanın tarihi yazılır (kurucu üyelik kaybolmaz)', async () => {
    await createCup(form());
    db.list[0].createdAt = '2026-01-05T10:00:00.000Z';
    db.metrics.trialStartedAt = null;
    await createCup(form());
    expect(db.metrics.trialStartedAt).toBe('2026-01-05T10:00:00.000Z');
  });
});

describe('kayıtta fotoğraf kontrolü', () => {
  it('fotoğraf kopyalanamazsa fincan yine kaydedilir ama photoLost bildirilir', async () => {
    db.failPhoto = true;
    const r = await createCup(form({ photo: 'file:///tmp/a.jpg', photoCheck: 'coffee' }));
    expect(r.ok && r.photoLost).toBe(true);
    expect(db.list[0].photoUri).toBeNull();
    db.failPhoto = false;
    const r2 = await createCup(form({ photo: 'file:///tmp/b.jpg' }));
    expect(r2.ok && r2.photoLost).toBeFalsy();
  });
    it('fotoğrafsız kayıt "skipped"', async () => {
    await createCup(form());
    expect(db.list[0].photoCheck).toBe('skipped');
  });
  it('fotoğraflı kayıtta kontrol sonucu saklanır (bitmediyse null)', async () => {
    await createCup(form({ photo: 'file:///tmp/a.jpg', photoCheck: 'unsure' }));
    expect(db.list[0].photoCheck).toBe('unsure');
    await createCup(form({ photo: 'file:///tmp/b.jpg', photoCheck: null }));
    expect(db.list[0].photoCheck).toBeNull();
  });
  it('fotoğraf kaydedilemezse fotoğrafsız sayılır', async () => {
    db.failPhoto = true;
    await createCup(form({ photo: 'file:///tmp/a.jpg', photoCheck: 'coffee' }));
    expect(db.list[0].photoUri).toBeNull();
    expect(db.list[0].photoCheck).toBe('skipped');
  });
  it('düzenlemede yeni fotoğraf kopyalanamazsa değişiklikler kaydedilir ve photoLost bildirilir', async () => {
    await createCup(form({ photo: 'file:///tmp/a.jpg', photoCheck: 'coffee' }));
    const old = db.list[0].photoUri;
    db.failPhoto = true;
    const edit = { ...form({ photo: 'file:///tmp/b.jpg', rating: 5 }), photoChanged: true, dateChanged: false };
    expect(await editCup(db.list[0], edit)).toBe('photoLost');
    expect(db.list[0].photoUri).toBe(old);
    expect(db.list[0].rating).toBe(5);
  });
  it('düzenlemede fotoğraf değişmezse eski sonuç kalır, değişirse yenisi yazılır', async () => {
    await createCup(form({ photo: 'file:///tmp/a.jpg', photoCheck: 'unsure' }));
    const orig = db.list[0];
    await editCup(orig, { ...form({ rating: 5, photoCheck: null }), photoChanged: false, dateChanged: false });
    expect(db.list[0].photoCheck).toBe('unsure');
    await editCup(db.list[0], { ...form({ photo: 'file:///tmp/c.jpg', photoCheck: 'coffee' }), photoChanged: true, dateChanged: false });
    expect(db.list[0].photoCheck).toBe('coffee');
  });
});

describe('düzenlemede skor', () => {
  const editForm = (over = {}) => ({ ...form(over), photoChanged: false, dateChanged: false });
  it('yalnız yıldız ya da not değişince kayıttaki skor olduğu gibi kalır', async () => {
    await createCup(form({ notes: ['fruity'], origin: 'Kenya' }));
    // Eski kurallarla puanlanmış fincan
    const orig = { ...db.list[0], score: 33, parts: { base: 30, effort: 3, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'eski_tip' };
    db.list = [orig];
    expect(await editCup(orig, editForm({ notes: ['fruity'], origin: 'Kenya', rating: 5, note: 'x' }))).toBe('ok');
    expect(db.list[0]).toEqual({ ...orig, rating: 5, note: 'x' });
  });
  it('yöntem, çekirdek ya da tat notu değişince, yalnız önceki fincanlara göre yeniden puanlanır', async () => {
    await createCup(form({ origin: 'Kenya' }));
    const orig = { ...db.list[0], createdAt: '2026-11-10T09:00:00.000Z', score: 1 };
    const later = { ...orig, id: 'sonra', method: 'milk' as const, createdAt: '2026-11-11T09:00:00.000Z' };
    for (const over of [{ method: 'milk' as const, origin: 'Kenya' }, { origin: '' }, { origin: 'Kenya', notes: ['bold' as const] }]) {
      db.list = [later, orig];
      await editCup(orig, editForm(over));
      const e = db.list[1];
      expect(e.score).toBeGreaterThan(1);
      // İlk fincan: yeni yöntem puanı, ne kendisi ne sonraki fincan "daha önce denenmiş" sayar
      expect(e.parts.discovery).toBe(SCORING.discovery.newMethod);
    }
  });
  it('yıldız verirken fotoğraf başka fincanınkiyle karışmaz', async () => {
    await createCup(form({ photo: 'file:///tmp/a.jpg' }));
    await createCup(form({ photo: 'file:///tmp/b.jpg' }));
    const [b, a] = db.list;
    await editCup(a, editForm({ rating: 4 }));
    await editCup(b, editForm({ rating: 5 }));
    expect(db.list.map((e) => e.photoUri)).toEqual([b.photoUri, a.photoUri]);
  });
});
