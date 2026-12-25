import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n/tr';
import { METHODS } from '../lib/types';
import { colors, fonts, type, themed } from '../theme';
import { EmptyVessel } from './coffee';
import { Icon, type IconName } from './Icon';
import { PillButton } from './ui';

/** Boş liste: simge, kısa açıklama ve (istenirse) "Fincan ekle" düğmesi. Çıplak bir "henüz yok" yazısı yerine. shelf: simge yerine beş yöntemin boş kapları (boş geçmiş). */
export function EmptyState({ icon = 'cafe-outline', title, body, cta = true, shelf = false }: { icon?: IconName; title: string; body?: string; cta?: boolean; shelf?: boolean }) {
  return (
    <View style={styles.box}>
      {shelf ? (
        <View style={styles.shelf} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.vessels}>
            {METHODS.map((m) => (
              <View key={m} style={styles.vessel}>
                <EmptyVessel method={m} />
              </View>
            ))}
          </View>
          <View style={styles.board} />
        </View>
      ) : (
        <View style={styles.iconCircle}>
          <Icon name={icon} size={30} color={colors.accentText} />
        </View>
      )}
      <Text style={shelf ? styles.shelfTitle : styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {cta ? <PillButton label={tr.home.ctaButton} icon="add" onPress={() => router.push('/new')} style={{ marginTop: 18, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  box: { alignItems: 'center', backgroundColor: colors.card, borderRadius: 22, padding: 24, marginTop: 24 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  // Dar ekranda kaplar birlikte küçülür; en fazla 72 pt
  shelf: { width: '100%', maxWidth: 364, marginTop: 4, marginBottom: 20 },
  vessels: { flexDirection: 'row', paddingHorizontal: 2 },
  vessel: { flex: 1, aspectRatio: 1, marginBottom: '-1.8%' }, // çizimin altındaki boşluk: kaplar rafa otursun
  board: { height: 2, borderRadius: 1, backgroundColor: colors.text },
  shelfTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.text, textAlign: 'center' },
  title: { ...type.headline, textAlign: 'center' },
  body: { ...type.subhead, textAlign: 'center', marginTop: 6, lineHeight: 21 },
}));
