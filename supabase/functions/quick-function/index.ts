// Supabase Edge Function (Supabase'deki adı: quick-function; telefondan yüklenirken bu ad verildi, değiştirilemez)
// "Apple ile giriş" yapan kullanıcı hesabını silerken Apple'daki bağlantıyı koparır (Apple zorunluluğu, 5.1.1(v)).
// Uygulama, silmeden hemen önce Apple'dan taze bir "authorization code" alır ve buraya gönderir.
// Gizli değerler (Supabase > Edge Functions > Secrets): APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_CLIENT_ID, APPLE_PRIVATE_KEY (.p8 içeriği)
import { importPKCS8, SignJWT } from 'npm:jose@5.9.6';

const APPLE = 'https://appleid.apple.com';

async function clientSecret(): Promise<{ id: string; secret: string }> {
  const team = Deno.env.get('APPLE_TEAM_ID')!;
  const kid = Deno.env.get('APPLE_KEY_ID')!;
  const id = Deno.env.get('APPLE_CLIENT_ID')!;
  const pem = Deno.env.get('APPLE_PRIVATE_KEY')!.replace(/\\n/g, '\n').trim();
  const key = await importPKCS8(pem, 'ES256');
  const secret = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid })
    .setIssuer(team)
    .setIssuedAt()
    .setExpirationTime('5m')
    .setAudience(APPLE)
    .setSubject(id)
    .sign(key);
  return { id, secret };
}

async function form(path: string, body: Record<string, string>) {
  return fetch(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
}

/**
 * Çağıran gerçekten giriş yapmış ve Apple ile bağlı bir kullanıcı mı? (Uygulama oturum jetonunu kendiliğinden gönderir.)
 * Yoksa fonksiyon çalışmaz: herkese açık anahtarla gelen toplu istekler Apple anahtarımızı ve kotamızı yormasın.
 */
async function isAppleUser(req: Request): Promise<boolean> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return false;
  try {
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
    });
    if (!res.ok) return false;
    const user = await res.json();
    const providers: unknown = user?.app_metadata?.providers;
    return user?.app_metadata?.provider === 'apple' || (Array.isArray(providers) && providers.includes('apple'));
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  if (!(await isAppleUser(req))) return Response.json({ ok: false, error: 'auth' }, { status: 401 });
  try {
    const { code } = await req.json();
    if (typeof code !== 'string' || !code || code.length > 2048) return Response.json({ ok: false, error: 'code' }, { status: 400 });
    const { id, secret } = await clientSecret();
    // 1) Kodu jetona çevir
    const tokenRes = await form('/auth/token', { client_id: id, client_secret: secret, code, grant_type: 'authorization_code' });
    const tokens = await tokenRes.json();
    const token = tokens.refresh_token ?? tokens.access_token;
    if (!tokenRes.ok || !token) return Response.json({ ok: false, error: 'token' }, { status: 400 });
    // 2) Jetonu iptal et (Apple'daki "Apple ile giriş kullanan uygulamalar" listesinden çıkar)
    const revoke = await form('/auth/revoke', {
      client_id: id,
      client_secret: secret,
      token,
      token_type_hint: tokens.refresh_token ? 'refresh_token' : 'access_token',
    });
    return Response.json({ ok: revoke.ok }, { status: revoke.ok ? 200 : 502 });
  } catch (e) {
    // Ayrıntı yalnız sunucu kaydına; uygulamaya genel hata döner (iç bilgi sızmasın)
    console.error('apple revoke failed', e);
    return Response.json({ ok: false, error: 'server' }, { status: 500 });
  }
});
