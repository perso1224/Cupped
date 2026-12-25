import { useLocalSearchParams } from 'expo-router';
import { cupDate } from '../lib/cupDay';
import { listPaneWidth, useTwoColumns } from '../lib/contentWidth';
import { Fragment, useMemo, useState } from 'react';
import { BackSpacer, FloatingBack } from '../components/NavButtons';
import { AccessibilityInfo, FlatList, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CupCalendar } from '../components/CupCalendar';
import { CupScreen } from '../components/CupDetail';
import { PlaceMemoryCard } from '../components/PlaceMemoryCard';
import { CupRow } from '../components/CupRow';
import { FadeIn, useAnimatedRemovals } from '../components/motion';
import { Segmented } from '../components/ui';
import { EmptyState } from '../components/EmptyState';
import { tr, upper } from '../i18n/tr';
import { useEntries } from '../lib/useEntries';
import { dayKey, filterEntries } from '../lib/progress';
import { placeMemory } from '../lib/placeMemory';
import { searchCups } from '../lib/searchCups';
import type { CupEntry, Method } from '../lib/types';
import { colors, layout, radius, type, themed } from '../theme';
import { LOCALE } from '../i18n/lang';

function groupByDay(list: CupEntry[]) {
  // Batıya uçunca gün geri gelir: aynı günün fincanları listede bitişik olmayabilir, tek başlıkta toplanır
  const groups = new Map<string, CupEntry[]>();
  for (const e of list) {
    const key = dayKey(cupDate(e)); // uzun tarih yalnız çizilen günler için yazılır (binlerce fincanda pahalı)
    const day = groups.get(key);
    if (day) day.push(e);
    else groups.set(key, [e]);
  }
  return [...groups].map(([key, items]) => ({ key, items })).sort((a, b) => (a.key < b.key ? 1 : -1));
}

/** Arama kutusu bu kadar fincandan sonra çıkar (azken liste zaten göz önünde). */
const SEARCH_FROM = 8;
/** Takvim görünümü bu kadar fincandan sonra */
const CALENDAR_FROM = 3;

