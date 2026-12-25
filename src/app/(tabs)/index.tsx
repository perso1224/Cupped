import { router, useFocusEffect } from 'expo-router';
import { withThemeScope } from '../../components/ThemeScope';
import { cupDate } from '../../lib/cupDay';
import { useContentSize, usePagePad } from '../../lib/contentWidth';
import { TRIAL_WARN_DAYS } from '../../lib/access';
import { useAccess } from '../../lib/useAccess';
import { FIRST_CUP_FIRST } from '../../config/firstRun';
import { needsBackupNudge, needsFirstSignInOffer } from '../../lib/metrics';
import { useSession } from '../../lib/auth';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Tour, type TourStep } from '../../components/Tour';
import { isTourPending, setTourPending } from '../../lib/survey';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CupRow } from '../../components/CupRow';
import { Icon } from '../../components/Icon';
import { WeekChart } from '../../components/WeekChart';
import { WeekStrip } from '../../components/WeekStrip';
import { Bean } from '../../components/coffee';
import { Pager } from '../../components/dashboard';
import { UsualRow } from '../../components/UsualRow';
import { PromptCard } from '../../components/PromptCard';
import { FadeIn, GrowBar, Pop, PressScale, animateLayout, haptic, useAnimatedRemovals, useIntroDone } from '../../components/motion';
import { Card, PillButton } from '../../components/ui';
import { PALATE_RULES, WEEKLY, WRAPPED_RULES } from '../../config/scoring.config';
import { tr, upper } from '../../i18n/tr';
import { caffeineToday, dailyNudge, levelProgress, weekPartAverages } from '../../lib/home';
import { insights, onThisDay } from '../../lib/insights';
import { MemoryCard } from '../../components/MemoryCard';
import { computePalateTypeId, getPalateType } from '../../lib/palate';
import { addDays, currentStreak, dayKey, discoveriesIn, inRange, periodRange, startOfWeek, wallBanner, weekStrip, yearWrappedFor, longestStreak, noteShares, favorites, rescuableStreak } from '../../lib/progress';
import { notificationPermission, setReminderEnabled } from '../../lib/reminders';
import { CuppedWidget } from '../../../modules/cupped-widget';
import { timeLabel } from '../../lib/settings';
import { updateMetrics } from '../../lib/storage';
import { useEntries } from '../../lib/useEntries';
import { useNow } from '../../lib/useNow';
import { useMetrics } from '../../lib/useMetrics';
import { useProfile } from '../../lib/useProfile';
import { useSettings } from '../../lib/useSettings';
import { colors, isDark, tint, type, themed } from '../../theme';
import { useTabBarSpace, useTabScrollRef } from '../../components/TabBar';
import { boardPages } from '../../components/HomeBoard';
import { LOCALE } from '../../i18n/lang';

/**
 * Ana sayfa "Özet". Bugün kafe menü tahtası gibi tek kartta (skor + noktalı satırlar).
 * Bugün · Bu Hafta · Öne Çıkanlar · Son Fincanlar
 */
export default withThemeScope(Home);

