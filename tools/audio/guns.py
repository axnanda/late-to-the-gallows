# Guns: per id several near shots (blast, body, roar, action), one or two heard from the middle distance, far reports by class,
# rolling tails, the crack of a passing round, and every step of every reload.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *

def hit(k, i=0, dur=.32, gap=1.2): o = onsets(load(k), .1, gap); return norm(take(k, o[min(i, len(o) - 1)], dur, .002), 0)
def roar(k, i=0, dur=.7, a=.16, hi=6000):                       # what the ground and the trees gave back, moved up under the blast so it fills the first half second
    o = onsets(load(k), .1, 1.2); x = take(k, o[min(i, len(o) - 1)], dur + a, .0); return norm(bp(fade(x[int(a * SR):], .012, dur * .6), 90, hi), 0)
def sq(x, d): return norm(np.tanh(norm(x, 0) * d), 0)
def smash(x, lo=2.2, md=3.2, hi=3.0, bal=(1., .85, .6), f=(210, 1500)):   # close microphones give a needle: squeeze three bands on their own so the shot has body
    a, b, c = bp(x, 28, f[0], 2), bp(x, f[0], f[1], 2), bp(x, f[1], None, 2); return sq(a, lo) * bal[0] + sq(b, md) * bal[1] + sq(c, hi) * bal[2]
def push(z, want):                                               # clip softly, only as hard as it takes to reach the wanted loudness
    z = norm(z, 0); d = 1.
    while d < 9 and fast(norm(np.tanh(z * d), 0)) < want: d *= 1.15
    return norm(np.tanh(z * d), 0)
def click(k, i=0, dur=.09, lo=600, hi=None): return fade(norm(bp(act(k, i), lo, hi), 0)[:int(dur * SR)], .001, dur * .5)

def near(srcs, roars, f0, f1, tl, kl, bal=(1, .85, .6), drv=(2.2, 3.2, 3.), low=.8, rg=.32, mech=None, mg=.16, mt=.028, T=.75, cut=None, seed=0, end=1.5, wide=.13, extra=None, tilt=8.):
    out = []
    for n, (k, i) in enumerate(srcs):
        r = np.random.default_rng(seed + n); x = fade(hit(k, i), .0005, wide); y = smash(x, *drv, bal=bal); y = fade(y, .0003, wide)
        q = [(y, 1, 0), (thump(f0 * r.uniform(.96, 1.04), f1, tl, kl), low, .0012), (roar(*roars[n % len(roars)], T), rg, .006)]
        if mech: m = mech[n % len(mech)]; q += [(m, mg, mt * r.uniform(.94, 1.06))]
        if extra: q += [(e, g, t) for e, g, t in extra(n, r)]
        z = pad(mix(*q), int(T * SR)); z = push(peak(shelf(bp(z, 34, cut), 900, tilt), 480, 4.5, .8), -10.2 - 4 * max(0, 1.8 - end) / .6); out.append(fade(z, .0003, T * .55))
    return out
def put(name, xs, **k):
    for i, x in enumerate(xs): save(f'{name}_{i + 1}' if len(xs) > 1 else name, x, **k)

