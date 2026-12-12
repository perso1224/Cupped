import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Anahtarı okur; depolama anlık hata verirse (açılışta meşgul vb.) birkaç kez dener, yine olmazsa HATA fırlatır.
 * Neden: okunamayan kaydı "boş" sayıp varsayılanlarla devam etmek, bir sonraki yazmada kullanıcının ayarlarını,
 * ölçümlerini (deneme başlangıcı, açılış günleri…) sessizce siler. Yazmadan önce okuyanlar bunu kullanır.
 * Bozuk JSON kurtarılamaz: null döner (varsayılanlarla devam edilir).
 */
export async function readJsonStrict(key: string): Promise<unknown> {
  let raw: string | null = null;
  for (let i = 0; ; i++) {
    try {
      raw = await AsyncStorage.getItem(key);
      break;
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((r) => setTimeout(r, 150 * (i + 1)));
    }
  }
  try {
    return JSON.parse(raw ?? 'null');
  } catch {
    return null;
  }
}
