import { isDraftOpen } from '../lib/draftOpen';
import { cachedProfile } from '../lib/store/profile';
import { rememberMatchLink } from '../lib/pendingLink';

/**
 * Uygulama açıkken gelen bağlantılar (widget, QR). Fincan formu doluyken widget'a dokunmak formu sormadan kapatıyordu:
 * form açıkken bağlantı yok sayılır, uygulama yalnızca öne gelir.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (!initial && isDraftOpen()) return null;
  if (!cachedProfile()) rememberMatchLink(path);
  return path;
}
