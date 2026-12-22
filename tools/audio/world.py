# The woods: beds of wind, water and rain that a gust number can drive, things that fall, and the animals that give you away.
# Beds are even on purpose. The swell comes from the game's own wind, so what sways and what hisses agree.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
from matter import one, put, bub, chips
R = np.random.default_rng
RU = [norm(bp(load(f'rustle{i}'), 250, 11000), 0) for i in range(1, 21)]
def pan(x, p): return np.stack([x * np.cos(p * np.pi / 2), x * np.sin(p * np.pi / 2)], -1)
def add(y, x, k, g=1): n = len(y); m = min(len(x), n); y[(int(k) + np.arange(m)) % n] += x[:m] * g
def bed(k, t, T, lo=60, hi=None, ev=.35, off=7.3):               # a stereo loop from a recording; two far apart stretches make left and right if it is mono
    x = _pair(k, t, T + 1.5, off); x = bp(x, lo, hi); x = x[int(.3 * SR):]; e = env(x, 1.1); g = (np.percentile(e, 50) / np.maximum(e, 1e-6)) ** ev; return norm(loop_of(x * g[:, None], T, 1.), 0)
def _pair(k, t, T, off):
    x = load(k, 2, t, T); d = np.abs(x[:, 0] - x[:, 1]).max() / max(1e-9, np.abs(x).max())
    if d > .05: return x
    y = load(k, 2, t + off, T); n = min(len(x), len(y)); return np.stack([x[:n, 0], y[:n, 1]], -1)
def hiss(T, lo, hi, seed, o=1): return np.stack([cbp(noise(int(T * SR), seed + c), lo, hi, o) for c in range(2)], -1)
def lvl(x, d): return x * lin(d) / np.sqrt((x ** 2).mean())
def sway(n, seed, lo, hi, f): return wander(n, seed, lo, hi, f)[:, None]

def beds():
    T = 14.; n = int(T * SR)
    # a hay field: wide, low, with the thin whisper of cut stems near the ground
    y = lvl(bed('sa_stormarwen2022', 20, T, 45, 900, .7), -20) + lvl(hiss(T, 90, 600, 10), -24) * sway(n, 11, .5, 1.2, .5) + lvl(hiss(T, 1800, 6500, 12), -39) * sway(n, 13, .3, 1.4, .8); save('wind_open', y, True, q=72)
    # bare hardwoods with the last oak and beech leaves on: a grainy hiss over a dark roar, and dry leaves rattling on their twigs
    r = R(14); y = lvl(bed('sa_stormarwen2022', 52, T, 70, 7000, .7), -21) + lvl(hiss(T, 420, 1700, 15), -29) * sway(n, 16, .4, 1.2, .6); g = wander(n, 17, 0, 1, .7); z = np.zeros((n, 2))
    for i in range(420):
        k = r.integers(n)
        if r.random() > g[k] ** 1.4: continue
        x = RU[r.integers(20)]; a = r.integers(max(1, len(x) - int(.3 * SR))); x = fade(pitch(x[a:a + int(r.uniform(.15, .5) * SR)], r.uniform(1., 1.6)), .04, .1); d = r.random(); add(z, pan(bp(x, 900, 9500 - 5500 * d), r.uniform(.08, .92)), k, (1 - .7 * d) * (.3 + g[k]))
    save('wind_hard', y + lvl(z, -31), True, q=80)
    # hemlock and pine: no rattle at all, one long breath, higher when it presses
    y = lvl(hiss(T, 240, 900, 20), -22) * sway(n, 21, .55, 1.15, .4) + lvl(hiss(T, 900, 2600, 22), -29) * sway(n, 23, .35, 1.3, .5) + lvl(hiss(T, 2600, 6000, 24), -40) * sway(n, 25, .2, 1.5, .6) + lvl(bed('pk_parkambiencewind', 60, T, 60, 500, .7), -25); save('wind_hem', y, True, q=72)
    # the strong half of a gust: whole crowns moving, wood knocking far off
    y = lvl(bed('sa_stormarwen2022', 84, 10., 60, 9000, .5), -18) + lvl(bed('om_wind', 8, 10., 50, 700, .7), -23); save('wind_gust', y, True, q=80)
    # leaves let go and leaves blown along the ground
    r = R(30); T2 = 12.; m = int(T2 * SR); y = np.zeros((m, 2)); g = wander(m, 31, 0, 1, .4)
    for i in range(300):
        k = r.integers(m)
        if r.random() > g[k] ** 1.3 * .9 + .15: continue
        x = RU[r.integers(20)]; a = r.integers(max(1, len(x) - int(.25 * SR))); x = x[a:a + int(r.uniform(.2, .9) * SR)]; x = fade(pitch(x, r.uniform(.8, 1.35)), .04, min(.15, len(x) / SR * .4)); d = r.random(); add(y, pan(bp(x, None, 9000 - 6500 * d), r.uniform(.05, .95)), k, (1 - d * .75) * r.uniform(.4, 1) * (.35 + g[k]))
    save('leaves', y, True, q=72)
    # frost quiet: the hum of nothing, far road and farm, so silence is never digital
    y = lvl(hiss(9., 50, 160, 34), -30) * sway(9 * SR, 35, .6, 1.2, .3) + lvl(hiss(9., 300, 1100, 36), -46) + lvl(hiss(9., 4000, 9000, 38), -58); save('quiet', y, True, q=48)

