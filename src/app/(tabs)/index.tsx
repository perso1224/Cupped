import { router, useFocusEffect } from 'expo-router';
import { withThemeScope } from '../../components/ThemeScope';
import { useContentSize, usePagePad } from '../../lib/contentWidth';
import { TRIAL_WARN_DAYS } from '../../lib/access';
import { useAccess } from '../../lib/useAccess';
import { needsBackupNudge } from '../../lib/metrics';
import { useSession } from '../../lib/auth';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Tour, type TourStep } from '../../components/Tour';
import { isTourPending, setTourPending } from '../../lib/survey';
import { Alert, AppState, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CupRow } from '../../components/CupRow';
import { Icon } from '../../components/Icon';
import { WeekChart } from '../../components/WeekChart';
import { WeekStrip } from '../../components/WeekStrip';
import { Bean, CupGauge } from '../../components/coffee';
import { Pager } from '../../components/dashboard';
import { FadeIn, GrowBar, Pop, PressScale, animateLayout, haptic, useAnimatedRemovals, useIntroDone } from '../../components/motion';
import { Card, PillButton } from '../../components/ui';
import { WEEKLY, WRAPPED_RULES } from '../../config/scoring.config';
import { tr, upper } from '../../i18n/tr';
import { agoLabel, caffeineToday, dailyNudge, levelProgress, weekPartAverages } from '../../lib/home';
import { insights } from '../../lib/insights';
import { computePalateTypeId, getPalateType } from '../../lib/palate';
import { addDays, currentStreak, dayKey, discoveriesIn, inRange, periodRange, startOfWeek, wallBanner, weekDots, weekStrip, longestStreak, noteShares, favorites, rescuableStreak } from '../../lib/progress';
import { setReminderEnabled } from '../../lib/reminders';
import { CuppedWidget } from '../../../modules/cupped-widget';
import { timeLabel } from '../../lib/settings';
import { updateMetrics } from '../../lib/storage';
import { useEntries } from '../../lib/useEntries';
import { useMetrics } from '../../lib/useMetrics';
import { useProfile } from '../../lib/useProfile';
import { useSettings } from '../../lib/useSettings';
import { colors, fonts, isDark, tint, type, themed } from '../../theme';
import { useTabBarSpace, useTabScrollRef } from '../../components/TabBar';

/**
 * Ana sayfa "Özet". Bugün kafe menü tahtası gibi tek kartta (skor + noktalı satırlar).
 * Bugün · Bu Hafta · Öne Çıkanlar · Son Fincanlar
 */
export default withThemeScope(Home);

