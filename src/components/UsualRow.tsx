import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n/tr';
import { dayKey } from '../lib/progress';
import type { CupEntry } from '../lib/types';
import { lastSugar } from '../lib/turkish';
import { usualNow } from '../lib/usual';
import { canUndo, hideUsual, loadUsualHidden, saveUsual, undoUsual, type UsualSaved } from '../lib/usualSave';
import { colors, type, themed } from '../theme';
import { Icon } from './Icon';
import { animateLayout, FadeIn, haptic, PressScale } from './motion';

/** "Kaydedildi" satırı bu kadar durur; sonra düzeltme fincanın kendi sayfasından yapılır. */
const SAVED_MS = 10 * 60_000;
/** Çift dokunuşun ikincisi, düğmenin yerine gelen "Geri al"a denk gelmesin. */
const UNDO_GUARD_MS = 700;

/** Ana sayfada tek satır: bu saatteki alışılmış kahve tek dokunuşla eklenir, hemen geri alınabilir. */
/** `quiet`: ana sayfada başka bir soru kartı var; öneri susar, az önceki kayıt ve "Geri al" kalır. */
export function UsualRow({ entries, nowMs, quiet = false }: { entries: CupEntry[]; nowMs: number; quiet?: boolean }) {
  const today = dayKey(new Date(nowMs));
  // undefined: henüz okunmadı (kapatılmış satır bir an görünmesin)
  const [hiddenDay, setHiddenDay] = useState<string | null | undefined>(undefined);
  const [saved, setSaved] = useState<UsualSaved | null>(null);
  const [working, setWorking] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    let alive = true;
    void loadUsualHidden().then((d) => alive && setHiddenDay((cur) => cur ?? d ?? null));
    return () => {
      alive = false;
    };
  }, []);

  function hide() {
    animateLayout();
    setHiddenDay(today);
    setSaved(null);
    void hideUsual(today);
  }

  // Fincan düzenlendiyse, silindiyse, ardından başkası eklendiyse ya da üstünden zaman geçtiyse satır kalkar
  if (saved && canUndo(saved, entries) && nowMs - saved.at < SAVED_MS) {
    const { result } = saved;
    const celebrate = !!(result.badges || result.evolvedTo);
    const open = () => {
      if (busy.current) return;
      if (!celebrate) return router.push({ pathname: '/new', params: { edit: result.id } });
      // Yeni rozet ya da damak evrimi: formdan eklenen fincandaki kutlama ekranı açılır
      setSaved(null);
      const extra = {
        ...(result.badges ? { badges: result.badges } : {}),
        ...(result.evolvedFrom && result.evolvedTo ? { evolvedFrom: result.evolvedFrom, evolvedTo: result.evolvedTo } : {}),
      };
      router.push({ pathname: '/result/[id]', params: { id: result.id, fresh: '1', ...extra } });
    };
    const undo = async () => {
      if (busy.current || Date.now() - saved.at < UNDO_GUARD_MS) return;
      busy.current = true;
      setWorking(true);
      const ok = await undoUsual(saved);
      busy.current = false;
      setWorking(false);
      if (!ok) return Alert.alert(tr.usual.undoError);
      haptic.light();
      AccessibilityInfo.announceForAccessibility(tr.usual.undone);
      hide(); // yanlış dokunan kişiye aynı öneri hemen geri gelmesin
    };
    return (
      <FadeIn>
        <View style={styles.row}>
          <Icon name="checkmark-circle" size={22} color={colors.accentText} />
          <View style={styles.text}>
            <Text style={styles.title}>{tr.usual.saved(saved.score)}</Text>
            <PressScale onPress={open} disabled={working} hitSlop={12} accessibilityRole="button" style={styles.linkBox}>
              <Text style={styles.link}>{celebrate ? tr.usual.celebrate : tr.usual.addMore}</Text>
            </PressScale>
          </View>
          <PressScale onPress={() => void undo()} disabled={working} accessibilityRole="button" style={styles.button}>
            <Text style={styles.buttonText}>{tr.usual.undo}</Text>
          </PressScale>
        </View>
      </FadeIn>
    );
  }

  const usual = quiet || hiddenDay === undefined || hiddenDay === today ? null : usualNow(entries, new Date(nowMs));
  if (!usual) return null;
  const where = usual.where.kind === 'home' ? tr.capture.home : usual.where.kind === 'office' ? tr.capture.office : usual.where.name;
  const sugar = usual.method === 'turkish' ? lastSugar(entries) : null;
  const label = [tr.methods[usual.method], ...(sugar ? [tr.turkish.sugar[sugar]] : []), where].join(' · ');
  const add = async () => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    const s = await saveUsual(usual, sugar);
    busy.current = false;
    setWorking(false);
    if (!s) return Alert.alert(tr.capture.saveError);
    haptic.success();
    AccessibilityInfo.announceForAccessibility(tr.usual.saved(s.score));
    animateLayout();
    // Koruma süresi düğmenin göründüğü andan sayılır (yavaş telefonda kayıt uzun sürebilir)
    setSaved({ ...s, at: Date.now() });
  };
  return (
    <FadeIn>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text style={styles.title}>{tr.usual.title}</Text>
          <Text style={styles.sub}>{label}</Text>
        </View>
        <PressScale onPress={() => void add()} disabled={working} accessibilityRole="button" accessibilityLabel={tr.usual.addLabel(label)} style={styles.button}>
          <Text style={styles.buttonText}>{tr.usual.add}</Text>
        </PressScale>
        <PressScale onPress={hide} disabled={working} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr.usual.hide} style={styles.close}>
          <Icon name="close" size={18} color={colors.muted} />
        </PressScale>
      </View>
    </FadeIn>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, minHeight: 64, paddingVertical: 10, paddingLeft: 16, paddingRight: 10, backgroundColor: colors.card, borderRadius: 18 },
  text: { flex: 1 },
  title: { ...type.subhead, fontWeight: '600', color: colors.text },
  sub: { ...type.footnote, color: colors.muted, marginTop: 1 },
  linkBox: { alignSelf: 'flex-start', marginTop: 2 },
  link: { ...type.footnote, fontWeight: '700', color: colors.accentText },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  buttonText: { ...type.subhead, fontWeight: '700', color: colors.text },
  close: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
}));
