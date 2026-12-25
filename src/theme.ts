import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

/** Görünüm tercihi: telefonu izle, hep açık ya da hep koyu. */
export type ThemePref = 'system' | 'light' | 'dark';
const THEME_FILE = 'cupped-theme.txt';
const THEME_WEB_KEY = 'cupped.theme';

/**
 * Tercih, renkler oluşturulmadan ÖNCE (uygulama açılırken) okunmalı; bu yüzden eşzamanlı okunan
 * küçük bir dosyada durur (fincan kayıtlarına ve ayarlara dokunmaz). Okunamazsa "telefonu izle".
 */
function readThemePref(): ThemePref {
  try {
    const v =
      Platform.OS === 'web'
        ? globalThis.localStorage?.getItem(THEME_WEB_KEY)
        : (() => {
            const f = new File(Paths.document, THEME_FILE);
            return f.exists ? f.textSync().trim() : null;
          })();
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export async function saveThemePref(p: ThemePref): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(THEME_WEB_KEY, p);
    return;
  }
  const f = new File(Paths.document, THEME_FILE);
  if (!f.exists) f.create();
  await f.write(p);
}

/** "Tüm verileri sil" için: tercih dosyasını siler (bir sonraki açılışta "telefonu izle"). */
export function clearThemePref() {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.removeItem(THEME_WEB_KEY);
    else {
      const f = new File(Paths.document, THEME_FILE);
      if (f.exists) f.delete();
    }
  } catch {
    // silinemese de veriler silinmiş olur
  }
}

/** Görünüm tercihi (Ayarlar > Görünüm). Değişince renkler yeniden yükleme olmadan, anında değişir. */
export let themePref: ThemePref = readThemePref();
// Sistem bileşenleri (anahtarlar, uyarılar, klavye, cam) da aynı temayı kullansın.
function applyNativeScheme() {
  try {
    Appearance.setColorScheme(themePref === 'system' ? 'unspecified' : themePref);
  } catch {
    // eski sürümlerde sistemde kalır
  }
}
applyNativeScheme();

/**
 * Renkler telefonun görünüm ayarını izler (Açık / Koyu). Tema değişince `colors`, `type`, `tint`, `isDark`
 * yeni değerleri gösterir (ES modül canlı bağı), `themed()` ile kurulan stiller yeniden kurulur ve
 * ekranlar `useThemeKey()` anahtarıyla yeniden çizilir (ThemeScope). Modül düzeyinde renk okuyan
 * her sabit/stil `themed()` içinde olmalı; yoksa eski temada kalır.
 * black/white "mürekkep" çiftidir: koyu temada tersine döner (koyu düğme açık olur, yazısı koyu).
 * onColor ise her temada beyazdır: renkli zemin, fotoğraf ve kamera üstündeki simge/yazı için.
 */
const LIGHT = {
  bg: '#F5EEE3', // sıcak kâğıt
  card: '#FFFDF9',
  edge: '#E6DBCA', // kart ve kutu kenarı
  surface: '#EDE4D6', // klavye çubuğu gibi ikincil yüzey
  text: '#1F1410', // tek mürekkep: espresso
  muted: '#6B645B', // zemin üstünde ≥4.5:1 kontrast
  tertiary: '#8F8578', // ok (chevron), boş simgeler; zeminde ~3:1
  mutedOnDark: '#CFC8BE', // "black" kart üstünde ikincil metin
  accentText: '#8A5212', // turuncu METİN (bağlantı, geri) — accent dolgu/simge içindir. Krem zeminde de ≥4.5:1
  line: '#DDD0BE',
  accent: '#D98B2B',
  accentSoft: '#F5E1C4',
  black: '#2B1A12',
  white: '#FFFFFF',
  onColor: '#FFFFFF',
  onAccent: '#15110E', // kehribar (accent) zemin üstündeki yazı/simge: beyaz orada okunmuyor (2.7:1)
  onEspresso: '#FFFFFF', // tint.espresso zemin üstü (açık temada koyu kavrum)
  danger: '#B53426',
  success: '#4A6A46', // yeşil metin açık yeşil zeminde ≥4.5:1
  successSoft: '#E3EBDC',
};

