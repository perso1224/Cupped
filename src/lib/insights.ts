import { CAFFEINE_MG } from '../config/scoring.config';
import { addDays, coffeeTimeOfHours, startOfWeek } from './progress';
import { sortedByDate } from './palate';
import { matchChain, placeKey } from './scoring';
import { tr } from '../i18n/tr';
import type { CupEntry } from './types';
import { LOCALE } from '../i18n/lang';

/** "Öne Çıkanlar" (Apple Sağlık'taki gibi): geçmişten otomatik çıkarılan kısa içgörüler. Saf, testli. */
export type Insight = { id: string; icon: 'trending-up' | 'trending-down' | 'remove' | 'time' | 'location' | 'flash' | 'calendar'; title: string; text: string };

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);


/** Geçen yıl (öncelikli) ya da geçen ay aynı gün içilen fincan; o gün birden fazlaysa en yüksek skorlu. */
export function onThisDay(entries: CupEntry[], now: Date = new Date()): { entry: CupEntry; ago: 'year' | 'month' } | null {
  return onThisDayIn(entries, entries.map((e) => new Date(e.createdAt)), now);
}

/** onThisDay: fincan tarihleri önceden ayrıştırılmış (dates[i] = new Date(entries[i].createdAt)). */
function onThisDayIn(entries: CupEntry[], dates: Date[], now: Date): { entry: CupEntry; ago: 'year' | 'month' } | null {
  const pick = (d: Date) => {
    // Ay kısaysa (ör. 31 Mart → 31 Şubat yok) tarih kayar: o zaman anı yok
    // Aynı gün = aynı yıl/ay/gün (dayKey eşitliğiyle aynı); en yüksek skorlu, eşitse ilk eklenen
    const y = d.getFullYear(), m = d.getMonth(), dd = d.getDate();
    let best: CupEntry | null = null;
    for (let i = 0; i < entries.length; i++) {
      const t = dates[i];
      if (t.getDate() !== dd || t.getMonth() !== m || t.getFullYear() !== y) continue;
      if (best === null || entries[i].score > best.score) best = entries[i];
    }
    return best;
  };
  const y = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  if (y.getDate() === now.getDate()) {
    const e = pick(y);
    if (e) return { entry: e, ago: 'year' };
  }
  const m = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  if (m.getDate() === now.getDate()) {
    const e = pick(m);
    if (e) return { entry: e, ago: 'month' };
  }
  return null;
}

