/**
 * Anket bitmeden açılan arkadaş bağlantısı (cupped://match?code=…): o sırada uyum ekranı kapalıdır ve kod kayboluyordu.
 * Kod burada bekler; profil oluşunca bir kez uyum ekranı açılır.
 */
let code: string | null = null;
export function rememberMatchLink(path: string): void {
  const m = /match\/?\?(?:.*&)?code=([^&#]+)/i.exec(path);
  if (!m) return;
  try {
    code = decodeURIComponent(m[1]).slice(0, 20);
  } catch {
    code = null; // bozuk bağlantı
  }
}
export function takeMatchCode(): string | null {
  const c = code;
  code = null;
  return c;
}