const DARK: typeof LIGHT = {
  bg: '#0F0B09',
  card: '#241B15',
  edge: '#35291F',
  surface: '#33271E',
  text: '#F4E9DA',
  muted: '#B8A998',
  tertiary: '#8A7869',
  mutedOnDark: '#5E4E40',
  accentText: '#EBAE66',
  line: '#4A3B30',
  accent: '#D98B2B',
  accentSoft: '#46331F',
  black: '#EAD9C2',
  white: '#1A110C',
  onColor: '#FFFFFF',
  onAccent: '#15110E',
  onEspresso: '#15110E', // koyu temada tint.espresso kehribardır
  danger: '#E9725F',
  success: '#9CC096',
  successSoft: '#22301F',
};

function wantsDark() {
  return themePref === 'system' ? Appearance.getColorScheme() === 'dark' : themePref === 'dark';
}
export let isDark = wantsDark();
export let colors = isDark ? DARK : LIGHT;

export const radius = {
  card: 20,
  inner: 12, // kart içi öğe, liste, giriş alanı
  page: 8, // pasaport sayfası
  pill: 999,
};

/** Ekran kenar ve üst boşlukları (tüm ekranlarda aynı). */
export const layout = { screenPad: 20, topPad: 8 };

export const space = (n: number) => n * 4;

/**
 * Kahve kimliği: büyük başlık ve rakamlarda sıcak, tırnaklı Fraunces yazı tipi (kökteki _layout yükler).
 * Özel yazı tipinde fontWeight verilmez; kalınlık dosyanın kendisinden gelir.
 */
/** Not: Fraunces'te harf aralığı (letterSpacing) daraltılmaz; iPhone son harfi kesebiliyor ("Cupped"ın d'si). */
export const fonts = {
  display: 'Fraunces_700Bold',
  heavy: 'Fraunces_800ExtraBold',
  semibold: 'Fraunces_600SemiBold',
};

/** Yazı ölçeği (Apple'ın Dynamic Type sıralamasına benzer). */
function makeType(colors: typeof LIGHT) {
  return {
    largeTitle: { fontSize: 34, fontFamily: fonts.display, color: colors.text },
    title2: { fontSize: 22, fontFamily: fonts.display, color: colors.text },
    title3: { fontSize: 20, fontWeight: '700' as const, color: colors.text },
    headline: { fontSize: 17, fontWeight: '600' as const, color: colors.text },
    body: { fontSize: 17, fontWeight: '400' as const, color: colors.text },
    subhead: { fontSize: 15, fontWeight: '400' as const, color: colors.muted },
    footnote: { fontSize: 13, fontWeight: '400' as const, color: colors.muted },
    caption: { fontSize: 13, fontWeight: '500' as const, color: colors.muted },
    sectionHeader: { fontSize: 13, fontWeight: '600' as const, color: colors.muted, letterSpacing: 0.4 },
    display: { fontSize: 48, fontFamily: fonts.heavy, color: colors.text },
    // Öne çıkan değerlerin tek yazısı (Fraunces); yalnızca boyu değişir. Takvim ve grafik eksenleri sistem yazısında kalır.
    number: { fontSize: 34, fontFamily: fonts.heavy, color: colors.text },
    stat: { fontSize: 28, fontFamily: fonts.heavy, color: colors.text },
  };
}
export let type = makeType(colors);