function Home() {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad(); // tablette içerik ortada, kaydırma her yerden
  const { width: screenW } = useContentSize();
  const tabSpace = useTabBarSpace();
  const scrollRef = useTabScrollRef();
  const introDone = useIntroDone();
  const entries = useAnimatedRemovals(useEntries()); // silinen fincan "Son fincanlar"dan kayarak çıkar
  const list = useMemo(() => entries ?? [], [entries]);
  const profile = useProfile();
  const settings = useSettings();
  const [metrics, reloadMetrics] = useMetrics();
  // "Son fincan … önce" ve bugüne bağlı her şey bundan hesaplanır (doğrudan new Date() değil)
  const nowMs = useNow();
  const todayKey = dayKey(new Date(nowMs));
  const session = useSession();
  const access = useAccess();

  // Yeni kullanıcı (anket → giriş sonrası): ekran üstü ipuçları bir kez, sonra ilk fincan ekranı
  const streakRef = useRef<ComponentRef<typeof View>>(null);
  const weekRef = useRef<ComponentRef<typeof View>>(null);
  const ctaRef = useRef<ComponentRef<typeof View>>(null);
  const [tour, setTour] = useState(false);
  // Kaçıncı ipucu turu (çift dokunuş korumasında her tur ayrı sayılır)
  const [tourRun, setTourRun] = useState(0);
  // Odaklanınca: ilk açılışta üstte başka ekran (arkadaş bağlantısı, widget) varsa ipuçları dönüşte başlar
  useFocusEffect(
    useCallback(() => {
    if (!introDone) return;
    let alive = true;
    // Kartlar yerleşsin (giriş animasyonu) sonra başlasın
    const t = setTimeout(() => {
      isTourPending().then((v) => {
        if (alive && v) {
          setTourRun((n) => n + 1);
          setTour(true);
        }
      });
    }, 900);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    }, [introDone]),
  );
  const tourSteps: TourStep[] = [
    { target: streakRef, title: tr.tour.streakTitle, body: tr.tour.streakBody },
    { target: weekRef, title: tr.tour.weekTitle, body: tr.tour.weekBody },
    { target: ctaRef, title: tr.tour.addTitle, body: tr.tour.addBody },
    { title: tr.tour.menuTitle, body: tr.tour.menuBody },
  ];
  const tourEndedRun = useRef(-1);
  async function endTour(openNew: boolean) {
    // Son adımda çift dokunuş yeni fincan ekranını iki kez açmasın (her tur bir kez biter)
    if (tourEndedRun.current === tourRun) return;
    tourEndedRun.current = tourRun;
    setTour(false);
    await setTourPending(false).catch(() => {});
    if (openNew) router.push('/new');
  }

  // Tüm geçmişe bakan hesaplar yalnızca fincanlar ya da gün değişince yapılır (her çizimde değil;
  // binlerce fincanda ana sayfa akıcı kalsın).
  const model = useMemo(() => {
    const at = new Date();
    const ws = startOfWeek(at);
    const todays = list.filter((e) => dayKey(cupDate(e)) === todayKey);
    const disc = discoveriesIn(list, ws, addDays(ws, 7));
    return {
      todays,
      bestToday: todays.reduce<(typeof todays)[number] | null>((b, e) => (!b || e.score > b.score ? e : b), null),
      streak: currentStreak(list, at),
      rescue: rescuableStreak(list, at),
      weekEntries: list.filter((e) => inRange(e, ws, addDays(ws, 7))),
      discoveries: disc.places.length + disc.methods.length,
      parts: weekPartAverages(list, at),
      caffeine: caffeineToday(list, at),
      level: levelProgress(list),
      nudge: dailyNudge(list, at),
      insights: insights(list, at),
      memory: onThisDay(list, at),
      typeId: list.length ? computePalateTypeId(list) : null,
      wall: wallBanner(list, at),
      longest: longestStreak(list),
      notesMap: noteShares(list).slice(0, 4),
      fav: favorites(list),
    };
  }, [list, todayKey]);
  const { rescue, todays, bestToday, streak, weekEntries, discoveries, parts, caffeine, level, nudge, wall, longest, notesMap, fav } = model;
  const todayScore = bestToday?.score ?? 0;
  // Fotoğraflı anı kendi kartında; aynı anı Öne Çıkanlar'da bir daha yazılmaz
  const memory = model.memory?.entry.photoUri ? model.memory : null;
  const highlights = model.insights.filter((h) => (settings.showCaffeine || h.id !== 'caffeine') && !(memory && h.id === 'memory')).slice(0, 3);
  const now = new Date(nowMs);
  const type_ = model.typeId ? getPalateType(model.typeId) : profile ? getPalateType(profile.starterTypeId) : null;
  // Yeni telefonda hesaptan/yedekten "açık" gelen hatırlatma: bu telefonda izin hiç sorulmadıysa bildirim gelmez, sorulur
  const [canAskNotify, setCanAskNotify] = useState(false);
  useEffect(() => {
    let alive = true;
    void notificationPermission().then((p) => alive && setCanAskNotify(p === 'ask'));
    return () => {
      alive = false;
    };
  }, [nowMs, metrics?.reminderEnabled]);
  // "Önce ilk fincan" sırası: tanıtımda sorulmayan giriş, ilk fincandan sonra bir kez önerilir (hatırlatma sorusu onu bekler)
  const offerSignIn = FIRST_CUP_FIRST && session === null && !!metrics && needsFirstSignInOffer(metrics, list.length);
  const askReminder =
    !!metrics && !offerSignIn && ((metrics.reminderEnabled === null && list.length >= 1) || (metrics.reminderEnabled === true && canAskNotify));
  // Yedek hatırlatması: 10+ fincan ve 30 gündür yedek yok (hatırlatma sorusuyla aynı anda çıkmaz)
  // Yedek hatırlatması artık gerekmiyor: fincanlar hesapta saklanıyor
  // Hesapsız kullanan: 10+ fincandan sonra ayda en fazla bir kez "hesabında sakla" önerisi
  // session undefined = oturum henüz okunmadı: girişli kullanıcıya bir an "yedekle" kartı çıkmasın
  const askBackup = offerSignIn || (session === null && !!metrics && !askReminder && needsBackupNudge(metrics, list.length, now));
  // Widget tanıtımı: yalnızca widget'ı olan derlemelerde, 3. fincandan sonra, bir kez (diğer sorularla aynı anda çıkmaz)
  const showWidgetPromo = !!CuppedWidget && !!metrics && !askReminder && !askBackup && !metrics.widgetPromoDone && list.length >= 3;
  const showTrial = !!access && (access.kind === 'expired' || (access.kind === 'trial' && !!access.until && access.daysLeft <= TRIAL_WARN_DAYS));
  // Aynı anda tek soru: aşağıdaki kartlardan biri varken "Her zamanki kahven mi?" sorulmaz (ölçümler okunmadan bilinmez)
  const hasPrompt = !metrics || showTrial || rescue > 0 || askBackup || askReminder || showWidgetPromo;
  async function closeWidgetPromo() {
    animateLayout();
    await updateMetrics((m) => {
      m.widgetPromoDone = true;
    }).catch(() => {});
    reloadMetrics();
  }

  async function answerBackup(yes: boolean) {
    animateLayout();
    // Kart bir kez kapanır (giriş yapsa da yapmasa da bir ay sonra yeniden sorulur, giriş yaptıysa hiç)
    await updateMetrics((m) => {
      m.backupNudgeAt = new Date().toISOString();
    }).catch(() => {});
    if (yes) router.push('/account');
    reloadMetrics();
  }
  const dateLabel = upper(now.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }));

  async function answerReminder(yes: boolean) {
    animateLayout();
    if (yes) {
      const ok = await setReminderEnabled(true).catch(() => null); // depolama hatası: kart kapanır, Ayarlar'dan açılabilir
      if (ok === false) Alert.alert(tr.profile.reminderDenied);
      else if (ok === null) return reloadMetrics();
      else Alert.alert(tr.profile.reminderOn(timeLabel(settings.reminderHour, settings.reminderMinute)));
    } else {
      await updateMetrics((m) => {
        m.reminderEnabled = false;
      }).catch(() => {});
    }
    reloadMetrics();
  }

  // Yıl özeti (Aralık sonu – Ocak ortası): yılın en paylaşılan anı, ay özetinin önüne geçer
  const yearWrap = yearWrappedFor(list, now);
  const yearCups = yearWrap ? list.filter((e) => cupDate(e).getFullYear() === yearWrap.year).length : 0;
  const showYear = yearWrap && yearCups >= WRAPPED_RULES.minCupsForBanner && (yearWrap.offset === -1 || now.getDate() >= 24) ? yearWrap : null;
  // Damak Özeti afişi: ayın ilk 7 gününde geçen ayın özeti (asıl "Wrapped anı"), sonra bu ayın özeti.
  const banner = ((): { period: 'month' | 'year'; offset: number; title: string } | null => {
    if (showYear) return { period: 'year', offset: showYear.offset, title: tr.wrapped.bannerYear(showYear.year) };
    const label = (d: Date) => {
      const m = d.toLocaleDateString(LOCALE, { month: 'long' });
      return m.charAt(0).toLocaleUpperCase(LOCALE) + m.slice(1);
    };
    const prev = periodRange('month', -1, now);
    if (now.getDate() <= 7 && list.some((e) => inRange(e, prev.start, prev.end))) {
      return { period: 'month', offset: -1, title: tr.wrapped.bannerMonth(label(prev.start)) };
    }
    const cur = periodRange('month', 0, now);
    if (list.filter((e) => inRange(e, cur.start, cur.end)).length >= WRAPPED_RULES.minCupsForBanner) {
      return { period: 'month', offset: 0, title: tr.wrapped.bannerMonthSoFar(label(cur.start)) };
    }
    return null;
  })();

  const pageW = screenW - 40;

  const pages = boardPages({ list, todays, todayScore, bestToday, parts, caffeine, caffeineRef: settings.caffeineRef, showCaffeine: settings.showCaffeine, nowMs, streak, now, longest, notesMap, fav });

  return (
    <ScrollView showsVerticalScrollIndicator={false}
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20 + pagePad, paddingBottom: tabSpace }}
    >
      {/* Açılış logosu bitene kadar boş: sonra başlık ve kartlar sırayla süzülür */}
      {introDone ? (
        <>
      {/* Başlık: tarih + büyük "Özet" (Apple Fitness gibi) */}
      <FadeIn index={0}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.date}>{dateLabel}</Text>
          <Text accessibilityRole="header" style={styles.largeTitle}>{tr.home.summary}</Text>
        </View>
        <View ref={streakRef} collapsable={false} style={styles.streak} accessible accessibilityLabel={tr.a11y.streak(streak)}>
          <Pop trigger={streak}>
            <Bean size={18} color={streak > 0 ? tint.espresso : colors.tertiary} />
          </Pop>
          <Text style={styles.streakText}>{streak}</Text>
        </View>
      </View>
      </FadeIn>

      <FadeIn index={0}>
        <View ref={weekRef} collapsable={false}>
          <WeekStrip days={weekStrip(list, now)} />
        </View>
      </FadeIn>

      {/* Kayıtlar okunana kadar (çok kısa) gövde çizilmez; böylece kartlar veriyle birlikte sırayla süzülür */}
      {entries === null ? null : list.length === 0 ? (
        <FadeIn index={1}>
        <View ref={ctaRef} collapsable={false}>
        <Card style={[styles.ctaCard, { marginTop: 20 }]}>
          <Text style={styles.ctaTitle}>{tr.home.ctaTitle}</Text>
          <Text style={styles.ctaBody}>{type_ ? tr.home.ctaBodyWithType(type_.name) : tr.home.ctaBody}</Text>
          <PillButton label={tr.home.ctaButton} variant="light" onPress={() => router.push('/new')} style={{ marginTop: 16 }} />
        </Card>
        </View>
        </FadeIn>
      ) : (
        <>
          {/* BUGÜN */}
          <View style={{ height: 16 }} />
          <FadeIn index={1}>
            <Pager key={`${pages.length}-${pageW}`} width={pageW} pages={pages} />
          </FadeIn>

          {/* Bu saatteki alışılmış kahve: tek dokunuşla eklenir (soru kartı varsa önce o) */}
          <UsualRow entries={list} nowMs={nowMs} quiet={hasPrompt} />

          {memory ? (
            <FadeIn index={2}>
              <MemoryCard entry={memory.entry} ago={memory.ago} />
            </FadeIn>
          ) : null}

          {/* Abonelik: deneme bitmek üzere ya da bitti (abonelik açıkken) */}
          {access && showTrial ? (
            <PromptCard
              icon={<Icon name="sparkles" size={18} color={tint.amber} />}
              title={access.kind === 'trial' ? tr.premium.trialTitle(access.daysLeft) : tr.premium.expiredTitle}
              body={access.kind === 'trial' ? tr.premium.trialBody : tr.premium.expiredBody}
              primary={{ label: tr.premium.trialCta, onPress: () => router.push('/paywall') }}
            />
          ) : null}

          {/* Seri kurtarma: dün boş kaldıysa bugün dünkü fincan eklenerek seri sürer (deneme ve abonelikte açık; deneme bitince yeni fincan zaten aboneliğe bağlı) */}
          {rescue > 0 ? (
            <PromptCard
              icon={<Bean size={18} color={tint.espresso} />}
              title={tr.streakRescue.title}
              body={tr.streakRescue.body(rescue)}
              primary={{ label: tr.streakRescue.button, onPress: () => router.push('/new?when=yesterday') }}
            />
          ) : null}

          {askBackup ? (
            <PromptCard
              icon={<Icon name="cloud-upload" size={18} color={tint.sky} />}
              title={offerSignIn ? tr.homePrompt.firstCupTitle : tr.homePrompt.backupTitle}
              body={tr.homePrompt.backupBody}
              secondary={{ label: tr.homePrompt.backupLater, onPress: () => answerBackup(false) }}
              primary={{ label: tr.homePrompt.backupYes, onPress: () => answerBackup(true) }}
            />
          ) : null}

          {askReminder ? (
            <PromptCard
              icon={<Icon name="notifications" size={18} color={tint.cherry} />}
              title={tr.homePrompt.reminderTitle}
              body={tr.homePrompt.reminderBody}
              secondary={{ label: tr.homePrompt.no, onPress: () => answerReminder(false) }}
              primary={{ label: tr.homePrompt.yes, onPress: () => answerReminder(true) }}
            />
          ) : null}

          {showWidgetPromo ? (
            <PromptCard
              icon={<Icon name="apps" size={18} color={tint.amber} />}
              title={tr.widgetPromo.title}
              body={Platform.OS === 'ios' ? tr.widgetPromo.ios : tr.widgetPromo.android}
              primary={{ label: tr.widgetPromo.ok, onPress: closeWidgetPromo }}
            />
          ) : null}

          {/* BU HAFTA */}
          <FadeIn index={3}>
            <SectionHeader title={tr.home.thisWeek} />
            <Card>
              <View style={styles.chartHeader}>
                <View>
                  <Text style={styles.cardTitle}>{tr.home.weekCups}</Text>
                  <Text style={styles.chartValue}>{weekEntries.length}</Text>
                </View>
                {weekEntries.length ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.cardTitle}>{tr.progress.avg}</Text>
                    <Text style={styles.chartValueSmall}>{Math.round(weekEntries.reduce((s, e) => s + e.score, 0) / weekEntries.length)}</Text>
                  </View>
                ) : null}
              </View>
              <WeekChart
                days={weekStrip(list, now)}
                avg={weekEntries.length ? weekEntries.reduce((s, e) => s + e.score, 0) / weekEntries.length : null}
              />
              <View style={styles.goalRow}>
                <Icon name={discoveries >= WEEKLY.discoveryGoal ? 'checkmark-circle' : 'compass-outline'} size={18} color={tint.amber} />
                <Text style={styles.goalText}>
                  {discoveries >= WEEKLY.discoveryGoal ? tr.home.goalDone : tr.home.goal(discoveries, WEEKLY.discoveryGoal)}
                </Text>
              </View>
              <View style={styles.bar}>
                <GrowBar style={styles.barFill} fraction={discoveries / WEEKLY.discoveryGoal} label={tr.a11y.discoveryBar} />
              </View>
            </Card>
          </FadeIn>

          {type_ ? (
            <FadeIn index={4}>
              <PressScale
                onPress={() => {
                  haptic.light();
                  router.push('/card');
                }}
                scaleTo={0.98}
                style={styles.typeCard}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={styles.typeIcon}>
                    <Icon name="color-palette" size={20} color={colors.white} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{list.length < PALATE_RULES.sureFrom ? tr.home.palateGuess(list.length) : tr.home.palateType}</Text>
                    <Text style={styles.typeName}>{type_.name}</Text>
                  </View>
                  <Icon name="chevron-forward" size={18} color={colors.tertiary} />
                </View>
                {level ? (
                  <>
                    <View style={[styles.bar, { marginTop: 14 }]}>
                      <GrowBar style={[styles.barFill, { backgroundColor: colors.black }]} fraction={level.fraction > 0 ? Math.max(0.04, level.fraction) : 0} value={level.fraction} label={tr.a11y.levelBar} />
                    </View>
                    <Text style={styles.cardSub}>
                      {level.next ? tr.home.levelNext(level.level, level.next) : tr.home.levelTop(level.level)}
                    </Text>
                  </>
                ) : null}
              </PressScale>
            </FadeIn>
          ) : null}

          {banner ? (
            <FadeIn index={5}>
            <PressScale
              onPress={() => {
                haptic.light();
                router.push({ pathname: '/wrapped', params: { period: banner.period, offset: String(banner.offset) } });
              }}
              scaleTo={0.97}
              style={styles.banner}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>{banner.title}</Text>
                <Text style={styles.bannerSub}>{tr.wrapped.bannerSub}</Text>
              </View>
              <View style={styles.bannerPlay}>
                <Icon name="play" size={20} color={colors.onAccent} />
              </View>
            </PressScale>
            </FadeIn>
          ) : null}

          {/* Fincan Duvarı: Aralık boyunca "hazırlanıyor", yıl sonunda "tamamlandı" */}
          {wall ? (
            <FadeIn index={5}>
              <PressScale
                onPress={() => {
                  haptic.light();
                  router.push({ pathname: '/wall', params: { year: String(wall.year) } }); // Ocak'ta geçen yılın duvarı
                }}
                scaleTo={0.97}
                style={[styles.banner, { backgroundColor: isDark ? '#2E1E15' : tint.espresso }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bannerTitle, { color: isDark ? colors.text : colors.onEspresso }]}>
                    {wall.kind === 'building' ? tr.wall.bannerBuilding(wall.year) : tr.wall.bannerDone(wall.year)}
                  </Text>
                  <Text style={[styles.bannerSub, { color: isDark ? colors.muted : colors.onEspresso, opacity: isDark ? 1 : 0.78 }]}>
                    {wall.kind === 'building' ? tr.wall.bannerBuildingSub(wall.daysLeft) : tr.wall.bannerDoneSub}
                  </Text>
                </View>
                {/* Koyu temada afişin kendisi kehribar: daire koyu, simge kehribar olur */}
                <View style={[styles.bannerPlay, { paddingLeft: 0 }, isDark && { backgroundColor: colors.black }]}>
                  <Icon name="grid" size={18} color={isDark ? colors.white : colors.onAccent} />
                </View>
              </PressScale>
            </FadeIn>
          ) : null}

          {/* ÖNE ÇIKANLAR */}
          {nudge || highlights.length ? (
            <>
              <FadeIn index={6}>
              <SectionHeader title={tr.home.highlights} />
                <View style={styles.group}>
                  {nudge ? (
                    <HighlightRow icon="bulb" color={colors.accent} title={tr.home.nudgeTitle} text={nudge.text} />
                  ) : null}
                  {highlights.map((h, i) => (
                    <Fragment key={h.id}>
                      {nudge || i > 0 ? <View style={styles.separator} /> : null}
                      <HighlightRow
                        icon={h.icon}
                        color={colors.muted}
                        title={h.title}
                        text={h.text}
                      />
                    </Fragment>
                  ))}
                </View>
              </FadeIn>
            </>
          ) : null}

          {/* SON FİNCANLAR */}
          <FadeIn index={7}>
          <View style={styles.sectionRow}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{tr.home.recent}</Text>
            {list.length > 5 ? (
              <PressScale onPress={() => router.push('/history')} hitSlop={10} scaleTo={0.94}>
                <Text style={styles.link}>{tr.home.seeAll}</Text>
              </PressScale>
            ) : null}
          </View>
            <View style={styles.group}>
              {list.slice(0, 5).map((e, i) => (
                <Fragment key={e.id}>
                  {i > 0 ? <View style={[styles.separator, { marginLeft: 92 }]} /> : null}
                  <CupRow entry={e} plain />
                </Fragment>
              ))}
            </View>
          </FadeIn>
        </>
      )}
        </>
      ) : null}
      {tour && list.length === 0 ? <Tour steps={tourSteps} onDone={(last) => endTour(last)} /> : null}
    </ScrollView>
  );
}

