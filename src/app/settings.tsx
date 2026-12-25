import Constants from 'expo-constants';
import { usePagePad } from '../lib/contentWidth';
import { BackSpacer, FloatingBack } from '../components/NavButtons';
import { File } from 'expo-file-system';
import { router, useFocusEffect } from 'expo-router';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChoice } from '../components/ChoiceSheet';
import { Bean } from '../components/coffee';
import { BackupRow } from '../components/BackupRow';
import { ListRow, ListSection } from '../components/List';
import { PAYWALL_PREVIEW, type Access } from '../lib/access';
import { accessPreview, setAccessPreview, useAccess } from '../lib/useAccess';
import { tr } from '../i18n/tr';
import { BRAND } from '../config/brand';
import { IS_STORE_BUILD } from '../lib/build';
import { safely } from '../lib/safe';
import { clipChars, type PalateGoal } from '../lib/onboarding';
import { cancelReminders, ensureNotificationPermission, notificationPermission, refreshReminder, setReminderEnabled } from '../lib/reminders';
import { CAFFEINE_REFS, REMINDER_TIMES, timeLabel, type Settings } from '../lib/settings';
import { shareFile, sharePhotosToKeep } from '../lib/share';
import { phoneOnlyPhotos } from '../lib/sync';
import { deleteAccount, deleteAllDataEverywhere, forceSignOut, signOut, useSession } from '../lib/auth';
import { cachedProfile, deleteExportFile, exportAllData, importBackup, saveProfile, updateMetrics, updateSettings } from '../lib/storage';
import { useMetrics } from '../lib/useMetrics';
import { useProfile } from '../lib/useProfile';
import { useSettings } from '../lib/useSettings';
import { syncNavigationBar } from '../lib/systemBars';
import { colors, setThemePref, tint, type, layout, themed, useThemePref } from '../theme';
import { HOUR, LANG, LOCALE } from '../i18n/lang';

const GOALS: PalateGoal[] = ['explore', 'brew', 'taste', 'log'];

