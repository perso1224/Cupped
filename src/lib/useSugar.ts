import { useState } from 'react';
import { lastSugar, sugarOf } from './turkish';
import type { CupEntry, Method, Sugar } from './types';

/**
 * Fincan formunda Türk kahvesinin şekeri. Hazır gelen değer her çizimde hesaplanır (düzenleme: fincanın kendisi;
 * "aynısından": o fincan; yeni: son Türk kahvesi); kullanıcı dokunduysa onun seçimi geçerlidir.
 */
export function useSugar(o: { history: CupEntry[]; original: CupEntry | null; againId: string | null; method: Method | null }) {
  /** undefined = dokunulmadı, null = seçimi kaldırdı */
  const [picked, setPicked] = useState<Sugar | null | undefined>(undefined);
  const again = o.againId ? o.history.find((e) => e.id === o.againId) : undefined;
  const base = o.original ? sugarOf(o.original) : again?.method === 'turkish' ? sugarOf(again) : lastSugar(o.history);
  const on = o.method === 'turkish';
  const value = on ? (picked === undefined ? base : picked) : null;
  return {
    value,
    dirty: on && value !== base,
    /** Seçili olana yeniden dokunmak kaldırır. */
    toggle: (s: Sugar) => setPicked(s === value ? null : s),
  };
}