/** iOS Ayarlar tarzı simge kutusu renkleri (marka paletinden). */
function makeTint(isDark: boolean) {
  return {
    amber: '#D98B2B',
    // Koyu temada dolu yüzeyler (artı düğmesi, seri, dolu günler) çamurlu kahverengi değil, kehribar olur
    espresso: isDark ? '#D98B2B' : '#2B1A12',
    cherry: '#B5402F',
    sage: '#5E7D5A',
    // Marka dışı mavi/gri yerine sıcak tonlar (eski adlar korunuyor)
    slate: '#8A7868', // sıcak taş
    sky: '#A0673A', // karamel
  };
}
export let tint = makeTint(isDark);

// ---- Canlı tema değişimi ----
const rebuilders: (() => void)[] = [];
const listeners = new Set<() => void>();
let version = 0;

/**
 * Modül düzeyinde renk kullanan stil ve sabitler için: nesne şimdi kurulur, tema değişince aynı nesnenin
 * içi yeni renklerle yeniden doldurulur (kullanan kod aynı nesneyi okumaya devam eder).
 * Örnek: `const styles = themed(() => StyleSheet.create({ ... colors.text ... }))`
 */
export function themed<T extends object>(build: () => T): T {
  const obj = build();
  rebuilders.push(() => {
    const next = build() as Record<string, unknown>;
    const target = obj as Record<string, unknown>;
    for (const k of Object.keys(target)) delete target[k];
    Object.assign(target, next);
  });
  return obj;
}

/**
 * Kâğıt düzeni: ekranda TEK kabarık kart (`raised`) olur. Öbür bölümler kâğıdın üstünde durur ve üstlerindeki ince
 * çizgiyle (`rule`) ayrılır. Kutusuz anlaşılmayan yerler (soru kartları, ayar grupları) gölgesiz kutu (`box`) kullanır.
 */
export const paper = themed(() => ({
  raised: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.edge,
    shadowColor: '#2B1A12',
    shadowOpacity: isDark ? 0 : 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: isDark ? 0 : 3, // Android gölgesi (iOS yok sayar)
  },
  box: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.edge },
  rule: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 28, paddingTop: 20 },
  /** Satırların iç boşluğu (14) dışarı taşar: yazılar kâğıdın kenarıyla hizalı kalır, dokunma alanı geniş olur. */
  rows: { marginHorizontal: -14, borderRadius: radius.inner, overflow: 'hidden' as const },
  rowLine: { height: 1, backgroundColor: colors.line, marginRight: 14 },
}));

function applyScheme() {
  const dark = wantsDark();
  if (dark === isDark) return;
  isDark = dark;
  colors = dark ? DARK : LIGHT;
  type = makeType(colors);
  tint = makeTint(dark);
  for (const r of rebuilders) r();
  version++;
}

function notify() {
  for (const l of listeners) l();
}

/** Telefonun görünümü değişince (kökteki _layout çağırır). */
export function syncSystemScheme() {
  if (themePref !== 'system') return;
  applyScheme();
  notify();
}

/** Telefonun görünüm bildirimi gelince (ya da değişiklik yoksa kısa süre sonra) biter. */
function schemeSettled(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(t);
      sub.remove();
      resolve();
    };
    const sub = Appearance.addChangeListener(done);
    const t = setTimeout(done, 600);
  });
}

/** Ayarlar > Görünüm: kaydeder ve renkleri hemen değiştirir. */
export async function setThemePref(p: ThemePref): Promise<void> {
  themePref = p;
  // "Telefona uy": React Native telefonun gerçek görünümünü biraz sonra bildirir; hemen okunursa eski renk kalıyordu
  const settled = p === 'system' ? schemeSettled() : null;
  applyNativeScheme();
  applyScheme();
  notify();
  await saveThemePref(p);
  if (settled) {
    await settled;
    syncSystemScheme();
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Tema değişince artan sayı: ekranlar bunu `key` yapıp yeni renklerle yeniden çizilir. */
export function useThemeKey(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/** Tercih değişimini izler (Ayarlar ekranındaki metin için). */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, () => themePref);
}