// Çıkış / silme işlemleri sürerken (Face ID, fotoğraf silme, sunucu) ikinci bir silme ya da çıkış başlamasın
let destructiveBusy = false;
type ConfirmMore = { cancel?: string; extra?: { text: string; onPress: () => Promise<void> } };
function confirm(title: string, body: string, ok: string, onOk: () => void | Promise<void>, more: ConfirmMore = {}) {
  // Pencere her zaman açılır (iç içe "yine de çık" onayı dıştaki işlem bitmeden açılır); kilit onaya basınca
  const run = async (work: () => void | Promise<void>) => {
    if (destructiveBusy) return;
    destructiveBusy = true;
    try {
      await work();
    } finally {
      destructiveBusy = false;
    }
  };
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n${body}`)) void run(onOk);
    return;
  }
  const { extra } = more;
  Alert.alert(title, body, [
    // Android'de sıra: soldaki ek seçenek, vazgeç, onay (en çok 3 düğme)
    ...(extra ? [{ text: extra.text, onPress: () => void run(extra.onPress) }] : []),
    { text: more.cancel ?? tr.settings.cancel, style: 'cancel' },
    { text: ok, style: 'destructive', onPress: () => void run(onOk) },
  ]);
}

/** Gizli deneme bölümü bu açılışta açıldı mı (ekrandan çıkıp girince kapanmasın). */
let betaUnlocked = false;

/** E-posta ile geri bildirim; altına sürüm ve cihaz bilgisi eklenir (sorunu anlamak için). */
function sendFeedback() {
  const info = `${LANG === 'en' ? 'Version' : 'Sürüm'} ${versionLabel()} · ${Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : 'Android'} ${Platform.Version}`;
  const url = `mailto:${BRAND.supportEmail}?subject=${encodeURIComponent(tr.settings.feedbackSubject)}&body=${encodeURIComponent(tr.settings.feedbackBody(info))}`;
  Linking.openURL(url).catch(() => Alert.alert(tr.settings.feedback, tr.settings.feedbackNoMail(BRAND.supportEmail)));
}

/** Sürüm + yüklü anlık güncellemenin tarihi (hangi güncellemenin telefonda olduğu görülsün). */
function versionLabel(): string {
  const v = Constants.expoConfig?.version ?? '1.0.0';
  const at = Updates.isEmbeddedLaunch ? null : Updates.createdAt;
  if (!at) return `${v} · ${tr.settings.updateEmbedded}`;
  return `${v} · ${at.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })} ${at.toLocaleTimeString(LOCALE, { hour: HOUR, minute: '2-digit' })}`;
}

function premiumStatus(a: Access): string {
  const st = tr.premium.status;
  switch (a.kind) {
    case 'subscribed':
      return st.subscribed;
    case 'founder':
      return st.founder(a.until.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }));
    case 'trial':
      return st.trial(a.daysLeft);
    case 'expired':
      return st.expired;
    default:
      return st.off;
  }
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const themePref = useThemePref();
  const session = useSession();
  const provider = session?.user.app_metadata?.provider as string | undefined;
  // Apple "e-postamı gizle" seçildiyse adres rastgele bir aktarma adresidir: kullanıcıya gösterilmez
  const rawEmail = session?.user.email ?? '';
  const accountEmail = !rawEmail || rawEmail.endsWith('@privaterelay.appleid.com') ? tr.account.emailHidden : rawEmail;
  const pagePad = usePagePad(); // tablette içerik ortada, kaydırma her yerden
  const access = useAccess();
  const [beta, setBeta] = useState(betaUnlocked);
  const versionTaps = useRef(0);
  // iPhone'da sistem penceresi; Android'de alttan liste (4-5 seçenek sığsın)
  const [choose, choiceSheet] = useChoice();
  const settings = useSettings();
  const profile = useProfile();
  const [metrics, reloadMetrics] = useMetrics();
  const [nick, setNick] = useState<string | null>(null);
  const nickValue = nick ?? profile?.nickname ?? '';

  async function saveNick() {
    if (!profile || nick === null) return;
    const clean = clipChars(nick.trim().replace(/^@+/, ''), 24);
    setNick(null);
    // Profil bu arada silindiyse (veri silme / çıkış) eski profil geri yazılmasın
    if (clean !== profile.nickname && cachedProfile()) await saveProfile({ ...profile, nickname: clean });
  }

  // Geri'ye klavye açıkken basılsa da takma ad kaybolmasın
  const latest = useRef({ saveNick });
  useEffect(() => {
    latest.current.saveNick = saveNick;
  });
  useEffect(() => () => void latest.current.saveNick(), []);
  // Uygulama arka plana giderken de kaydet (alan odaktayken kapatılırsa yazılan takma ad kaybolmasın);
  // öne gelince izin durumunu yeniden oku (telefon ayarlarından bildirim açılıp dönülmüş olabilir)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' || st === 'inactive') void latest.current.saveNick();
      else if (st === 'active') void notificationPermission().then(setPerm);
    });
    return () => sub.remove();
  }, []);

  // Bildirim izni sonradan telefon ayarlarından kapatıldıysa: açık görünen hatırlatmaların gelmeyeceği söylenir
  const [perm, setPerm] = useState<'ok' | 'ask' | 'blocked'>('ok');
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      notificationPermission().then((p) => alive && setPerm(p));
      return () => {
        alive = false;
      };
    }, []),
  );
  // Yalnız açık görünen bir bildirim varken uyar (hepsi kapalıysa izin kapalı olması sorun değil)
  const notifyOn =
    (!!metrics?.reminderEnabled || settings.notifyStreak || settings.notifyWeekly || settings.notifyMonthly || settings.notifyComeback);
  const notifyBlockedNow = perm === 'blocked' && notifyOn;
  // İzin bu telefonda hiç sorulmadı (yeni telefon, yeni kullanıcı): açık görünenler gelmez, buradan izin istenir
  const notifyAskNow = perm === 'ask' && notifyOn;
  async function allowNotifications() {
    if (await ensureNotificationPermission()) await refreshReminder();
    else deniedAlert();
    setPerm(await notificationPermission());
  }
  function deniedAlert() {
    Alert.alert(tr.profile.reminderDenied, undefined, [
      { text: tr.settings.cancel, style: 'cancel' },
      { text: tr.capture.openSettings, onPress: () => void Linking.openSettings().catch(() => {}) },
    ]);
  }

  // Telefon hafızası hatası anahtarı sessizce yanlış konumda bırakmasın: guarded uyarı gösterir
  function toggleReminder(v: boolean) {
    return saveGuarded(async () => {
      try {
        const ok = await setReminderEnabled(v);
        if (v && !ok) deniedAlert();
        else if (v) Alert.alert(tr.profile.reminderOn(timeLabel(settings.reminderHour, settings.reminderMinute)));
      } finally {
        reloadMetrics();
      }
    });
  }

  function toggleNotify(key: 'notifyStreak' | 'notifyWeekly' | 'notifyMonthly' | 'notifyComeback', v: boolean) {
    return saveGuarded(async () => {
      if (v && !(await ensureNotificationPermission())) {
        deniedAlert();
        return;
      }
      setPerm(await notificationPermission());
      await updateSettings({ [key]: v } as Partial<Settings>);
      await refreshReminder();
    });
  }

  async function doExport() {
    const r = await safely(async () => {
      const uri = await exportAllData();
      let shared: boolean;
      try {
        shared = await shareFile(uri);
      } finally {
        // iOS paylaşım sayfası kapanınca dosya alınmıştır; Android'de alan uygulama sonradan okuyabilir: 2 dk bekle
        if (Platform.OS === 'android') setTimeout(() => deleteExportFile(uri), 120000);
        else deleteExportFile(uri);
      }
      if (!shared) return;
      await updateMetrics((m) => {
        m.lastBackupAt = new Date().toISOString();
      });
      reloadMetrics();
    });
    if (!r.ok) Alert.alert(tr.profile.exportError);
  }

  async function doImport() {
    const r = await safely(async () => {
      // Yedek Drive vb. yerlerden farklı türle (text/plain, octet-stream) gelebilir: hepsi seçilebilsin, içerik zaten doğrulanıyor
      const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream', '*/*'] });
      if (picked.canceled || !picked.result) return null;
      // 20.000 fincanlık yedek ~20 MB: çok daha büyük dosya (yanlış seçilmiş video vb.) belleğe okunmadan reddedilir
      if ((picked.result.size ?? 0) > 40 * 1024 * 1024) throw new Error('too big');
      return importBackup(await picked.result.text());
    });
    if (!r.ok) {
      Alert.alert(tr.settings.importError);
      return;
    }
    if (r.value === null) return; // vazgeçildi
    // Yedek hatırlatma tercihini ve deneme başlangıcını yazmış olabilir: bu ekrandaki satırlar güncel kalsın
    reloadMetrics();
    refreshReminder();
    Alert.alert(tr.settings.importDone(r.value));
  }

  /** Deneme: her şeyi (telefon + hesap) siler ve çıkış yapar; uygulama ilk indirilmiş gibi açılır (anket → giriş → ipuçları). */
  function doFreshStart() {
    confirm(tr.settings.freshStartTitle, tr.settings.freshStartBody, tr.settings.freshStartOk, async () => {
      const r = await safely(async () => {
        if (!(await deleteAllDataEverywhere())) throw new Error('remote');
        await afterAccountGone();
      });
      if (!r.ok) Alert.alert(tr.settings.deleteAllError);
    });
  }

  function doDeleteAll() {
    confirm(tr.settings.deleteAllTitle, tr.settings.deleteAllBody, tr.settings.deleteAllOk, () =>
      confirm(tr.settings.deleteAllTitle2, tr.settings.deleteAllBody2, tr.settings.deleteAllOk, async () => {
        const r = await safely(async () => {
          if (!(await deleteAllDataEverywhere())) throw new Error('remote');
          await cancelReminders(); // gezinme kendiliğinden tanıtıma geçer
          // Tema tercihi de silindi: koyu/açık sabitlenmişse renkler telefona döner
          if (themePref !== 'system') await setThemePref('system').then(syncNavigationBar);
        });
        if (!r.ok) Alert.alert(tr.settings.deleteAllError);
      }),
    );
  }

  async function afterAccountGone() {
    await cancelReminders();
    if (themePref !== 'system') await setThemePref('system').then(syncNavigationBar);
  }

  // Beklenmeyen hata (telefon hafızası vb.) sessiz kalmasın: kullanıcıya söylenir, yeniden denenebilir
  async function guarded(fn: () => Promise<void>, error: string = tr.settings.deleteAllError) {
    const r = await safely(fn);
    if (!r.ok) Alert.alert(error);
  }
  // Ayar değişiklikleri için: hata olursa "veriler silinemedi" değil "kaydedilemedi" denir
  const saveGuarded = (fn: () => Promise<void>) => guarded(fn, tr.onboarding.saveError);

  function doSignOut() {
    confirm(tr.account.signOutTitle, tr.account.signOutBody, tr.account.signOut, () => trySignOut([]));
  }

  /** acceptedLoss: kullanıcının silinmesini kabul ettiği (yalnız bu telefonda duran) fotoğraflar. */
  function trySignOut(acceptedLoss: string[]) {
    return guarded(async () => {
      const r = await signOut(acceptedLoss);
      if (r === 'ok') return afterAccountGone();
      const only = await safely(phoneOnlyPhotos);
      const photos = only.ok ? only.value : [];
      askSignOutAnyway(photos, r === 'syncFailed' || !photos.length);
    });
  }

  /** Çıkınca bir şey kaybolacaksa: kaç fotoğrafın yalnız bu telefonda olduğu ve önce paylaşma seçeneği. */
  function askSignOutAnyway(photos: string[], syncFailed: boolean, note?: string) {
    const body = [note, syncFailed && tr.account.signOutSyncFailed, photos.length > 0 && tr.account.signOutPhotos(photos.length)].filter(Boolean).join('\n\n');
    const leave = () =>
      syncFailed
        ? guarded(async () => {
            await forceSignOut();
            await afterAccountGone();
          })
        : trySignOut(photos);
    const share = async () => {
      const r = await safely(() => sharePhotosToKeep(photos));
      // Kaydedildiği bilinemez: kendiliğinden çıkılmaz, yeniden sorulur
      askSignOutAnyway(photos, syncFailed, r.ok ? tr.account.signOutPhotosCheck : tr.account.signOutPhotosShareFailed);
    };
    confirm(tr.account.signOutTitle, body, tr.account.signOutAnyway, leave, {
      cancel: tr.account.signOutStay,
      extra: photos.length ? { text: tr.account.signOutSharePhotos, onPress: share } : undefined,
    });
  }

  function doDeleteAccount() {
    confirm(tr.account.deleteAccountTitle, tr.account.deleteAccountBody, tr.account.deleteAccount, async () => {
      const r = await safely(deleteAccount);
      if (r.ok && r.value === 'cancelled') return; // Apple onayı iptal edildi: hesap silinmedi
      if (!r.ok || !r.value) {
        Alert.alert(tr.account.deleteAccountFailed);
        return;
      }
      await safely(afterAccountGone);
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView showsVerticalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + layout.topPad, paddingHorizontal: 16 + pagePad, paddingBottom: insets.bottom + 40 }}
      keyboardShouldPersistTaps="handled"
      // iPhone: klavye alttaki yazı alanını örtmesin
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
    >
      <BackSpacer />
      <Text accessibilityRole="header" style={styles.title}>{tr.settings.title}</Text>

      {access && (PAYWALL_PREVIEW || access.kind !== 'off') ? (
        <ListSection>
          <ListRow
            icon="sparkles"
            tint={tint.amber}
            title={tr.premium.name}
            subtitle={premiumStatus(access)}
            chevron
            onPress={() => router.push('/paywall')}
          />
        </ListSection>
      ) : null}

      <ListSection title={tr.settings.profile}>
        <ListRow
          icon="person"
          tint={tint.amber}
          title={tr.settings.nickname}
          right={
            <TextInput
            maxFontSizeMultiplier={2}
              value={nickValue}
              onChangeText={setNick}
              onEndEditing={saveNick}
              onSubmitEditing={saveNick}
              maxLength={24}
              accessibilityLabel={tr.settings.nickname}
              // Başlıkla aynı yazı ("Takma ad") dolu bir değer gibi görünüyordu
              placeholder={tr.settings.nickAdd}
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              returnKeyType="done"
              style={styles.input}
            />
          }
        />
        <ListRow
          icon="flag"
          tint={tint.sage}
          title={tr.settings.goal}
          value={profile ? tr.onboarding.goal[profile.goal] : '—'}
          chevron
          onPress={() =>
            profile &&
            choose(
              tr.settings.goal,
              GOALS.map((g) => ({ label: tr.onboarding.goal[g], value: g })),
              // Güncel profil üzerine (az önce kaydedilen takma ad eski profille ezilmesin)
              (g) =>
                saveNick().then(() => {
                  const cur = cachedProfile(); // bu arada silindiyse eski profil geri yazılmasın
                  if (cur) return saveProfile({ ...cur, goal: g });
                }),
              profile.goal,
            )
          }
        />
      </ListSection>

      <ListSection title={tr.settings.notifications} footer={notifyBlockedNow ? tr.settings.notifyBlocked : notifyAskNow ? tr.settings.notifyAsk : tr.settings.reminderFooter}>
        {notifyBlockedNow ? (
          <ListRow icon="notifications-off" tint={tint.cherry} title={tr.settings.notifyBlockedButton} chevron onPress={() => void Linking.openSettings().catch(() => {})} />
        ) : null}
        {notifyAskNow ? (
          <ListRow icon="notifications" tint={tint.amber} title={tr.settings.notifyAskButton} chevron onPress={() => void allowNotifications()} />
        ) : null}
        <ListRow icon="notifications" tint={tint.cherry} title={tr.profile.reminder} toggle={!!metrics?.reminderEnabled} onToggle={toggleReminder} />
        <ListRow
          icon="time"
          tint={tint.slate}
          title={tr.settings.reminderTime}
          value={timeLabel(settings.reminderHour, settings.reminderMinute)}
          chevron
          onPress={() =>
            {
              const opts = REMINDER_TIMES.map(([h, m]) => ({ label: timeLabel(h, m), value: [h, m] as const }));
              choose(
                tr.settings.reminderTime,
                opts,
                ([h, m]) =>
                  saveGuarded(async () => {
                    await updateSettings({ reminderHour: h, reminderMinute: m });
                    await refreshReminder();
                  }),
                opts.find((o) => o.value[0] === settings.reminderHour && o.value[1] === settings.reminderMinute)?.value,
              );
            }
          }
        />
      </ListSection>

      <ListSection footer={tr.settings.notifyFooter}>
        <ListRow iconNode={<Bean size={18} color="#fff" line={tint.cherry} />} tint={tint.cherry} title={tr.settings.notifyStreak} subtitle={tr.settings.notifyStreakSub} toggle={settings.notifyStreak} onToggle={(v) => toggleNotify('notifyStreak', v)} />
        <ListRow icon="calendar" tint={tint.amber} title={tr.settings.notifyWeekly} subtitle={tr.settings.notifyWeeklySub} toggle={settings.notifyWeekly} onToggle={(v) => toggleNotify('notifyWeekly', v)} />
        <ListRow icon="calendar-number" tint={tint.sage} title={tr.settings.notifyMonthly} subtitle={tr.settings.notifyMonthlySub} toggle={settings.notifyMonthly} onToggle={(v) => toggleNotify('notifyMonthly', v)} />
        <ListRow icon="cafe" tint={tint.slate} title={tr.settings.notifyComeback} subtitle={tr.settings.notifyComebackSub} toggle={settings.notifyComeback} onToggle={(v) => toggleNotify('notifyComeback', v)} />
      </ListSection>

      <ListSection title={tr.settings.appearance} footer={themePref === 'system' ? tr.settings.appearanceFooter : tr.settings.appearanceFixed}>
        <ListRow
          icon="contrast"
          tint={tint.slate}
          title={tr.settings.theme}
          value={tr.settings.themes[themePref]}
          chevron
          onPress={() =>
            choose(
              tr.settings.theme,
              (['system', 'light', 'dark'] as const).map((t) => ({ label: tr.settings.themes[t], value: t })),
              (t) => {
                if (t === themePref) return;
                // Renkler anında değişir ve ekran yeniden çizilir: önce yazılan takma ad kaydedilsin
                saveNick()
                  .then(() => setThemePref(t))
                  .then(syncNavigationBar) // Android alt çubuk simgeleri de hemen (Ayarlar'dan çıkmayı beklemeden)
                  .catch(() => Alert.alert(tr.settings.themeRestart));
              },
              themePref,
            )
          }
        />
      </ListSection>

      <ListSection title={tr.settings.experience} footer={tr.settings.motionFooter}>
        <ListRow icon="sparkles" tint={tint.espresso} title={tr.settings.reduceMotion} toggle={settings.reduceMotion} onToggle={(v) => saveGuarded(async () => void (await updateSettings({ reduceMotion: v })))} />
      </ListSection>

      <ListSection title={tr.settings.caffeine} footer={tr.settings.caffeineFooter}>
        <ListRow icon="flash" tint={tint.amber} title={tr.settings.showCaffeine} toggle={settings.showCaffeine} onToggle={(v) => saveGuarded(async () => void (await updateSettings({ showCaffeine: v })))} />
        <ListRow
          icon="speedometer"
          tint={tint.cherry}
          title={tr.settings.caffeineRef}
          value={`${settings.caffeineRef} mg`}
          chevron
          onPress={() =>
            choose(
              tr.settings.caffeineRef,
              CAFFEINE_REFS.map((v) => ({ label: `${v} mg`, value: v })),
              (v) => saveGuarded(async () => void (await updateSettings({ caffeineRef: v }))),
              settings.caffeineRef,
            )
          }
        />
      </ListSection>

      <ListSection
        title={tr.settings.data}
        footer={tr.settings.dataFooter}
      >
        <ListRow icon="share-outline" tint={tint.sage} title={tr.profile.export} chevron onPress={doExport} />
        <ListRow icon="download-outline" tint={tint.sky} title={tr.settings.import} chevron onPress={doImport} />
      </ListSection>

      {/* Deneme bölümü normal kullanıcıdan gizli: Sürüm satırına 5 kez dokununca açılır (uygulama açık kaldıkça) */}
      {beta ? (
        <ListSection title={tr.settings.beta}>
          <ListRow icon="refresh" tint={tint.cherry} title={tr.settings.freshStart} chevron onPress={doFreshStart} />
          <ListRow icon="stats-chart" tint={tint.slate} title={tr.profile.testStats} chevron onPress={() => router.push('/stats')} />
          <ListRow
            icon="sparkles"
            tint={tint.amber}
            title={tr.premium.previewRow}
            value={tr.premium.previewStates[accessPreview() ?? 'real']}
            chevron
            onPress={() =>
              choose(
                tr.premium.previewRow,
                (['real', 'trialEnding', 'expired', 'founder', 'subscribed'] as const).map((k) => ({ label: tr.premium.previewStates[k], value: k })),
                (k) => setAccessPreview(k === 'real' ? null : k),
                accessPreview() ?? 'real',
              )
            }
          />
        </ListSection>
      ) : null}

      <ListSection title={tr.settings.about}>
        <ListRow icon="mail-outline" tint={tint.sage} title={tr.settings.feedback} subtitle={tr.settings.feedbackSub} chevron onPress={sendFeedback} />
        <ListRow icon="lock-closed" tint={tint.espresso} title={tr.settings.privacy} chevron onPress={() => router.push('/privacy')} />
        <ListRow
          icon="information-circle"
          tint={tint.slate}
          title={tr.settings.version}
          value={versionLabel()}
          onPress={() => {
            versionTaps.current += 1;
            // Mağaza sürümünde deneme bölümü hiç açılmaz
            if (versionTaps.current >= 5 && !beta && !IS_STORE_BUILD) {
              betaUnlocked = true;
              setBeta(true);
            }
          }}
        />
      </ListSection>

      {session ? (
      <ListSection title={tr.account.section} footer={tr.account.footer}>
        <ListRow
          icon={provider === 'apple' ? 'logo-apple' : provider === 'google' ? 'logo-google' : 'person-circle'}
          tint={provider === 'google' ? tint.sky : tint.espresso}
          title={provider === 'apple' ? tr.account.apple : provider === 'google' ? tr.account.google_ : tr.account.signedIn}
          subtitle={accountEmail}
        />
        <BackupRow />
        <ListRow icon="log-out-outline" tint={tint.slate} title={tr.account.signOut} chevron onPress={doSignOut} />
      </ListSection>
      ) : (
        <ListSection title={tr.account.section} footer={tr.account.localFooter}>
          <ListRow icon="person-circle" tint={tint.espresso} title={tr.account.signInRow} subtitle={tr.account.signInRowSub} chevron onPress={() => router.push('/account')} />
        </ListSection>
      )}

      <ListSection>
        <ListRow title={tr.settings.deleteAll} destructive onPress={doDeleteAll} />
        {session ? <ListRow title={tr.account.deleteAccount} destructive onPress={doDeleteAccount} /> : null}
      </ListSection>

      <Text style={styles.signature}>{tr.settings.signature}</Text>
    </ScrollView>
    {choiceSheet}
    <FloatingBack label={tr.profile.title} left={16} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginLeft: -6 },
  backText: { fontSize: 17, color: colors.accent },
  title: { ...type.largeTitle, marginTop: 6, marginLeft: 4 },
  input: { ...type.body, color: colors.muted, textAlign: 'right', paddingVertical: 0 },
  signature: { ...type.footnote, textAlign: 'center', marginTop: 28 },
}));
