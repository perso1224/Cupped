import { Text, TextInput, View, StyleSheet } from 'react-native';
import { Icon } from './Icon';
import { OriginPicker } from './OriginPicker';
import { PressScale, haptic } from './motion';
import { Chip } from './ui';
import { tr } from '../i18n/tr';
import { brewRatio } from '../lib/progress';
import { parseNum } from '../lib/cupSave';
import { GRINDS, NOTES, type Grind, type Method, type TasteNote } from '../lib/types';
import { colors, fonts, type, themed } from '../theme';

/** iPhone klavyesinin üstündeki "Bitti" çubuğunun kimliği (fincan formundaki tüm yazı alanları). */
export const KB_DONE = 'cupped-kb-done';

/**
 * Fincan formunun isteğe bağlı "Ayrıntı ekle" bölümü: tat notları, menşei, tarif (doz/su, oran), öğütme, not.
 * Durum fincan formunda (app/new.tsx) tutulur; burada yalnızca çizilir.
 */
export function DetailFields({
  notes,
  onToggleNote,
  noteLimit,
  origin,
  setOrigin,
  originPicker,
  setOriginPicker,
  method,
  dose,
  setDose,
  water,
  setWater,
  grind,
  setGrind,
  note,
  setNote,
}: {
  notes: TasteNote[];
  onToggleNote: (n: TasteNote) => void;
  noteLimit: boolean;
  origin: string;
  setOrigin: (v: string) => void;
  originPicker: boolean;
  setOriginPicker: (v: boolean) => void;
  method: Method | null;
  dose: string;
  setDose: (v: string) => void;
  water: string;
  setWater: (v: string) => void;
  grind: Grind | null;
  setGrind: (v: Grind | null) => void;
  note: string;
  setNote: (v: string) => void;
}) {
  return (
    <>
    <Text style={formStyles.detailHint}>{tr.capture.detailHint}</Text>

    <Text accessibilityRole="header" style={formStyles.label}>{tr.capture.notesLabel}</Text>
    <View style={formStyles.chips}>
      {NOTES.map((n) => (
        <Chip key={n} multi label={tr.notes[n]} selected={notes.includes(n)} onPress={() => onToggleNote(n)} />
      ))}
    </View>
    {noteLimit ? <Text style={formStyles.limitHint}>{tr.onboarding.notesLimit}</Text> : null}

    <Text accessibilityRole="header" style={formStyles.label}>{tr.capture.originLabel}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <TextInput
      maxFontSizeMultiplier={2}
        inputAccessoryViewID={KB_DONE}
        value={origin}
        onChangeText={setOrigin}
        accessibilityLabel={tr.capture.originLabel}
        placeholder={tr.capture.originPlaceholder}
        maxLength={80}
        placeholderTextColor={colors.muted}
        style={[formStyles.input, { flex: 1, flexBasis: 0, minWidth: 0, marginRight: 8 }]}
      />
      <PressScale
        onPress={() => {
          haptic.select();
          setOriginPicker(true);
        }}
        scaleTo={0.94}
        style={formStyles.originBtn}
        accessibilityLabel={tr.capture.originChoose}
      >
        <Icon name="globe-outline" size={18} color={colors.white} />
        <Text style={formStyles.originBtnText}>{tr.capture.originChoose}</Text>
      </PressScale>
    </View>
    <OriginPicker visible={originPicker} value={origin} onChange={setOrigin} onClose={() => setOriginPicker(false)} />

    <Text accessibilityRole="header" style={formStyles.label}>
      {tr.capture.recipeLabel}
      {brewRatio(parseNum(dose), parseNum(water)) ? `  ·  ${tr.capture.ratio(brewRatio(parseNum(dose), parseNum(water))!)}` : ''}
    </Text>
    {/* Olağandışı oran: yazım hatası olabilir (ör. 1000 ml yerine 100 ml) */}
    {(() => {
      const d = parseNum(dose);
      const w = parseNum(water);
      if (!d || !w) return null;
      const r = w / d;
      if (method === 'espresso' ? r > 4 : r < 8 || r > 22) return <Text style={formStyles.limitHint}>{tr.capture.ratioOdd}</Text>;
      return null;
    })()}
    <View style={{ flexDirection: 'row' }}>
      <Text style={[formStyles.unit, { flex: 1, marginRight: 8 }]}>{tr.capture.doseLabel}</Text>
      <Text style={[formStyles.unit, { flex: 1 }]}>{tr.capture.waterLabel}</Text>
    </View>
    <View style={{ flexDirection: 'row' }}>
      <TextInput
      maxFontSizeMultiplier={2}
      inputAccessoryViewID={KB_DONE}
        value={dose}
        onChangeText={setDose}
        accessibilityLabel={tr.capture.doseLabel}
        placeholder={tr.capture.dosePlaceholder}
        placeholderTextColor={colors.muted}
        keyboardType="decimal-pad"
        style={[formStyles.input, { flex: 1, flexBasis: 0, minWidth: 0, marginRight: 8 }]}
      />
      <TextInput
      maxFontSizeMultiplier={2}
      inputAccessoryViewID={KB_DONE}
        value={water}
        onChangeText={setWater}
        accessibilityLabel={tr.capture.waterLabel}
        placeholder={tr.capture.waterPlaceholder}
        placeholderTextColor={colors.muted}
        keyboardType="decimal-pad"
        style={[formStyles.input, { flex: 1, flexBasis: 0, minWidth: 0 }]}
      />
    </View>

    <Text accessibilityRole="header" style={formStyles.label}>{tr.capture.grindLabel}</Text>
    <View style={formStyles.chips}>
      {GRINDS.map((g) => (
        <Chip key={g} label={tr.capture.grind[g]} selected={grind === g} onPress={() => setGrind(grind === g ? null : g)} />
      ))}
    </View>

    <Text accessibilityRole="header" style={formStyles.label}>{tr.capture.noteLabel}</Text>
    <TextInput
      maxFontSizeMultiplier={2}
      inputAccessoryViewID={KB_DONE}
      value={note}
      onChangeText={setNote}
      accessibilityLabel={tr.capture.noteLabel}
      placeholder={tr.capture.notePlaceholder}
      maxLength={500}
      placeholderTextColor={colors.muted}
      multiline
      style={[formStyles.input, { minHeight: 90, paddingTop: 14, textAlignVertical: 'top' }]}
    />
    {note.length >= 400 ? <Text style={formStyles.limitHint}>{tr.capture.placeLimit(note.length, 500)}</Text> : null}
    </>
  );
}

/** Formun ortak alan stilleri (fincan formu da kullanır). */
export const formStyles = themed(() => StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  limitHint: { ...type.footnote, color: colors.accentText, marginTop: 2 },
  detailHint: { fontSize: 14, color: colors.muted, lineHeight: 20, marginTop: 8 },
  label: { fontFamily: fonts.display, fontSize: 18, color: colors.text, marginTop: 22, marginBottom: 10 },
  unit: { fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 6 },
  originBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.black, borderRadius: 14, paddingHorizontal: 12, height: 50 },
  originBtnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  input: {
    minHeight: 50,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.text,
  },
}));
