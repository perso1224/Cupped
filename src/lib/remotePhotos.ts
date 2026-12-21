import { File } from 'expo-file-system';
import { ACCOUNT } from '../config/brand';
import { supabase } from './supabase';

/**
 * Hesaptaki fotoğraflar (Cloudflare R2, kendi sunucumuz: updates-server/photos.js). Her istek kullanıcının
 * Supabase oturum anahtarıyla gider; sunucu yalnız o kullanıcının klasörüne erişim verir. Supabase'deki eski
 * fotoğraflar indirilirken sunucu tarafından kademeli olarak R2'ye taşınır.
 */

async function authHeader(): Promise<Record<string, string>> {
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw error ?? new Error('no session');
  return { Authorization: `Bearer ${token}` };
}

const url = (name: string) => `${ACCOUNT.photosUrl}/${encodeURIComponent(name)}`;

/** Fotoğrafı yükler. Hata olursa fırlatır; sunucu yanıt verdiyse hatada `status` vardır (eşitleme kalıcı reddi ayırır). */
export async function uploadRemotePhoto(name: string, bytes: ArrayBuffer): Promise<void> {
  const res = await fetch(url(name), {
    method: 'PUT',
    headers: { ...(await authHeader()), 'Content-Type': 'image/jpeg' },
    body: bytes,
  });
  if (!res.ok) throw Object.assign(new Error(`photo upload ${res.status}`), { status: res.status });
}

/** Fotoğrafı hedef dosyaya indirir. Hesapta yoksa ya da inemezse false (yarım dosya bırakılmaz). */
export async function downloadRemotePhoto(name: string, target: File): Promise<boolean> {
  try {
    await File.downloadFileAsync(url(name), target, { headers: await authHeader(), idempotent: true });
    return true;
  } catch {
    try {
      if (target.exists) target.delete();
    } catch {
      // önemli değil
    }
    return false;
  }
}

async function post(path: string, body?: unknown): Promise<boolean> {
  try {
    const res = await fetch(`${ACCOUNT.photosUrl}/${path}`, {
      method: 'POST',
      headers: { ...(await authHeader()), 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Seçili fotoğrafları siler (en fazla 1000'er). */
export async function removeRemotePhotos(names: string[]): Promise<boolean> {
  for (let i = 0; i < names.length; i += 1000) {
    if (!(await post('delete', { names: names.slice(i, i + 1000) }))) return false;
  }
  return true;
}

/** Kullanıcının bütün fotoğraflarını siler (hesap silme, "Verilerimi sil"). */
export function removeAllRemotePhotosR2(): Promise<boolean> {
  return post('delete-all');
}
