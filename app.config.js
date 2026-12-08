// Güncelleme kanalı derleme/yayın sırasında seçilir: CUPPED_CHANNEL=production → mağaza sürümü,
// yoksa preview (Ad Hoc/APK deneme sürümleri). Kanal parmak izine (runtimeVersion) girer: iki kanalın
// derlemeleri ayrı runtime'dadır, bir kanala gönderilen güncelleme ötekine gitmez.
module.exports = ({ config }) => ({
  ...config,
  updates: {
    ...config.updates,
    requestHeaders: { ...config.updates?.requestHeaders, 'expo-channel-name': process.env.CUPPED_CHANNEL || 'preview' },
  },
});
