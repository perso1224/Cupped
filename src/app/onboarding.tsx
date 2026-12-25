import { Icon } from '../components/Icon';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, BackHandler, Easing, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale, haptic, reduceMotionNow, screenReaderNow } from '../components/motion';
import { LogoMark } from '../components/LogoMark';
import { usePagePad } from '../lib/contentWidth';
import { Chip, PillButton } from '../components/ui';
import { BRAND } from '../config/brand';
import { FIRST_CUP_FIRST } from '../config/firstRun';
import { tr, upper } from '../i18n/tr';
import {
  clipChars,
  starterPalateTypeId,
  type CupsPerDay,
  type OnboardingAnswers,
  type PalateGoal,
  type UsualPlace,
} from '../lib/onboarding';
import { getPalateType } from '../lib/palate';
import { saveProfile } from '../lib/storage';
import { currentSession } from '../lib/auth';
import { setSurvey, setTourPending } from '../lib/survey';
import { METHODS, NOTES, type TasteNote } from '../lib/types';
import { colors, fonts, themed } from '../theme';
import { Emblem, monogram } from '../components/Emblem';
import { cardTheme } from '../config/palateThemes';


const CUPS: CupsPerDay[] = ['one', 'few', 'many'];
const PLACES: UsualPlace[] = ['home', 'cafe', 'office', 'mixed'];
const GOALS: PalateGoal[] = ['explore', 'brew', 'taste', 'log'];

