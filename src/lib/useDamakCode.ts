import { useMemo } from 'react';
import { encodeProfile, tasteProfile } from './match';
import { computePalateTypeId } from './palate';
import { useEntries } from './useEntries';

/** Paylaşım kartlarındaki davet satırı için kendi damak kodun (fincan yoksa null). */
export function useDamakCode(): string | null {
  const entries = useEntries();
  // Tüm geçmişi dolaşır: yalnız fincanlar değişince (paylaşım ekranlarında her çizimde değil)
  return useMemo(() => {
    if (!entries?.length) return null;
    const p = tasteProfile(entries, computePalateTypeId(entries));
    return p ? encodeProfile(p) : null;
  }, [entries]);
}