function Home() {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad(); // tablette içerik ortada, kaydırma her yerden
  const { width: screenW } = useContentSize();
  // Küçük ekranda iki düğme yan yana sığmıyor (yazı iki satıra kayıyordu): alt alta
  const narrow = screenW < 360;
  const tabSpace = useTabBarSpace();
  const scrollRef = useTabScrollRef();
  const introDone = useIntroDone();
  const entries = useAnimatedRemovals(useEntries()); // silinen fincan "Son fincanlar"dan kayarak çıkar
  const list = useMemo(() => entries ?? [], [entries]);
  const profile = useProfile();
  const settings = useSettings();
  const [metrics, reloadMetrics] = useMetrics();
  // Sekmeye her dönüşte yeniden çizilsin: "son fincan … önce" ve gün değişimi güncel kalsın
  // (fincan listesi bellekten aynı geldiği için başka türlü yeniden çizilmez)
  const [nowMs, setNowMs] = useState(0);
  useFocusEffect(useCallback(() => setNowMs(Date.now()), []));
  // Ana sayfa açıkken uygulama arka plandan dönerse (ör. ertesi gün) de yenilensin
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setNowMs(Date.now());
    });
    return () => sub.remove();
  }, []);
  const todayKey = dayKey(new Date());
  const session = useSession();
  const access = useAccess();

  // Yeni kullanıcı (anket → giriş sonrası): ekran üstü ipuçları bir kez, sonra ilk fincan ekranı
  const streakRef = useRef<ComponentRef<typeof View>>(null);
  const weekRef = useRef<ComponentRef<typeof View>>(null);
  const ctaRef = useRef<ComponentRef<typeof View>>(null);
  const [tour, setTour] = useState(false);
  useEffect(() => {
    if (!introDone) return;
    let alive = true;
    // Kartlar yerleşsin (giriş animasyonu) sonra başlasın
    const t = setTimeout(() => {
      isTourPending().then((v) => alive && v && setTour(true));
    }, 900);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [introDone]);
  const tourSteps: TourStep[] = [
    { target: streakRef, title: tr.tour.streakTitle, body: tr.tour.streakBody },
    { target: weekRef, title: tr.tour.weekTitle, body: tr.tour.weekBody },
    { target: ctaRef, title: tr.tour.addTitle, body: tr.tour.addBody },
    { title: tr.tour.menuTitle, body: tr.tour.menuBody },
  ];
  async function endTour(openNew: boolean) {
    setTour(false);
    await setTourPending(false).catch(() => {});
    if (openNew) router.push('/new');
  }

  // Tüm geçmişe bakan hesaplar yalnızca fincanlar ya da gün değişince yapılır (her çizimde değil;
  // binlerce fincanda ana sayfa akıcı kalsın).
  const model = useMemo(() => {
    const at = new Date();
    const ws = startOfWeek(at);
    const todays = list.filter((e) => dayKey(new Date(e.createdAt)) === todayKey);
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
      typeId: list.length ? computePalateTypeId(list) : null,
      wall: wallBanner(list, at),
      longest: longestStreak(list),
      notesMap: noteShares(list).slice(0, 4),
      fav: favorites(list),
    };
  }, [list, todayKey]);
  const { rescue, todays, bestToday, streak, weekEntries, discoveries, parts, caffeine, level, nudge, wall, longest, notesMap, fav } = model;
  const todayScore = bestToday?.score ?? 0;
  const highlights = model.insights.filter((h) => settings.showCaffeine || h.id !== 'caffeine').slice(0, 3);
  const now = new Date();
  const type_ = model.typeId ? getPalateType(model.typeId) : profile ? getPalateType(profile.starterTypeId) : null;
  const askReminder = !!metrics && metrics.reminderEnabled === null && list.length >= 2;
  // Yedek hatırlatması: 10+ fincan ve 30 gündür yedek yok (hatırlatma sorusuyla aynı anda çıkmaz)
  // Yedek hatırlatması artık gerekmiyor: fincanlar hesapta saklanıyor
  // Hesapsız kullanan: 10+ fincandan sonra ayda en fazla bir kez "hesabında sakla" önerisi
  const askBackup = !session && !!metrics && !askReminder && needsBackupNudge(metrics, list.length, now);
  // Widget tanıtımı: yalnızca widget'ı olan derlemelerde, 3. fincandan sonra, bir kez (diğer sorularla aynı anda çıkmaz)
  const showWidgetPromo = !!CuppedWidget && !!metrics && !askReminder && !askBackup && !metrics.widgetPromoDone && list.length >= 3;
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
  const dateLabel = upper(now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }));

  async function answerReminder(yes: boolean) {
    animateLayout();
    if (yes) {
      const ok = await setReminderEnabled(true);
      if (!ok) Alert.alert(tr.profile.reminderDenied);
      else Alert.alert(tr.profile.reminderOn(timeLabel(settings.reminderHour, settings.reminderMinute)));
    } else {
      await updateMetrics((m) => {
        m.reminderEnabled = false;
      }).catch(() => {});
    }
    reloadMetrics();
  }

  // Damak Özeti afişi: ayın ilk 7 gününde geçen ayın özeti (asıl "Wrapped anı"), sonra bu ayın özeti.
  const banner = (() => {
    const label = (d: Date) => {
      const m = d.toLocaleDateString('tr-TR', { month: 'long' });
      return m.charAt(0).toLocaleUpperCase('tr-TR') + m.slice(1);
    };
    const prev = periodRange('month', -1, now);
    if (now.getDate() <= 7 && list.some((e) => inRange(e, prev.start, prev.end))) {
      return { offset: -1, title: tr.wrapped.bannerMonth(label(prev.start)) };
    }
    const cur = periodRange('month', 0, now);
    if (list.filter((e) => inRange(e, cur.start, cur.end)).length >= WRAPPED_RULES.minCupsForBanner) {
      return { offset: 0, title: tr.wrapped.bannerMonthSoFar(label(cur.start)) };
    }
    return null;
  })();

  const over = caffeine.mg > settings.caffeineRef;
  // Son fincandan bu yana geçen süre her çizimde (önbelleğe alınmaz)
  const lastAt = list.reduce<string | null>((m, e) => (!m || e.createdAt > m ? e.createdAt : m), null);
  const minutesSinceLast = lastAt && nowMs ? Math.max(0, Math.round((Math.max(nowMs, Date.parse(lastAt)) - Date.parse(lastAt)) / 60000)) : null;
  const pageW = screenW - 40;

  // Ana sayfanın kaydırmalı "menü tahtası": en fazla 5 sayfa, hepsi aynı koyu kahve zeminde.
  const todayPage = (
    <View key="today" style={styles.board}>
      <View style={styles.boardTop}>
        <CupGauge size={104} fraction={todays.length ? todayScore / 100 : 0} onDark={isDark} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={styles.boardKicker}>{upper(todays.length > 1 ? tr.home.todayBest : tr.home.todayScore)}</Text>
          <Text style={styles.boardScore}>{todays.length ? todayScore : '–'}</Text>
          {bestToday ? null : <Text style={styles.boardSub}>{tr.home.noCupToday}</Text>}
        </View>
      </View>
      <View style={styles.boardRule} />
      <MenuLine color={tint.amber} label={tr.home.effortWeek} value={`+${parts.effort.avg}`} />
      <MenuLine color={tint.cherry} label={tr.home.discoveryWeek} value={`+${parts.discovery.avg}`} />
      <MenuLine color={sageOnDark()} label={tr.home.depthWeek} value={`+${parts.depth.avg}`} />
    </View>
  );

  const caffeinePage = (
    <View key="caffeine" style={styles.board}>
      <Text style={styles.boardKicker}>{upper(tr.home.caffeineToday)}</Text>
      <Text style={styles.boardScore}>
        {caffeine.mg}
        <Text style={styles.boardUnit}> mg</Text>
      </Text>
      <View style={styles.boardTrack}>
        <View
          style={[
            styles.boardFill,
            { width: `${Math.min(1, caffeine.mg / settings.caffeineRef) * 100}%`, backgroundColor: over ? tint.cherry : tint.amber },
          ]}
        />
      </View>
      {over ? <Text style={[styles.boardSub, { color: tint.cherry, fontWeight: '700' }]}>{tr.home.caffeineOver}</Text> : null}
      <Text style={styles.boardSub}>{tr.home.caffeineRef(settings.caffeineRef)}</Text>
      {/* Gün çizgisi: bugünkü kahveler saatine göre (06:00–24:00) */}
      <View style={styles.timeline}>
        <View style={styles.timelineLine} />
        {todays.map((e) => {
          const d = new Date(e.createdAt);
          const h = d.getHours() + d.getMinutes() / 60;
          return <View key={e.id} style={[styles.timelineDot, { left: `${Math.max(0, Math.min(1, (h - 6) / 18)) * 100}%` }]} />;
        })}
      </View>
      <View style={styles.timelineLabels}>
        {['06', '12', '18', '24'].map((t) => (
          <Text key={t} style={styles.timelineLabel}>
            {t}
          </Text>
        ))}
      </View>
      <MenuLine color={tint.amber} label={tr.home.cupsToday} value={`${caffeine.cups} fincan`} />
      <MenuLine color={tint.cherry} label={tr.home.lastCup} value={minutesSinceLast === null ? '—' : tr.home.ago(agoLabel(minutesSinceLast))} />
    </View>
  );

  const streakPage = (
    <View key="streak" style={styles.board}>
      <View style={styles.boardTop}>
        <Bean size={64} color={BOARD.bean} line={isDark ? BOARD.text : colors.onColor} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={styles.boardKicker}>{upper(tr.home.board.streak)}</Text>
          <Text style={styles.boardScore}>
            {streak}
            <Text style={styles.boardUnit}> {tr.home.board.days}</Text>
          </Text>
          <Text style={styles.boardSub}>{todays.length ? tr.home.board.streakDone : streak > 0 ? tr.home.board.streakKeep : tr.home.board.streakStart}</Text>
        </View>
      </View>
      <View style={styles.boardRule} />
      <View style={styles.weekDots}>
        {weekDots(list, now).map((d, i) => (
          <View key={d.key} style={{ alignItems: 'center', gap: 4 }}>
            <Text style={[styles.timelineLabel, d.isToday && { color: BOARD.text }]}>{tr.weekdaysShort[i]}</Text>
            <View style={[styles.weekDot, d.done && styles.weekDotOn, d.isToday && styles.weekDotToday]} />
          </View>
        ))}
      </View>
      <MenuLine color={tint.amber} label={tr.home.board.longest} value={`${longest} ${tr.home.board.days}`} />
    </View>
  );

  const tastePage = (
    <View key="taste" style={styles.board}>
      <Text style={styles.boardKicker}>{upper(tr.home.board.taste)}</Text>
      {notesMap.length ? (
        <View style={{ marginTop: 10, gap: 12 }}>
          {notesMap.map((n, i) => (
            <View key={n.note}>
              <View style={styles.noteHead}>
                <Text style={styles.menuLabel}>{tr.notes[n.note]}</Text>
                <Text style={styles.menuValue}>%{n.pct}</Text>
              </View>
              <View style={styles.boardTrack}>
                <View style={[styles.boardFill, { width: `${n.pct}%`, backgroundColor: NOTE_COLORS[i] }]} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[styles.boardSub, { marginTop: 10, lineHeight: 20 }]}>{tr.home.board.tasteEmpty}</Text>
      )}
    </View>
  );

  const favPage = (
    <View key="fav" style={styles.board}>
      <Text style={styles.boardKicker}>{upper(tr.home.board.favorites)}</Text>
      {fav.part && list.length >= 3 ? <Text style={styles.boardTitle}>{tr.home.board.hourType(fav.part)}</Text> : null}
      <View style={styles.boardRule} />
      <MenuLine color={tint.cherry} label={tr.home.board.place} value={fav.place ?? '—'} />
      {fav.loved ? <MenuLine color={STAR_COLOR} label={tr.home.board.loved} value={`${fav.loved.name} ${tr.rating.avg(fav.loved.avg)}`} /> : null}
      <MenuLine color={tint.amber} label={tr.home.board.method} value={fav.method ? tr.methods[fav.method] : '—'} />
      <MenuLine color={sageOnDark()} label={tr.home.board.bean} value={fav.origin ?? '—'} />
      <MenuLine color={BOARD.muted} label={tr.home.board.hour} value={fav.hour !== null ? `${String(fav.hour).padStart(2, '0')}:00` : '—'} />
    </View>
  );

  const pages = [todayPage, ...(settings.showCaffeine ? [caffeinePage] : []), streakPage, tastePage, favPage];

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
            <Pager key={pages.length} width={pageW} pages={pages} />
          </FadeIn>

          {/* Abonelik: deneme bitmek üzere ya da bitti (abonelik açıkken) */}
          {access && (access.kind === 'expired' || (access.kind === 'trial' && access.until && access.daysLeft <= TRIAL_WARN_DAYS)) ? (
            <FadeIn index={2}>
            <Card style={{ marginTop: 14 }}>
              <View style={styles.inlineTitle}>
                <Icon name="sparkles" size={18} color={tint.amber} />
                <Text style={styles.cardTitleDark}>
                  {access.kind === 'trial' ? tr.premium.trialTitle(access.daysLeft) : tr.premium.expiredTitle}
                </Text>
              </View>
              <Text style={styles.cardSub}>{access.kind === 'trial' ? tr.premium.trialBody : tr.premium.expiredBody}</Text>
              <View style={styles.btnRow}>
                <PillButton label={tr.premium.trialCta} onPress={() => router.push('/paywall')} style={narrow ? styles.btnFull : styles.btnPrimary} />
              </View>
            </Card>
            </FadeIn>
          ) : null}

          {/* Seri kurtarma: dün boş kaldıysa bugün dünkü fincan eklenerek seri sürer (deneme ve abonelikte açık; deneme bitince yeni fincan zaten aboneliğe bağlı) */}
          {rescue > 0 ? (
            <FadeIn index={2}>
            <Card style={{ marginTop: 14 }}>
              <View style={styles.inlineTitle}>
                <Bean size={18} color={tint.espresso} />
                <Text style={styles.cardTitleDark}>{tr.streakRescue.title}</Text>
              </View>
              <Text style={styles.cardSub}>{tr.streakRescue.body(rescue)}</Text>
              <View style={styles.btnRow}>
                <PillButton label={tr.streakRescue.button} onPress={() => router.push('/new?when=yesterday')} style={narrow ? styles.btnFull : styles.btnPrimary} />
              </View>
            </Card>
            </FadeIn>
          ) : null}

          {askBackup ? (
            <FadeIn index={2}>
            <Card style={{ marginTop: 14 }}>
              <View style={styles.inlineTitle}>
                <Icon name="cloud-upload" size={18} color={tint.sky} />
                <Text style={styles.cardTitleDark}>{tr.homePrompt.backupTitle}</Text>
              </View>
              <Text style={styles.cardSub}>{tr.homePrompt.backupBody}</Text>
              <View style={narrow ? styles.btnCol : styles.btnRow}>
                <PillButton label={tr.homePrompt.backupLater} variant="light" onPress={() => answerBackup(false)} style={narrow ? styles.btnFull : styles.btnSecondary} />
                <PillButton label={tr.homePrompt.backupYes} onPress={() => answerBackup(true)} style={narrow ? styles.btnFull : styles.btnPrimary} />
              </View>
            </Card>
            </FadeIn>
          ) : null}

          {askReminder ? (
            <FadeIn index={2}>
            <Card style={{ marginTop: 14 }}>
              <View style={styles.inlineTitle}>
                <Icon name="notifications" size={18} color={tint.cherry} />
                <Text style={styles.cardTitleDark}>{tr.homePrompt.reminderTitle}</Text>
              </View>
              <Text style={styles.cardSub}>{tr.homePrompt.reminderBody}</Text>
              <View style={narrow ? styles.btnCol : styles.btnRow}>
                <PillButton label={tr.homePrompt.no} variant="light" onPress={() => answerReminder(false)} style={narrow ? styles.btnFull : styles.btnSecondary} />
                <PillButton label={tr.homePrompt.yes} onPress={() => answerReminder(true)} style={narrow ? styles.btnFull : styles.btnPrimary} />
              </View>
            </Card>
            </FadeIn>
          ) : null}

          {showWidgetPromo ? (
            <FadeIn index={2}>
              <Card style={{ marginTop: 14 }}>
                <View style={styles.inlineTitle}>
                  <Icon name="apps" size={18} color={tint.amber} />
                  <Text style={styles.cardTitleDark}>{tr.widgetPromo.title}</Text>
                </View>
                <Text style={styles.cardSub}>{Platform.OS === 'ios' ? tr.widgetPromo.ios : tr.widgetPromo.android}</Text>
                <View style={styles.btnRow}>
                  <PillButton label={tr.widgetPromo.ok} onPress={closeWidgetPromo} style={narrow ? styles.btnFull : styles.btnPrimary} />
                </View>
              </Card>
            </FadeIn>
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
                    <Text style={styles.cardTitle}>{list.length < 5 ? tr.home.palateGuess(list.length) : tr.home.palateType}</Text>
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
                      {level.next ? tr.home.levelLine(level.level, level.xp, level.next, level.toNext) : tr.home.levelTopXp(level.level, level.xp)}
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
                router.push({ pathname: '/wrapped', params: { period: 'month', offset: String(banner.offset) } });
              }}
              scaleTo={0.97}
              style={styles.banner}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>{banner.title}</Text>
                <Text style={styles.bannerSub}>{tr.wrapped.bannerSub}</Text>
              </View>
              <View style={styles.bannerPlay}>
                <Icon name="play" size={20} color={colors.black} />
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
                style={[styles.banner, { backgroundColor: tint.espresso }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bannerTitle, { color: colors.onEspresso }]}>
                    {wall.kind === 'building' ? tr.wall.bannerBuilding(wall.year) : tr.wall.bannerDone(wall.year)}
                  </Text>
                  <Text style={[styles.bannerSub, { color: colors.onEspresso, opacity: 0.78 }]}>
                    {wall.kind === 'building' ? tr.wall.bannerBuildingSub(wall.daysLeft) : tr.wall.bannerDoneSub}
                  </Text>
                </View>
                <View style={styles.bannerPlay}>
                  <Icon name="grid" size={18} color={colors.black} />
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

/** Menü tahtası renkleri: koyu kahve zemin, krem yazı. Tema değişse de sabit. */
/**
 * Tahta renkleri: açık temada beyaz kart + koyu yazı (eski açık görünüm),
 * koyu temada koyu kahve zemin + krem yazı.
 */
const BOARD = themed(() => isDark
  ? { bg: '#2B1A12', text: '#F6EBDD', muted: '#CDBBA6', rule: 'rgba(246,235,221,0.18)', track: 'rgba(246,235,221,0.14)', faint: 'rgba(246,235,221,0.25)', bean: '#7A4A2A' }
  : { bg: colors.card, text: colors.text, muted: colors.muted, rule: colors.line, track: colors.line, faint: colors.line, bean: tint.espresso });
const sageOnDark = () => (isDark ? '#8FB08A' : tint.sage);
const STAR_COLOR = '#E3A43A';
const NOTE_COLORS = ['#D98B2B', '#C9604C', '#8FB08A', '#B99A7A'];

/** Kafe menüsü satırı: renkli nokta, ad, noktalı çizgi, değer. */
function MenuLine({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <View style={styles.menuLine} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={[styles.menuDot, { backgroundColor: color }]} />
      <Text style={styles.menuLabel}>{label}</Text>
      {/* Menü noktaları: çizgiyle çizilir (yazıyla çizilince bazı ekranlarda sonda "…" çıkıyordu) */}
      <View style={styles.menuLeader} />
      <Text style={styles.menuValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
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
  btnRow: { flexDirection: 'row', marginTop: 12, gap: 8 },
  btnCol: { marginTop: 12, gap: 8, flexDirection: 'column-reverse' },
  btnSecondary: { flex: 1, height: 46 },
  btnPrimary: { flex: 2, height: 46 },
  btnFull: { height: 46 },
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
  board: {
    backgroundColor: BOARD.bg,
    borderRadius: 24,
    padding: 18,
    flex: 1, // kaydırmalı sayfalar aynı yükseklikte
    minHeight: 300,
    shadowColor: '#2B1A12',
    shadowOpacity: isDark ? 0.18 : 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: isDark ? 0 : 3, // Android gölgesi
  },
  boardTop: { flexDirection: 'row', alignItems: 'center' },
  boardKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: BOARD.muted },
  boardScore: { fontSize: 56, fontFamily: fonts.heavy, color: BOARD.text, marginTop: 2 },
  boardSub: { fontSize: 14, color: BOARD.muted, marginTop: 2 },
  boardRule: { height: 1, backgroundColor: BOARD.rule, marginTop: 16, marginBottom: 6 },
  boardUnit: { fontSize: 20, fontFamily: fonts.semibold, color: BOARD.muted },
  boardTitle: { fontSize: 24, fontFamily: fonts.display, color: BOARD.text, marginTop: 6 },
  boardTrack: { height: 8, borderRadius: 4, backgroundColor: BOARD.track, overflow: 'hidden', marginTop: 8 },
  boardFill: { height: 8, borderRadius: 4 },
  timeline: { height: 16, marginTop: 18, justifyContent: 'center' },
  timelineLine: { height: 2, backgroundColor: BOARD.faint, borderRadius: 1 },
  timelineDot: { position: 'absolute', width: 12, height: 12, borderRadius: 6, marginLeft: -6, backgroundColor: '#D98B2B', borderWidth: 2, borderColor: BOARD.bg },
  timelineLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, marginBottom: 6 },
  timelineLabel: { fontSize: 11, fontWeight: '600', color: BOARD.muted },
  weekDots: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  weekDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: BOARD.faint },
  weekDotOn: { backgroundColor: '#D98B2B', borderColor: '#D98B2B' },
  weekDotToday: { borderColor: BOARD.text, borderWidth: 2 },
  noteHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  menuLine: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  menuDot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  menuLabel: { fontSize: 15, fontWeight: '600', color: BOARD.text },
  // Tüm kenarlı ince kutu: iOS tek kenarda noktalı çizgiyi desteklemiyor
  menuLeader: { flex: 1, height: 1, marginHorizontal: 8, marginTop: 6, borderWidth: 1, borderRadius: 1, borderStyle: 'dotted', borderColor: BOARD.muted, opacity: 0.5 },
  menuValue: { fontSize: 17, fontFamily: fonts.display, color: BOARD.text, maxWidth: '55%', flexShrink: 1 },
  cardTitle: { ...type.footnote, fontWeight: '600' },
  cardTitleDark: { ...type.headline },
  cardSub: { ...type.footnote, marginTop: 4, lineHeight: 18 },
  inlineTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  chartValue: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: -1 },
  chartValueSmall: { fontSize: 22, fontWeight: '800', color: colors.text },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  goalText: { ...type.subhead, color: colors.text, fontWeight: '600' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.line, marginTop: 8, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  typeCard: {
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
  banner: { marginTop: 12, backgroundColor: colors.black, borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center' },
  bannerTitle: { color: colors.white, fontSize: 17, fontWeight: '700' },
  bannerSub: { color: colors.mutedOnDark, fontSize: 13, marginTop: 4 },
  bannerPlay: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginLeft: 12, paddingLeft: 3 },
  group: { backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: 56 },
  hlRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, gap: 12 },
  hlIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  hlTitle: { ...type.footnote, fontWeight: '600' },
  hlText: { ...type.subhead, color: colors.text, marginTop: 1, lineHeight: 20 },
  ctaCard: { backgroundColor: colors.black },
  ctaTitle: { fontSize: 22, fontWeight: '800', color: colors.white },
  ctaBody: { fontSize: 15, color: colors.mutedOnDark, marginTop: 6, lineHeight: 21 },
}));