def shots():
    bcg = [click('D_12'), click('D_11'), click('D_13'), click('D_13', 1)]                     # a carrier running home
    r1 = [('D_24', 0), ('D_24', 1), ('D_26', 0), ('D_26', 1)]; r2 = [('T_31', 0), ('T_31', 1), ('T_23', 0), ('T_22', 1)]
    put('shot_bolt', near([('B_23', 0), ('W_28', 0), ('W_26', 0)], [('W_24', 0), ('L_18', 0), ('W_24', 1)], 118, 44, .34, 15, low=.95, rg=.42, T=1.0, end=1.7, seed=1), q=112)
    put('shot_lever', near([('I_19', 0), ('L_20', 0), ('I_22', 0)], [('I_21', 0), ('I_18', 0), ('L_18', 0)], 104, 48, .30, 16, bal=(1, 1, .46), low=.95, rg=.4, T=.95, cut=9000, end=1.7, seed=11), q=104)
    put('shot_dmr', near([('W_29', 0), ('U_13', 0), ('U_13', 1)], [('W_24', 1), ('T_19', 0), ('W_24', 0)], 110, 46, .30, 16, low=.9, rg=.36, mech=[pitch(b, .86) for b in bcg], mg=.2, mt=.034, T=.95, end=1.7, seed=21), q=104)
    put('shot_smart', near([('D_27', 0), ('D_32', 0), ('D_27', 1), ('D_32', 1)], r1, 142, 60, .2, 24, bal=(.85, .85, .72), low=.7, rg=.3, mech=bcg, mg=.2, T=.7, end=1.7, seed=31), q=96)
    snap = [norm(bp(hit(k, i, .05), 2600, None), 0) for k, i in (('D_32', 0), ('D_27', 1), ('D_32', 1), ('D_27', 2))]
    put('shot_m4', near([('T_29', 0), ('T_31', 0), ('T_29', 1), ('T_31', 1)], r2, 108, 58, .15, 26, bal=(.8, .75, .5), drv=(1.8, 2.4, 2.4), low=.55, rg=.2, mech=bcg, mg=.42, T=.55, end=1.4, seed=41, extra=lambda n, r: [(fade(snap[n], .0003, .03), .34, 0)]), q=96)
    put('shot_hush', near([('T_29', 0), ('T_31', 1), ('T_29', 1)], r2, 96, 54, .13, 30, bal=(.9, .8, .22), drv=(1.6, 1.8, 1.4), low=.6, rg=.1, mech=[pitch(b, .95) for b in bcg], mg=.55, mt=.032, T=.42, cut=6200, end=1.25, seed=51), q=88)
    put('shot_pistol', near([('X_43', 0), ('X_45', 0), ('X_43', 1)], [('X_45', 0), ('X_42', 0)], 128, 70, .10, 34, bal=(.8, .8, .4), drv=(1.6, 2., 1.8), low=.5, rg=.1, mech=[click('X_16'), click('X_15'), click('X_17')], mg=.42, mt=.03, T=.38, cut=8200, end=1.2, seed=61), q=88)
    put('shot_revolver', near([('V_24', 0), ('V_26', 0), ('V_25', 0)], [('V_24', 0), ('A_35', 0), ('V_24', 1)], 148, 62, .22, 22, bal=(.9, .95, .62), low=.75, rg=.36, T=.8, end=1.7, seed=71), q=96)
    put('shot_pump', near([('O_18', 0), ('H_19', 0), ('O_20', 0)], [('H_18', 0), ('O_18', 1), ('H_18', 1)], 98, 40, .36, 14, bal=(1, .95, .42), drv=(2.6, 3.2, 2.6), low=1.05, rg=.42, T=1., cut=9500, end=1.9, seed=81), q=104)
    tung = lambda n, r: [(fade(fracture(.10, 900 + n, 2600, 30, 2500, 11000, (.0002, .0012)), .001, .05), .10, .001)]
    put('shot_dshot', near([('O_19', 0), ('H_21', 0), ('O_21', 0)], [('O_18', 1), ('H_18', 1)], 112, 46, .3, 17, bal=(.95, .95, .55), drv=(2.6, 3.4, 2.8), low=.95, rg=.36, mech=[pitch(b, .8) for b in bcg], mg=.24, mt=.045, T=.9, end=1.9, seed=91, extra=tung), q=104)
    # the 20: a rifle an octave down, a second push behind it, gas thrown back by the brake, and the receiver singing
    ringy = lambda n, r: [(bar(212 + 9 * n, .9, 5, 7, .75, n), .10, .004), (fade(burst(.5, 180, 2400, 9, 95 + n, 1, .012), .001, .3), .42, .010), (thump(46, 24, .7, 7), .9, .012), (fade(fracture(.7, 40 + n, 260, 5, 300, 4200, (.001, .006)), .1, .3), .1, .08)]
    base = []
    for k, i in (('B_23', 0), ('W_28', 1), ('B_19', 0)): base.append(hit(k, i, .3))
    y = []
    for n, x in enumerate(base):
        r = np.random.default_rng(300 + n); a = smash(pitch(fade(x, .0004, .14), .62), 3, 4, 3.4, (1, .95, .62)); b = smash(pitch(fade(x, .0004, .14), .8), 2, 3, 3.4, (0, .5, .7))
        z = mix((fade(a, .0004, .1), 1, 0), (fade(b, .0004, .08), .5, 0), (thump(92, 30, .55, 11), 1.15, .001), (pitch(roar('L_18' if n else 'W_24', 0, 1.2, .15, 4500), .72), .6, .008), *ringy(n, r)); z = pad(z, int(1.7 * SR)); y.append(fade(np.tanh(norm(shelf(bp(z, 24, None), 800, 8), 0) * 2.3), .0004, .9))
    put('shot_at20', y, q=112)
    # the Forty: a hollow cough, tube and air
    y = []
    for n in range(2):
        x = norm(bp(load('cd_launchers_launcher_1'), 60, 5000), 0)[:int(.5 * SR)]; tube = shell(186 + 8 * n, .35, 34, 6, 5 + n) * .5 + modal([92, 176, 281, 402], [26, 32, 40, 48], [1, .8, .7, .5], .35, n, .002)
        y.append(fade(np.tanh(norm(mix((thump(150, 62, .2, 24), 1, 0), (norm(tube, 0), .7, .001), (x, .55, 0), (burst(.16, 300, 2600, 30, 20 + n, 1, .003), .35, .001), (click('O_8'), .1, 0)), 0) * 1.6), .0005, .15))
    put('shot_gl', y)
    # net shell: a soft shotgun, then cloth and cord opening in the air
    y = []
    for n, k in enumerate(('O_19', 'H_19')):
        c = norm(bp(act('mo_Cloth03', 0), 500, 7000), 0); fl = grains(.55, [(.03 + .028 * j, fade(burst(.05, 700, 5200, 70, 60 + j + 40 * n), .002, .03), .5 * .86 ** j) for j in range(14)])
        x = near([(k, 0)], [('O_18', 0)], 104, 48, .22, 20, bal=(1, .8, .25), low=.9, rg=.2, T=.7, cut=5200, end=1.5, seed=110 + n)[0]; y.append(fade(np.tanh(norm(mix((x, 1, 0), (fl, .4, .02), (fade(c[:int(.4 * SR)], .05, .3), .14, .06)), 0) * 1.3), .0005, .2))
    put('shot_net', y)
    # WARDEN's sentry: a carbine bolted into a sheet-steel box on a mount that rings
    y = []
    src = [('D_32', 0), ('D_27', 0), ('D_32', 1), ('D_27', 2)]
    for n, z in enumerate(near(src, r1, 130, 58, .18, 25, bal=(.85, .9, .7), low=.7, rg=.28, T=.62, end=1.7, seed=121)): box = plate(168 + 3 * n, .35, 13, 30, .8, 7, 1.4); y.append(fade(np.tanh(norm(mix((z, 1, 0), (norm(box, 0), .16, .001), (norm(bcg[n], 0), .3, .022), (pitch(bcg[n], .6), .2, .045)), 0) * 1.3), .0003, .25))
    put('shot_machine', y, q=96)
    # strings
    b = [('mv_CrossbowShoot', 0), ('mv_CrossbowShoot', 1)]; A = acts('mv_CrossbowShoot'); print('xbow', A)
    y = []
    for n in range(3):
        x = act('mv_CrossbowShoot', n % len(A), pre=.004, maxs=.6); limb = modal([168, 251, 420, 655, 1010], [52, 58, 64, 74, 90], [.7, .8, .6, .5, .3], .2, n, .001)
        y.append(fade(np.tanh(norm(mix((x, 1, 0), (norm(limb, 0), .45, 0), (thump(150, 80, .09, 40), .4, 0), (burst(.05, 900, 4500, 80, 30 + n), .2, .004)), 0) * 1.4), .001, .15))
    put('shot_xbow', y)
    y = []
    for n, k in enumerate(('mv_EnglishLongbowShoot', 'mv_ScythianRecurveShoot', 'cd_bows_bow_1')): y.append(fade(norm(act(k, 0, pre=.004, maxs=.36), 0), .001, .15))
    put('shot_bow', y)
    y = []                                                      # slingshot: rubber let go, pouch slapping the fork
    for n in range(3):
        r = np.random.default_rng(400 + n); s = np.zeros(int(.16 * SR)); t = tt(.16); f = 420 * np.exp(-t * 9) + 150; s = np.sin(2 * np.pi * np.cumsum(f) / SR + 2 * np.sin(2 * np.pi * 95 * t)) * np.exp(-t * 58) * (1 - np.exp(-t * 900))
        y.append(fade(norm(mix((s, .8, 0), (burst(.05, 700, 5000, 90, 410 + n), .7, 0), (burst(.03, 300, 2400, 120, 420 + n), .9, .021 + .004 * n)), 0), .0005, .04))
    put('shot_sling', y)
    # fuse and rocket type noises used by flares and quads that throw themselves
    save('launch_whoosh', fade(norm(bp(act('rk_launch', 0, maxs=2.2), 80, 9000), 0), .01, .8))

