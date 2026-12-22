# You: steps on every ground, the sole on top, cloth by outfit, gear by load, breath, heart, hands, treatment, the phone.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
from matter import one, low, chips, splash_, put
from matter import late
R = np.random.default_rng
RU = [norm(bp(load(f'rustle{i}'), 250, 11000), 0) for i in range(1, 21)]
def bump(f, T=.11, g=1.): return norm(bp(thump(f * 1.8, f, T, 40) + .12 * bp(noise(int(T * SR), int(f)), 60, 500) * np.exp(-tt(T) * 45), 35, 900), 0) * g
def busy(x, L, r, near=.0):                                    # the liveliest stretch of a rustle, L seconds long, with some choice about where
    e = env(x, .06); m = int(L * SR)
    if len(x) <= m: return x
    c = np.argsort(-e[m // 3: len(x) - m // 2])[:max(1, len(x) // 6)] + m // 3; i = int(np.clip(c[r.integers(len(c))] - m // 3, 0, len(x) - m)); return norm(x[i:i + m], 0)
def two(a, b, r, gap=(.085, .15), g=.55): return [(a, 1, .004), (b, g * r.uniform(.7, 1.2), r.uniform(*gap))]        # heel, then the ball of the foot
def real(k, i, T, lo=90, hi=None, gap=.12):                       # the i-th footfall in a walking recording
    o = onsets(load(k), .12, .22); x = bp(take(k, o[min(i, len(o) - 1)], T, .012), lo, hi); return norm(fade(x, .006, T * .5), 0)

def foot(k, T, lo=90, hi=None): x = one(k, 0, T + .3, lo, hi); x = x[late(x, .3):][:int(T * SR)]; return norm(fade(x, .002, T * .5), 0)      # one footfall that starts when the foot does
def steps():
    # dry oak and beech leaves: curled, loud, brittle. Crush under the heel, a long slide under the toe, single crisp flakes
    y = []
    for n in range(8):
        r = R(10 + n); a = fade(busy(RU[r.integers(20)], .24, r), .008, .14); b = fade(busy(RU[r.integers(20)], .32, r), .03, .2); c = scatter('leaf', .34, 20 + n, 9, 1.6, (1., 1.9), 900)
        y.append(mix(*two(bp(a, 300, 10500), bp(b, 450, 9000), r), (c, .5, .01), (bump(58 + 3 * n), .26, .006)))
    put('step_leaves', y, -17)
    y = []                                                      # the same leaves after rain: they press and slap instead of breaking
    for n in range(6):
        r = R(40 + n); a = fade(pitch(busy(RU[r.integers(20)], .2, r), .72), .012, .12); m = one('md_mud%02d' % (3 + 3 * n), 0, .22, 180, 4200); y.append(mix((bp(a, 180, 3800), .8, .004), (fade(m, .01, .12), .4, .02), (bp(fade(busy(RU[r.integers(20)], .2, r), .03, .14), 300, 4200), .35, .12), (bump(56 + 3 * n), .42, .006)))
    put('step_leaves_wet', y, -19)
    y = []                                                      # frost: every leaf a wafer
    for n in range(6): r = R(60 + n); y.append(mix((fade(busy(RU[r.integers(20)], .2, r), .004, .12), .7, .004), (scatter('glass', .26, 70 + n, 12, 2, (.8, 1.3), 1400), .13, .006), (scatter('gravel', .3, 80 + n, 22, 1.8, (1.3, 2.4), 1100), .7, .004), (fade(busy(RU[r.integers(20)], .22, r), .02, .12), .4, .11), (bump(62 + 3 * n), .26, .006)))
    put('step_frost', y, -16)
    y = []                                                      # hemlock and pine needles: almost nothing, a sigh
    for n in range(6): r = R(90 + n); z = bp(noise(int(.26 * SR), 95 + n), 500, 3600, 1) * np.exp(-((tt(.26) - .05) / .045) ** 2); w = bp(noise(int(.26 * SR), 195 + n), 700, 4600, 1) * np.exp(-((tt(.26) - .15) / .05) ** 2); y.append(mix((norm(z, 0), .5, 0), (norm(w, 0), .3, 0), (bp(fade(busy(RU[r.integers(20)], .2, r), .03, .12), 500, 5000), .28, .02), (scatter('wood', .2, 100 + n, 2, 1, (2., 3.4), 1500), .1, .02), (bump(50 + 3 * n, .13), .6, .004)))
    put('step_needles', y, -22)
    y = []                                                      # moss over soil: a cushion, a little water in it
    for n in range(6): r = R(110 + n); c = one('cd_walk_t_carpet_walk_t_carpet_%d' % (n + 1), 0, .26, 70, 1500); y.append(mix((fade(c, .008, .12), .7, .002), (bump(46 + 3 * n, .15), .8, .004), (bp(one('md_mud%02d' % (2 + 4 * n), 0, .18, 250, 2600), 250, 2600), .16, .03)))
    put('step_moss', y, -24)
    put('step_gravel', [mix((foot('cd_plmove_walk_t_gravel_%d' % (n + 1), .42, 160), 1, 0), (bump(68 + 3 * n), .28, .004), (scatter('gravel', .3, 130 + n, 8, 1.4, (.8, 1.7), 500), .35, .06)) for n in range(8)], -17)
    put('step_grass', [mix((foot('cd_walk_t_grass_long_walk_t_grass_long_%d' % (n + 1), .4, 250, 8000), 1, 0), (bump(56 + 3 * n), .34, .004)) for n in range(6)], -20)
    put('step_dirt', [mix((foot('cd_plmove_walk_dirt_%d' % (n + 1), .34, 110, 7000), 1, 0), (bump(64 + 3 * n), .5, .003), (scatter('dirt', .2, 140 + n, 5, 1.4, (.9, 1.8), 400), .25, .03)) for n in range(6)], -19)
    y = []                                                      # mud: in, and the boot pulled out again
    for n in range(6): a, b = one('md_mud%02d' % (1 + n * 2), 0, .3, 90, 6500), one('md_mud%02d' % (12 + n * 2), 0, .3, 160, 6500); y.append(mix((a, 1, 0), (bump(60 + 3 * n, .13), .7, .004), (b, .5, .22)))
    put('step_mud', y, -17)
    put('step_water', [splash_('cd_plmove_walk_t_water_sh_%d' % (n + 1), 0, .5, 150 + n, 6) for n in range(6)], -16); put('step_wade', [splash_('cd_plmove_walk_water_%d' % (n + 1), 0, .75, 160 + n, 10, .8) for n in range(5)], -16)
    y = []                                                      # boards: the knock, the cavity under them
    F = [('e_footst_1_155858_A', i) for i in range(3)] + [('e_footst_1_155858_E', i) for i in (1, 3, 5)]
    for n in range(6): b = foot('cd_walk_t_floor_walk_t_floor_%d' % (n + 1), .32, 60); y.append(mix((shelf(b, 700, 9), 1, 0), (real(*F[n], .3, 110), .7, 0), (norm(modal([96 + 4 * n, 171, 262, 398], [26, 32, 40, 54], [.7, .7, .6, .4], .25, n, .002), 0), .3, 0)))
    put('step_wood', y, -17); put('step_metal', [mix((shelf(foot('cd_walk_metal_walk_metal_%d' % (n % 5 + 1), .45, 110), 700, 10), 1, 0), (foot('ms_metalsteps%02d' % (3 + 3 * n), .4, 110), .8, 0), (one('ci_%d' % (13 + n), 0, .4, 500), .16, .002), (bump(82, .08), .3, 0)) for n in range(6)], -16)
    put('step_rock', [mix((foot('cd_plmove_walk_t_rock_floor_%d' % (n % 4 + 1), .26, 90), 1, 0), (foot('fz_FantozziStone%s%d' % ('LR'[n % 2], n // 2 + 1), .26, 160), .5, .002), (bump(88, .08), .4, 0)) for n in range(6)], -18)
    put('step_concrete', [mix((shelf(foot('cd_plmove_walk_t_concrete_%d' % (n + 1), .28, 90), 900, 5), 1, 0), (bump(86, .08), .3, 0)) for n in range(5)], -18)
    put('step_snow', [mix((one('sz_snowstepwet%02d' % (n + 1) if n < 3 else 'sy_snowstepdry%02d' % (n - 2), 0, .42, 120), 1, 0), (bump(56, .12), .35, .004)) for n in range(6)], -18)
    put('step_hay', [mix((bp(fade(busy(RU[(n * 5) % 20], .34, R(170 + n)), .03, .2), 400, 6000), .8, 0), (bump(60, .1), .5, .004)) for n in range(4)], -20)
    # creeping: weight let down over half a second; you hear each leaf decide
    put('creep_leaves', [fade(scatter('leaf', .62, 180 + n, 15, .5, (.8, 1.6), 600, 1.2), .03, .2) for n in range(5)], -23); put('creep_soft', [norm(mix((norm(bp(noise(int(.5 * SR), 190 + n), 200, 1900, 1) * np.sin(np.pi * tt(.5) / .5) ** 2, 0), .6, 0), (bump(44 + 3 * n, .2), .5, .1)), 0) for n in range(3)], -28)
    put('crawl_leaves', [mix((fade(busy(RU[(3 * n + 2) % 20], .75, R(200 + n)), .15, .3), 1, 0), (fade(busy(RU[(7 * n + 5) % 20], .5, R(210 + n)), .1, .25), .6, .35), (one('mo_Cloth%02d' % (1 + n), 0, .7, 200, 3000), .35, .05)) for n in range(3)], -19); put('crawl_soft', [mix((one('mo_Cloth%02d' % (2 + n), 0, .8, 140, 3000), 1, 0), (norm(bp(noise(int(.7 * SR), 220 + n), 150, 1600, 1) * np.sin(np.pi * tt(.7) / .7), 0), .5, .1)) for n in range(3)], -23)

def soles():
    # what the boot itself says, laid over the ground: a hollow rubber clump, a lugged tap, skin
    put('sole_pac', [norm(mix((bump(47 + 2 * n, .16), 1, 0), (norm(modal([104 + 5 * n, 163, 238], [24, 30, 40], [1, .6, .35], .2, 230 + n, .004), 0), .6, .002), (norm(bp(noise(int(.1 * SR), 235 + n), 250, 1200, 1) * np.exp(-tt(.1) * 50), 0), .22, .05)), 0) for n in range(4)], -19)
    put('sole_hiker', [norm(mix((bump(72 + 3 * n, .08), .7, 0), (norm(modal([310 + 20 * n, 560, 980, 1500], [70, 90, 120, 160], [1, .7, .5, .35], .08, 240 + n, .0008), 0), .4, 0), (burst(.03, 900, 5200, 140, 245 + n, 1, .002), .32, .09)), 0) for n in range(4)], -21)
    put('sole_mocs', [norm(mix((bump(54 + 3 * n, .12), 1, 0), (norm(bp(noise(int(.16 * SR), 250 + n), 200, 900, 1) * np.exp(-((tt(.16) - .05) / .04) ** 2), 0), .3, 0)), 0) for n in range(3)], -25)
    put('land', [mix((bump(48, .2), 1, 0), (fade(busy(RU[4], .4, R(255)), .004, .25), .5, .01), (one('mo_Cloth03', 0, .4, 150), .4, .02), (one('tb_ShakeNailBox1', 0, .2, 600), .1, .03)), mix((bump(44, .22), 1, 0), (one('cd_plmove_walk_dirt_2', 0, .35, 90), .7, .004), (one('mo_Cloth06', 0, .4, 150), .4, .02))], -14)
    put('slide', [mix((norm(bp(noise(int(.9 * SR), 260), 200, 4200, 1) * np.exp(-tt(.9) * 3.4) * wander(int(.9 * SR), 261, .4, 1, 14), 0), .8, 0), (fade(busy(RU[8], .8, R(262)), .01, .5), 1, .02), (scatter('gravel', .9, 263, 22, 2, (.7, 1.6), 300), .5, .03))], -15)
    save('drop_prone', fade(norm(mix((bump(46, .24), .9, 0), (fade(busy(RU[5], .6, R(265)), .01, .35), .7, .03), (one('mo_Cloth05', 0, .6, 150), .7, .0), (bump(52, .15), .6, .16)), 0), .002, .2))

def cloth():
    C = [one('mo_Cloth%02d' % i, 0, .5, 160) for i in range(1, 8)] + [norm(bp(load(f'cloth{i}'), 200, 9000), 0)[:int(.5 * SR)] for i in (1, 2, 3, 4)]
    def rub(n, lo, hi, T=.42, seed=0, spread=.1): t = tt(T); r = R(seed); return norm(sum(bp(noise(len(t), seed + j), lo * r.uniform(.8, 1.3), hi * r.uniform(.7, 1.1), 1) * np.exp(-((t - r.uniform(.08, T - .1)) / r.uniform(.04, spread)) ** 2) * r.uniform(.5, 1) for j in range(n)), 0)
    f = lambda x: fade(x, .03, .16)
    put('cloth_flannel', [f(mix((bp(C[i], 180, 3600), 1, 0), (rub(2, 300, 2400, seed=270 + i), .35, 0))) for i in (0, 2, 5, 7)], -24); put('cloth_wool', [f(bp(mix((C[i], .7, 0), (rub(2, 150, 1200, seed=280 + i), .8, 0)), 90, 1500)) for i in (1, 3, 6)], -29)
    put('cloth_canvas', [f(mix((bp(C[i], 250, 6000), 1, 0), (rub(3, 600, 4200, seed=290 + i, spread=.05), .7, 0), (norm(loop_of(bp(pitch(load('e_doorwo_5_188606_A')[int(.2 * SR):int(1. * SR)], 1.7), 500, 5000), .4, .05), 0), .07, .02))) for i in (4, 8, 9, 10)], -21)
    P = [one('mo_Plastic%02d' % i, 0, .5, 500) for i in (2, 5, 8, 12, 15, 18)]                     # nylon and mylar: thin film popping between folds
    put('cloth_shell', [f(mix((rub(4, 1800, 9500, seed=300 + i, spread=.045), 1, 0), (P[i], .5, .02), (C[i], .3, 0))) for i in range(4)], -19); put('cloth_cold', [f(mix((P[i], 1, 0), (one('tb_CrinklyPlastic', i, .5, 500), .6, .03), (rub(2, 900, 6000, seed=310 + i), .4, 0))) for i in range(4)], -19)
    put('cloth_ghillie', [f(mix((bp(C[i], 200, 3200), .6, 0), (fade(busy(RU[4 * i + 1], .42, R(320 + i)), .05, .2), .8, 0), (rub(3, 400, 3000, seed=325 + i), .5, 0))) for i in range(4)], -21)
    # straps, buckles, magazines, a bottle: what you carry, ticking against itself
    J = [('tb_ShakeNailBox2', .14, 900, .5), ('mw_keys02', .2, 700, .35), ('mw_keys05', .2, 700, .35), ('cl_smallmetalclasp', .2, 500, .6), ('beltk', .25, 250, 1.), ('D_18', .12, 500, .6)]
    def gear(seed, m, heavy):
        r = R(seed); ev = []
        for j in range(m): k, T, lo, g = J[r.integers(len(J) - (0 if heavy else 1))]; ev.append((r.uniform(0, .22), fade(one(k, 0, T, lo * (.6 if heavy else 1)), .002, T * .4), g * r.uniform(.4, 1)))
        y = grains(.6, ev); return norm(mix((norm(y, 0), 1, 0), (one('mo_Cloth%02d' % (1 + seed % 7), 0, .4, 150, 3000), .4, 0), (bump(70, .09), .5 if heavy else 0, .03)), 0)
    put('gear_light', [gear(330 + i, 2, False) for i in range(4)], -23); put('gear_heavy', [gear(340 + i, 5, True) for i in range(5)], -18); put('pack_creak', [fade(norm(bp(pitch(load('e_doorwo_5_188606_A')[int(a * SR):int((a + .5) * SR)], p), 350, 4000), 0), .04, .15) for a, p in ((.2, 1.3), (.5, 1.5), (.4, 1.1))], -26)
    put('slosh', [one('bs_%s' % s, 0, .5, 150, 5000) if has('bs_%s' % s) else one('lb_bottleshake%02d' % i, 0, .5, 150, 5000) for i, s in enumerate(('x', 'y', 'z'), 2)], -24)

def breath():
    # each breath by hand: air shaped by a throat, over recorded breathing. In is higher and thinner than out
    def br(T, up, seed, eff, cold=0):
        n = int(T * SR); t = tt(T) / T; r = R(seed); a = np.sin(np.pi * t ** (.75 if up else .5)) ** (1.2 if up else .8) * (1 if up else np.exp(-t * 1.1)); z = noise(n, seed); F = [(520, 160, .5), (1350, 320, 1.), (2450, 500, .8), (3600, 900, .5)] if up else [(430, 180, 1.), (1080, 300, .85), (2250, 520, .42), (3300, 900, .2)]
        y = sum(g * S.lfilter(*S.iirpeak(f * r.uniform(.94, 1.06) / (SR / 2), f / bw), z) for f, bw, g in F); y = norm(y * a * (1 + .18 * wander(n, seed + 1, -1, 1, 9)), 0)
        if cold: y *= 1 + .75 * np.sin(2 * np.pi * (9 + 1.5 * r.random()) * tt(T) + r.uniform(0, 6))
        if eff and not up: v = np.cumsum(2 * np.pi * (112 + 14 * np.sin(3 * t) - 26 * t)) / SR; y += eff * a * np.exp(-t * 4) * sum(np.sin(k * v) / k ** 1.3 * np.exp(-((k * 110 - 500) / 600) ** 2) for k in range(1, 14)) * .35
        return fade(norm(bp(y, 170, 7000), 0), .05, .12)
    put('breath_in', [br(1.15, 1, 350 + i, 0) for i in range(3)], -26); put('breath_out', [br(1.35, 0, 360 + i, 0) for i in range(3)], -26); put('breath_work_in', [br(.62, 1, 370 + i, 0) for i in range(3)], -21); put('breath_work_out', [br(.66, 0, 380 + i, .25) for i in range(3)], -21)
    put('breath_gasp_in', [br(.4, 1, 390 + i, 0) for i in range(3)], -18); put('breath_gasp_out', [br(.42, 0, 400 + i, .5) for i in range(3)], -18); put('breath_cold', [br(1.2, 0, 410, 0, 1), br(1., 1, 412, 0, 1)], -23); put('breath_hold', [br(.55, 1, 415, 0)], -22)
    b = bp(load('brD'), 220, 5200); put('breath_hard', [fade(sec(b, 1.75, 2.75), .06, .3), fade(sec(b, 0, .95), .08, .3), fade(sec(b, 3.3, 4.55), .08, .4)], -18)
    put('hurt', [mix((one('cd_hurt_m_hurt_m_%d' % (i + 1), 0, .5, 120, 6000), .8, 0), (thump(130, 52, .2, 24), .7, 0), (one('mo_Cloth03', 0, .3, 200), .25, 0)) for i in range(4)], -13); put('groan', [fade(pitch(one('cd_hurt_m_hurt_m_%d' % (i + 1), 0, .5, 110, 3200), p), .02, .2) for i, p in ((0, .82), (1, .8), (3, .78))], -20)
    C = sorted(k for k in FILES if k.startswith('e_coughi')); put('cough', [one(C[3], 0, .7, 150, 6000), one(C[8], 0, .7, 150, 6000)], -17); put('swallow', [one('lb_swallow%02d' % i, 0, .5, 100, 5000) for i in (1, 3)], -22); put('drink', [one('mo_Drink%02d' % i, 0, .9, 100, 7000) for i in (1, 4)], -21); put('teeth', [norm(grains(.7, [(.03 + .078 * i + .01 * R(420).random(), norm(modal([1900, 2700, 3900], [240, 260, 300], [1, .7, .5], .03, i, .0003), 0), .6 + .4 * np.sin(i)) for i in range(8)]), 0)], -28)
    h = load('hb'); i = onsets(h, .3)[0]; h = norm(bp(h[int(i * SR) - 100:][:int(.32 * SR)], 34, 420), 0); save('heart', fade(mix((fade(h, .002, .1), 1, 0), (fade(pitch(h, 1.18), .002, .1), .72, .27)), .002, .1))
    x = tt(4.); save('ring', fade((np.sin(2 * np.pi * 5230 * x) + .5 * np.sin(2 * np.pi * 5312 * x) + .35 * np.sin(2 * np.pi * 7110 * x)) * np.exp(-x * .95) * .5 + bp(noise(len(x), 3), 3000, 7000) * .04 * np.exp(-x * 1.4), .03, 1.6))

def hands():
    put('climb', [mix((one('mo_Cloth%02d' % (1 + i), 0, .6, 150), .8, 0), (one('bf_bfh1hit%02d' % (5 + 4 * i if i < 2 else 1), 0, .3, 150), .4, .1), (norm(bp(noise(int(.4 * SR), 430 + i), 400, 4200, 1) * np.sin(np.pi * tt(.4) / .4), 0), .5, .2), (bump(62, .12), .6, .42)) for i in range(3)], -17); put('vault', [mix((one('mo_Cloth04', 0, .5, 150), .8, 0), (bump(70, .12), .8, .05), (one('mw_woodhit0%d' % (4 + i), 0, .3, 80), .4, .05), (bump(48, .18), .9, .5), (fade(busy(RU[2 + i], .35, R(440)), .01, .2), .4, .5)) for i in range(2)], -15)
    save('zip', fade(bp(load('zip'), 200, None), .01, .1)); put('velcro', [one('mo_Velcro%02d' % i, 0, .5, 300) for i in (1, 2, 3)], -20); save('map_open', fade(bp(load('mapuse'), 150, None), .01, .2)); save('map_close', fade(sec(load('mapclose'), .5, 1.6), .01, .15)); save('tag', fade(bp(sec(load('mapuse'), .35, .62), 900, None), .01, .12)); put('pencil', [one('dw_chalkdrawing01', 0, .5, 400), one('dw_chalkdrawing02', 0, .5, 400)], -24)
    put('mud', [mix((one('md_mud%02d' % a, 0, .4, 150, 7000), 1, 0), (one('md_mud%02d' % b, 0, .4, 150, 7000), .8, .24), (norm(bp(noise(int(.5 * SR), 450 + a), 300, 3200, 1) * np.sin(np.pi * tt(.5) / .5) ** 2, 0), .5, .1)) for a, b in ((4, 9), (15, 20))], -18)
    y = []                                                      # a dressing: torn open, wound round and round, pulled tight
    for n in range(2): y.append(mix((one('mo_Velcro02' if n else 'tb_CrinklyPlastic', 0, .4, 500), .5, 0), *[(one('mo_Cloth%02d' % (1 + (j + 2 * n) % 7), 0, .4, 180, 5000), .8, .35 + .34 * j) for j in range(4)], (one('tb_PullTape1', 0, .4, 400), .3, 1.65)))
    put('bandage', y, -21); put('pills', [norm(grains(.6, [(t, norm(modal([2100, 3300, 5200], [120, 150, 200], [1, .8, .5], .05, int(t * 999), .0003), 0), g) for t, g in R(460 + i).random((14, 2)) * [.45, 1]]), 0) for i in range(2)], -23); put('inject', [mix((one('D_20', 0, .1, 500), .8, 0), (norm(bp(noise(int(.3 * SR), 465), 2500, 9000, 1) * np.exp(-tt(.3) * 12), 0), .4, .03))], -23)
    save('rattle', loop_of(grains(3., [(i / 46 * 2.6 + r_, pitch(one(k, 0, .16, 500), p), g) for i, (r_, p, g, k) in enumerate(zip(R(470).uniform(0, .04, 50), R(471).uniform(.9, 1.2, 50), R(472).uniform(.3, 1, 50), [('sk_SmallCanFlick', 'bf_bfh1metalhit01', 'mw_metalhit02', 'sk_SmallCanTaponTile')[j] for j in R(473).integers(0, 4, 50)]))]), 2.4), True); save('windup', fade(sec(load('ws_ratchet1'), 0, 2.), .003, .1))
    save('flare_strike', fade(load('flareign'), .002, .2)); n = 3 * SR; c = np.zeros(n)
    for a in R(480).integers(0, n, 70): m = int(.01 * SR); c[(a + np.arange(m)) % n] += noise(m, int(a)) * np.exp(-np.arange(m) / 60) * .6
    save('flare_burn', (norm(cbp(noise(n, 481), 1400, 9500) + .5 * cbp(noise(n, 482), 150, 600), 0) * .6 + cbp(c, 900, None) * .25) * wander(n, 483, .6, 1.2, 14), True)
    # the phone and small electrics: a glass tap, a dry click, a motor in the palm
    T = lambda f, d, g=1.: np.sin(2 * np.pi * f * tt(d)) * np.exp(-tt(d) * 7 / d) * (1 - np.exp(-tt(d) * 1800)) * g
    save('phone_tap', fade(norm(mix((T(1480, .035), .4, 0), (burst(.012, 900, 5000, 420, 490), .8, 0), (bump(140, .03), .5, 0)), 0), 0, .008)); save('phone_on', fade(norm(mix((T(587, .14), .5, 0), (T(880, .26), .5, .09)), 0), 0, .06)); save('phone_off', fade(norm(mix((T(880, .12), .5, 0), (T(587, .24), .5, .09)), 0), 0, .06)); n = int(.42 * SR); t = tt(.42)
    save('phone_buzz', fade(norm(sum(np.sin(2 * np.pi * 172 * k * t) * g for k, g in ((1, 1), (2, .5), (3, .4), (5, .2))) * (np.sin(np.pi * np.clip(t / .17, 0, 1)) ** .4 + np.sin(np.pi * np.clip((t - .23) / .17, 0, 1)) ** .4), 0), .004, .02)); save('phone_msg', fade(norm(mix((T(1174.7, .18), .5, 0), (T(1568, .3), .4, .11)), 0), 0, .08)); save('camera', one('cd_tool_camera_shutter', 0, .5, 200)); put('switch', [one('li_lightswitchturnon', 0, .2, 250), one('li_lightswitchturnoff', 0, .2, 250)], -20); put('key', [one('ty_typewriter%d' % i, 0, .12, 500) for i in (2, 4, 6)], -24)

if __name__ == '__main__':
    want = sys.argv[1:] or ['steps', 'soles', 'cloth', 'breath', 'hands']
    for w in want: globals()[w](); print(w, 'ok', len(META), flush=True)
    flush('you' if not sys.argv[1:] else 'you_' + '_'.join(want))