export function insights(entries: CupEntry[], now: Date = new Date()): Insight[] {
  const out: Insight[] = [];
  const ws = startOfWeek(now);
  // Her fincanın tarihi bir kez ayrıştırılır; hafta/saat/gün hesapları bundan beslenir
  const dates = entries.map((e) => new Date(e.createdAt));
  const wsT = ws.getTime();
  const weekEnd = addDays(ws, 7).getTime();
  const prevStart = addDays(ws, -7).getTime();
  const thisWeek: CupEntry[] = [];
  const lastWeek: CupEntry[] = [];
  const hours: number[] = [];
  const byDay: number[][] = Array.from({ length: 7 }, () => []);
  const datesOf = Array.from({ length: 7 }, () => new Set<string>());
  for (let i = 0; i < entries.length; i++) {
    const d = dates[i];
    const t = d.getTime();
    if (t >= wsT && t < weekEnd) thisWeek.push(entries[i]);
    if (t >= prevStart && t < wsT) lastWeek.push(entries[i]);
    hours.push(d.getHours());
    const wd = d.getDay();
    if (wd >= 0 && wd < 7) {
      byDay[wd].push(entries[i].score);
      datesOf[wd].add(d.toDateString());
    }
  }

  // 0) Anı: geçen yıl ya da geçen ay bugün içilen fincan (en üstte; hafızayı tazeleyen küçük bir sürpriz)
  const memory = onThisDayIn(entries, dates, now);
  if (memory) {
    const e = memory.entry;
    const where = e.venueKind === 'home' ? tr.insight.atHome : e.venueKind === 'office' ? tr.insight.atOffice : e.placeName ? (matchChain(e.placeName) ?? e.placeName) : null;
    out.push({
      id: 'memory',
      icon: 'calendar',
      title: memory.ago === 'year' ? tr.insight.memoryYear : tr.insight.memoryMonth,
      text: tr.insight.memoryText(where ? `${where.charAt(0).toLocaleUpperCase(LOCALE)}${where.slice(1)}` : null, tr.methods[e.method], e.score),
    });
  }

  // 1) Bu hafta vs geçen hafta (yarım hafta tek fincanla tam haftayla kıyaslanmasın: en az 3 fincan)
  if (thisWeek.length >= 3 && lastWeek.length >= 2) {
    // İlerleme ekranıyla aynı hesap: yuvarlanmış ortalamaların farkı
    const d = Math.round(avg(thisWeek.map((e) => e.score))) - Math.round(avg(lastWeek.map((e) => e.score)));
    out.push({
      id: 'trend',
      icon: d > 0 ? 'trending-up' : d < 0 ? 'trending-down' : 'remove',
      title: tr.insight.trendTitle,
      text: d > 0 ? tr.insight.trendUp(d) : d < 0 ? tr.insight.trendDown(-d) : tr.insight.trendSame,
    });
  }

  // 2) En sık içilen gün dilimi (en az 4 fincan)
  if (entries.length >= 4) {
    const t = coffeeTimeOfHours(hours); // ana sayfadaki Favoriler kartıyla aynı hesap
    if (t) out.push({ id: 'time', icon: 'time', title: tr.insight.timeTitle, text: tr.insight.time(t.part) });
  }

  // 3) En sadık olunan mekan (en az 2 ziyaret)
  const places = new Map<string, { name: string; n: number }>();
  // Eskiden yeniye: ziyaret sayısı eşitse Favoriler kartıyla aynı (ilk gidilen) mekan seçilsin
  for (const e of sortedByDate(entries)) {
    if (!e.placeName || e.venueKind === 'home' || e.venueKind === 'office') continue;
    // Skor ve Favoriler kartıyla aynı mekan kimliği: zincirin şubeleri tek mekan sayılır
    const k = placeKey(e)!;
    const p = places.get(k);
    if (p) p.n++;
    else places.set(k, { name: matchChain(e.placeName) ?? e.placeName.trim(), n: 1 });
  }
  const top = [...places.values()].sort((a, b) => b.n - a.n)[0];
  if (top && top.n >= 2) {
    out.push({ id: 'place', icon: 'location', title: tr.insight.placeTitle, text: tr.insight.place(top.name, top.n) });
  }

  // 4) Haftalık kafein ortalaması (günlük)
  if (thisWeek.length) {
    // Uygulamayı hafta ortasında kullanmaya başlayan için ilk fincandan önceki günler ortalamayı düşürmesin
    const first = entries.reduce((m, e) => (e.createdAt < m ? e.createdAt : m), entries[0].createdAt);
    const firstDay = new Date(first);
    const from = firstDay > ws ? new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate()) : ws;
    const days = Math.max(1, Math.min(7, Math.floor((now.getTime() - from.getTime()) / 86_400_000) + 1));
    const mg = Math.round(thisWeek.reduce((s, e) => s + CAFFEINE_MG[e.method], 0) / days);
    out.push({ id: 'caffeine', icon: 'flash', title: tr.insight.caffeineTitle, text: tr.insight.caffeine(mg) });
  }

  // 5) En yüksek skorların günü (en az 7 fincan; en az iki ayrı haftadan fincanı olan iki gün kıyaslanabiliyorsa)
  if (entries.length >= 7) {
    const best = byDay.map((xs, i) => (datesOf[i].size >= 2 ? avg(xs) : -1));
    const d = best.indexOf(Math.max(...best));
    if (best[d] > 0 && best.filter((x) => x >= 0).length >= 2) out.push({ id: 'day', icon: 'calendar', title: tr.insight.dayTitle, text: tr.insight.day(d) });
  }

  return out;
}
