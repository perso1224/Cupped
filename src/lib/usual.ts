import { cupDate } from './cupDay';
import type { Where } from './cupSave';
import { DAY_PARTS, dayKey } from './progress';
import { placeKey } from './scoring';
import type { CupEntry, Method } from './types';

/**
 * "Her zamanki mi?": bu saatte hangi yöntem + mekan içiliyor? Saf hesap, telefonda, testli.
 * Her geçmiş fincan kendi grubuna (yöntem + mekan) bir oy verir; oy, ne kadar yeni, ne kadar yakın saatte ve aynı tür
 * günde (hafta içi / sonu) içildiyse o kadar ağırdır. Sayılar usual.replay.test.ts'teki SANAL içicilerde ayarlandı.
 */
export const USUAL_RULES = {
  /** Oy bu kadar günde yarıya iner: tatil ya da yeni iş birkaç haftada eski alışkanlığın yerini alsın */
  halfLifeDays: 10,
  /** Saat farkının standart sapması: 1 saat sapan fincan hâlâ "aynı kahve", 4 saat sonraki değil */
  hourSd: 1.5,
  /** Hafta içi fincanın hafta sonu tahminindeki ağırlığı (ve tersi). 0 değil: her gün aynısını içende iki düzen yok */
  otherDayType: 0.1,
  /** Bundan eski fincan hesaba girmez (oyu zaten binde birkaç) */
  maxAgeDays: 90,
  /** Az fincanda alışkanlık denmez */
  minCups: 8,
  /** Önerilen gruptan en az bu kadar fincan */
  minGroup: 3,
  /** Bu saate yakın toplam oy: gece 3'te açana uzak saatlerin kırıntısından öneri çıkmasın */
  minWeight: 1,
  /** Form: oyların yarıdan fazlası tek gruptaysa hazır seçilir (yanlışsa zaten tek dokunuşla değişir) */
  formShare: 0.55,
  /** Ana sayfadaki satır daha emin olmalı: dokununca doğrudan kaydeder, sık yanılırsa göz ardı edilir */
  rowShare: 0.75,
  /** Az önce fincan eklendiyse (saat) yenisi önerilmez: ikinci dokunuş aynı kahveyi iki kez yazmasın */
  quietHours: 1,
  /** Aynı kahve bu kadar saat içinde içildiyse yeniden sorulmaz (saat 08:30'daki kahve 11:30'da "her zamanki mi?" olmasın) */
  repeatHours: 5,
};
export type UsualRules = typeof USUAL_RULES;

export type UsualGroup = { key: string; method: Method; where: Where; cups: number; weight: number; share: number };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function groupOf(e: CupEntry): { key: string; where: Where } | null {
  if (e.venueKind === 'home' || e.venueKind === 'office') return { key: `${e.method}|${e.venueKind}`, where: { kind: e.venueKind } };
  const place = placeKey(e);
  return place && e.placeName ? { key: `${e.method}|place:${place}`, where: { kind: 'place', name: e.placeName } } : null;
}

const hourOf = (d: Date) => d.getHours() + d.getMinutes() / 60;
const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;
const partOf = (d: Date) => DAY_PARTS.find((p) => d.getHours() >= p.from && d.getHours() < p.to)?.key;

/** Bu ana göre gruplar, en ağır önce. Zincirin şubeleri tek mekandır; adı en son yazılan hali. */
export function rankUsual(entries: readonly CupEntry[], now: Date, r: UsualRules = USUAL_RULES): UsualGroup[] {
  const groups = new Map<string, UsualGroup & { last: string }>();
  let total = 0;
  for (const e of entries) {
    const age = (now.getTime() - Date.parse(e.createdAt)) / DAY;
    if (!(age >= 0 && age <= r.maxAgeDays)) continue;
    const g = groupOf(e);
    if (!g) continue;
    const at = cupDate(e); // içildiği yerin saati: seyahatteki sabah kahvesi de sabah sayılır
    const apart = Math.abs(hourOf(at) - hourOf(now));
    const gap = Math.min(apart, 24 - apart); // 23:30 ile 00:30 bir saat aralı
    const w = 0.5 ** (age / r.halfLifeDays) * Math.exp(-(gap * gap) / (2 * r.hourSd * r.hourSd)) * (isWeekend(at) === isWeekend(now) ? 1 : r.otherDayType);
    total += w;
    const cur = groups.get(g.key);
    if (!cur) groups.set(g.key, { ...g, method: e.method, cups: 1, weight: w, share: 0, last: e.createdAt });
    else {
      cur.cups++;
      cur.weight += w;
      if (e.createdAt > cur.last) {
        cur.last = e.createdAt;
        cur.where = g.where;
      }
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.weight - a.weight || (a.last < b.last ? 1 : -1))
    .map(({ last: _last, ...g }) => ({ ...g, share: total > 0 ? g.weight / total : 0 }));
}

/** Tek grup açıkça öndeyse o; değilse null (tahmin yerine susulur). */
export function clearUsual(entries: readonly CupEntry[], now: Date, minShare: number, r: UsualRules = USUAL_RULES): UsualGroup | null {
  if (entries.length < r.minCups) return null;
  const top = rankUsual(entries, now, r)[0];
  return top && top.cups >= r.minGroup && top.weight >= r.minWeight && top.share >= minShare ? top : null;
}

/** Ana sayfadaki satır: açık bir alışkanlık var, günün bu bölümünde henüz eklenmedi ve az önce başka fincan yazılmadı. */
export function usualNow(entries: readonly CupEntry[], now: Date, r: UsualRules = USUAL_RULES): UsualGroup | null {
  const today = dayKey(now);
  const part = partOf(now);
  const top = clearUsual(entries, now, r.rowShare, r);
  if (!top) return null;
  for (const e of entries) {
    // Eksi olabilir: ekranın "şimdi"si az önceki fincandan eski kalmış ya da telefonun saati geri alınmış
    const since = now.getTime() - Date.parse(e.createdAt);
    if (since < r.quietHours * HOUR) return null;
    const at = cupDate(e);
    if (since >= r.repeatHours * HOUR && !(dayKey(at) === today && partOf(at) === part)) continue;
    if (groupOf(e)?.key === top.key) return null;
  }
  return top;
}