def distance():
    W = ir_woods(1.6, 21, 3000); W2 = ir_woods(2.4, 23, 1500)
    def mid(srcs, d=130, T=1.7, low=1., f=(90, 42), cut=None, g=1.4):       # 80 to 300 m: the needle is gone, the ground has joined in
        out = []
        for n, (k, i) in enumerate(srcs):
            o = onsets(load(k), .1, 1.2); x = take(k, o[min(i, len(o) - 1)], T, .002); h = smash(x[:int(.14 * SR)], 2, 2.6, 2.2, (1, .9, .5)); h = fade(h, .0005, .07); tail = norm(fade(x[int(.13 * SR):], .02, T * .5), 0)
            y = mix((h, 1, 0), (tail, .34, .05), (thump(*f, .26, 16), .6 * low, .002)); w = conv(y, W); w = norm(w, 0); y = mix((norm(y, 0), 1, 0), (w, .4, .012)); y = air(pad(y, int(T * SR)), d); y = bp(y, 35, cut); out.append(fade(np.tanh(norm(y, 0) * g), .001, T * .5))
        return out
    put('mid_rifle', mid([('W_24', 0), ('L_18', 0), ('W_25', 0)], T=2.), q=80); put('mid_carbine', mid([('D_24', 0), ('D_26', 1), ('D_23', 0)], T=1.6, f=(110, 52)), q=80); put('mid_shotgun', mid([('H_16', 0), ('O_16', 0)], T=1.9, low=1.4, f=(80, 36)), q=80)
    put('mid_pistol', mid([('V_20', 0), ('A_33', 0)] if has('A_33') else [('V_20', 0), ('V_22', 0)], T=1.3, f=(130, 60)), q=80)
    put('mid_quiet', mid([('T_23', 0), ('T_22', 0)], d=60, T=.8, low=.7, f=(100, 56), cut=4200, g=1.2), q=72)
    x = mid([('W_24', 1), ('L_18', 1)], T=2.); put('mid_at20', [fade(np.tanh(norm(mix((pitch(a, .6), 1, 0), (thump(64, 27, .8, 8), 1, .002)), 0) * 1.8), .001, 1.6) for a in x], q=80)
    def far(srcs, d, T, p=1., f=(70, 34), smear=.6):                    # beyond 300 m: a push, then a long soft roll out of the trees
        out = []
        for n, (k, i) in enumerate(srcs):
            o = onsets(load(k), .1, 1.2); x = pitch(take(k, o[min(i, len(o) - 1)], T, .002), p); h = fade(smash(x[:int(.14 * SR)], 2, 2, 1.6, (1, .8, .3)), .001, .08); tail = norm(fade(x[int(.13 * SR):], .03, T * .5), 0)
            y = mix((h, 1, 0), (tail, .5, .06), (thump(*f, .34, 11), .8, .003)); w = norm(conv(y, W2), 0); y = mix((norm(y, 0), 1 - smear * .5, 0), (w, smear, .02)); y = air(pad(y, int((T + .9) * SR)), d); out.append(fade(norm(bp(y, 32, None), 0), .002, T * .7))
        return out
    put('far_rifle', far([('W_25', 0), ('L_19', 0), ('I_18', 0), ('W_23', 0)], 420, 2.6), rate=32000, q=64); put('far_carbine', far([('D_25', 0), ('D_26', 0), ('C_18', 0), ('D_25', 1)], 380, 2.1, f=(84, 42)), rate=32000, q=64)
    put('far_shotgun', far([('O_17', 0), ('H_15', 0)], 420, 2.6, .94, (64, 32)), rate=32000, q=64); put('far_at20', far([('W_25', 1), ('L_17', 0)], 420, 4.2, .55, (48, 24), .75), rate=32000, q=64)

