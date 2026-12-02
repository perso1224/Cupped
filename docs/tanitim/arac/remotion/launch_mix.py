# Lansman filmi sesi: Mixkit "Vocal Percussions" (527, 120 BPM) + Mixkit gerçek kayıt efektleri. Sentez ses yok.
import numpy as np, scipy.io.wavfile as w, scipy.signal as sg, os, subprocess
SR = 48000; FPS = 30; N = 1200; L = N * SR // FPS
D = os.path.dirname(os.path.abspath(__file__)); M = os.path.join(D, '..', 'music'); X = os.path.join(D, '..', 'sfx', 'wav')
subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', f'{M}/raw/527.mp3', '-ar', str(SR), '-ac', '2', f'{M}/527_48k.wav'], check=True)
sr, mus = w.read(f'{M}/527_48k.wav'); mus = mus.astype(float) / 32768
PH = 0.255; BAR = 2.0
f2s = lambda f: int(round(f / FPS * SR)); t2s = lambda t: int(round(t * SR))
out = np.zeros((L + SR, 2))
def seg(f0, f1, t0, fin=0.004, fout=0.006):
    a, b = f2s(f0), f2s(f1); s = t2s(t0); y = mus[s:s + (b - a)].copy()
    n1, n2 = int(fin * SR), int(fout * SR)
    y[:n1] *= np.linspace(0, 1, n1)[:, None]; y[-n2:] *= np.linspace(1, 0, n2)[:, None]
    out[a:a + len(y)] += y
T0 = PH + 7 * BAR  # film karesi 0 = parçanın 7. ölçüsü
seg(0, 270, T0)                       # kanca + kolay + köprünün ilk yarısı
# 270–300 sessizlik (müzik birden kesilir)
seg(300, 1020, T0 + 300 / FPS)         # 300'de birden geri döner (ölçü başı)
# 1020–1035 sessizlik, 1035'te kapanış: parçanın sakin bölümü
end = mus[t2s(PH + 24 * BAR): t2s(PH + 24 * BAR) + f2s(1200) - f2s(1035)].copy()
end[-t2s(1.4):] *= np.linspace(1, 0, t2s(1.4))[:, None] ** 2
out[f2s(1035):f2s(1035) + len(end)] += end
# efektler (Mixkit, gerçek kayıt)
def load(i):
    r, x = w.read(f'{X}/{i}.wav'); x = x.astype(float) / 32768
    if x.ndim > 1: x = x.mean(1)
    if r != SR: x = sg.resample_poly(x, SR, r)
    th = np.abs(x).max() * 0.2; s = max(0, int(np.argmax(np.abs(x) > th)) - 240)
    return x[s:] / (np.abs(x).max() + 1e-9)
def put(f, i, g, dur=0.5):
    x = load(i)[:int(dur * SR)]; x[-480:] *= np.linspace(1, 0, 480)
    a = f2s(f); out[a:a + len(x)] += (x * 10 ** (g / 20))[:, None]
for f in (90, 104, 120): put(f, 2998, -16, 0.2)      # dokunuşlar
put(300, 2182, -9, 0.3); put(300, 2001, -10, 0.2)   # kart çarpar
put(420, 2002, -14, 0.25)                            # kart döner
put(540, 2001, -12, 0.2)                             # uyum kartı fırlar
put(1035, 2182, -6, 0.35)                            # simge iner
x = out[:L]; x = x / (np.abs(x).max() + 1e-9) * 0.8
w.write(f'{D}/public/launch-mix.raw.wav', SR, (x * 32767).astype(np.int16)); print('ok')