export default function History() {
  const insets = useSafeAreaInsets();
  // Tablette liste solda, seçilen fincan sağda; dar alanda (telefon, bölünmüş ekran) tek sütun
  const { two, width, pad: pagePad, onLayout } = useTwoColumns();
  const listWidth = listPaneWidth(width);
  // ?place=<mekan anahtarı>&title=<ad> ya da ?method=<yöntem>: Pasaport'tan gelen filtre
  const { place, method, title } = useLocalSearchParams<{ place?: string; method?: Method; title?: string }>();
  // Silinen fincan geri dönünce listeden kayarak çıkar
  const all = useAnimatedRemovals(useEntries());
  const filtered = !!(place || method);
  const [query, setQuery] = useState('');
  const [wantCalendar, setCalendar] = useState(false);
  const scoped = useMemo(() => (all && filtered ? filterEntries(all, { place, method }) : all), [all, filtered, place, method]);
  const memory = useMemo(() => (place && scoped ? placeMemory(scoped, place) : null), [place, scoped]);
  const calendar = wantCalendar && (scoped?.length ?? 0) >= CALENDAR_FROM;
  const entries = useMemo(() => (scoped ? searchCups(scoped, query) : scoped), [scoped, query]);
  const searching = !!query.trim();
  const list = entries ?? [];
  const groups = useMemo(() => groupByDay(entries ?? []), [entries]);
  // Yanda açık fincan: dokunulan; hiç dokunulmadıysa ya da silindiyse listenin ilki
  const [chosen, setChosen] = useState<string | null>(null);
  const picked = two ? (all?.find((e) => e.id === chosen) ?? list[0]) : undefined;
  const openBeside = (id: string) => {
    setChosen(id);
    AccessibilityInfo.announceForAccessibility(tr.history.openedBeside);
  };
  const onDeleted = () => {
    const i = list.findIndex((e) => e.id === picked?.id);
    setChosen((list[i + 1] ?? list[i - 1])?.id ?? null);
  };
  const onOpen = two ? openBeside : undefined;
  const heading = place ? (title ?? tr.history.title) : method ? (tr.methods[method] ?? tr.history.title) : tr.history.title;
  const avg = list.length ? Math.round(list.reduce((s, e) => s + e.score, 0) / list.length) : 0;

  return (
    // Uzun geçmişte sadece ekranda görünen günler çizilir (yüzlerce fincanda da akıcı kalsın)
    <View style={{ flex: 1, flexDirection: two ? 'row' : 'column', backgroundColor: colors.bg }} onLayout={onLayout}>
    <View style={two ? { width: listWidth } : { flex: 1 }}>
    <FlatList showsVerticalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + layout.topPad, paddingHorizontal: layout.screenPad + (two ? 0 : pagePad), paddingBottom: insets.bottom + 40 }}
      data={calendar ? [] : groups}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      keyExtractor={(g) => g.key}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      ListHeaderComponent={
        <>
          <BackSpacer />
          <Text accessibilityRole="header" style={styles.title}>{heading}</Text>
          {memory && !searching ? <PlaceMemoryCard memory={memory} /> : null}
          {searching || (scoped?.length ?? 0) >= SEARCH_FROM ? (
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tr.history.search}
              placeholderTextColor={colors.muted}
              accessibilityLabel={tr.history.search}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              clearButtonMode="while-editing"
              maxLength={60}
              maxFontSizeMultiplier={1.5}
              style={styles.search}
            />
          ) : null}
          {(scoped?.length ?? 0) >= CALENDAR_FROM ? (
            <View style={{ marginTop: 12 }}>
              <Segmented
                value={calendar ? 'cal' : 'list'}
                onChange={(v) => setCalendar(v === 'cal')}
                options={[
                  { value: 'list', label: tr.history.listView },
                  { value: 'cal', label: tr.history.calendarView },
                ]}
              />
            </View>
          ) : null}
          {(filtered || searching) && list.length ? <Text style={styles.summary}>{tr.history.filterSummary(list.length, avg)}</Text> : null}
          {searching && list.length === 0 ? <Text style={styles.empty}>{tr.history.noMatch}</Text> : null}
          {!searching && entries && list.length === 0 ? <EmptyState shelf={!filtered} title={tr.history.empty} body={filtered ? undefined : tr.history.emptyBody} cta={!filtered} /> : null}
          {calendar && list.length ? <CupCalendar key={query.trim()} list={list} onOpen={onOpen} selectedId={picked?.id} /> : null}
        </>
      }
      renderItem={({ item: g, index: gi }) => (
        <FadeIn index={gi < 8 ? gi : 0}>
          <Text style={styles.day}>{upper(cupDate(g.items[0]).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</Text>
          <View style={styles.group}>
            {g.items.map((e, i) => (
              <Fragment key={e.id}>
                {i > 0 ? <View style={styles.separator} /> : null}
                <CupRow entry={e} timeOnly plain onOpen={onOpen} selected={e.id === picked?.id} />
              </Fragment>
            ))}
          </View>
        </FadeIn>
      )}
    />
    <FloatingBack label={tr.settings.back} />
    </View>
    {picked ? (
      <View style={styles.detail}>
        <CupScreen key={picked.id} mode="detail" pane={{ id: picked.id, width: width - listWidth, onDeleted }} />
      </View>
    ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  title: { ...type.largeTitle },
  detail: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line },
  search: { ...type.body, backgroundColor: colors.card, borderRadius: radius.group, paddingHorizontal: 14, minHeight: 46, marginTop: 14 },
  day: { ...type.sectionHeader, marginTop: 22, marginBottom: 6, marginLeft: 4 },
  group: { backgroundColor: colors.card, borderRadius: radius.group, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: 92 },
  empty: { ...type.subhead, marginTop: 24, textAlign: 'center' },
  summary: { ...type.headline, color: colors.accentText, marginTop: 10 },
}));
