# Kahraman video ses miksi: 15 sn, 450 kare, 30 fps, 104 BPM. Çıktı: public/mix.wav (tam), public/foley.wav (müziksiz)
import numpy as np, scipy.io.wavfile as w, scipy.signal as sg, sys, os
SR = 48000; FPS = 30; N = 450; L = int(N / FPS * SR)
W = os.path.join(os.path.dirname(__file__), '..', 'sfx', 'wav')
rng = np.random.default_rng(7)

def load(i):
    sr, x = w.read(f'{W}/{i}.wav'); x = x.astype(float) / 32768
    return x

def trim_peak(x, pre=0.01, dur=None):
    env = np.abs(x); th = env.max() * 0.2
    s = max(0, int(np.argmax(env > th) - pre * SR))
    y = x[s:] if dur is None else x[s:s + int(dur * SR)]
    if dur: y = y * np.r_[np.ones(len(y) - 480), np.linspace(1, 0, 480)][:len(y)]
    return y / (np.abs(y).max() + 1e-9)

def db(g): return 10 ** (g / 20)
f2s = lambda f: int(round(f / FPS * SR))

S = {
    'tik': trim_peak(load(2935), dur=0.35), 'tunk': trim_peak(load(2934), dur=0.3), 'wood': trim_peak(load(2182), dur=0.25),
    'ting': trim_peak(load(2936), dur=0.6), 'clink': trim_peak(load(2836), dur=0.5), 'bubble': trim_peak(load(2445), dur=1.3),
    'paper': trim_peak(load(1530), dur=0.45), 'flick': trim_peak(load(2002), dur=0.25), 'card': trim_peak(load(2001), dur=0.12),
    'pen': trim_peak(load(2998), dur=0.3), 'bell': trim_peak(load(935), dur=1.1), 'plop': trim_peak(load(3000), dur=0.35),
    'foam': trim_peak(load(3181), dur=1.2), 'stir': trim_peak(load(2835), dur=0.8), 'rustle': trim_peak(load(2380), dur=0.5),
}

def env_exp(n, tau): return np.exp(-np.arange(n) / (tau * SR))
def thump(f0=95, f1=48, dur=0.14):
    n = int(dur * SR); t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.03); ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) * env_exp(n, 0.045)
    y = np.tanh(2.2 * y)  # telefon hoparlöründe duyulsun diye üst harmonik
    return y / np.abs(y).max()
def stamp():
    a = S['wood']; b = thump(); n = max(len(a), len(b)); y = np.zeros(n)
    y[:len(a)] += a * 0.9; y[:len(b)] += b * 0.8; return y / np.abs(y).max()
def tink(freq, dur=0.32):
    n = int(dur * SR); t = np.arange(n) / SR
    y = sum(a * np.sin(2 * np.pi * freq * k * t) * env_exp(n, d) for k, a, d in [(1, 1, 0.12), (2.76, 0.45, 0.06), (5.4, 0.2, 0.03)])
    y[:48] *= np.linspace(0, 1, 48); return y / np.abs(y).max()
def tick():
    n = int(0.012 * SR); y = rng.normal(0, 1, n) * env_exp(n, 0.002)
    return sg.lfilter(*sg.butter(2, 3000 / (SR / 2), 'high'), y)
def breath(dur=0.4, up=True):
    n = int(dur * SR); y = rng.normal(0, 1, n)
    y = sg.lfilter(*sg.butter(2, [600 / (SR / 2), 4000 / (SR / 2)], 'band'), y)
    e = np.sin(np.linspace(0, np.pi, n)) ** 1.5; y = y * e
    return y / np.abs(y).max()
def kick():
    y = thump(110, 52, 0.18); return y

fol = np.zeros(L + SR); mus = np.zeros(L + SR)
def put(buf, f, x, g):
    s = f2s(f) if not isinstance(f, float) else int(f * SR)
    e = min(len(buf), s + len(x)); buf[s:e] += x[:e - s] * db(g)

# --- foley haritası (kare: ses) ---
put(fol, 1, stamp(), -2)                   # GÜVENME damgası
put(fol, 17, S['ting'], -14)              # halka
put(fol, 31, breath(0.45), -16)            # iris
for f in (53, 67): put(fol, f, S['pen'], -15)
for f in range(53, 84, 3): put(fol, f, tick(), -30)  # sayaç
put(fol, 83, S['clink'], -9); put(fol, 88, S['clink'], -13)
put(fol, 84, stamp(), -12)                 # "kaydet" damgası
for k, f in enumerate(range(90, 109, 3)): put(fol, f, tink(880 * 2 ** (k / 12 * 2)), -19 + k * 0.6)
put(fol, 110, tink(1760, 0.5), -12)
put(fol, 96, S['rustle'], -20)
for f in (110, 116, 122): put(fol, f, S['card'], -22)
put(fol, 146, S['tunk'], -2)               # fincan tabağa kapanır
put(fol, 150, S['plop'], -30)              # karanlıkta tek damla
put(fol, 154, S['paper'], -12); put(fol, 155, S['card'], -10)
put(fol, 158, S['foam'], -24)
put(fol, 173, stamp(), -3)                 # ONAYLANDI
put(fol, 208, S['stir'], -14)
put(fol, 225, stamp(), -6); put(fol, 233, S['plop'], -12)
put(fol, 277, S['paper'], -12); put(fol, 278, S['bell'], -15)
for f in (277, 286, 294): put(fol, f, stamp(), -8)
put(fol, 312, stamp(), -1)                 # @ damgası
for f in (346, 352, 358): put(fol, f, S['flick'], -9)
put(fol, 363, S['card'], -7)
put(fol, 398, S['paper'], -12)
for f in range(402, 432, 6): put(fol, f, S['pen'], -18)
put(fol, 433, S['tik'], -6)
put(fol, 436, breath(0.4), -20)

# oda tonu (dijital sıfır olmasın)
room = sg.lfilter(*sg.butter(1, 800 / (SR / 2)), rng.normal(0, 1, len(fol)))
room = room / np.abs(room).max(); fol += room * db(-52)

# --- müzik: cezve yatağı + vuruş ---
bed = load(1817)[int(1.5 * SR):int(1.5 * SR) + L + SR]
bed = sg.lfilter(*sg.butter(2, 2500 / (SR / 2)), bed); bed /= np.abs(bed).max()
xf = int(0.5 * SR)  # dikiş: sonun kuyruğu başa karışır
loop = bed[:L].copy(); tail = bed[L:L + xf]
loop[:xf] = loop[:xf] * np.linspace(0, 1, xf) + tail * np.linspace(1, 0, xf)
bedg = np.ones(L)
a, b = f2s(146), f2s(154); bedg[a:b] = 0; bedg[b:f2s(208)] = np.linspace(0.3, 1, f2s(208) - b)
mus[:L] += loop * bedg * db(-27)
beat = 60 / 104
t = 0.0; k = 0
while t < N / FPS - 0.01:
    f = t * FPS
    silent = 146 <= f < 154; half = 154 <= f < 208
    if not silent and (not half or k % 2 == 0):
        put(mus, float(t), kick(), -15)
        if k % 4 == 2: put(mus, float(t), S['ting'][:int(0.25 * SR)], -24)
    t += beat; k += 1

def master(x, name):
    x = x[:L]
    st = np.stack([x, x], 1); st = st / (np.abs(st).max() + 1e-9) * 0.7
    w.write(name + '.raw.wav', SR, (st * 32767).astype(np.int16))

out = os.path.join(os.path.dirname(__file__), 'public')
master(fol + mus, f'{out}/mix'); master(fol, f'{out}/foley')
print('ok', L / SR)
