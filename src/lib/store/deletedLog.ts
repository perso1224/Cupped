// Kullanıcının bu telefonda sildiği fincanların kimlikleri (eşitlenene kadar). Liste boş göründüğünde eşitleme
// "kullanıcı sildi" ile "okunamadı"yı bununla ayırır. Yazılamazsa sorun değil: fincan en kötü geri iner.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { enqueue } from './queue';

const DELETED_KEY = 'cupped.deleted.v1';

export async function deletedIds(): Promise<Set<string>> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(DELETED_KEY)) ?? '[]');
    return new Set(Array.isArray(v) ? v : []);
  } catch {
    return new Set();
  }
}

/** Kuyruğun İÇİNDEN çağrılır (yeniden kuyruğa girmez). */
export async function noteDeleted(id: string): Promise<void> {
  try {
    await AsyncStorage.setItem(DELETED_KEY, JSON.stringify([...(await deletedIds()), id].slice(-1000)));
  } catch {
    // önemli değil
  }
}

/** Eşitlemeden sonra yalnız hâlâ gerekli olanlar kalır. */
export function pruneDeleted(keep: (id: string) => boolean): Promise<void> {
  return enqueue(async () => {
    try {
      const all = [...(await deletedIds())];
      const left = all.filter(keep);
      if (left.length !== all.length) await AsyncStorage.setItem(DELETED_KEY, JSON.stringify(left));
    } catch {
      // sonraki eşitlemede yeniden denenir
    }
  });
}