def tails():
    # what the valley says back when nothing nearer does: the recorded roll of real shots, spread wide, plus slopes further and further off
    def roll(ks, T, p, hi, seed):
        n = int(T * SR); r = np.random.default_rng(seed); y = np.zeros((n, 2)); 
        for c in range(2):
            z = np.zeros(n)
            for j, (k, i) in enumerate(ks):
                o = onsets(load(k), .1, 1.2); x = pitch(take(k, o[min(i, len(o) - 1)], 3.2, 0), p); x = norm(fade(x[int(.17 * SR):], .05, 1.6), 0)
                for m in range(4): t = .03 + (m + r.random() * .8) * T * .15 + .12 * j; g = np.exp(-t * 3.4 / T * 1.6) * r.uniform(.6, 1); w = air(x, 90 + 260 * t); q = int(t * SR); L = min(len(w), n - q); z[q:q + L] += w[:L] * g if L > 0 else 0
            y[:, c] = z
        y = bp(y, 45, hi); t = np.arange(n) / SR; y *= (np.exp(-t * 4.6 / T))[:, None]; i = int(np.argmax(env(y, .02) > .1 * env(y, .02).max())); return fade(y[max(0, i - 400):], .02, T * .5)
    save('echo_rifle', roll([('W_25', 0), ('L_19', 0), ('W_24', 0)], 5.2, 1., 3200, 5), rate=32000, q=72, stereo=1); save('echo_small', roll([('V_21', 0), ('D_25', 0)], 3.4, 1.05, 3600, 6), rate=32000, q=64, stereo=1); save('echo_at20', roll([('W_25', 1), ('L_17', 0), ('L_19', 1)], 8.5, .58, 2200, 7), rate=32000, q=72, stereo=1)