def water():
    r = R(40)
    def bubbles(y, m, f, g, T=(.02, .07)):
        a = np.sqrt((y ** 2).mean())
        for i in range(m): x = bub(np.exp(r.uniform(*np.log(f))), .09)[:int(r.uniform(*T) * 1.6 * SR)]; add(y, pan(fade(x, .001, .008), r.random()), r.integers(len(y)), r.uniform(.2, 1) * a * g)
        return y
    save('brook_s', bubbles(bed('om_stream', 24, 9., 220, 9000, .6), 210, (420, 1600), 2.2), True, q=72); save('brook_l', bubbles(lvl(bed('pk_parkambienceriver', 40, 9., 110, None, .5), -18) + lvl(hiss(9., 90, 380, 42), -26), 60, (300, 900), 1.4), True, q=80)
    y = lvl(bed('pk_parkambienceriver', 150, 8., 60, 9000, .5), -18) + lvl(hiss(8., 60, 260, 44), -20) * sway(8 * SR, 45, .7, 1.1, 2); save('dam', y, True, q=72)
    # rain by what it lands on
    def drops(T, m, mk, g=1., seed=50):
        y = np.zeros((int(T * SR), 2)); q = R(seed)
        for i in range(m): add(y, pan(mk(q), q.uniform(.03, .97)), q.integers(len(y)), g * q.random() ** 2.2)
        return y
    lf = lambda q: burst(.02, 700, 7000 * q.uniform(.5, 1.2), q.uniform(180, 420), int(q.integers(1e6)), 1, .0005) * .8
    y = lvl(bed('cd_weather_heavyrain', 3, 11., 260, None, .5), -21) + lvl(drops(11., 900, lf), -27); save('rain_leaves', y, True, q=80)
    y = lvl(bed('om_storm', 12, 11., 180, None, .5), -21) + lvl(drops(11., 260, lambda q: bump_(q)), -30); save('rain_open', y, True, q=72)
    S_ = [norm(bp(pitch(one(k, 0, .14, 500), p), 500, None), 0) for k, p in (('wm_metal2', 1.4), ('mw_metalsheet02', 1.8), ('sk_SmallCanFlick', 1.2), ('mw_metalsheet04', 2.))]
    y = lvl(drops(9., 1500, lambda q: fade(pitch(S_[q.integers(4)], q.uniform(.8, 1.5)), 0, .05), seed=52), -20) + lvl(bed('om_window', 6, 9., 150, 5000, .5), -25); save('rain_roof', y, True, q=80)
    y = lvl(drops(7., 520, lambda q: norm(mix((burst(.03, 900, 8500, q.uniform(140, 300), int(q.integers(1e6)), 1, .0004), 1, 0), (np.sin(2 * np.pi * q.uniform(170, 260) * tt(.03)) * np.exp(-tt(.03) * 120), .5, 0)), 0), seed=54), -20); save('rain_hood', y, True, q=72)
    put('drip', [mix((lf(r), .6, 0), (one('bf_bfh1hit09', 0, .05, 500), .05, 0), (bub(r.uniform(700, 1500), .05), .25 * (i % 2), .004), (bp(RU[i][:int(.05 * SR)], 900), .3, .002)) for i in range(5)], -30)
    for i, (k, T, a) in enumerate((('cd_weather_thunder_near', 11.5, 0), ('cd_weather_thunder_far', 10.5, 0))): save(f'thunder_{i + 1}', fade(norm(bp(load(k)[int(a * SR):int((a + T) * SR)], 28, None), 0), .01, 4.))
