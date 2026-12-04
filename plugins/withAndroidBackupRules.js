// Android otomatik yedeği (Google Drive) uygulama başına 25 MB ile sınırlı; aşılınca yedek TAMAMEN durur.
// Fincan fotoğrafları (Documents/cups) yedeğe alınmaz: fincan kayıtları ve ayarlar sınırın çok altında kalır.
// Android 12+ için data_extraction_rules, öncesi için full_backup_content kuralları yazılır.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

// SecureStore (expo-secure-store) şifreli kayıtları da hariç: anahtarları cihaza bağlı, başka cihazda geri yüklenince okunamaz.
const SECURE = '<exclude domain="sharedpref" path="SecureStore.xml" />';
const EXCLUDE = `<exclude domain="file" path="cups/" />\n  ${SECURE}`;

const FULL_BACKUP = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  ${EXCLUDE}
</full-backup-content>
`;

const DATA_EXTRACTION = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    ${EXCLUDE}
  </cloud-backup>
  <device-transfer>
    <include domain="file" path="." />
    <include domain="database" path="." />
    <include domain="sharedpref" path="." />
    ${SECURE}
  </device-transfer>
</data-extraction-rules>
`;

module.exports = function withAndroidBackupRules(config) {
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'cupped_backup_rules.xml'), FULL_BACKUP);
      fs.writeFileSync(path.join(dir, 'cupped_data_extraction_rules.xml'), DATA_EXTRACTION);
      return cfg;
    },
  ]);
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.$['android:fullBackupContent'] = '@xml/cupped_backup_rules';
    app.$['android:dataExtractionRules'] = '@xml/cupped_data_extraction_rules';
    return cfg;
  });
};