def rounds():
    # a round going past: the N-shaped crack (two edges a fifth of a millisecond apart), its slap off the ground, then the hiss
    y = []
    for n in range(4):
        r = np.random.default_rng(500 + n); m = int(.00028 * SR * r.uniform(.9, 1.2)); N = np.zeros(int(.12 * SR)); N[4:4 + m] = np.linspace(1, -1, m); N = bp(N, 120, 15000, 1); N = norm(N, 0); g = np.zeros_like(N)
        for j in range(26): t = .0015 + r.random() ** 1.6 * .05; g += np.roll(bp(N, 700, 9000 * r.uniform(.4, 1)), int(t * SR)) * np.exp(-t * 60) * r.uniform(.1, .5) * r.choice([-1, 1])
        x = mix((N, 1, 0), (g, .8, 0), (burst(.09, 1500, 9000, 55, 510 + n), .18, .001)); y.append(fade(np.tanh(norm(x, 0) * 1.8), .0002, .05))
    put('crack', y)
    ks = [k for k in ('mv_CrossbowBoltPass', 'mv_CrossbowBoltPassby', 'mv_ScythianRecurveArrowPass', 'mv_ScythianRecurveArrowPassby') if has(k)]
    put('arrow_pass', [fade(act(k, 0, maxs=.45), .03, .2) for k in ks[:3]])
    y = []
    for n in range(3):                                          # subsonic or spent: a fast fluttering breath
        t = tt(.22); f = 2600 * np.exp(-t * 9) + 500; z = bp(noise(len(t), 520 + n), 700, 7000) * np.exp(-((t - .06) / .035) ** 2); w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-((t - .06) / .03) ** 2) * .25; y.append(fade(norm(z / np.abs(z).max() + w, 0), .002, .05))
    put('whizz', y)
    y = []
    old = [k for k in keys('ricochet')] 
    for n in range(5):                                          # a tumbling scrap of copper: a falling note with a wobble that quickens
        r = np.random.default_rng(530 + n); T = r.uniform(.5, .95); t = tt(T); f0 = r.uniform(1500, 3400); f = f0 * np.exp(-t * r.uniform(.9, 1.7)) * (1 + .02 * np.sin(2 * np.pi * (16 + 18 * t) * t)); w = (.55 + .45 * np.sin(2 * np.pi * (15 + 14 * t) * t + r.uniform(0, 6))) * np.exp(-t * 4.4 / T); p = 2 * np.pi * np.cumsum(f) / SR
        z = (np.sin(p) + .35 * np.sin(2.01 * p) + .2 * np.sin(3.02 * p)) * w; h = bp(noise(len(t), 540 + n), 900, 8000) * w * .3; c = norm(bp(fracture(.05, 550 + n, 2400, 60, 1500, 9000), 600, None), 0); y.append(fade(norm(mix((z + h, .5, .004), (c, 1, 0), (bar(r.uniform(900, 1700), .15, 40, 5, .8, n), .3, 0)), 0), .0003, T * .3))
    put('ricochet', y)

