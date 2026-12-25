import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { applyOrigin, filterOrigins, originOptions, type OriginOption } from '../config/origins';
import { tr, upper } from '../i18n/tr';
import { colors, layout, type, themed } from '../theme';
import { Icon } from './Icon';
import { CloseButton } from './NavButtons';
import { haptic, PressScale } from './motion';

const SECTIONS = originOptions();

/**
 * Çekirdek seçici: dünyadaki kahve ülkeleri/bölgeleri, çeşitler ve türler; üstte arama.
 * Seçim menşei metnine yazılır; menşei ve çeşit birlikte seçilebilir ("Panama Boquete · Geisha").
 */
export function OriginPicker({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: string;
  onChange: (v: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const sections = useMemo(() => filterOrigins(SECTIONS, q), [q]);
  const parts = value.split(' · ').map((s) => s.trim());

  // Android'de tam ekran pencere sistem çubuklarının altına uzanır: üst/alt boşluk ekle (iOS'ta sayfa zaten aşağıda)
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'android' ? insets.top : 0;
  function close() {
    setQ('');
    onClose();
  }

  function pick(o: OriginOption) {
    haptic.select();
    const next = applyOrigin(value, o);
    onChange(next);
    // Menşei seçince çeşit de seçebilsin diye açık kalır; çeşit seçince kapanır.
    if (o.kind === 'variety') close();
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {/* Android: klavye açıkken listenin son satırları da kaydırılıp görülebilsin (iOS'ta liste kendisi ayarlıyor) */}
      <KeyboardAvoidingView behavior={Platform.OS === 'android' ? 'padding' : undefined} style={styles.screen}>
        <View style={[styles.head, { paddingTop: 16 + topInset }]}>
          <CloseButton onPress={close} />
          <Text accessibilityRole="header" style={styles.title}>{tr.capture.originPickerTitle}</Text>
          {/* Seçim zaten kaydedilir; "Bitti" bunu açıkça gösterir (✕ "iptal" gibi algılanmasın) */}
          <PressScale onPress={close} hitSlop={12} scaleTo={0.96} accessibilityRole="button" accessibilityLabel={tr.capture.keyboardDone}>
            <Text style={styles.done}>{tr.capture.keyboardDone}</Text>
          </PressScale>
        </View>
        {value ? (
          <View style={styles.current}>
            <Text style={styles.currentText} numberOfLines={1}>
              {value}
            </Text>
            <PressScale onPress={() => onChange('')} hitSlop={14} accessibilityLabel={tr.capture.originClear}>
              <Icon name="close-circle" size={20} color={colors.muted} />
            </PressScale>
          </View>
        ) : null}
        <View style={styles.search}>
          <Icon name="search" size={18} color={colors.muted} />
          <TextInput
            maxFontSizeMultiplier={2}
            value={q}
            onChangeText={setQ}
            accessibilityLabel={tr.capture.originSearch}
            placeholder={tr.capture.originSearch}
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="done"
          />
        </View>
        <Text style={styles.hint}>{tr.capture.originPickerHint}</Text>
        <SectionList
          sections={sections}
          keyExtractor={(o) => `${o.kind}:${o.label}`}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          stickySectionHeadersEnabled
          contentContainerStyle={{ paddingBottom: 40 + (Platform.OS === 'android' ? insets.bottom : 0) }}
          ListEmptyComponent={
            <PressScale
              onPress={() => {
                onChange(q.trim().slice(0, 80));
                close();
              }}
              style={styles.row}
            >
              <Text style={styles.rowText}>{tr.capture.originUseTyped(q.trim())}</Text>
            </PressScale>
          }
          renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={styles.section}>{upper(section.title)}</Text>}
          renderItem={({ item }) => {
            const selected = parts.includes(item.label);
            const isRegion = !!item.region;
            return (
              <PressScale onPress={() => pick(item)} accessibilityState={{ selected }} scaleTo={0.985} style={[styles.row, isRegion && styles.regionRow]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowText, !isRegion && item.kind === 'origin' && styles.countryText]}>{item.label}</Text>
                  {item.sub ? <Text style={styles.rowSub}>{item.sub}</Text> : null}
                </View>
                {selected ? <Icon name="checkmark-circle" size={22} color={colors.accent} /> : null}
              </PressScale>
            );
          }}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  done: { fontSize: 16, fontWeight: '800', color: colors.accentText, minWidth: 36, textAlign: 'right' },
  screen: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: layout.screenPad, paddingTop: 16 },
  title: { ...type.headline },
  current: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: layout.screenPad,
    marginTop: 14,
    backgroundColor: colors.accentSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  currentText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.accentText },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: layout.screenPad,
    marginTop: 12,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    paddingVertical: 6,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.text },
  hint: { ...type.footnote, marginHorizontal: layout.screenPad, marginTop: 8, marginBottom: 4 },
  section: { ...type.sectionHeader, backgroundColor: colors.bg, paddingHorizontal: layout.screenPad + 4, paddingTop: 16, paddingBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    paddingHorizontal: layout.screenPad + 4,
    paddingVertical: 8,
    backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  regionRow: { paddingLeft: layout.screenPad + 24 },
  rowText: { ...type.body },
  countryText: { fontWeight: '600' },
  rowSub: { ...type.caption, marginTop: 1 },
}));