def bump_(q): return norm(np.sin(2 * np.pi * q.uniform(120, 240) * tt(.04)) * np.exp(-tt(.04) * 110) + burst(.04, 500, 4000, 200, int(q.integers(1e6)), 1) * .6, 0)

W = ir_woods(1.8, 31, 3400)
def far(x, wet=.55, hi=5200, lo=200, tail=1.3): x = fade(norm(bp(x, lo, hi), 0), .003, min(.08, len(x) / SR * .2)); w = norm(conv(x, W), 0); y = mix((x, 1 - wet * .55, 0), (w, wet * .42, 0)); return fade(y[:len(x) + int(tail * SR)], .005, min(tail, .9))
def falls():
    r = R(60); y = []
    for i in range(5):                                          # one dry leaf coming down through twigs: tick, tick, and the litter
        ev = [(.02 + .22 * j + r.uniform(0, .12), fade(bp(RU[r.integers(20)][:int(.07 * SR)], 1500), .002, .05), r.uniform(.15, .5)) for j in range(r.integers(1, 4))]; ev.append((ev[-1][0] + r.uniform(.2, .35), fade(bp(RU[r.integers(20)][:int(.16 * SR)], 900, 9000), .004, .1), 1.)); y.append(norm(grains(ev[-1][0] + .3, ev), 0))
    put('leaf_fall', y, -34); y = []
    for i in range(4):                                          # acorns: off a branch, off another, through the leaves, a small bounce. It sounds like a step until you know it
        ks_ = [fade(pitch(one(k, 0, .09, 300), r.uniform(1.3, 1.8)), 0, .05) for k in ('wm_wood14', 'wm_wood17', 'mw_woodhit06')]; ev = [(.01, ks_[i % 3], .8)] + ([(.16 + r.uniform(0, .1), ks_[(i + 1) % 3], .5)] if i % 2 else []); t = ev[-1][0] + r.uniform(.22, .4); ev += [(t, fade(bp(RU[r.integers(20)][:int(.12 * SR)], 500), .001, .08), 1.), (t, thump(190, 110, .05, 60), .7), (t + .13, fade(bp(RU[r.integers(20)][:int(.07 * SR)], 800), .001, .05), .4)]; y.append(norm(grains(t + .35, ev), 0))
    put('acorn', y, -27)
    cr = lambda k, t, T, p, lo=60, hi=5000: fade(norm(bp(pitch(load(k)[int(t * SR):int((t + T * p) * SR)], p), lo, hi), 0), .05, .3)
    put('trunk_creak', [far(cr('tk_treecreak', .1, 2.4, .8), .6, 3200, 90), far(cr('tk_treecreak', 2.9, 1.1, .7), .6, 3200, 90), far(cr('e_doorwo_2_91912_A', 0, 2.4, .5), .7, 2600, 80), far(cr('e_doorwo_5_177779_A', .1, 2.6, .42), .7, 2600, 80), far(sec(load('crk3'), 2.7, 4.2), .8, 2200)], -27)
    put('trunk_knock', [far(one(k, 0, .4, 90, p=.8), .75, 2200, 90) for k in ('mw_woodhit07', 'mw_woodhit01', 'qi_qubodupImpactWood')], -28); put('frost_pop', [far(one(k, 0, .1, 400, p=1.3), .7, 5200, 300) for k in ('wd_crack02', 'wd_crack06', 'wm_wood14')], -32)
    put('thud_far', [far(one('mw_woodhit08', 0, .5, 40, p=.6), .8, 700, 40)], -24)

