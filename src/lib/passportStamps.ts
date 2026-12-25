// Pasaportta hangi damga yeni: yalnız son bakıştan sonra kazanılan damga basar, eskiler yerinde durur.

/**
 * seen null: pasaport bu sürümle ilk kez açılıyor. İlk fincanında ise damgası basar;
 * geçmişi olan kullanıcıda hepsi eski sayılır (bütün sayfa birden zıplamasın).
 */
export function newStamps(earned: string[], seen: string[] | null, cups: number): string[] {
  if (!seen) return cups <= 1 ? earned : [];
  return earned.filter((k) => !seen.includes(k));
}

export const sameStamps = (a: string[], b: string[] | null) => !!b && a.length === b.length && a.every((k) => b.includes(k));
