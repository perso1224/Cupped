import { cupDate } from '../lib/cupDay';
import { setDraftOpen } from '../lib/draftOpen';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  BackHandler,
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { usePagePad } from '../lib/contentWidth';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraStep } from '../components/CameraStep';
import { Icon } from '../components/Icon';
import { CLOSE_SIZE, FloatingClose, goBack } from '../components/NavButtons';
import { DetailFields, KB_DONE, formStyles } from '../components/CupDetailFields';
import { LastNote, SugarField } from '../components/TurkishFields';
import { StarInput } from '../components/Stars';
import { FadeIn, Pop, PressScale, animateLayout, haptic } from '../components/motion';
import { Chip, PillButton } from '../components/ui';
import { tr } from '../i18n/tr';
import { classifyPlace, placeKey, placeNameKey } from '../lib/scoring';
import { placeMemory } from '../lib/placeMemory';
import { clearUsual, USUAL_RULES } from '../lib/usual';
import { getEntry, knownPlaces, loadEntries, loadProfile, photoUrl, prepareShrink, preparedPhoto, updateMetrics } from '../lib/storage';
import { dayKey } from '../lib/progress';
import { canAddCups } from '../lib/access';
import { useAccess } from '../lib/useAccess';
import { BACKFILL_DAYS, whenToDate, type When } from '../lib/when';
import { readColorLater } from '../lib/cupColors';
import { createCup, editCup, saveStage, type Where } from '../lib/cupSave';
import { checkCoffeePhoto, coffeeCheckAvailable } from '../lib/coffeeCheckRunner';
import { useProfile } from '../lib/useProfile';
import { useSugar } from '../lib/useSugar';
import { METHODS, type CupEntry, type Grind, type Method, type TasteNote } from '../lib/types';
import { colors, type, themed } from '../theme';
import { LOCALE } from '../i18n/lang';

/** Klavyenin üstündeki "Bitti" çubuğu (sayı klavyesinde ve notta Return tuşu yok). */


