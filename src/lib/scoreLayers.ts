import { SCORING } from '../config/scoring.config';
import type { ScoreParts } from './types';

export type LayerKey = 'base' | 'effort' | 'discovery' | 'depth' | 'selectivity' | 'cap' | 'old';
export type ScoreRow = { key: LayerKey; value: number };
/** Bardakta bir katman: from–to, 0–100 ölçeğinde. */
export type ScoreLayer = { key: LayerKey; from: number; to: number };

/**
 * Kayıtlı puanın dökümü. Sayılar kayıttan olduğu gibi gelir, yeniden hesaplanmaz.
 * - rows: aşağıdan yukarı; değerlerinin toplamı HER ZAMAN kayıtlı puana eşittir.
 *   Parçalar tutmuyorsa fark ayrı satırdır: 'cap' (0–100 sınırında kesildi) ya da 'old' (eski hesap).
 * - layers: bardaktaki dolgu; tam olarak kayıtlı puanda biter. Eksi parça en üstten eksilir (lost: silinen aralık).
 * - rows boşsa bu fincanda döküm kayıtlı değildir (çok eski ya da eksik kayıt): tek katman, toplam puan.
 */
export function scoreLayers(score: number, parts: ScoreParts): { rows: ScoreRow[]; layers: ScoreLayer[]; lost: { from: number; to: number } | null } {
  const top = Math.max(SCORING.min, Math.min(SCORING.max, score));
  const main: ScoreRow[] = (['base', 'effort', 'discovery', 'depth'] as const).map((key) => ({ key, value: parts[key] }));
  if (main.every((r) => r.value === 0) && !parts.selectivity) {
    return { rows: [], layers: top > 0 ? [{ key: 'old', from: 0, to: top }] : [], lost: null };
  }
  const rows = parts.selectivity ? [...main, { key: 'selectivity' as const, value: parts.selectivity }] : main;
  const sum = rows.reduce((s, r) => s + r.value, 0);
  if (sum !== score) {
    const capped = (sum > SCORING.max && score === SCORING.max) || (sum < SCORING.min && score === SCORING.min);
    rows.push({ key: capped ? 'cap' : 'old', value: score - sum });
  }
  const layers: ScoreLayer[] = [];
  let y = 0;
  for (const r of rows) {
    if (r.value <= 0) continue;
    const to = Math.min(top, y + r.value);
    if (to > y) layers.push({ key: r.key, from: y, to });
    y += r.value;
    if (y >= top) {
      // Kalan artılar yalnızca eksilen payı gösterir
      y = rows.reduce((s, x) => s + Math.max(0, x.value), 0);
      break;
    }
  }
  const full = Math.min(SCORING.max, y);
  return { rows, layers, lost: full > top ? { from: top, to: full } : null };
}
