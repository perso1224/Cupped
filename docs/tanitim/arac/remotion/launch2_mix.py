# v2 sesi: Mixkit "Vocal Percussions" (527, 120 BPM) KESİNTİSİZ + birkaç Mixkit gerçek kayıt efekti. Sentez yok.
import numpy as np, scipy.io.wavfile as w, scipy.signal as sg, os
SR = 48000; FPS = 30; N = 1140; L = N * SR // FPS
D = os.path.dirname(os.path.abspath(__file__)); M = os.path.join(D, '..', 'music'); X = os.path.join(D, '..', 'sfx', 'wav')
sr, mus = w.read(f'{M}/527_48k.wav'); mus = mus.astype(float) / 32768
T0 = 0.255 + 7 * 2.0                      # film karesi 0 = parçanın 7. ölçü başı; 1020. kare = sakin bölüm (24. ölçü)
s0 = int(T0 * SR); out = mus[s0:s0 + L].copy()
n = int(0.004 * SR); out[:n] *= np.linspace(0, 1, n)[:, None]
fo = int(1.6 * SR); out[-fo:] *= (np.linspace(1, 0, fo) ** 2)[:, None]
f2s = lambda f: int(round(f / FPS * SR))
def load(i):
    r, x = w.read(f'{X}/{i}.wav'); x = x.astype(float) / 32768
    if x.ndim > 1: x = x.mean(1)
    if r != SR: x = sg.resample_poly(x, SR, r)
    th = np.abs(x).max() * 0.2; s = max(0, int(np.argmax(np.abs(x) > th)) - 240)
    return x[s:] / (np.abs(x).max() + 1e-9)
def put(f, i, g, dur):
    x = load(i)[:int(dur * SR)]; x[-480:] *= np.linspace(1, 0, 480)
    a = f2s(f); e = min(L, a + len(x)); out[a:e] += (x[:e - a] * 10 ** (g / 20))[:, None]
for f in (150, 164, 180): put(f, 2998, -18, 0.2)    # dokunuşlar
put(285, 1530, -16, 0.4); put(301, 2001, -12, 0.2)   # kart ekrandan çıkar, oturur
put(456, 2002, -16, 0.25)                            # kart döner (evrim)
put(540, 1530, -16, 0.4); put(556, 2001, -13, 0.2)   # uyum kartı
put(1020, 2182, -9, 0.35)                            # simge iner
out = out / (np.abs(out).max() + 1e-9) * 0.8
w.write(f'{D}/public/launch2-mix.raw.wav', SR, (out * 32767).astype(np.int16)); print('ok')
