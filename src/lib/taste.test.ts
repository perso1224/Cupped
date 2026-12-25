import { describe, expect, it } from 'vitest';
import { computeTaste, cupToRate, normalCdf, tasteReply } from './taste';
import { METHODS, NOTES, type CupEntry, type Method, type TasteNote } from './types';

let at = 0;
const cup = (method: Method, rating: number | null, notes: TasteNote[] = [], origin: string | null = null) =>
  ({ id: `t${at}`, createdAt: new Date(Date.UTC(2026, 0, 1) + at++ * 3_600_000).toISOString(), method, rating, notes, origin }) as CupEntry;
const many = (n: number, f: (i: number) => CupEntry) => Array.from({ length: n }, (_, i) => f(i));

describe('tat motoru', () => {
  it('normal dağılım', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.6449)).toBeCloseTo(0.95, 4);
    expect(normalCdf(-1.6449)).toBeCloseTo(0.05, 4);
  });

  it('az yıldızla bir şey söylemez, kaç fincan kaldığını söyler; yıldızsız fincan sayılmaz', () => {
    const t = computeTaste([cup('milk', 5), cup('filter', 1), cup('filter', null)]);
    expect(t).toMatchObject({ rated: 2, favorite: { kind: 'learning', left: 3 }, note: null, origin: null, next: null, accuracy: null });
    expect(computeTaste([]).favorite).toEqual({ kind: 'learning', left: 5 });
  });

  it('en çok sütlü içer ama filtreye daha çok yıldız verir', () => {
    const t = computeTaste([...many(10, (i) => cup('milk', i % 2 ? 3 : 2)), ...many(5, () => cup('filter', 5))]);
    expect(t.favorite).toEqual({ kind: 'other', method: 'filter', habit: 'milk' });
    expect(['milk', 'filter']).not.toContain(t.next!.method); // ikisi de kartta zaten yazıyor
  });

  it('en çok içtiği en sevdiğiyse bunu söyler; sevmediğini önermez', () => {
    const t = computeTaste([...many(8, () => cup('espresso', 5)), ...many(4, () => cup('milk', 1))]);
    expect(t.favorite).toEqual({ kind: 'same', method: 'espresso' });
    expect(['espresso', 'milk']).not.toContain(t.next!.method);
    expect(t.next!.stars).toBeNull();
  });

  it('denenmiş ve sevilen üçüncü yöntem önerilir, beklenen yıldızı söylenir', () => {
    const t = computeTaste([...many(9, () => cup('milk', 2)), ...many(6, () => cup('filter', 5)), ...many(6, () => cup('turkish', 5)), cup('espresso', 1), cup('coldbrew', 1)]);
    expect(['filter', 'turkish']).toContain(t.next!.method);
    expect(t.next!.stars).toBeGreaterThan(3.8);
  });

  it('yıldızları rastgele oynayan kişide susar', () => {
    const t = computeTaste(many(16, (i) => cup(METHODS[i % 2], [5, 1, 1, 5, 5, 2, 1, 4][i % 8])));
    expect(t.favorite).toEqual({ kind: 'unsure' });
  });

  it('hep aynı yıldızı verende ve tek yıldızda favori uydurmaz', () => {
    expect(computeTaste(many(20, (i) => cup(METHODS[i % 3], 4))).favorite).toEqual({ kind: 'unsure' });
    expect(computeTaste([...many(6, () => cup('milk', 3)), cup('filter', 5)]).favorite).toEqual({ kind: 'oneMethod' });
  });

  it('her zamankine yıldız vermeyene "yakın" demez, onu puanlamasını ister', () => {
    const t = computeTaste([...many(6, () => cup('filter', null)), ...many(3, () => cup('espresso', 5)), ...many(3, () => cup('milk', 1))]);
    expect(t.favorite).toEqual({ kind: 'rateHabit', habit: 'filter' });
  });

  it('sevilen not ve menşei; yazım farkı aynı menşei sayılır, her fincanda olan not söylenmez', () => {
    const t = computeTaste(many(16, (i) => (i % 2 ? cup('filter', 5, ['fruity', 'bold'], i % 4 === 1 ? 'Etiyopya ' : 'etiyopya') : cup('filter', 2, ['bold'], 'Brezilya'))));
    expect(t.note).toEqual({ key: 'fruity', cups: 8 });
    expect(t.origin).toEqual({ key: 'Etiyopya', cups: 8 });
  });

  it('ikinci sıradaki menşei tat notuyla karışmaz', () => {
    const t = computeTaste([...many(24, (i) => (i % 3 === 0 ? cup('filter', 5, [], 'Kenya') : cup('filter', 2, ['bold'], 'Brezilya')))]);
    expect(t.origin).toEqual({ key: 'Kenya', cups: 8 });
    expect(t.note).toBeNull();
    // Yöntemle de karışmaz
    const m = computeTaste(many(36, (i) => (i % 3 === 0 ? cup(i % 2 ? 'filter' : 'espresso', 5, [], 'Kenya') : cup(i % 2 ? 'milk' : 'coldbrew', 3, [], 'Brezilya'))));
    expect(m.origin).toEqual({ key: 'Kenya', cups: 12 });
  });

  it('zevk değişince eski yıldızlar ağır basmaz; eşitlikte her zamanki, en son içilendir', () => {
    const old = many(400, (i) => (i % 3 ? cup('milk', 5) : cup('filter', 2)));
    const now = many(150, (i) => (i % 3 ? cup('milk', 2) : cup('filter', 5)));
    expect(computeTaste([...old, ...now]).favorite).toEqual({ kind: 'other', method: 'filter', habit: 'milk' });
    const tie = [...many(6, () => cup('espresso', 1)), ...many(6, () => cup('filter', 5))];
    expect(computeTaste(tie).favorite).toEqual({ kind: 'same', method: 'filter' });
  });

  it('ortalaması daha yüksek bir yöntem varken favori demez; bölge yazılan menşei ülkesiyle sayılır', () => {
    const list = [...many(9, () => cup('milk', 2)), ...many(9, (i) => cup('filter', i % 4 ? 4 : 5)), cup('espresso', 5), cup('espresso', 5)];
    const f = computeTaste(list).favorite;
    if ('method' in f) expect(f.method).toBe('espresso');
    const o = many(18, (i) => (i % 2 ? cup('filter', 5, [], ['Etiyopya', 'Etiyopya · Guji', 'Etiyopya · Yirgacheffe'][i % 3]) : cup('filter', 2, [], 'Brezilya')));
    expect(computeTaste(o).origin).toEqual({ key: 'Etiyopya', cups: 9 });
  });

  it('kayıt sırası sonucu değiştirmez; tahmin hatası ancak yeterli fincanla gösterilir', () => {
    const list = many(20, (i) => cup(METHODS[i % 2], i % 2 ? 4 : 3));
    expect(computeTaste([...list].reverse())).toEqual(computeTaste(list));
    expect(computeTaste(list).accuracy!.cups).toBe(15);
    expect(computeTaste(list).accuracy!.error).toBeLessThan(0.5);
    expect(computeTaste(list.slice(0, 14)).accuracy).toBeNull();
  });

  it('yıldıza cevap: kalan sayı, yeni favori, tutan/tutmayan öneri; yeni bir şey yoksa susar', () => {
    const few = [cup('milk', 4), cup('milk', null)];
    const soon = () => Math.max(...[...few, ...seen].map((e) => Date.parse(e.createdAt))) + 1000;
    const seen: CupEntry[] = [];
    expect(tasteReply(few, few[1].id, 5, soon())).toEqual({ kind: 'left', left: 3 });
    expect(tasteReply(few, 'yok', 5, soon())).toBeNull();

    const base = many(8, (i) => cup('milk', i % 2 ? 4 : 3));
    const first = cup(computeTaste(base).next!.method, null);
    seen.push(first);
    expect(tasteReply([...base, first], first.id, 5, soon())).toEqual({ kind: 'hit' });
    expect(tasteReply([...base, first], first.id, 1, soon())).toEqual({ kind: 'miss' });
    expect(tasteReply([...base, first], first.id, 3, soon())).toBeNull();
    // Sonradan yıldızlanan eski fincanda öneri sözü edilmez
    expect(tasteReply([...base, first], first.id, 5, soon() + 3 * 86_400_000)).toBeNull();
    expect(tasteReply([...base, first, cup('milk', null)], first.id, 5, soon())).toBeNull();
    const usual = cup('milk', null);
    expect(tasteReply([...base, usual], usual.id, 4, soon())).toBeNull();

    const list = [...many(8, () => cup('milk', 2)), ...many(6, () => cup('filter', 5))];
    const at = list.findIndex((_, i) => i > 8 && 'method' in computeTaste(list.slice(0, i + 1)).favorite);
    expect(at).toBeGreaterThan(8);
    const upto = list.slice(0, at + 1).map((e, i) => (i === at ? { ...e, rating: null } : e));
    expect(tasteReply(upto, upto[at].id, 5, soon())).toEqual({ kind: 'favorite', method: 'filter' });
  });

  it('karttan yıldızlanacak fincan: son 7 günün en yenisi; ikinci yöntem gerekiyorsa o yöntemden', () => {
    const now = Date.UTC(2026, 5, 10, 12);
    const on = (days: number, method: Method, rating: number | null = null) => ({ ...cup(method, rating), createdAt: new Date(now - days * 86_400_000).toISOString() });
    const list = [on(8, 'milk'), on(3, 'filter'), on(1, 'milk'), on(-1, 'espresso')];
    expect(cupToRate(list, { kind: 'learning', left: 5 }, now)).toBe(list[2]);
    expect(cupToRate([...list, on(20, 'milk', 4), on(21, 'milk', 4)], { kind: 'oneMethod' }, now)).toBe(list[1]);
    expect(cupToRate(list, { kind: 'rateHabit', habit: 'filter' }, now)).toBe(list[1]);
    expect(cupToRate(list, { kind: 'unsure' }, now)).toBeNull();
    expect(cupToRate([list[0]], { kind: 'learning', left: 5 }, now)).toBeNull();
  });

  // Yer: sevilen mekanda hep aynı yöntem içiliyorsa yıldızın sebebi yöntem olmayabilir
  type Where = Pick<CupEntry, 'venueKind' | 'placeName'>;
  const home: Where = { venueKind: 'home', placeName: null };
  const cafe = (placeName: string): Where => ({ venueKind: 'independent', placeName });
  const inPlace = (w: Where, method: Method, rating: number | null, origin: string | null = null) => ({ ...cup(method, rating, [], origin), ...w }) as CupEntry;

  it('yöntem hep tek yerde içildiyse favoriyi yerle birlikte söyler', () => {
    const list = (w: (i: number) => Where) => many(20, (i) => (i % 4 ? inPlace(home, 'milk', 3) : inPlace(w(i), 'filter', 5)));
    expect(computeTaste(list(() => cafe('Petra'))).favorite).toEqual({ kind: 'tied', method: 'filter', habit: 'milk', place: { kind: 'cafe', name: 'Petra' } });
    // Zincirin şubeleri tek yer; hep farklı mekansa "dışarıda"
    expect(computeTaste(list((i) => cafe(i % 8 ? 'Starbucks Moda' : 'Starbucks Kadıköy'))).favorite).toMatchObject({ place: { kind: 'cafe', name: 'Starbucks' } });
    expect(computeTaste(list((i) => cafe(`Mekan ${i}`))).favorite).toMatchObject({ kind: 'tied', place: { kind: 'out' } });
    // Her zamankinde de aynı
    expect(computeTaste(many(20, (i) => (i % 4 ? inPlace(home, 'milk', 5) : inPlace(cafe('Petra'), 'filter', 2)))).favorite).toEqual({ kind: 'tied', method: 'milk', habit: 'milk', place: { kind: 'home' } });
  });

  it('aynı yerde de kıyas varsa yıldızı yere yazar: yöntem farkı yoksa susar, varsa söyler', () => {
    // Petra 5, ev 3; yöntem fark etmiyor ama filtre çoğunlukla Petra'da
    const place = many(40, (i) => inPlace(i % 10 < 8 === (i % 2 === 0) ? cafe('Petra') : home, i % 2 ? 'milk' : 'filter', i % 10 < 8 === (i % 2 === 0) ? 5 : 3));
    expect(computeTaste(place).favorite).toEqual({ kind: 'unsure' });
    const method = many(40, (i) => inPlace(i % 4 < 2 ? cafe('Petra') : home, i % 2 ? 'milk' : 'filter', i % 2 ? 3 : 5));
    expect(computeTaste(method).favorite).toMatchObject({ method: 'filter' });
    expect(computeTaste(method).favorite.kind).not.toBe('tied');
  });

  it('hep aynı yerde içen ve yeri olmayan eski fincanlar aynı sonucu alır', () => {
    const list = many(20, (i) => cup(i % 3 ? 'milk' : 'filter', i % 3 ? 3 : 5));
    const { favorite } = computeTaste(list);
    expect(favorite).toEqual({ kind: 'other', method: 'filter', habit: 'milk' });
    expect(computeTaste(list.map((e) => ({ ...e, ...home })))).toEqual(computeTaste(list));
  });

  it('hep sevilen mekanda içilen çekirdek "sevdiğin çekirdek" sayılmaz', () => {
    const beans = (w: Where) => many(24, (i) => (i % 2 ? inPlace(w, 'filter', 5, 'Kenya') : inPlace(home, 'filter', 3)));
    expect(computeTaste(beans(cafe('Petra'))).origin).toBeNull();
    expect(computeTaste(beans(home)).origin).toEqual({ key: 'Kenya', cups: 12 });
  });

  it('yıldıza cevap, yerle yöntem ayrılamıyorsa yeri de söyler', () => {
    const list = [...many(8, () => inPlace(home, 'milk', 2)), ...many(6, () => inPlace(cafe('Petra'), 'filter', 5))];
    const at = list.findIndex((_, i) => 'method' in computeTaste(list.slice(0, i + 1)).favorite);
    const upto = list.slice(0, at + 1).map((e, i) => (i === at ? { ...e, rating: null } : e));
    expect(tasteReply(upto, upto[at].id, 5, Date.parse(upto[at].createdAt) + 1000)).toEqual({ kind: 'favorite', method: 'filter', place: { kind: 'cafe', name: 'Petra' } });
  });

  // Zevki bilinen sanal kişiler: kurulan "bunu daha çok seviyorsun" cümlelerinin çoğu doğru olmalı
  it('sanal kişilerde kurduğu cümleler en az %85 doğru', () => {
    let seed = 7;
    const u = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const g = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
    let said = 0, right = 0;
    for (let p = 0; p < 1000; p++) {
      const base = 3.7 + 0.4 * g();
      const like = METHODS.map(() => 0.5 * g());
      const noteLike = NOTES.map(() => 0.3 * g());
      const habit = like.map((x) => Math.exp(0.8 * x + g()));
      const total = habit.reduce((a, b) => a + b, 0);
      const t = computeTaste(
        many(20, () => {
          let r = u() * total, m = 0;
          while (m < 4 && (r -= habit[m]) > 0) m++;
          const n = Math.floor(u() * NOTES.length);
          return cup(METHODS[m], Math.max(1, Math.min(5, Math.round(base + like[m] + noteLike[n] + 0.7 * g()))), u() < 0.6 ? [NOTES[n]] : []);
        }),
      );
      if (t.favorite.kind !== 'other') continue;
      said++;
      if (like[METHODS.indexOf(t.favorite.method)] > like[METHODS.indexOf(t.favorite.habit)]) right++;
    }
    expect(said).toBeGreaterThan(80);
    expect(right / said).toBeGreaterThan(0.85);
  });

  it('zevk yeni değişmişse eski favoride ısrar etmez; değişmemişse uzun geçmişte de söyler', () => {
    const old = many(100, (i) => (i % 2 ? cup('milk', 5) : cup('filter', 3)));
    const turned = (n: number) => computeTaste([...old, ...many(n, (i) => (i % 2 ? cup('milk', 3) : cup('filter', 5)))]).favorite;
    expect(turned(0)).toMatchObject({ method: 'milk' });
    expect(turned(48)).toEqual({ kind: 'unsure' });
    expect(turned(110)).toMatchObject({ method: 'filter' });
    expect(computeTaste(many(320, (i) => (i % 2 ? cup('milk', 5) : cup('filter', 3)))).favorite).toMatchObject({ method: 'milk' });
  });

  it('sayılar yalnız son 150 yıldızlı fincandan', () => {
    const t = computeTaste([...many(100, () => cup('filter', 5, ['fruity'])), ...many(150, (i) => (i % 3 ? cup('milk', 3) : cup('filter', 5, ['fruity'])))]);
    expect(t.rated).toBe(250);
    expect(t.favorite).toEqual({ kind: 'other', method: 'filter', habit: 'milk' });
    if (t.note) expect(t.note.cups).toBe(50);
  });

  it('çekirdek de yalnız son 150 yıldızlı fincandan sayılır', () => {
    const old = many(150, (i) => (i % 2 ? cup('milk', 5, [], 'Kenya') : cup('filter', 3)));
    const now = many(150, (i) => (i % 2 ? cup('milk', 5, [], 'Etiyopya') : cup('filter', 3, [], i % 4 ? 'Brezilya' : null)));
    expect(computeTaste([...old, ...many(150, (i) => cup(i % 2 ? 'milk' : 'filter', 3))]).origin).toBeNull(); // artık içilmiyor
    expect(computeTaste([...now, ...now.map((e) => ({ ...e, id: `x${e.id}`, createdAt: new Date(Date.parse(e.createdAt) + 150 * 3_600_000).toISOString() }))]).origin).toEqual({ key: 'Etiyopya', cups: 75 });
  });

  it('5.000 fincanda hızlı', () => {
    const list = many(5000, (i) => inPlace(cafe(`Mekan ${i % 12}`), METHODS[i % 5], 1 + (i % 5), `m${i % 12}`));
    const t0 = performance.now();
    computeTaste(list);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
