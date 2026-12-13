// Yalnızca kullanılan 3 ağırlık pakete girsin (ana giriş 18 dosyanın hepsini ekliyor)
import { LANG } from '../i18n/lang';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { Fraunces_800ExtraBold } from '@expo-google-fonts/fraunces/800ExtraBold';
import { useFonts } from '@expo-google-fonts/fraunces/useFonts';
import { usePathname, type ErrorBoundaryProps } from 'expo-router';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Appearance, AppState, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { sidePad } from '../lib/contentWidth';
import { refreshSubscription } from '../lib/purchases';
import { loadTrialGuard } from '../lib/trialGuard';
import { initCrashReport, reportError, withCrashReport } from '../lib/crashReport';
import { unlockTabletOrientation } from '../lib/tabletOrientation';
import { syncNavigationBar } from '../lib/systemBars';
import { BrandIntro } from '../components/BrandIntro';
import { setIntroPlaying, useReducedMotion } from '../components/motion';
import { refreshReminder, useNotificationNavigation } from '../lib/reminders';
import { clearExportFiles, consumeRecoveryNotice, migratePalateTypes, recordActiveDay, saveProfile } from '../lib/storage';
import { tr } from '../i18n/tr';
import { useProfile } from '../lib/useProfile';
import { leaveBeforeRestore, useSession } from '../lib/auth';
import { startAutoSync, syncNow } from '../lib/sync';
import { RestoreScreen } from '../components/RestoreScreen';
import { setSurvey, setTourPending, useSurvey } from '../lib/survey';
import { ThemeScope } from '../components/ThemeScope';
import { colors, isDark, syncSystemScheme, useThemeKey } from '../theme';

// Android tablette yatay ekran açık (telefonlar dikey kalır)
unlockTabletOrientation();
// Android alt çubuğu uygulamanın temasına uysun
syncNavigationBar();

/** Doğrudan bağlantıyla açılan ekranların altında her zaman sekmeler olsun (geri tuşu çıkmaza girmesin). */
export const unstable_settings = { anchor: '(tabs)' };

/** Açılış animasyonu bu oturumda gösterildi mi (modül düzeyi: ekranlar arası gezinmede tekrar çıkmasın). */
let introShown = false;
// Logo oynarken ana sayfa giriş animasyonlarını bekletsin
setIntroPlaying(true);
// Telefonun açılış ekranı (yalnızca zemin rengi) uygulama hazır olana kadar kalsın; hazır olduğu an kalkar ve
// aynı karede giriş animasyonu başlar. Böylece arada boş ekran ya da ikinci bir logo görünmez.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 150 });

/** Tema değişince yeniden yüklemenin güvenli olduğu ekranlar (yarım kalan giriş yok): ana sekmeler. */

/** Aynı ekranın hızlı çift dokunuşla iki kez açılmasını engeller. */
/** Yazı girilen ekranlar: telefonun teması bunlar açıkken değil, kapanınca değişir. */
const FORM_ROUTES = new Set(['/new', '/onboarding', '/login', '/match', '/settings', '/account', '/paywall']);
/** Hesaptan geri yükleme en fazla bu kadar beklenir; sonra "başarısız" ekranı (yeniden dene / çık). */
const RESTORE_TIMEOUT_MS = 30_000;

const single = { dangerouslySingular: true } as const;

initCrashReport();