export default function NewCup() {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad(); // tablette içerik ortada, kaydırma her yerden
  // Bu ekran açıkken bildirime dokunmak başka ekrana götürmesin (taslak kaybolmasın)
  useEffect(() => {
    setDraftOpen(true);
    return () => setDraftOpen(false);
  }, []);
  // ?edit=<id>: var olan fincanı düzenle (fotoğraf adımı atlanır, alanlar dolu gelir)
  // ?again=<id>: aynı fincandan bir tane daha (yöntem, mekan, menşei ve tarif dolu gelir; fotoğraf yeni)
  // ?when=yesterday: seri kurtarma (ana sayfadaki karttan); tarih "Dün" seçili gelir
  const { edit, again, when: whenParam } = useLocalSearchParams<{ edit?: string; again?: string; when?: string }>();
  const startWhen: When = whenParam === 'yesterday' ? 'yesterday' : 'now';
  // Ücretsiz deneme bittiyse yeni fincan yerine abonelik sayfası (düzenleme serbest)
  const access = useAccess();
  const blocked = !edit && !!access && !canAddCups(access);
  useEffect(() => {
    if (blocked) router.replace('/paywall');
  }, [blocked]);
  const editId = typeof edit === 'string' && edit ? edit : null;
  const againId = !editId && typeof again === 'string' && again ? again : null;
  const [original, setOriginal] = useState<CupEntry | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  /** Yeni çekilen/seçilen fotoğrafın kahve kontrolü (cihaz içi), hangi fotoğrafa ait olduğuyla. */
  const [checked, setChecked] = useState<{ uri: string; result: 'coffee' | 'unsure' | null } | null>(null);
  const photoWidth = useRef<number | undefined>(undefined);
  const seenForm = useRef(false); // yeni fincanda form en az bir kez açıldı mı
  const [step, setStep] = useState<'photo' | 'details'>(editId ? 'details' : 'photo');
  const [method, setMethod] = useState<Method | null>(null);
  // Düzenlemede 'keep' = fincanın kendi tarihi (değiştirilmedi)
  const [when, setWhen] = useState<When | 'keep'>(editId ? 'keep' : startWhen);
  const [photoDay, setPhotoDay] = useState<When | null>(null); // günü galeri fotoğrafının tarihi seçti
  const [where, setWhere] = useState<Where | null>(null);
  const [typed, setTyped] = useState('');
  const [history, setHistory] = useState<CupEntry[]>([]);
  // Tanıtımda seçilen favori yöntem en başta
  const profile = useProfile();
  const fav = profile?.favMethod;
  const methodOrder = fav ? [fav, ...METHODS.filter((m) => m !== fav)] : METHODS;
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  // Detay modu
  const [showDetail, setShowDetail] = useState(false);
  const [notes, setNotes] = useState<TasteNote[]>([]);
  const [origin, setOrigin] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [originPicker, setOriginPicker] = useState(false);
  const [dose, setDose] = useState('');
  const [water, setWater] = useState('');
  const [grind, setGrind] = useState<Grind | null>(null);
  const [note, setNote] = useState('');
  const sugar = useSugar({ history, original, againId, method });

  // En fazla 2 tat: 3.'ye dokununca ilk seçim sessizce düşmesin, kısa bir uyarı çıksın
  const [noteLimit, setNoteLimit] = useState(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
  }, []);
  function toggleNote(n: TasteNote) {
    if (!notes.includes(n) && notes.length >= 2) {
      haptic.medium();
      setNoteLimit(true);
      if (noteTimer.current) clearTimeout(noteTimer.current);
      noteTimer.current = setTimeout(() => setNoteLimit(false), 2500);
      return;
    }
    setNoteLimit(false);
    setNotes((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
  }

  // Kahve kontrol modelini önceden yükle: fotoğraf çekilince sonuç hemen gelsin
  useEffect(() => {
    coffeeCheckAvailable().catch(() => {});
  }, []);

  // Yeni fotoğraf → kahve kontrolü. Kayıt asla engellenmez; sadece not gösterilir.
  useEffect(() => {
    if (!photo || !photoChanged) return;
    let live = true;
    preparedPhoto(photo)
      .then(checkCoffeePhoto)
      .then((result) => {
        if (live) setChecked({ uri: photo, result });
      })
      .catch(() => {}); // kontrol yapılamazsa not gösterilmez; kayıt asla engellenmez
    return () => {
      live = false;
    };
  }, [photo, photoChanged]);

  // Eski fotoğraf (düzenleme) yeniden kontrol edilmez; sonuç sadece şu anki fotoğrafa aitse geçerli
  const photoCheck = photoChanged && photo && checked?.uri === photo ? checked.result : null;

  // H3: ekranın açılışından kayda kadar geçen süre
  const openedAt = useRef(0);
  // Formun kendiliğinden dolan hali (kullanıcı değiştirmediyse Kapat "vazgeç?" diye sormaz)
  const prefill = useRef<{ method: Method | null; where: string; typed: string; origin?: string; dose?: string; water?: string; grind?: Grind | null }>({ method: null, where: 'null', typed: '' });
  useEffect(() => {
    openedAt.current = Date.now();
    loadEntries().then((list) => {
      setHistory(list);
      // Hızlı kayıt: yeni fincanda son kullanılan yöntem ve mekan hazır seçili gelir (değiştirmek tek dokunuş)
      const last = list[0];
      if (editId || againId) return;
      if (!last) {
        // İlk fincan: tanıtımda verilen cevaplar (en sevdiğin yöntem, genelde nerede) hazır seçili gelir
        loadProfile().then((p) => {
          if (!p) return;
          const w0: Where | null = p.usualPlace === 'home' ? { kind: 'home' } : p.usualPlace === 'office' ? { kind: 'office' } : null;
          prefill.current = { method: p.favMethod, where: JSON.stringify(w0), typed: '' };
          setMethod((m) => m ?? p.favMethod);
          setWhere((cur) => cur ?? w0);
        });
        return;
      }
      // Bu saatte açık bir alışkanlık varsa o, yoksa son fincan ("dün" eklemede saat bilinmez: son fincan)
      const usual = startWhen === 'now' ? clearUsual(list, new Date(), USUAL_RULES.formShare) : null;
      const m0 = usual?.method ?? last.method;
      const w: Where | null =
        usual?.where ??
        (last.venueKind === 'home'
          ? { kind: 'home' }
          : last.venueKind === 'office'
            ? { kind: 'office' }
          : last.placeName
            ? { kind: 'place', name: last.placeName }
            : null);
      // Önceden seçilenler "değişiklik" sayılmasın (Kapat'ta boşuna "vazgeçilsin mi?" sorulmasın)
      prefill.current = { method: m0, where: JSON.stringify(w), typed: '' };
      setMethod((m) => m ?? m0);
      setWhere((cur) => cur ?? w);
    });
    if (editId) {
      getEntry(editId).then((e) => {
        if (!e) return goBack();
        setOriginal(e);
        setPhoto(photoUrl(e.photoUri));
        setMethod(e.method);
        setWhere(e.venueKind === 'home' || e.venueKind === 'office' ? { kind: e.venueKind } : { kind: 'place', name: e.placeName ?? '' });
        setNotes(e.notes ?? []);
        setOrigin(e.origin ?? '');
        setDose(e.brew?.doseG ? String(e.brew.doseG) : '');
        setWater(e.brew?.waterMl ? String(e.brew.waterMl) : '');
        setGrind(e.brew?.grind ?? null);
        setNote(e.note ?? '');
        setRating(e.rating ?? null);
        setShowDetail(!!(e.notes?.length || e.origin || e.brew || e.note));
      });
      return;
    }
    if (againId) {
      getEntry(againId).then((e) => {
        if (!e) return;
        const w: Where | null =
          e.venueKind === 'home' || e.venueKind === 'office' ? { kind: e.venueKind } : e.placeName ? { kind: 'place', name: e.placeName } : null;
        const f = {
          origin: e.origin ?? '',
          dose: e.brew?.doseG ? String(e.brew.doseG) : '',
          water: e.brew?.waterMl ? String(e.brew.waterMl) : '',
          grind: e.brew?.grind ?? null,
        };
        prefill.current = { method: e.method, where: JSON.stringify(w), typed: '', ...f };
        setMethod(e.method);
        if (w) setWhere(w);
        setOrigin(f.origin);
        setDose(f.dose);
        setWater(f.water);
        setGrind(f.grind);
        setShowDetail(!!(e.origin || e.brew));
      });
    }
    updateMetrics((m) => {
      m.newOpened += 1;
    }).catch(() => {});
  }, [editId, againId, startWhen]);

  // Seçili mekan her zaman bir çip olarak görünür (yazı kutusunda tekrar edilmez)
  const topPlaces = knownPlaces(history).slice(0, 6);
  const selectedName = where?.kind === 'place' && !typed.trim() ? where.name : null;
  const places =
    selectedName && !topPlaces.some((p) => placeNameKey(p) === placeNameKey(selectedName)) ? [selectedName, ...topPlaces.slice(0, 5)] : topPlaces;

  // Android: klavye açıkken Kaydet çubuğu klavyenin üstüne binmesin, yazı alanına yer kalsın
  // (iPhone'daki gibi klavye kapanınca geri gelir).
  const [kbOpen, setKbOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setKbOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKbOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Android geri tuşu: doğrudan çıkmasın, Kapat ile aynı davransın (girilen bilgi varsa önce sorar).
  const closeRef = useRef<() => void>(() => {});
  const formScroll = useRef<ScrollViewInstance>(null);
  const detailY = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  /** Kapat: bir şey seçildiyse önce sor (tam ekran modalda kaydırarak kapatma yok, tek çıkış burası). */
  function closeNew() {
    // Kayıt sürerken kapatılmasın: kayıt bitince sonuç ekranı yanlış ekranın yerine açılır / iki ekran geri gidilirdi.
    // Kayıt takıldıysa (20 sn "yavaş" uyarısından sonra) çıkılabilir; kayıt arkada biterse gezinme yapılmaz.
    if (savingRef.current) {
      if (!slowRef.current) return;
      abandonedRef.current = true;
      return goBack();
    }
    // Formdan fotoğraf adımına geçildiyse kapat = forma dön (fincan kaybolmasın)
    if ((original || seenForm.current) && step === 'photo') return setStep('details');
    const dirty = original
      ? photoChanged ||
        method !== original.method ||
        JSON.stringify(where) !==
          JSON.stringify(original.venueKind === 'home' || original.venueKind === 'office' ? { kind: original.venueKind } : { kind: 'place', name: original.placeName ?? '' }) ||
        notes.join() !== (original.notes ?? []).join() ||
        origin.trim() !== (original.origin ?? '') ||
        note.trim() !== (original.note ?? '') ||
        dose !== (original.brew?.doseG ? String(original.brew.doseG) : '') ||
        water !== (original.brew?.waterMl ? String(original.brew.waterMl) : '') ||
        grind !== (original.brew?.grind ?? null) ||
        rating !== (original.rating ?? null) ||
        sugar.dirty ||
        when !== 'keep'
      : !!(photo ||
          (method && method !== prefill.current.method) ||
          (where && JSON.stringify(where) !== prefill.current.where) ||
          (typed.trim() && typed.trim() !== prefill.current.typed) ||
          notes.length ||
          origin.trim() !== (prefill.current.origin ?? '') ||
          dose !== (prefill.current.dose ?? '') ||
          water !== (prefill.current.water ?? '') ||
          grind !== (prefill.current.grind ?? null) ||
          note.trim() || rating || sugar.dirty || when !== startWhen);
    if (!dirty) return goBack();
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(original ? tr.capture.discardEditTitle : tr.capture.discardTitle)) goBack();
      return;
    }
    Alert.alert(original ? tr.capture.discardEditTitle : tr.capture.discardTitle, original ? undefined : tr.capture.discardBody, [
      { text: tr.capture.keepEditing, style: 'cancel' },
      { text: tr.capture.discard, style: 'destructive', onPress: goBack },
    ]);
  }

  // Geri tuşu her zaman güncel Kapat'ı çağırsın
  useEffect(() => {
    closeRef.current = closeNew;
  });


  function selectTyped() {
    const name = typed.trim();
    if (name) setWhere({ kind: 'place', name });
  }

  /** Formun şu anki hali (kaydetme fonksiyonlarına verilir). */
  function form(m: Method, w: Where) {
    return {
      method: m,
      where: w,
      notes,
      origin,
      dose,
      water,
      grind,
      note,
      sugar: sugar.value,
      rating,
      when: when === 'keep' ? ('now' as const) : when,
      photo,
      photoWidth: photoWidth.current,
      photoCheck,
      openedAt: openedAt.current,
    };
  }

  // Kayıt 20 sn'de bitmezse uyarı verilir ve kapatmaya izin verilir (takılan kayıtta ekranda hapsolunmasın)
  const slowRef = useRef(false);
  const abandonedRef = useRef(false);
  function startSlowTimer() {
    return setTimeout(() => {
      console.warn('save slow at', saveStage.current);
      slowRef.current = true;
      Alert.alert(tr.capture.saveSlow);
    }, 20000);
  }

  async function save() {
    if (!method || !where || savingRef.current) return;
    // Ekran açıkken deneme bittiyse (ör. gece yarısını geçti) kayıt yerine abonelik sayfası
    if (blocked) {
      router.replace('/paywall');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    // Teşhis: kayıt 20 sn'de bitmezse hangi adımda takıldığı gösterilir (ilk gerçek cihaz denemesinde bir kez takıldı)
    // Yavaş kayıt uyarısı: iç adım adları kullanıcıya gösterilmez (hata ayıklamada konsola yazılır)
    const slow = startSlowTimer();
    let r: Awaited<ReturnType<typeof createCup>> = { ok: false };
    try {
      r = await createCup(form(method, where));
    } finally {
      clearTimeout(slow);
      savingRef.current = false;
      slowRef.current = false;
      setSaving(false);
    }
    if (abandonedRef.current) return; // kullanıcı takılan kayıttan çıktı: başka ekranın yerine gezinme olmasın
    if (!r.ok) {
      Alert.alert(tr.capture.saveError);
      return;
    }
    // Titreşim burada değil: sonuç ekranında damga basarken bir kez gelir
    const extra = {
      ...(r.badges ? { badges: r.badges } : {}),
      ...(r.evolvedFrom && r.evolvedTo ? { evolvedFrom: r.evolvedFrom, evolvedTo: r.evolvedTo } : {}),
    };
    router.replace({ pathname: '/result/[id]', params: { id: r.id, fresh: '1', ...extra } });
    readColorLater(r.id); // renk posteri için; kaydı beklemez, etkilemez
    // Fotoğraf kopyalanamadıysa fincan fotoğrafsız kaydedildi: sessizce kaybolmasın
    if (r.photoLost) Alert.alert(tr.capture.photoLost);
  }

  /** Düzenleme: skor, fincanın kendi tarihindeki geçmişe göre yeniden hesaplanır; kimlik korunur. */
  async function saveEdit(orig: CupEntry) {
    if (!method || !where || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const slow = startSlowTimer();
    let ok: Awaited<ReturnType<typeof editCup>> = false;
    try {
      ok = await editCup(orig, { ...form(method, where), photoChanged, dateChanged: when !== 'keep' });
    } catch {
      ok = false; // beklenmeyen hata form'u "kaydediliyor"da kilitlemesin
    } finally {
      clearTimeout(slow);
      savingRef.current = false;
      slowRef.current = false;
      setSaving(false);
    }
    if (abandonedRef.current) return;
    if (!ok) {
      Alert.alert(tr.capture.saveError);
      return;
    }
    if (ok === 'photoLost') Alert.alert(tr.capture.photoLost);
    haptic.success();
    goBack();
    readColorLater(orig.id); // fotoğraf sonradan eklendiyse ya da değiştiyse (renk zaten biliniyorsa okunmaz)
  }

  // --- 1. adım: fotoğraf (components/CameraStep) ---
  if (step === 'photo') {
    return (
      <CameraStep
        onPhoto={(uri, width, day) => {
          prepareShrink(uri, width); // form doldurulurken küçültülür, kayıt beklemez
          photoWidth.current = width;
          setPhoto(uri);
          setPhotoChanged(true);
          // Dünkü fotoğraf dünkü fincandır; fotoğraf değişirse kendiliğinden seçilen gün geri alınır
          // Seri kurtarmada (?when=yesterday) gün zaten seçili: fotoğraf onu değiştirmez
          if (!original && startWhen === 'now' && (day || photoDay)) {
            if (day || when === photoDay) setWhen(day ?? startWhen);
            setPhotoDay(day ?? null);
          }
          seenForm.current = true;
          setStep('details');
        }}
        onSkip={() => {
          // Yeni fincanda "Fotoğrafsız devam" daha önce çekileni de bırakır (vazgeçmek için Kapat var)
          if (!original) {
            setPhoto(null);
            setPhotoChanged(false);
            // Bırakılan fotoğrafın seçtiği gün de geri alınır
            if (photoDay && when === photoDay) setWhen(startWhen);
            setPhotoDay(null);
          }
          seenForm.current = true;
          setStep('details');
        }}
        onClose={closeNew}
      />
    );
  }

  // Düzenlenen fincanın günü (bugün / dün / daha eski)
  const origDay = original
    ? dayKey(cupDate(original)) === dayKey(new Date())
      ? 'today'
      : dayKey(cupDate(original)) === dayKey(whenToDate('yesterday'))
        ? 'yesterday'
        : 'older'
    : null;

  // --- 2. adım: Nasıl? + Nerede? ---
  const typedKey = placeNameKey(typed);
  const memory =
    !original && where?.kind === 'place' ? placeMemory(history, placeKey({ placeName: where.name, venueKind: classifyPlace(where.name) })) : null;
  return (
    // Android'de klavye formun altındaki alanları örtmesin (iOS'ta ScrollView kendisi ayarlıyor)
    <KeyboardAvoidingView behavior={Platform.OS === 'android' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Fotoğraftan forma geçişte form yumuşakça belirir */}
      <FadeIn style={{ flex: 1 }}>
      <ScrollView showsVerticalScrollIndicator={false}
        ref={formScroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20 + pagePad, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.topRow}>
          {/* Kapat düğmesi aşağıda sabit (sayfayla birlikte kaybolmasın); burada yalnızca yeri */}
          <View style={{ width: CLOSE_SIZE, height: CLOSE_SIZE }} />
          <PressScale onPress={() => setStep('photo')} hitSlop={12} scaleTo={0.96} accessibilityRole="imagebutton" accessibilityLabel={photo ? tr.capture.retake : tr.capture.addPhoto}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.preview} accessible={false} />
            ) : (
              <View style={[styles.preview, styles.previewEmpty]}>
                <Icon name="camera" size={22} color={colors.accentText} />
                <Text style={styles.previewText} maxFontSizeMultiplier={1.2}>{tr.capture.addPhoto}</Text>
              </View>
            )}
          </PressScale>
        </View>

        {photoDay && when === photoDay ? (
          <FadeIn style={styles.notCoffee}>
            <Text accessibilityLiveRegion="polite" style={[styles.notCoffeeBody, { flex: 1, marginTop: 0 }]}>
              {tr.capture.photoDay(whenToDate(photoDay).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }))}
            </Text>
            <PressScale onPress={() => setWhen('now')} hitSlop={12} accessibilityRole="button">
              <Text style={styles.notCoffeeAction}>{tr.capture.photoDayNow}</Text>
            </PressScale>
          </FadeIn>
        ) : null}

        {photoCheck === 'unsure' ? (
          <FadeIn style={styles.notCoffee}>
            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${tr.capture.notCoffee} ${tr.capture.notCoffeeBody}`} style={{ flex: 1 }}>
              <Text style={styles.notCoffeeTitle}>{tr.capture.notCoffee}</Text>
              <Text style={styles.notCoffeeBody}>{tr.capture.notCoffeeBody}</Text>
            </View>
            <PressScale onPress={() => setStep('photo')} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr.capture.retake}>
              <Text style={styles.notCoffeeAction}>{tr.capture.retake}</Text>
            </PressScale>
          </FadeIn>
        ) : null}

        {original ? <Text style={[type.largeTitle, { marginTop: 16 }]}>{tr.capture.editTitle}</Text> : null}
        <Text accessibilityRole="header" style={styles.q}>{tr.capture.how}</Text>
        <View style={formStyles.chips}>
          {methodOrder.map((m) => (
            <Chip key={m} label={tr.methods[m]} selected={method === m} onPress={() => setMethod(m)} />
          ))}
        </View>
        {method === 'turkish' ? <SugarField value={sugar.value} onToggle={sugar.toggle} /> : null}
        {original ? null : <LastNote history={history} method={method} home={where?.kind === 'home'} />}

        <Text accessibilityRole="header" style={styles.q}>{tr.capture.where}</Text>
        <View style={formStyles.chips}>
          <Chip label={tr.capture.home} selected={where?.kind === 'home'} onPress={() => {
              setTyped('');
              setWhere({ kind: 'home' });
            }} />
          <Chip label={tr.capture.office} selected={where?.kind === 'office'} onPress={() => {
              setTyped('');
              setWhere({ kind: 'office' });
            }} />
          {places.map((p) => (
            <Chip
              key={p}
              label={p}
              selected={where?.kind === 'place' && placeNameKey(where.name) === placeNameKey(p)}
              onPress={() => {
                setTyped('');
                setWhere({ kind: 'place', name: p });
              }}
            />
          ))}
        </View>
        <View style={styles.inputRow}>
          <TextInput
              maxFontSizeMultiplier={2}
              inputAccessoryViewID={KB_DONE}
            value={typed}
            onChangeText={(t) => {
              setTyped(t);
              if (t.trim()) setWhere({ kind: 'place', name: t.trim() });
              else if (where?.kind === 'place' && placeNameKey(where.name) === typedKey) setWhere(null);
            }}
            onSubmitEditing={selectTyped}
            accessibilityLabel={tr.capture.where}
            placeholder={tr.capture.placePlaceholder}
            maxLength={80}
            placeholderTextColor={colors.muted}
            returnKeyType="done"
            style={formStyles.input}
          />
          {memory ? (
            <Text style={styles.memory}>
              {memory.best
                ? `${tr.placeMemory.best(tr.methods[memory.best.method])} ${tr.placeMemory.short(memory.best.avg, memory.best.rated)}`
                : `${tr.placeMemory.title}: ${memory.methods.slice(0, 2).map((m) => `${tr.methods[m.method]} ${tr.placeMemory.short(m.avg, m.rated)}`).join(', ')}`}
            </Text>
          ) : null}
          {typed.length >= 60 ? <Text style={formStyles.limitHint}>{tr.capture.placeLimit(typed.length, 80)}</Text> : null}
        </View>

        {/* Kişisel beğeni: isteğe bağlı, skoru etkilemez */}
        {/* Unutulan fincan dün olarak eklenebilir; düzenlemede yanlış güne eklenen fincan düzeltilebilir */}
        <Text accessibilityRole="header" style={formStyles.label}>{tr.capture.whenLabel}</Text>
        <View style={formStyles.chips}>
          {original ? (
            <Chip
              label={origDay === 'today' ? tr.capture.whenToday : origDay === 'yesterday' ? tr.capture.whenYesterdayShort : cupDate(original).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}
              selected={when === 'keep'}
              onPress={() => setWhen('keep')}
            />
          ) : null}
          {/* Düzenlemede fincanın zaten olduğu gün tekrar gösterilmez */}
          {origDay !== 'today' ? (
            <Chip label={original ? tr.capture.whenToday : tr.capture.whenNow} selected={when === 'now'} onPress={() => setWhen('now')} />
          ) : null}
          {origDay !== 'yesterday' ? (
            <Chip label={tr.capture.whenYesterdayShort} selected={when === 'yesterday'} onPress={() => setWhen('yesterday')} />
          ) : null}
          {/* Daha eski günler: "Paz 23" gibi; düzenlenen fincanın kendi günü tekrar gösterilmez */}
          {BACKFILL_DAYS.filter((n) => !original || dayKey(whenToDate(n)) !== dayKey(cupDate(original))).map((n) => (
            <Chip
              key={n}
              label={whenToDate(n).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric' })}
              selected={when === n}
              onPress={() => setWhen(n)}
            />
          ))}
        </View>

        <Text accessibilityRole="header" style={formStyles.label}>{tr.rating.question}</Text>
        <StarInput value={rating} onChange={setRating} />

        <PressScale
          onPress={() => {
            haptic.select();
            animateLayout();
            const opening = !showDetail;
            setShowDetail(opening);
            // Açılınca ayrıntılar görünsün: ekran "Detay ekle" satırına, sabit Kapat düğmesinin altına kayar (alanlar ekranın altında kalmasın)
            if (opening) setTimeout(() => formScroll.current?.scrollTo({ y: Math.max(0, detailY.current - insets.top - CLOSE_SIZE - 24), animated: true }), 260);
          }}
          onLayout={(e) => (detailY.current = e.nativeEvent.layout.y)}
          hitSlop={8}
          scaleTo={0.96}
          accessibilityState={{ expanded: showDetail }}
          style={styles.detailToggle}
        >
          <Icon name={showDetail ? 'chevron-up-circle-outline' : 'add-circle-outline'} size={20} color={colors.accentText} />
          <Text style={styles.detailToggleText}>{showDetail ? tr.capture.hideDetail : tr.capture.addDetail}</Text>
        </PressScale>

        {showDetail ? (
          <FadeIn>
            <DetailFields
              notes={notes}
              onToggleNote={toggleNote}
              noteLimit={noteLimit}
              origin={origin}
              setOrigin={setOrigin}
              originPicker={originPicker}
              setOriginPicker={setOriginPicker}
              method={method}
              dose={dose}
              setDose={setDose}
              water={water}
              setWater={setWater}
              grind={grind}
              setGrind={setGrind}
              note={note}
              setNote={setNote}
            />
          </FadeIn>
        ) : null}
      </ScrollView>
      <FloatingClose onPress={closeNew} top={insets.top + 12} left={20 + pagePad} />
      </FadeIn>

      {kbOpen ? null : (
        <View style={[styles.saveBar, { paddingBottom: insets.bottom + 12, paddingHorizontal: 20 + pagePad }]}>
          {/* Yöntem ve yer seçilip düğme hazır olunca hafifçe zıplar */}
          <Pop trigger={!!method && !!where} skipInitial>
            <PillButton
              label={!method ? tr.capture.chooseMethod : !where ? tr.capture.choosePlace : original ? tr.capture.saveChanges : tr.capture.save}
              onPress={original ? () => saveEdit(original) : save}
              disabled={!method || !where || saving}
            />
          </Pop>
        </View>
      )}

      {Platform.OS === 'ios' ? (
        <InputAccessoryView nativeID={KB_DONE}>
          <View style={styles.kbBar}>
            <PressScale onPress={() => Keyboard.dismiss()} hitSlop={10} scaleTo={0.96}>
              <Text style={styles.kbDone}>{tr.capture.keyboardDone}</Text>
            </PressScale>
          </View>
        </InputAccessoryView>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  previewText: { fontSize: 13, fontWeight: '700', color: colors.accentText },
  preview: { width: 72, height: 72, borderRadius: 16 },
  previewEmpty: { backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.accent, gap: 2 },
  q: { ...type.title2, marginTop: 24, marginBottom: 12 },
  notCoffee: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 14, borderRadius: 16, backgroundColor: colors.accentSoft },
  notCoffeeTitle: { ...type.body, fontWeight: '700', color: colors.text },
  notCoffeeBody: { ...type.footnote, color: colors.muted, marginTop: 2 },
  notCoffeeAction: { ...type.body, fontWeight: '700', color: colors.accentText },
  inputRow: { marginTop: 4 },
  memory: { ...type.footnote, color: colors.muted, marginTop: 8, lineHeight: 18 },
  detailToggle: { marginTop: 24, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailToggleText: { fontSize: 16, fontWeight: '800', color: colors.accentText },
  // Tüm soru başlıkları aynı ailede (Fraunces); ana sorular (Nasıl?, Nerede?) biraz daha büyük
  saveBar: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  kbBar: { flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  kbDone: { fontSize: 16, fontWeight: '800', color: colors.accentText },
}));
