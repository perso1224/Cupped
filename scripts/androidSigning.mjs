// Android sürüm imzası (expo prebuild'den SONRA çalışır). GitHub gizli değeri ANDROID_SIGNING = "<şifre>:<keystore base64>".
// Varsa APK gerçek anahtarla imzalanır (Play Store ile aynı anahtar olmalı; değişirse uygulama silinip kurulmak zorunda kalır).
// Yoksa React Native'in herkese açık test anahtarı kalır ve uyarı yazılır.
// Ayrıca versionCode, derleme numarasıyla artırılır (her APK bir öncekinin üzerine "güncelleme" olarak kurulsun).
import { readFileSync, writeFileSync } from 'node:fs';

const gradlePath = 'android/app/build.gradle';
let gradle = readFileSync(gradlePath, 'utf8');

const code = Number(process.env.VERSION_CODE);
if (Number.isInteger(code) && code > 0) {
  gradle = gradle.replace(/versionCode \d+/, `versionCode ${code}`);
  console.log(`[androidSigning] versionCode ${code}`);
}

const secret = process.env.ANDROID_SIGNING ?? '';
const sep = secret.indexOf(':');
if (sep <= 0) {
  console.log('::warning::ANDROID_SIGNING gizli değeri yok: APK herkese açık test anahtarıyla imzalanıyor.');
} else {
  const password = secret.slice(0, sep);
  writeFileSync('android/app/cupped-release.keystore', Buffer.from(secret.slice(sep + 1), 'base64'));
  const release = `        release {
            storeFile file('cupped-release.keystore')
            storePassword System.getenv('CUPPED_KEY_PASSWORD')
            keyAlias 'cupped'
            keyPassword System.getenv('CUPPED_KEY_PASSWORD')
        }
`;
  if (!gradle.includes("file('cupped-release.keystore')")) {
    gradle = gradle.replace(/signingConfigs \{\n/, (m) => m + release);
  }
  // Yalnızca release yapı türünün imzası değişir (debug test anahtarıyla kalır)
  gradle = gradle.replace(/(release \{\n(?:\s*\/\/[^\n]*\n)*\s*)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.release');
  if (!gradle.includes('signingConfig signingConfigs.release')) throw new Error('[androidSigning] build.gradle beklenen biçimde değil');
  writeFileSync(process.env.GITHUB_ENV ?? '/dev/null', `CUPPED_KEY_PASSWORD=${password}\n`, { flag: 'a' });
  console.log('[androidSigning] APK gerçek anahtarla imzalanacak.');
}
writeFileSync(gradlePath, gradle);
