/**
 * Ekran üstü ipuçları (yeni kullanıcıya bir kez): ekran kararır, sıradaki öğe aydınlık kalır, yanında kısa açıklama.
 * Öğesi olmayan adım (menü) ekranın altında (iPhone, iPad, Android telefon) ya da solunda (Android tablet) gösterilir.
 * Modal içinde çizilir: Apple'ın kendi alt menüsü de karartmanın altında kalır.
 */
import { useEffect, useState, type RefObject } from 'react';
import { Modal, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../i18n/tr';
import { isWide } from '../lib/contentWidth';
import { colors, fonts } from '../theme';
import { PressScale, haptic } from './motion';

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };
export type TourStep = { target?: RefObject<Measurable | null>; title: string; body: string };
type Rect = { x: number; y: number; w: number; h: number };

const PAD = 8;
const DIM = 'rgba(0,0,0,0.62)';

/** onDone(true): son adımda "İlk fincanımı ekle"; onDone(false): geçildi. */
export function Tour({ steps, onDone }: { steps: TourStep[]; onDone: (finished: boolean) => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const step = steps[i];

  useEffect(() => {
    // Android'de Modal durum çubuğunun altından başlar; ölçüm bir kare sonra
    const id = requestAnimationFrame(() => {
      const t = step?.target?.current;
      if (!t) {
        setRect(null);
        return;
      }
      t.measureInWindow((x, y, w, h) => setRect(w > 0 && h > 0 ? { x: x - PAD, y: y - PAD, w: w + PAD * 2, h: h + PAD * 2 } : null));
    });
    return () => cancelAnimationFrame(id);
  }, [step, width, height]);

  if (!step) return null;
  const last = i === steps.length - 1;
  const next = () => {
    haptic.select();
    if (last) onDone(true);
    else setI(i + 1);
  };

  const side = !step.target && isWide(width); // Android tablet: menü solda
  const balloonW = Math.min(360, width - 32);
  // Balon: öğenin altında yer varsa altında, yoksa üstünde; menü adımında menünün yanında
  let balloon: { left: number; top?: number; bottom?: number };
  if (step.target && rect) {
    const below = rect.y + rect.h + 12;
    const fitsBelow = below + 190 < height - insets.bottom;
    balloon = {
      left: Math.max(16, Math.min(width - balloonW - 16, rect.x + rect.w / 2 - balloonW / 2)),
      ...(fitsBelow ? { top: below } : { bottom: height - rect.y + 12 }),
    };
  } else if (side) balloon = { left: 120, top: Math.max(insets.top + 40, height / 2 - 100) };
  else balloon = { left: (width - balloonW) / 2, bottom: insets.bottom + (Platform.OS === 'ios' ? 96 : 104) };

  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => onDone(false)}>
      {/* Karartma: aydınlatılan öğenin çevresinde dört parça (öğe tıklanamaz, yalnızca gösterilir) */}
      {step.target && rect ? (
        <>
          <View style={[styles.dim, { left: 0, top: 0, right: 0, height: Math.max(0, rect.y) }]} />
          <View style={[styles.dim, { left: 0, top: rect.y + rect.h, right: 0, bottom: 0 }]} />
          <View style={[styles.dim, { left: 0, top: rect.y, width: Math.max(0, rect.x), height: rect.h }]} />
          <View style={[styles.dim, { left: rect.x + rect.w, top: rect.y, right: 0, height: rect.h }]} />
          <View pointerEvents="none" style={[styles.ring, { left: rect.x, top: rect.y, width: rect.w, height: rect.h }]} />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: DIM }]} />
      )}

      <View style={[styles.balloon, { width: balloonW }, balloon]} accessibilityViewIsModal>
        <Text style={styles.count}>{tr.tour.count(i + 1, steps.length)}</Text>
        <Text style={styles.title} accessibilityRole="header">{step.title}</Text>
        <Text style={styles.body}>{step.body}</Text>
        <View style={styles.row}>
          {!last ? (
            <PressScale onPress={() => onDone(false)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.skip}>{tr.tour.skip}</Text>
            </PressScale>
          ) : (
            <View />
          )}
          <PressScale onPress={next} style={styles.nextBtn} scaleTo={0.95} accessibilityRole="button">
            <Text style={styles.nextText}>{last ? tr.tour.done : tr.tour.next}</Text>
          </PressScale>
        </View>
      </View>
      {/* Menü adımı: menünün yönünü gösteren ok */}
      {!step.target ? (
        <Text style={[styles.arrow, side ? { left: 84, top: (balloon.top ?? 0) + 40 } : { left: width / 2 - 12, bottom: insets.bottom + 62 }]}>
          {side ? '◀' : '▼'}
        </Text>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: DIM },
  ring: { position: 'absolute', borderRadius: 18, borderWidth: 2, borderColor: '#F4E3C8' },
  balloon: { position: 'absolute', backgroundColor: colors.card, borderRadius: 20, padding: 18 },
  count: { fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 0.5 },
  title: { fontSize: 20, fontFamily: fonts.heavy, color: colors.text, marginTop: 4 },
  body: { fontSize: 15, color: colors.muted, lineHeight: 21, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  skip: { fontSize: 15, fontWeight: '600', color: colors.muted },
  nextBtn: { backgroundColor: colors.text, borderRadius: 22, paddingHorizontal: 20, paddingVertical: 11 },
  nextText: { fontSize: 15, fontWeight: '700', color: colors.bg },
  arrow: { position: 'absolute', fontSize: 24, color: '#F4E3C8' },
});
