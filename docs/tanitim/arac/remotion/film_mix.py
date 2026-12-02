# Kahraman video ses miksi: 15 sn, 450 kare, 30 fps, 104 BPM. Çıktı: public/mix.wav (tam), public/foley.wav (müziksiz)
import numpy as np, scipy.io.wavfile as w, scipy.signal as sg, sys, os
SR = 48000; FPS = 30; N = 720; L = int(N / FPS * SR)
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


fol = np.zeros(L + SR); bedb = np.zeros(L + SR)
def put(buf, f, x, g):
    s = f2s(f); e = min(len(buf), s + len(x)); buf[s:e] += x[:e - s] * db(g)
lp = lambda x, hz: sg.lfilter(*sg.butter(2, hz / (SR / 2)), x)
ting = lp(S['ting'][:int(0.15 * SR)] * np.linspace(1, 0, int(0.15 * SR)) ** 2, 6000)
put(fol, 0, S['clink'], -3); put(fol, 1, ting, -16)        # kaşık fincana
put(fol, 90, S['tik'], -12); put(fol, 92, S['paper'], -16) # kesme + telefon gelir
for f in (118, 132, 148): put(fol, f, S['pen'], -10)        # 3 gerçek dokunuş
put(fol, 162, tink(1320, 0.45), -15)                       # skor
put(fol, 270, S['tik'], -12)
put(fol, 310, S['tunk'], -1)                               # fincan tabağa kapanır
put(fol, 326, S['paper'], -11); put(fol, 327, S['card'], -9)
put(fol, 420, S['tik'], -12)
for f in (455, 490): put(fol, f, S['flick'], -8)
for f in (525, 529, 533): put(fol, f, S['card'], -11)
put(fol, 626, stamp(), -2)                                 # imza: simge damgası
put(fol, 636, ting, -20)
room = lp(rng.normal(0, 1, len(fol)), 800); fol += room / np.abs(room).max() * db(-52)
bed = lp(load(1817)[int(1.5 * SR):], 1500); bed = np.resize(bed, L); bed /= np.abs(bed).max()
g = np.ones(L); a, b = f2s(310), f2s(326); g[a:b] = 0; g[b:f2s(420)] = np.linspace(0, 0.6, f2s(420) - b)
g[f2s(620):] = np.linspace(1, 0, L - f2s(620))
bedb[:L] = bed * g * db(-30)
def master(x, name):
    x = x[:L]; x[-480:] *= np.linspace(1, 0, 480)
    st = np.stack([x, x], 1); st = st / (np.abs(st).max() + 1e-9) * 0.7
    w.write(name + '.raw.wav', SR, (st * 32767).astype(np.int16))
out = os.path.join(os.path.dirname(__file__), 'public')
master(fol + bedb, f'{out}/film-mix'); print('ok', L / SR)