// 0: hoş geldin · 1-6: sorular · 7: damak tipi önizlemesi.
// Kısa tanıtım (dış inceleme): ilk fincana kadar yalnızca 3 soru. Günde kaç fincan, hedef ve takma ad
// sorulmaz (varsayılanla başlar; hedef ve takma ad Ayarlar'dan değiştirilebilir).
const FLOW = [0, 2, 3, 4, 7];
const QUESTIONS = FLOW.length - 2;

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad();
  const [pos, setPos] = useState(0);
  const step = FLOW[pos];
  const next = () => setPos((p) => Math.min(FLOW.length - 1, p + 1));
  // Otomatik ilerleme: hızlı çift dokunuş soru atlatmasın (tek zamanlayıcı, yalnızca aynı sorudaysa ilerler)
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAuto = () => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = null;
  };
  useEffect(() => clearAuto, []);
  const back = () => {
    clearAuto();
    setPos((p) => Math.max(0, p - 1));
  };
  // Android geri tuşu: önceki soruya döner (ilk sayfada uygulamadan çıkış sistemin işi)
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pos === 0) return false;
      back();
      return true;
    });
    return () => sub.remove();
  });
  const [a, setA] = useState<Partial<OnboardingAnswers>>({ notes: [], nickname: '' });
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotionNow()) {
      fade.setValue(1);
      return;
    }
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [step, fade]);

  function set<K extends keyof OnboardingAnswers>(k: K, v: OnboardingAnswers[K], autoNext = true) {
    haptic.select();
    setA((p) => ({ ...p, [k]: v }));
    // Ekran okuyucu açıkken otomatik geçilmez (ekran habersiz değişmesin); "Devam" düğmesi çıkar
    if (autoNext && !screenReaderNow()) {
      clearAuto();
      const at = pos;
      autoTimer.current = setTimeout(() => setPos((p) => (p === at ? Math.min(FLOW.length - 1, p + 1) : p)), 180);
    }
  }

  const [noteLimit, setNoteLimit] = useState(false);
  function toggleNote(n: TasteNote) {
    const cur = a.notes ?? [];
    if (!cur.includes(n) && cur.length >= 2) {
      // 3. seçim sessizce ilkini düşürmesin: uyarı göster
      haptic.medium();
      setNoteLimit(true);
      return;
    }
    setNoteLimit(false);
    setA((p) => {
      const now = p.notes ?? [];
      return { ...p, notes: now.includes(n) ? now.filter((x) => x !== n) : [...now, n] };
    });
  }

  const answers: OnboardingAnswers = {
    cupsPerDay: a.cupsPerDay ?? 'few',
    usualPlace: a.usualPlace ?? 'mixed',
    favMethod: a.favMethod ?? 'filter',
    notes: a.notes ?? [],
    goal: a.goal ?? 'explore',
    nickname: (a.nickname ?? '').trim(),
  };
  const starterTypeId = starterPalateTypeId(answers);

  const finishing = useRef(false);
  async function finish(toSignIn = false) {
    if (finishing.current) return; // çift dokunuş
    finishing.current = true;
    // Giriş yapılmadıysa cevaplar girişe kadar bekler (gezinme kendiliğinden giriş ekranına geçer); girişten sonra
    // sorulduysa (ya da sıra "önce ilk fincan" ise) profil hemen kaydedilir ve ana sayfada ipuçları başlar (_layout: Stack.Protected).
    const profile = { ...answers, starterTypeId, onboardedAt: new Date().toISOString() };
    try {
      if (currentSession() || (FIRST_CUP_FIRST && !toSignIn)) {
        await setTourPending(true);
        await saveProfile(profile);
        await setSurvey(null);
      } else await setSurvey({ profile });
    } catch {
      finishing.current = false; // tekrar denenebilsin
      Alert.alert(tr.onboarding.saveError);
      return;
    }
    haptic.success();
  }

  let content: React.ReactNode;
  let footer: React.ReactNode = null;

  if (step === 0) {
    content = (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {/* Açılış logosundaki halkalar: tanıtım da uygulamanın kahve kimliğiyle başlasın */}
        <View style={styles.hero}>
          <View style={styles.heroRings}>
            <LogoMark size={120} color="#D98B2B" dot={false} />
          </View>
          <View style={styles.heroDot} />
        </View>
        <Text style={styles.brand}>{BRAND.name}</Text>
        <Text accessibilityRole="header" style={styles.welcomeTitle}>{tr.onboarding.welcomeTitle}</Text>
        <Text style={styles.body}>{tr.onboarding.welcomeBody}</Text>
      </View>
    );
    footer = (
      <>
        <PillButton label={tr.onboarding.start} onPress={next} />
        {!currentSession() ? (
          <PressScale onPress={() => setSurvey({ skip: true })} style={styles.haveAccount} accessibilityRole="button">
            <Text style={styles.haveAccountText}>{tr.onboarding.haveAccount}</Text>
          </PressScale>
        ) : null}
      </>
    );
  } else if (step === 1) {
    content = (
      <Question title={tr.onboarding.cupsQ}>
        {CUPS.map((c) => (
          <Option key={c} label={tr.onboarding.cups[c]} selected={a.cupsPerDay === c} onPress={() => set('cupsPerDay', c)} />
        ))}
      </Question>
    );
  } else if (step === 2) {
    content = (
      <Question title={tr.onboarding.placeQ}>
        {PLACES.map((p) => (
          <Option key={p} label={tr.onboarding.place[p]} selected={a.usualPlace === p} onPress={() => set('usualPlace', p)} />
        ))}
      </Question>
    );
  } else if (step === 3) {
    content = (
      <Question title={tr.onboarding.methodQ}>
        {METHODS.map((m) => (
          <Option key={m} label={tr.methods[m]} selected={a.favMethod === m} onPress={() => set('favMethod', m)} />
        ))}
      </Question>
    );
  } else if (step === 4) {
    content = (
      <Question title={tr.onboarding.notesQ} hint={noteLimit ? tr.onboarding.notesLimit : tr.onboarding.notesHint}>
        <View style={styles.chips}>
          {NOTES.map((n) => (
            <Chip key={n} label={tr.notes[n]} multi selected={(a.notes ?? []).includes(n)} onPress={() => toggleNote(n)} />
          ))}
        </View>
      </Question>
    );
    footer = (
      <PillButton
        label={(a.notes ?? []).length ? tr.onboarding.next : tr.onboarding.skip}
        variant={(a.notes ?? []).length ? 'dark' : 'light'}
        onPress={next}
      />
    );
  } else if (step === 5) {
    content = (
      <Question title={tr.onboarding.goalQ}>
        {GOALS.map((g) => (
          <Option key={g} label={tr.onboarding.goal[g]} selected={a.goal === g} onPress={() => set('goal', g)} />
        ))}
      </Question>
    );
  } else if (step === 6) {
    content = (
      <Question title={tr.onboarding.nickQ} hint={tr.onboarding.nickHint}>
        <TextInput
            maxFontSizeMultiplier={2}
          value={a.nickname}
          onChangeText={(t) => setA((p) => ({ ...p, nickname: clipChars(t, 24) }))}
          accessibilityLabel={tr.onboarding.nickQ}
          placeholder={tr.onboarding.nickPlaceholder}
          placeholderTextColor={colors.muted}
          returnKeyType="done"
          onSubmitEditing={next}
          style={styles.input}
          autoCapitalize="none"
        />
      </Question>
    );
    footer = (
      <PillButton
        label={(a.nickname ?? '').trim() ? tr.onboarding.next : tr.onboarding.skip}
        variant={(a.nickname ?? '').trim() ? 'dark' : 'light'}
        onPress={next}
      />
    );
  } else {
    const type = getPalateType(starterTypeId);
    const th = cardTheme(type.id);
    content = (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {/* Damak Kartı'yla aynı dil: tipin renkleri, damga amblemi, Fraunces başlık */}
        <View style={[styles.revealCard, { backgroundColor: th.bg }]}>
          <Text style={[styles.revealKicker, { color: th.accent }]}>{upper(tr.onboarding.revealKicker)}</Text>
          {answers.nickname ? <Text style={[styles.revealNick, { color: th.muted }]}>{answers.nickname}</Text> : null}
          <View style={{ marginVertical: 14 }}>
            <Emblem size={150} seed={`${answers.nickname}:${type.id}`} cups={0} notes={[]} theme={th} monogram={monogram(type.name)} />
          </View>
          <Text style={[styles.revealName, { color: th.fg }]}>{type.name}</Text>
          <Text style={[styles.revealTagline, { color: th.muted }]}>{type.tagline}</Text>
        </View>
        <Text style={[styles.body, { marginTop: 20 }]}>{tr.onboarding.revealNote}</Text>
      </View>
    );
    footer = (
      <>
        <PillButton label={tr.onboarding.finish} onPress={() => finish()} />
        {/* Giriş ekranı artık araya girmiyor: ilk sayfadaki bağlantıyı kaçıran eski kullanıcı buradan girer */}
        {FIRST_CUP_FIRST && !currentSession() ? (
          <PressScale onPress={() => finish(true)} style={styles.haveAccount} accessibilityRole="button">
            <Text style={styles.haveAccountText}>{tr.onboarding.haveAccount}</Text>
          </PressScale>
        ) : null}
      </>
    );
  }

  // Geri dönülen ve zaten cevaplanmış tek seçimli sorularda "Devam" göster
  const answeredSingle =
    (step === 1 && a.cupsPerDay) || (step === 2 && a.usualPlace) || (step === 3 && a.favMethod) || (step === 5 && a.goal);
  if (!footer && answeredSingle) footer = <PillButton label={tr.onboarding.next} onPress={next} />;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 + pagePad }}>
        {pos >= 1 && pos <= QUESTIONS ? (
          <View style={styles.topRow}>
            <PressScale onPress={back} hitSlop={12} scaleTo={0.92} accessibilityLabel={tr.settings.back}>
              <Icon name="chevron-back" size={26} color={colors.text} />
            </PressScale>
            <View style={styles.progress}>
              <View style={[styles.progressFill, { width: `${(pos / QUESTIONS) * 100}%` }]} />
            </View>
            <Text style={styles.stepText}>{tr.onboarding.step(pos, QUESTIONS)}</Text>
          </View>
        ) : null}
        <Animated.View style={{ flex: 1, opacity: fade }}>
          {/* Büyük yazı boyutunda içerik ekrana sığmazsa kaydırılabilsin */}
          <ScrollView
            key={step}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: 12 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {content}
          </ScrollView>
        </Animated.View>
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

