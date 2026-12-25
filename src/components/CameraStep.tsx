// Fincan ekleme: 1. adım (fotoğraf). Kamera izni, deklanşör ve galeriden seçme; sonuç onPhoto ile forma döner.
// iPad: kamera tüm ekranı kaplar, düğmeler ortadaki içerik genişliğinde kalır (telefonda pad 0).
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { CloseButton } from './NavButtons';
import { PressScale, haptic, reduceMotionNow } from './motion';
import { PillButton } from './ui';
import { tr } from '../i18n/tr';
import { sidePad } from '../lib/contentWidth';
import { whenFromPhoto, type When } from '../lib/when';
import { safely } from '../lib/safe';
import { colors, themed } from '../theme';

export function CameraStep({
  onPhoto,
  onSkip,
  onClose,
}: {
  /** `day`: galeri fotoğrafı son günlerden birinde çekildiyse o gün */
  onPhoto: (uri: string, width: number | undefined, day?: When | null) => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const pad = sidePad(useWindowDimensions().width);
  const [permission, requestPermission, readPermission] = useCameraPermissions();
  // Telefon ayarlarından izin verip dönünce ekran kendiliğinden kameraya geçsin (izin bilgisi kendisi yenilenmez)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void readPermission().catch(() => {});
    });
    return () => sub.remove();
  }, [readPermission]);
  const cameraRef = useRef<CameraView>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [torch, setTorch] = useState(false); // loş kafede fener
  const [capturing, setCapturing] = useState(false);
  const [flash] = useState(() => new Animated.Value(0));

  // Aynı karede iki dokunuş iki fotoğraf çekmesin (durum güncellemesi çizimden sonra görünür)
  const capturingRef = useRef(false);
  async function takePhoto() {
    if (!cameraReady || capturing || capturingRef.current) return;
    capturingRef.current = true;
    setCapturing(true);
    // Deklanşör flaşı (iOS kamerasındaki gibi kısa beyaz parlama)
    if (!reduceMotionNow()) {
      flash.setValue(0.85);
      Animated.timing(flash, { toValue: 0, duration: 260, useNativeDriver: true }).start();
    }
    haptic.light();
    const r = await safely(async () => cameraRef.current?.takePictureAsync({ quality: 0.6 }));
    capturingRef.current = false;
    setCapturing(false);
    if (!r.ok) {
      Alert.alert(tr.capture.cameraError);
      return;
    }
    const pic = r.value;
    if (pic?.uri) {
      onPhoto(pic.uri, pic.width);
    }
  }

  async function pickFromGallery() {
    // iPhone'da seçiciden sonra fotoğraf hazırlanır (iCloud'dan da inebilir): o sırada bekleme göstergesi çıkar, deklanşör kapanır
    if (capturingRef.current) return;
    capturingRef.current = true;
    setCapturing(true);
    const r = await safely(() => ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, exif: true }));
    capturingRef.current = false;
    setCapturing(false);
    if (!r.ok) {
      Alert.alert(tr.capture.galleryError);
      return;
    }
    const res = r.value;
    if (!res.canceled && res.assets[0]?.uri) {
      // Fotoğraf bilgisinden yalnızca çekildiği gün okunur; konum gibi bilgiler kullanılmaz
      onPhoto(res.assets[0].uri, res.assets[0].width, whenFromPhoto(res.assets[0].exif));
    }
  }

  return (
    <View style={styles.cameraScreen}>
      <StatusBar style="light" />
      {permission == null ? null : permission.granted ? (
        // Uygulama dikey kilitli: bu olmadan iPhone yan tutularak çekilen fotoğrafı yan kaydediyor
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" responsiveOrientationWhenOrientationLocked enableTorch={torch} onCameraReady={() => setCameraReady(true)} />
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 60, paddingBottom: insets.bottom + 130, paddingHorizontal: 28 + pad }} alwaysBounceVertical={false}>
          <Text accessibilityRole="header" style={styles.permTitle}>{tr.capture.permissionTitle}</Text>
          <Text style={styles.permBody}>
            {permission.canAskAgain ? tr.capture.permissionBody : tr.capture.permissionDenied}
          </Text>
          {permission.canAskAgain ? (
            <PillButton label={tr.capture.allow} onPress={requestPermission} style={{ marginTop: 24, alignSelf: 'stretch' }} variant="onDark" />
          ) : (
            <PillButton label={tr.capture.openSettings} onPress={() => Linking.openSettings()} style={{ marginTop: 24, alignSelf: 'stretch' }} variant="onDark" />
          )}
          <PressScale
            onPress={() => {
              haptic.select();
              onSkip();
            }}
            scaleTo={0.96}
            accessibilityRole="button"
            style={styles.permSkip}
          >
            <Text style={styles.permSkipText}>{tr.capture.skipPhoto}</Text>
          </PressScale>
        </ScrollView>
      )}
      <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flash }]} />
      {capturing ? (
        <View style={styles.capturing} pointerEvents="none">
          <ActivityIndicator color="#fff" size="large" />
        </View>
      ) : null}

      <View style={[styles.close, { top: insets.top + 8, left: 20 + pad }]}>
        <CloseButton dark onPress={onClose} />
      </View>

      {permission?.granted ? (
        <PressScale
          onPress={() => {
            haptic.select();
            setTorch(!torch);
          }}
          hitSlop={6}
          accessibilityRole="switch"
          accessibilityLabel={tr.capture.torch}
          accessibilityState={{ checked: torch }}
          style={[styles.torch, { top: insets.top + 8, right: 20 + pad }, torch && { backgroundColor: '#FAF8F5' }]}
        >
          <Icon name={torch ? 'flash' : 'flash-off'} size={20} color={torch ? '#111111' : colors.onColor} />
        </PressScale>
      ) : null}

      <View style={[styles.cameraBar, { paddingBottom: insets.bottom + 20, paddingHorizontal: 20 + pad }]}>
        <PressScale onPress={pickFromGallery} scaleTo={0.92} style={styles.sideBtn}>
          <Icon name="images-outline" size={24} color={colors.onColor} />
          <Text style={styles.sideText}>{tr.capture.fromGallery}</Text>
        </PressScale>
        <PressScale
          onPress={takePhoto}
          accessibilityLabel={tr.capture.shutter}
          disabled={!permission?.granted || !cameraReady || capturing}
          scaleTo={0.92}
          style={[styles.shutter, (!permission?.granted || !cameraReady || capturing) && { opacity: 0.3 }]}
        >
          <View style={styles.shutterInner} />
        </PressScale>
        <PressScale
          onPress={() => {
            haptic.select();
            onSkip();
          }}
          scaleTo={0.92}
          style={styles.sideBtn}
        >
          <Icon name="arrow-forward-circle-outline" size={24} color={colors.onColor} />
          <Text style={styles.sideText}>{tr.capture.skipPhoto}</Text>
        </PressScale>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  cameraScreen: { flex: 1, backgroundColor: '#000' },
  flash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#fff' },
  capturing: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' },
  permTitle: { color: colors.onColor, fontSize: 26, fontWeight: '800' },
  permBody: { color: '#CFCAC3', fontSize: 16, marginTop: 10, lineHeight: 22 },
  close: { position: 'absolute', left: 20 },
  torch: { position: 'absolute', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  cameraBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sideBtn: { width: 96, alignItems: 'center' },
  permSkip: { marginTop: 14, alignSelf: 'stretch', paddingVertical: 14, alignItems: 'center' },
  permSkipText: { color: colors.onColor, fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' },
  sideText: { color: colors.onColor, fontSize: 13, fontWeight: '600', textAlign: 'center', marginTop: 4 },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: colors.onColor, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.onColor },
}));