function RootLayout() {
  'use no memo'; // renkler tema değişince yeniden okunsun
  const profile = useProfile();
  const reduceMotion = useReducedMotion();
  // Başlık yazı tipi. Yüklenemezse (hata) sistem yazı tipiyle devam edilir; uygulama beklemede kalmaz.
  const [fontsLoaded, fontError] = useFonts({ Fraunces_600SemiBold, Fraunces_700Bold, Fraunces_800ExtraBold });

  // Web (yalnızca test): sayfa dili Türkçe olsun (ekran okuyucu doğru sesle okusun)
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = LANG;
  }, []);

  // Abonelik durumunu oku (RevenueCat; satın alma olmayan derlemelerde hiçbir şey yapmaz)
  useEffect(() => {
    void refreshSubscription();
  }, []);

  // Hesap isteğe bağlı. Girişten sonra telefonda profil yoksa (yeniden kurulum, yeni cihaz) önce hesaptaki
  // veriler beklenir; hesapta da yoksa anket cevaplarıyla başlanır. Sonra değişiklikler kendiliğinden eşitlenir.
  const session = useSession();
  const uid = session?.user.id ?? null;
  const [restore, setRestore] = useState<{ uid: string; state: 'failed' | 'done' } | null>(null);
  const restoringUid = useRef<string | null>(null);
  const runRestore = useCallback((id: string) => {
    if (restoringUid.current === id) return;
    restoringUid.current = id;
    // Bağlantı takılırsa (istek hiç dönmezse) geri yükleme ekranı sonsuza dek dönmesin: süre dolunca "başarısız"
    // ekranı (yeniden dene / çık) gösterilir. Eşitleme arkada sürerse ve profil gelirse ekran kendiliğinden geçer.
    const timeout = new Promise<'error'>((res) => setTimeout(() => res('error'), RESTORE_TIMEOUT_MS));
    void Promise.race([syncNow(), timeout]).then((r) => {
      restoringUid.current = null;
      setRestore({ uid: id, state: r === 'error' ? 'failed' : 'done' });
    });
  }, []);
  // Çıkış / veri silme: önceki sonuç unutulur (aynı hesapla yeniden girişte hesaptaki veriler yine beklenir).
  // Çizim sırasında ayarlanır (React'in önerdiği "önceki değere göre durum" kalıbı; efektte setState yok).
  const [prevUid, setPrevUid] = useState(uid);
  if (uid !== prevUid) {
    setPrevUid(uid);
    if (!uid) setRestore(null);
  }
  useEffect(() => {
    if (uid && profile === null && restore?.uid !== uid) runRestore(uid);
  }, [uid, profile, restore, runRestore]);
  useEffect(() => {
    startAutoSync();
    clearExportFiles(); // yalnız açılışta: önceki oturumda paylaşım sırasında kapatıldıysa yedek dosyası kalmasın
  }, []);
  const restored = !!uid && restore?.uid === uid && restore.state === 'done';
  // İlk açılış: anket → giriş → (hesaptan geri yükleme) → ipuçları. Anket cevapları girişe kadar bekler.
  const survey = useSurvey();
  const pendingProfile = survey && 'profile' in survey ? survey.profile : null;
  useEffect(() => {
    if (!restored) return;
    if (profile) {
      // Hesapta profil vardı (yeniden kurulum / yeni cihaz): anket cevapları gerekmez
      if (survey) void setSurvey(null);
      return;
    }
    if (pendingProfile) {
      void (async () => {
        try {
          await setTourPending(true);
          await saveProfile(pendingProfile);
          await setSurvey(null);
        } catch {
          // Telefon hafızası hatası: dönen ekranda kalınmasın, "başarısız" ekranından yeniden denenir
          if (uid) setRestore({ uid, state: 'failed' });
        }
      })();
    }
  }, [restored, profile, survey, pendingProfile, uid]);
  const restoring = !!uid && profile === null && !(restored && !pendingProfile);

  // H4: uygulamanın açıldığı günleri kaydet; hatırlatmayı güncel tut.
  useEffect(() => {
    const onActive = () => {
      void loadTrialGuard();
      void refreshSubscription(); // yenileme/iptal uygulama arkadayken olduysa
      recordActiveDay().catch(() => {});
      refreshReminder();
    };
    onActive();
    // Bir kerelik: eski fincanların damak tipi yeni kararlı hesaba geçer
    migratePalateTypes().catch(() => {});
    // Kayıtlar okunamayacak kadar bozulduysa (çok nadir) kullanıcıya bir kez söyle
    consumeRecoveryNotice().then((v) => v && Alert.alert(tr.recovered.title, tr.recovered.body));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && onActive());
    return () => sub.remove();
  }, []);

  // Karanlık mod: telefonun görünümü değişince renkler anında değişir (ekranlar ThemeScope ile yeniden çizilir).
  // Yalnızca öndeyken: iOS arka plana geçerken iki temada ekran görüntüsü alır ve görünümü kısa süre değiştirir.
  // Yazı girilen ekranlarda (fincan formu, tanıtım, giriş, arkadaş kodu, takma ad) yeniden çizim yazılanları silerdi: değişim ekran
  // kapanınca uygulanır.
  useThemeKey(); // kök de (arka plan, başlık seçenekleri) yeni renkleri okusun
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const checkRef = useRef<() => void>(() => {});
  useEffect(() => {
    pathRef.current = pathname;
    checkRef.current(); // form ekranından çıkıldıysa bekleyen tema değişikliğini şimdi uygula
  }, [pathname]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (AppState.currentState !== 'active' || FORM_ROUTES.has(pathRef.current)) return;
        syncSystemScheme();
        syncNavigationBar();
      }, 400);
    };
    checkRef.current = check;
    const a = Appearance.addChangeListener(check);
    const b = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearTimeout(timer);
      a.remove();
      b.remove();
    };
  }, []);

  // Açılış animasyonu: yalnızca uygulama açılışında bir kez (yeniden yüklemede yine gösterilir)
  const [showIntro, setShowIntro] = useState(!introShown);
  const endIntro = useCallback(() => {
    introShown = true;
    setShowIntro(false);
    setIntroPlaying(false);
  }, []);

  const ready = profile !== undefined && session !== undefined && survey !== undefined && (fontsLoaded || !!fontError);
  // Bildirime dokununca ilgili ekran (açılış ve profil hazır olunca)
  useNotificationNavigation(ready && !!profile);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  const intro = showIntro ? <BrandIntro ready={ready} onDone={endIntro} /> : null;
  const pad = sidePad(useWindowDimensions().width);

  if (!ready)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {intro}
      </View>
    );

  return (
    <>
      {/* Uygulamanın temasını izler (telefonunkini değil): form ekranında tema değişimi ertelenirken simgeler zeminle uyumlu kalsın */}
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* "Hareketi azalt" açıksa (telefon ya da uygulama ayarı) ekran geçişleri kayma yerine solma */}
      {/* iPad: sayfalar kaydırma alanında kendi yan boşluğunu verir (usePagePad); görsel ekranlar (kart, duvar, özet) aşağıda ortalanır */}
      <Stack
        // Tema değişince her ekranın içi yeni renklerle yeniden çizilir; sekmeler kendi ekranlarını sarar (konum korunur)
        screenLayout={({ route, children }) => (route.name === '(tabs)' ? children : <ThemeScope>{children}</ThemeScope>)}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, ...(reduceMotion ? { animation: 'fade' as const } : {}) }}>
        {/* Profil varsa uygulama, yoksa tanıtım. Profil silinince/oluşunca yığın temizce değişir. */}
        <Stack.Protected guard={!!profile}>
          <Stack.Screen name="(tabs)" />
          {/* Yığın ekranları: sağdan kayar, Geri ile döner */}
          <Stack.Screen name="cup/[id]" dangerouslySingular={(_, params) => String((params as { id?: string })?.id ?? '')} />
          <Stack.Screen name="history" {...single} />
          <Stack.Screen name="collection/badges" {...single} />
          <Stack.Screen name="collection/places" {...single} />
          <Stack.Screen name="collection/methods" {...single} />
          <Stack.Screen name="settings" {...single} />
          <Stack.Screen name="account" {...single} options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
          <Stack.Screen name="privacy" {...single} />
          <Stack.Screen name="paywall" {...single} options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
          <Stack.Screen name="stats" {...single} />
          <Stack.Screen name="match" {...single} />
          {/* Modallar (fincan sonucu iPad'de zaten dar bir sayfa olarak açılır: yan boşluk yok) */}
          <Stack.Screen name="new" {...single} options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: colors.bg } }} />
          <Stack.Screen name="result/[id]" {...single} options={{ presentation: 'modal', sheetGrabberVisible: true, contentStyle: { backgroundColor: colors.bg } }} />
          <Stack.Screen name="card" {...single} options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: colors.bg, paddingHorizontal: pad } }} />
          <Stack.Screen name="wall" {...single} options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: colors.bg, paddingHorizontal: pad } }} />
          <Stack.Screen name="evolution" {...single} options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: colors.bg, paddingHorizontal: pad } }} />
          <Stack.Screen
            name="wrapped"
            {...single}
            options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#000', paddingHorizontal: pad } }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!profile && ((!uid && survey === null) || (!!uid && restored && !pendingProfile))}>
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false, animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={(!uid && !profile && !!survey) || restoring}>
          <Stack.Screen name="login" options={{ gestureEnabled: false, animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
      {restoring ? (
        <View style={StyleSheet.absoluteFill}>
          <ThemeScope>
          <RestoreScreen failed={restore?.uid === uid && restore.state === 'failed'} onRetry={() => {
            setRestore(null);
            if (uid) runRestore(uid);
          }} onLeave={() => void leaveBeforeRestore()} />
          </ThemeScope>
        </View>
      ) : null}
      {/* Açılış animasyonu en üstte, uygulamanın üzerinden kaybolur */}
      {intro}
    </>
  );
}

export default withCrashReport(RootLayout);

/**
 * Bir ekran çizilirken hata olursa Expo Router'ın varsayılan (İngilizce, temasız) ekranı yerine bu gösterilir.
 * Bilerek sade: tema/yazı tipi yüklenemediyse de çizilebilsin.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: colors.bg }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={2} style={{ fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
        {tr.settings.crashTitle}
      </Text>
      <Text maxFontSizeMultiplier={2} style={{ marginTop: 10, fontSize: 16, color: colors.muted, textAlign: 'center' }}>
        {tr.settings.crashBody}
      </Text>
      <Pressable
        onPress={() => void retry()}
        accessibilityRole="button"
        style={{ marginTop: 24, minHeight: 48, paddingHorizontal: 28, justifyContent: 'center', borderRadius: 24, backgroundColor: colors.text }}
      >
        <Text maxFontSizeMultiplier={2} style={{ fontSize: 16, fontWeight: '700', color: colors.bg }}>
          {tr.settings.crashRetry}
        </Text>
      </Pressable>
    </View>
  );
}