function Question({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, paddingTop: 32 }}>
      <Text accessibilityRole="header" style={styles.q}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={{ marginTop: 24 }}>{children}</View>
    </View>
  );
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} scaleTo={0.985} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={[styles.option, selected && styles.optionOn]}>
      <Text style={[styles.optionText, selected && { color: colors.white }]}>{label}</Text>
    </PressScale>
  );
}

const styles = themed(() => StyleSheet.create({
  hero: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  heroRings: { position: 'absolute', width: 120, height: 120 },
  heroDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.text },
  brand: { fontSize: 24, fontFamily: fonts.heavy, color: colors.accentText },
  welcomeTitle: { fontSize: 42, fontFamily: fonts.heavy, color: colors.text, lineHeight: 48, marginTop: 8 },
  body: { fontSize: 17, color: colors.muted, lineHeight: 25, marginTop: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  haveAccount: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 16, marginTop: 4 },
  haveAccountText: { fontSize: 15, fontWeight: '600', color: colors.muted, textDecorationLine: 'underline' },
  back: { fontSize: 36, fontWeight: '300', color: colors.text, marginTop: -6, width: 28 },
  progress: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden', marginHorizontal: 12 },
  progressFill: { height: 6, backgroundColor: colors.black },
  stepText: { fontSize: 13, fontWeight: '700', color: colors.muted, minWidth: 28, textAlign: 'right' },
  q: { fontSize: 32, fontFamily: fonts.heavy, color: colors.text, lineHeight: 38 },
  hint: { fontSize: 15, color: colors.muted, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  option: {
    minHeight: 60,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  optionOn: { backgroundColor: colors.black, borderColor: colors.black },
  optionText: { fontSize: 17, fontWeight: '700', color: colors.text },
  input: {
    minHeight: 56,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 18,
    fontSize: 18,
    color: colors.text,
  },
  revealCard: { borderRadius: 28, padding: 24, alignItems: 'center' },
  revealKicker: { fontSize: 13, fontWeight: '800', letterSpacing: 1.4 },
  revealNick: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  revealName: { fontSize: 34, fontFamily: fonts.heavy, lineHeight: 40, textAlign: 'center' },
  revealTagline: { fontSize: 16, lineHeight: 23, marginTop: 10, textAlign: 'center' },
}));
