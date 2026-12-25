/**
 * Çökme ve hata takibi (Sentry). Bir kullanıcıda uygulama çökerse ya da beklenmeyen bir hata olursa haberimiz olsun.
 * - Kişisel veri gönderilmez (sendDefaultPii kapalı, ekran görüntüsü yok); fincan kayıtları ve fotoğraflar gitmez.
 *   Giden: hata mesajı, hangi ekranda olduğu, cihaz modeli, işletim sistemi ve uygulama sürümü.
 * - DSN boşken hiçbir şey kurulmaz ve hiçbir şey gönderilmez. DSN gizli değildir, kodda durabilir;
 *   anlık güncellemeyle eklenebilir (yerel parça bu derlemeden sonraki derlemelerde var).
 */
import * as Sentry from '@sentry/react-native';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';

/** sentry.io → proje → Settings → Client Keys (DSN). */
const SENTRY_DSN = 'https://e6012c6ea363b1120272b0a3cd8514f7@o4512537141641216.ingest.de.sentry.io/4512537174605904';

const enabled = !!SENTRY_DSN && Platform.OS !== 'web' && !__DEV__;

/**
 * Rapora eklenmeyen izler: ağ istekleri (adreste hesap kimliği) ve dokunmalar
 * (dokunulan düğmenin yazısını taşırlar: mekan adı, fincan notu).
 */
const PRIVATE_TRAILS = ['fetch', 'xhr', 'http', 'touch', 'ui.multiClick'];
export function keepBreadcrumb<T extends { category?: string }>(b: T): T | null {
  return PRIVATE_TRAILS.includes(b.category ?? '') ? null : b;
}

export function initCrashReport() {
  if (!enabled) return;
  try {
    Sentry.init({
      dsn: SENTRY_DSN,
      sendDefaultPii: false,
      attachScreenshot: false,
      // Ağ istekleri rapora eklenmez: adreslerde hesap kimliği geçiyor, raporlar hesaba bağlanmasın
      enableNetworkBreadcrumbs: false,
      beforeBreadcrumb: keepBreadcrumb,
      environment: 'production',
    });
  } catch {
    // Yerel parça yoksa (eski derleme) takip kapalı kalır
  }
}

/** Ekranın hata sınırının yakaladığı hatayı raporlar (sınır yakalayınca Sentry.wrap görmez). */
export function reportError(e: unknown) {
  if (!enabled) return;
  try {
    Sentry.captureException(e);
  } catch {
    // raporlanamazsa önemli değil
  }
}

/** Kök bileşeni sarar (yakalanmayan hatalar raporlanır). Kapalıyken bileşen olduğu gibi döner. */
export function withCrashReport<P extends Record<string, unknown>>(Root: ComponentType<P>): ComponentType<P> {
  return enabled ? Sentry.wrap(Root) : Root;
}