function SectionHeader({ title }: { title: string }) {
  return <Text accessibilityRole="header" style={[styles.sectionTitle, { marginTop: 28, marginBottom: 12 }]}>{title}</Text>;
}

function HighlightRow({ icon, color, title, text }: { icon: Parameters<typeof Icon>[0]['name']; color: string; title: string; text: string }) {
  return (
    <View style={styles.hlRow}>
      {/* Sade kutu: renk yalnızca simgede (kırmızı "düşüş" kutusu alarm gibi görünmesin) */}
      <View style={styles.hlIcon}>
        <Icon name={icon} size={17} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.hlTitle}>{title}</Text>
        <Text style={styles.hlText}>{text}</Text>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 14 },
  date: { ...type.sectionHeader },
  largeTitle: { ...type.largeTitle, marginTop: 2 },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 5,
    marginBottom: 4,
  },
  streakText: { ...type.headline, fontWeight: '700' },
  sectionTitle: { ...type.title2 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 28, marginBottom: 12 },
  link: { ...type.body, color: colors.accentText },
  cardTitle: { ...type.footnote, fontWeight: '600' },
  cardSub: { ...type.footnote, marginTop: 4, lineHeight: 18 },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  chartValue: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: -1 },
  chartValueSmall: { fontSize: 22, fontWeight: '800', color: colors.text },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  goalText: { ...type.subhead, color: colors.text, fontWeight: '600' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.line, marginTop: 8, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  typeCard: { borderWidth: isDark ? 1 : 0, borderColor: '#35291F', 
    marginTop: 12,
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  typeIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  typeName: { ...type.title3, marginTop: 1 },
  banner: { marginTop: 12, borderWidth: isDark ? 1 : 0, borderColor: '#4A3324', backgroundColor: isDark ? '#2E1E15' : colors.black, borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center' },
  bannerTitle: { color: isDark ? colors.text : colors.white, fontSize: 17, fontWeight: '700' },
  bannerSub: { color: isDark ? colors.muted : colors.mutedOnDark, fontSize: 13, marginTop: 4 },
  bannerPlay: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginLeft: 12, paddingLeft: 3 },
  group: { borderWidth: isDark ? 1 : 0, borderColor: '#35291F', backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: 56 },
  hlRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, gap: 12 },
  hlIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  hlTitle: { ...type.footnote, fontWeight: '600' },
  hlText: { ...type.subhead, color: colors.text, marginTop: 1, lineHeight: 20 },
  ctaCard: { backgroundColor: colors.black },
  ctaTitle: { fontSize: 22, fontWeight: '800', color: colors.white },
  ctaBody: { fontSize: 15, color: colors.mutedOnDark, marginTop: 6, lineHeight: 21 },
}));