def birds():
    r = R(70); sm = lambda t, T, a=.01, b=.03: np.minimum(1, np.minimum(t / a, (T - t) / b)).clip(0)
    def voice(T, f, form, seed, ks=14, am=0, amf=0, nz=0, slope=0., a=.012, b=.04):      # a syrinx: harmonics of a moving note through a moving mouth, roughened
        t = tt(T); u = t / T; fr = np.interp(u, *f) if isinstance(f, tuple) else f(u); z = cbp(noise(len(t), seed), None, 90, 2); z /= np.abs(z).max(); fr = fr * (1 + .012 * z); ph = 2 * np.pi * np.cumsum(fr) / SR; y = np.zeros(len(t))
        for k in range(1, ks + 1): fk = k * fr; y += sum(g * np.exp(-((fk - c) / w) ** 2) for c, w, g in form) * k ** -slope * np.sin(k * ph + k * k * .7)
        if am: q = cbp(noise(len(t), seed + 1), None, 60, 2); y *= 1 - am * (.5 + .5 * np.sin(2 * np.pi * amf * t + 1.5 * q / np.abs(q).max()))
        if nz: y = y / np.abs(y).max() + nz * norm(sum(g * bp(noise(len(t), seed + 2), max(200, c - w), c + w, 1) for c, w, g in form), 0) * (.5 + .5 * np.abs(y) / np.abs(y).max())
        return norm(y * sm(t, T, a, b), 0)
    def seq(*ev): return grains(max(t + len(x) / SR for t, x, g in ev) + .02, ev)
    # blue jay: a harsh falling jeer that carries through the whole wood
    jeer = lambda s, T=.36, p=1.: voice(T, ([0, .08, .3, 1], [900 * p, 1240 * p, 1290 * p, 1090 * p]), [(2500 * p, 700, 1.), (3700 * p, 800, .75), (5100, 900, .3)], s, 8, .5, 122, .42, 0, .015, .07)
    put('jay', [far(seq((0, jeer(71), 1), (.5, jeer(72, .34, .985), .95)), .4, 8000), far(seq((0, jeer(73, .3, 1.02), .9), (.4, jeer(74, .32, 1.01), 1), (.82, jeer(75, .36, .98), .9), (1.3, jeer(76, .33, .97), .7)), .45, 8000), far(jeer(77, .42), .5, 7000)], -20)
    bell = lambda f, T: (lambda t: np.sin(2 * np.pi * f * t + .8 * np.sin(2 * np.pi * f * .5 * t)) * sm(t, T, .012, .07))(tt(T)); put('jay_bell', [far(seq((0, bell(2150, .09), .7), (.12, bell(2480, .1), .9), (.26, bell(1880, .2), 1.), (.62, bell(2150, .09), .6), (.74, bell(2480, .1), .8), (.88, bell(1880, .2), .9)), .6, 6000)], -26)
    # red squirrel: the long dry rattle, and the scolding chucks that mean something is under his tree
    def pulse(s, f0=6400, f1=2900, T=.022): t = tt(T); f = f1 + (f0 - f1) * np.exp(-t * 160); return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 130) + .5 * np.sin(4 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 170) + .5 * bp(noise(len(t), s), 2200, 9500, 1) * np.exp(-t * 190), 0) * sm(t, T, .0007, .004)
    def rattle(m, rate, s): q = R(s); t = 0; ev = []; [ev.append((t + sum(1 / rate * (1 + .25 * i / m) for i in range(j)) + q.uniform(0, .004), pulse(s + j, 6400 * q.uniform(.93, 1.05) * (1 - .12 * j / m)), (.45 + .55 * np.sin(np.pi * (j + 2) / (m + 3))) * q.uniform(.75, 1))) for j in range(m)]; return seq(*ev)
    put('squirrel_rattle', [far(rattle(44, 17.5, 80), .4, 11000), far(rattle(30, 15, 180), .45, 11000)], -23)
    chuck = lambda s: norm(mix((voice(.055, ([0, .25, 1], [1500, 2300, 1050]), [(2300, 1500, 1.), (4200, 1600, .5)], s, 5, 0, 0, .5, 0, .002, .03), 1, 0), (pulse(s, 5200, 2100, .03), .5, 0)), 0)
    put('squirrel_chuck', [far(seq(*[(t, chuck(300 + 10 * i + j), g) for j, (t, g) in enumerate(z)]), .35, 10000) for i, z in enumerate((((0, 1), (.31, .8), (.55, .9), (.84, .7), (1.2, .9)), ((0, .8), (.2, 1), (.42, .8), (.9, .9)), ((0, 1), (.27, .9))))], -24)
    chip = lambda s: voice(.045, ([0, .3, 1], [2100, 2500, 1300]), [(2100, 900, 1.)], s, 3, 0, 0, .15, 0, .003, .025); put('chipmunk', [far(seq(*[(.52 * j + r.uniform(0, .05), chip(340 + j), r.uniform(.7, 1)) for j in range(5)]), .5, 7000)], -28)
    # chickadees: two or three thin sweeps, then the buzzy dees. More dees when they are upset
    tone = lambda f0, f1, T: (lambda t: np.sin(2 * np.pi * (f0 * t + (f1 - f0) * t * t / (2 * T))) * np.sin(np.pi * t / T) ** .7)(tt(T))
    def dee(T, f=455, c=3650): t = tt(T); v = 1 + .004 * np.sin(2 * np.pi * 31 * t); return norm(sum(np.exp(-((k * f - c) / 900) ** 2) * np.sin(2 * np.pi * k * f * np.cumsum(v) / SR + k * k) for k in range(4, 15)) * sm(t, T, .012, .03), 0)
    y = []
    for i, (nd, f, sw) in enumerate(((3, 452, 3), (4, 468, 2), (2, 440, 3), (8, 462, 2))):
        q = 0; ev = []
        for a, b, T in [(8300, 6400, .045), (7600, 5600, .05), (6500, 4600, .06)][:sw]: ev.append((q, tone(a, b, T), .6)); q += T + .022
        for d in range(nd): T = r.uniform(.115, .15) * (.8 if nd > 6 else 1); ev.append((q, dee(T, f * (1 - .006 * d)), 1 - .05 * d)); q += T + .026
        y.append(far(seq(*ev), .45, 10500))
    put('chickadee', y[:3], -26); put('chickadee_alarm', y[3:], -24)
    y = np.zeros(int(2.4 * SR)); q = 0
    for d in range(5): T = .16; t = tt(T); f = 560 * (1 + .05 * np.sin(np.pi * t / T) + .012 * np.sin(2 * np.pi * 46 * t)); x = sum(np.sin(2 * np.pi * k * np.cumsum(f) / SR) * np.exp(-((k * 560 - 2500) / 900) ** 2) for k in range(1, 10)) * sm(t, T, .02, .04); y[q:q + len(x)] += x; q += int(r.uniform(.33, .4) * SR)
    put('nuthatch', [far(y[:q], .6, 6000)], -28)
    y = np.zeros(int(1.6 * SR)); q = 0.
    for d in range(17): x = norm(pitch(bp(load(f'kwoodhit{d % 5}'), 300, None), 1.7), 0)[:int(.09 * SR)]; k = int(q * SR); y[k:k + len(x)] += x * (np.sin(np.pi * (d + 3) / 22)); q += .062 - .0009 * d
    put('woodpecker', [far(y, .8, 3600), far(seq(*[(t, pitch(one('kwoodhit%d' % (j % 5), 0, .08, 300), 1.5), g) for j, (t, g) in enumerate(((0, .7), (.24, 1), (.41, .8), (.92, .9), (1.1, .6), (1.22, 1)))]), .7, 4200)], -27)
    put('pileated', [far(seq(*[(j * (.128 + .002 * j) + r.uniform(0, .008), voice(.075, ([0, .35, 1], [1150, 1620, 1250]), [(1500, 700, 1.), (3000, 700, .3)], 360 + j, 3, .2, 90, .08, 0, .006, .03), .5 + .5 * np.sin(np.pi * (j + 2) / 15)) for j in range(12)]), .6, 5200)], -24)
    put('crow', [far(sec(load('crowA'), 0, 2.75), .45), far(sec(load('crowA'), 2.9, 5), .55), far(sec(load('crowC'), .05, 3.), .55), far(sec(load('crowH'), 0, 3.65), .7, 3400)], -22); put('raven', [far(pitch(sec(load('crowC'), .05, 3.), .66), .6, 2600)], -24)
    def flap(m, rate, s, lo, hi): q = R(s); return seq(*[(j / rate * (1 + .02 * j), norm(bp(noise(int(.8 / rate * SR), s + j), lo, hi, 1) * np.sin(np.pi * tt(.8 / rate)[:int(.8 / rate * SR)] * rate / .8) ** 1.6, 0), np.exp(-j / m * 1.6) * q.uniform(.7, 1)) for j in range(m)])
    put('flush_small', [mix((flap(9, 17, 380, 700, 5000), 1, 0), (fade(bp(RU[3][:int(.3 * SR)], 900), .01, .2), .5, 0)), mix((flap(12, 19, 480, 800, 5500), 1, 0), (fade(bp(RU[9][:int(.25 * SR)], 900), .01, .2), .5, 0))], -25)
    put('grouse', [mix((flap(38, 23, 580, 90, 2600), 1, 0), (np.repeat(1, 1) * fade(bp(RU[7][:int(.5 * SR)], 400), .004, .4), 1, 0), (sat(np.concatenate([thump(130, 70, .04, 60)] * 1), 1.5), .5, 0))], -15)      # a grouse going up at your feet: the loudest harmless thing in the wood
    honk = lambda s, p, T: voice(T, ([0, .22, .3, .8, 1], [360 * p, 420 * p, 560 * p, 520 * p, 400 * p]), [(1150, 420, 1.), (1900, 600, .55), (560, 220, .5), (3000, 700, .2)], s, 9, .15, 60, .06, 0, .015, .05); ev = []; G = [(r.uniform(.85, 1.18), r.uniform(.2, 1), r.uniform(.55, 1.1), r.uniform(0, 1)) for _ in range(13)]
    for j, (p, g, per, t) in enumerate(G):
        while t < 12.6: ev.append((t, bp(honk(700 + int(t * 10) + 97 * j, p * r.uniform(.98, 1.02), r.uniform(.16, .3)), None, 1500 + 3500 * g), g * r.uniform(.5, 1) * np.sin(np.pi * (t + .4) / 13.8) ** 1.2)); t += per * r.uniform(.6, 1.6)
    save('geese', far(seq(*ev), .5, 4200))