def reloads():
    a = act; P = lambda n, x, **k: save(n, x, **k)
    def seq(*q): return norm(mix(*q), 0)
    P('mag_out', seq((a('D_3', 1), 1, 0))); P('mag_in', a('D_4', 0)); P('mag_in_2', a('D_2', 0)); P('mag_out_2', a('D_5', 0, maxs=.55)); P('bolt_drop', a('D_13', 0)); P('charge', a('D_14', 0)); P('charge_back', a('D_9', 0, maxs=.4)); P('selector', a('D_19', 1)); P('dry', a('D_16', 0)); P('stock', a('D_17', 6) if len(acts('D_17')) > 6 else a('D_17', 0))
    P('mag_out_big', pitch(a('U_1', 0, maxs=.6), .92)); P('mag_in_big', pitch(a('W_4', 0), .84)); P('charge_big', a('U_5', 0)); 
    up, bk, fw, dn = a('B_1', 0, maxs=.3), a('B_3', 0, maxs=.4), a('B_5', 0, maxs=.4), a('B_6', 0, maxs=.45)
    P('bolt_open', seq((up, .8, 0), (bk, 1, .16))); P('bolt_close', seq((fw, .9, 0), (dn, 1, .22)))
    up2, bk2, fw2, dn2 = a('W_6', 0, maxs=.3), a('W_9', 0, maxs=.4), a('W_12', 0, maxs=.45), a('T_6', 0, maxs=.35)
    P('bolt_cycle_1', seq((up, .75, 0), (bk, 1, .15), (fw, .9, .42), (dn, .95, .66))); P('bolt_cycle_2', seq((up2, .7, 0), (bk, .95, .16), (fw2, .7, .44), (dn, 1, .69))); P('bolt_cycle_3', seq((up, .7, 0), (bk2, .8, .14), (fw, 1, .43), (dn2, .8, .68)))
    P('round_in_1', a('B_14', 0)); P('round_in_2', a('W_21', 0, maxs=.5)); P('round_in_3', a('T_10', 0, maxs=.5))
    P('lever_open', a('I_2', 0)); P('lever_close', a('I_4', 0)); P('lever_cycle_1', seq((a('I_2', 0, maxs=.34), 1, 0), (a('I_4', 0, maxs=.42), 1, .27))); P('lever_cycle_2', seq((a('L_2', 0, maxs=.34), 1, 0), (a('L_4', 0, maxs=.42), 1, .25)))
    P('gate_load_1', a('I_14', 0)); P('gate_load_2', a('L_15', 0)); P('gate_load_3', a('L_15', 2)); P('hammer_back', a('I_8', 0)); 
    P('pump_cycle_1', seq((a('O_4', 1, maxs=.3), 1, 0), (a('O_5', 0), 1, .2))); P('pump_cycle_2', seq((a('H_4', 0), .9, 0), (a('H_5', 0), 1, .19))); P('pump_open', a('O_4', 1)); P('pump_close', a('O_5', 0))
    A = acts('O_3'); x = load('O_3'); P('shell_in_1', a('O_7', 0)); P('shell_in_2', a('H_7', 0, maxs=.45)); P('shell_in_3', a('O_3', 0, maxs=.5)); P('shell_in_4', a('O_3', 2, maxs=.5))
    P('pistol_mag_out', a('X_5', 0, maxs=.35)); P('pistol_mag_in', a('X_4', 0)); P('pistol_slide', seq((a('X_8', 0, maxs=.26), .8, 0), (a('X_11', 0), 1, .2))); P('pistol_drop', a('X_17', 0)); P('pistol_dry', a('X_18', 0))
    P('cyl_open', a('V_9', 0, maxs=.5)); P('cyl_eject', a('V_3', 0, maxs=.7)); P('cyl_load_1', a('V_2', 0, maxs=.5)); P('cyl_load_2', a('V_2', 1, maxs=.5)); P('cyl_load_3', a('V_2', 3)); P('cyl_close', a('V_15', 0, maxs=.5)); P('cyl_spin', a('V_4', 0, maxs=1.1)); P('hammer_cock', a('S_6', 0, maxs=.5) if has('S_6') else a('V_7', 0)); P('revolver_dry', a('V_5', 0) if has('V_5') else a('V_8', 0))
    # the 20: the same steel, three times the weight
    big = lambda k, i=0, p=.55, m=.6: norm(mix((pitch(a(k, i, maxs=m), p), 1, 0), (pitch(a(k, i, maxs=m), p * 1.5), .35, .004)), 0)
    P('at20_bolt', seq((big('B_1'), .7, 0), (big('B_3'), 1, .3), (thump(120, 60, .12, 30), .35, .52), (big('B_5'), .9, .95), (big('B_6'), 1, 1.45), (bar(236, .8, 7, 6, .7, 3), .12, 1.6))); P('at20_round', seq((big('B_14', 0, .5), 1, 0), (norm(bar(640, .5, 9, 5, .7, 4), 0), .16, .12))); P('at20_mag', seq((big('W_4', 0, .5, .8), 1, 0), (thump(130, 62, .14, 28), .5, .3))); P('at20_dry', big('D_16', 0, .5))
    P('at20_bipod', seq((big('D_17', 1, .7), .8, 0), (big('H_5', 0, .7), 1, .16), (norm(bar(410, .5, 9, 6, .7, 9), 0), .12, .18)))
    # crossbow: crank with its pawl, the nut catching, a bolt laid in the groove
    r = np.random.default_rng(7); lat = act('mv_CrossbowSetNutAgainstSear', 0, maxs=.5); pawl = [norm(bp(click('D_20', 0, .05), 700, 7000), 0), norm(bp(click('D_19', 0, .05), 700, 7000), 0), norm(bp(click('S_5', 0, .05), 600, 7000), 0)]
    rope = bp(stickslip(1.45, 24, 70, 3, .2, norm(modal([310, 480, 730, 1180], [60, 80, 90, 120], [1, .7, .5, .3], .08, 1), 0), .5), 200, 5000)
    P('xbow_crank', norm(mix((grains(1.5, [(.02 + j * (.088 + .0016 * j) + r.uniform(-.004, .004), pitch(pawl[j % 3], r.uniform(.9, 1.06)), r.uniform(.6, 1)) for j in range(14)]), 1, 0), (norm(rope, 0), .3, 0)), 0)); P('xbow_latch', lat); P('xbow_bolt', act('mv_CrossbowPlaceBolt', 0, maxs=.7)); P('xbow_dry', act('mv_CrossbowLeverTrigger', 0, maxs=.4))
    P('bow_draw', act('mv_ScythianRecurveDraw', 0, maxs=1.4)); P('bow_nock', act('mv_ScythianRecurveNockArrow', 0, maxs=.6)); P('sling_draw', fade(norm(bp(stickslip(.55, 90, 230, 5, .3, norm(modal([420, 760, 1300, 2100], [70, 90, 110, 130], [1, .8, .6, .4], .05, 2), 0), .6), 300, 5000), 0), .02, .1))
    # the Forty
    P('gl_open', seq((a('H_4', 1), 1, 0), (norm(shell(520, .25, 22, 8, 3), 0), .15, .05))); P('gl_round', seq((a('O_7', 0, maxs=.4), .8, 0), (norm(shell(340, .3, 20, 8, 4), 0), .4, .14), (thump(180, 90, .06, 40), .4, .14))); P('gl_close', seq((a('H_5', 0), 1, 0), (norm(shell(480, .25, 22, 8, 5), 0), .2, .02)))
    # brass and hulls: free-free bars that bounce, on four kinds of ground
    def case(f, mat, seed, plastic=False):
        r = np.random.default_rng(seed); ev = []; t = .0; g = 1.; dt = r.uniform(.11, .17); n = {'rock': 6, 'wood': 5, 'dirt': 2, 'leaves': 2}[mat]
        for j in range(n):
            q = f * r.uniform(.93, 1.07); dk = (34 if plastic else 18) + (0 if mat == 'rock' else 18 if mat == 'wood' else 60); s = norm(bar(q, .22, dk, 4 if plastic else 5, (.4 if plastic else .9), seed + j, .6), 0) * r.uniform(.4, 1) + norm(shell(q * .82 * r.uniform(.97, 1.03), .22, dk * 1.2, 9, seed + 40 + j, 1.), 0) * r.uniform(.5, 1); h = {'rock': burst(.02, 2200, 10000, 190, seed + j), 'wood': norm(modal([310, 540, 910], [60, 80, 110], [1, .7, .4], .05, seed + j), 0), 'dirt': burst(.03, 200, 1800, 120, seed + j), 'leaves': norm(fade(bp(act(f'rustle{1 + (seed + j) % 20}', 0, maxs=.14), 900, 9000), .002, .06), 0)}[mat]
            ev += [(t, norm(s, 0), g * (.75 if mat in ('rock', 'wood') else .16)), (t, h, g * {'rock': .3, 'wood': .5, 'dirt': .7, 'leaves': .8}[mat])]; t += dt; dt *= r.uniform(.52, .68); g *= r.uniform(.4, .6)
        return fade(norm(grains(t + .3, ev), 0), .0005, .1)
    real = [k for k in ('cd_fire_gun_brass_eject', 'cd_fire_gun_brass_eject_1') if has(k)]
    for m in ('rock', 'wood', 'dirt', 'leaves'):
        for i in range(3): P(f'case_{m}_{i + 1}', case(3300 + 300 * i, m, 700 + i))
    for i in range(2): P(f'case_at20_{i + 1}', case(1050 + 90 * i, 'rock', 730 + i)); P(f'case_hull_{i + 1}', case(1500 + 200 * i, 'wood', 740 + i, True))
    for i, k in enumerate(real): P(f'case_rock_{i + 4}', act(k, 0, maxs=.9, lo=500))

if __name__ == '__main__':
    want = sys.argv[1:] or ['shots', 'distance', 'tails', 'rounds', 'reloads']
    for w in want: globals()[w](); print(w, 'ok', len(META), flush=True)
    flush('guns' if not sys.argv[1:] else 'guns_' + '_'.join(want))
