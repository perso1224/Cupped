import { Image } from 'expo-image';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloseButton } from './NavButtons';
import { tr } from '../i18n/tr';

/** Fincan fotoğrafı tam ekran. iPhone'da iki parmakla büyütülür; dokununca, geri tuşuyla ya da ✕ ile kapanır. */
export function PhotoViewer({ uri, visible, onClose }: { uri: string; visible: boolean; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const photo = (
    <Pressable onPress={onClose} accessibilityRole="image" accessibilityLabel={tr.result.photo} style={{ width, height }}>
      <Image source={{ uri }} style={{ width, height }} contentFit="contain" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.screen}>
        {Platform.OS === 'ios' ? (
          <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
            {photo}
          </ScrollView>
        ) : (
          photo
        )}
        <View style={[styles.close, { top: insets.top + 12 }]}>
          <CloseButton dark onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  close: { position: 'absolute', left: 16 },
});