def beasts():
    sm = lambda t, T, a=.01, b=.03: np.minimum(1, np.minimum(t / a, (T - t) / b)).clip(0); r = R(90)
    # barred owl: who cooks for you, who cooks for you all
    def hoo(f, T, s, vib=0, g2=.16): t = tt(T); u = t / T; fr = np.interp(u, f[0], f[1]) * (1 + vib * np.sin(2 * np.pi * 13 * t) * u); ph = 2 * np.pi * np.cumsum(fr) / SR; z = bp(noise(len(t), s), 350, 900, 1); return (np.sin(ph) + g2 * np.sin(2 * ph + .4) + .07 * np.sin(3 * ph) + .09 * z / z.std()) * sm(t, T, .035, .07)
    N = [(0, .13, 500, 520, .55), (.27, .13, 510, 530, .6), (.62, .2, 560, 600, .95), (.9, .2, 560, 470, .85)]; ev = []
    for q in (0, 1.62): ev += [(q + t, hoo(([0, .4, 1], [a * .96, b, a]), T, 91 + int(9 * (q + t))), g) for t, T, a, b, g in N[:3 if q else 4]]
    ev += [(1.62 + .93, hoo(([0, .15, .5, 1], [580, 610, 540, 400]), .62, 99, .025), 1.)]; O = grains(3.6, ev); put('owl', [far(O, .75, 2600, 180, 1.6), far(grains(1.2, [(0, hoo(([0, .15, .5, 1], [570, 610, 530, 390]), .75, 101, .03), 1.)]), .75, 2600, 180, 1.6)], -24)
    # coyotes: two or three sound like nine
    def howl(T, f, s, g=1.):
        t = tt(T); u = t / T; z = cbp(noise(len(t), s), None, 9, 2); z /= np.abs(z).max(); fr = np.interp(u, *f) * (1 + .018 * z + .01 * np.sin(2 * np.pi * 6.2 * t) * u); ph = 2 * np.pi * np.cumsum(fr) / SR; y = sum(np.sin(k * ph + k) * k ** -1.1 * (.35 + np.exp(-((k * fr - 1250) / 650) ** 2)) for k in range(1, 9)); return norm(y * sm(t, T, .06, .16) * (1 + .1 * bp(noise(len(t), s + 1), 20, 90, 1)), 0) * g
    yip = lambda s, p: norm(howl(r.uniform(.07, .16), ([0, .3, 1], [750 * p, 1350 * p, 820 * p]), s) * 1., 0)
    ev = [(.1, howl(2.4, ([0, .12, .3, .8, 1], [420, 780, 930, 900, 560]), 110), .9), (1.5, howl(2.6, ([0, .1, .25, .5, .8, 1], [500, 980, 1180, 1050, 1130, 640]), 112), .8), (3.4, howl(2.2, ([0, .15, .4, 1], [460, 820, 1040, 700]), 114), .7), (5.2, howl(2.8, ([0, .1, .4, .7, 1], [520, 1100, 1240, 980, 540]), 116), .8), (6., howl(2., ([0, .2, .6, 1], [430, 860, 800, 520]), 118), .6)]; t = 2.2
    while t < 8.6: ev.append((t, bp(yip(130 + int(t * 50), r.uniform(.8, 1.35)), None, r.uniform(1800, 5000)), r.uniform(.2, .75))); t += r.exponential(.13)
    put('coyotes', [far(grains(9.2, ev), .8, 2600, 250, 1.7), far(grains(3.2, [(.05, howl(2.9, ([0, .1, .3, .75, 1], [440, 800, 960, 930, 520]), 150), 1.)]), .85, 2300, 250, 1.7)], -23)
    # deer: the blow that ends a stalk, and the bounds after it
    t = tt(.34); b = bp(noise(len(t), 160), 700, 6500, 1) * np.exp(-((t - .05) / .035) ** 2) + .6 * bp(noise(len(t), 161), 1500, 5000, 1) * np.exp(-t * 11) * np.minimum(1, t * 60); put('deer_snort', [far(norm(b, 0), .35, 8000), far(grains(1.1, [(0, norm(b, 0), 1), (.6, norm(pitch(b, 1.06), 0), .8)]), .4, 8000)], -17)
    ev = []; [ev.extend([(q, thump(110, 58, .12, 30), g), (q + .01, fade(bp(RU[(j * 3) % 20][:int(.25 * SR)], 400, 8000), .003, .18), g * .7), (q + .06, thump(100, 60, .1, 30), g * .6)]) for j, (q, g) in enumerate(((0, 1), (.42, .9), (.83, .75), (1.25, .55), (1.7, .4), (2.15, .28)))]; put('deer_run', [fade(grains(2.6, ev), .002, .3)], -18)
    put('scurry', [norm(grains(1.3, [(q, fade(bp(RU[r.integers(20)][:int(.08 * SR)], 900, 9500), .002, .06), r.uniform(.3, 1)) for q in np.sort(r.uniform(0, 1.2, 13))]), 0) for _ in range(3)], -28)
    # dogs at the farm
    D = sorted(keys('e_dog')); C = [(k, a, b) for k in D for a, b in acts(k, .18, -26) if .12 < b - a < .9]; C = sorted(C, key=lambda q: -cent(sec(load(q[0]), q[1], q[2])) * -1)[len(C) // 5:]; print('dog', len(C), [(q[0], round(q[1], 2)) for q in C[:6]])
    K = []; [K.append(q) for q in C if q[0] not in [z[0] for z in K]]; put('bark', [fade(norm(expand(bp(sec(load(k), max(0, a - .01), b + .12), 140, 9000), -34), 0), .003, .09) for k, a, b in K[:6]], -14)
    put('dog', [far(sec(load('dogB'), .2, 2.4), .8, 1900), far(sec(load('dogC'), .3, 2.9), .85, 1700)], -25); put('growl', [one('dg_doggrowl', 0, 2., 70)], -18)

if __name__ == '__main__':
    want = sys.argv[1:] or ['beds', 'water', 'falls', 'birds', 'beasts']
    for w in want: globals()[w](); print(w, 'ok', len(META), flush=True)
    flush('world' if not sys.argv[1:] else 'world_' + '_'.join(want))
