# Matter: what things sound like when they are hit (light, medium, heavy), shot, dragged, bent, broken, sawn, burnt, poured and blown up.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
from guns import push, smash, roar
R = np.random.default_rng
def one(k, i=0, mx=.8, lo=60, hi=None, p=1., gap=.25, tail=.12): x = act(k, i, gap=gap, tail=tail, lo=lo, hi=hi, maxs=mx * p, floor=-46); x = x[late(x):]; x = fade(x, .0015, 0); return pitch(x, p) if p != 1 else x
def late(x, k=.07): e = env(x, .004); return max(0, int(np.argmax(e > k * e.max())) - int(.004 * SR))      # samples of nothing much before the first real hit
def ks(pre, *n): return [f'{pre}{i}' for i in n]
def tight(x, want): return push(x, want)
def put(base, xs, want=-16, **k):
    for i, x in enumerate(xs): save(f'{base}_{i + 1}', fade(tight(x, want), .0008, min(.08, len(x) / SR * .3)), **k)
def low(x, f0, f1, T, g, t=.001): return norm(mix((norm(x, 0), 1, 0), (thump(f0, f1, T, 7 / T), g, t)), 0)
def chips(x, seed, g=.3, T=.5, n=30, kind='dirt', t=.02, k=3., p=(.8, 1.6), lo=300): return norm(mix((norm(x, 0), 1, 0), (scatter(kind, T, seed, n, k, p, lo), g, t)), 0)

def bub(f, T=.09): t = tt(T); return np.sin(2 * np.pi * (f * t + f * 2.2 * t * t)) * np.exp(-t * 34) * np.minimum(1, t * 500)
def splash_(k, i, T, seed, n=14, p=1.): r = R(seed); x = one(k, i, T, 90, p=p); ev = [(r.uniform(.04, T * .8), bub(r.uniform(380, 1500) * (1 if T < 1 else .7), .08), r.uniform(.04, .16)) for _ in range(int(n * T))]; return norm(mix((x, 1, 0), (grains(T, ev), 1, 0)), 0)
def impacts():
    K = 'ki_impact'
    # wood: dry boards knock, heavy timber booms, green wood thuds
    put('wood_s', [one(k, 0, .35, 140) for k in ('wm_wood14', 'wm_wood16', 'wm_wood17', 'wm_wood6', 'mw_woodhit06')]); put('wood_m', [one(k, 0, .5, 70) for k in ('mw_woodhit01', 'mw_woodhit04', 'mw_woodhit07', 'qi_qubodupImpactWood', 'mw_woodmisc04')])
    put('wood_l', [low(one(k, 0, .8, 45, p=p), 92 - 6 * j, 46, .22, .6) for j, (k, p) in enumerate((('mw_woodhit08', .85), ('mw_woodhit09', .9), ('bf_bfh1woodhit03', .75), ('mw_woodmisc03', .7)))], -13)
    put('green_m', [low(bp(one(k, 0, .35, 60, p=.72), 60, 2200), 120, 64, .11, .8) for k in ('mw_woodhit01', 'bf_bfh1woodhit01', 'mw_woodmisc08')])
    # steel: thick bars and plates, from struck iron, with a modelled bar under the big ones so that mass shows
    put('metal_s', [one(k, 0, .6, 300) for k in ('wm_metal1', 'wm_metal7', 'mw_metalhit01', 'mw_metalhit04', 'ci_17')]); put('metal_m', [one(k, 0, 1., 110) for k in ('ci_10', 'ci_8', 'ci_26', 'mw_metalhit03', 'ci_21')])
    put('metal_l', [norm(mix((one(k, 0, 1.5, 50, p=p), 1, 0), (norm(bar(148 + 21 * i, 1.4, 4.4, 8, .75, i, .7), 0), .14, .001), (thump(96, 50, .16, 40), .6, 0)), 0) for i, (k, p) in enumerate((('ci_11', .6), ('ci_33', .6), ('ci_25', .55), ('dm_lcollision1244k32bitste', .8)))], -13)
    # sheet: roofing, car doors, tins. It buzzes and flaps
    put('sheet_s', [one(k, 0, .5, 220) for k in ('sk_SmallCanTaponTile', 'sk_SmallCanFlick', 'bf_bfh1metalhit02', 'wm_metal2')]); put('sheet_m', [one('mw_metalsheet%02d' % i, 0, 1., 90) for i in (1, 2, 3, 4)])
    put('sheet_l', [norm(mix((one('mw_metalsheet%02d' % i, 0, 1.6, 50, p=.7), 1, 0), (norm(plate(47 + 4 * i, 1.5, 3.2, 44, .72, i, 1.), 0), .3, .001), (thump(74, 38, .24, 26), .5, 0)), 0) for i in (5, 6, 1)], -13)
    put('glass_s', [one(k, 0, .5, 500) for k in (K + 'Glasslight000', K + 'Glasslight002', 'hh_clangingglass01', 'bf_bfh1glasshit01')]); put('glass_m', [one(k, 0, .6, 300) for k in ('hh_clangingglass02', 'bf_bfh1glasshit02', K + 'Glassmedium001')]); put('glass_l', [one(K + 'Glassheavy00%d' % i, 0, .8, 150) for i in range(3)], -14)
    # stone, brick, concrete
    put('stone_s', [one(k, 0, .35, 150) for k in ('bf_bfh1rockhit01', 'bf_bfh1hit05', 'bf_bfh1hit09', 'fz_FantozziStoneL1')]); put('stone_m', [one(k, 0, .6, 70) for k in ('bf_bfh1hit01', 'bf_bfh1hit06', 'qi_qubodupImpactStone', 'bf_bfh1hit08')]); put('stone_l', [chips(low(one(k, 0, .8, 40, p=.72), 82, 40, .24, .8), 60 + j, .4, .8, 26, 'stone', .05, 2.5, (.5, 1.1), 120) for j, k in enumerate(('bf_bfh1hit02', 'qi_qubodupImpactStone', 'bf_bfh1hit07'))], -13)
    # earth and litter
    put('dirt_s', [fade(norm(mix((burst(.09, 90, 900, 60, 200 + i), 1, 0), (scatter('dirt', .2, 210 + i, 10, 3), .6, .004)), 0), .001, .05) for i in range(3)]); put('dirt_m', [chips(low(one(K + 'Softmedium00%d' % i, 0, .4, 50, 3500), 104, 52, .12, .6), 215 + i, .5, .35, 14, 'dirt', .004, 3, (.7, 1.4), 200) for i in range(3)]); put('dirt_l', [chips(low(one(K + 'Softheavy00%d' % i, 0, .5, 38, 3500, p=.8), 78, 36, .26, 1.), 220 + i, .5, .9, 40, 'dirt', .05, 2.5, (.6, 1.2), 160) for i in (0, 2, 3)], -14)
    ru = [norm(bp(load(f'rustle{i}'), 350, 9500), 0) for i in range(1, 21)]
    put('leaves_s', [fade(ru[i][:int(.35 * SR)], .004, .15) for i in (0, 4, 8, 12)], -18); put('leaves_m', [norm(mix((fade(ru[i][:int(.5 * SR)], .003, .3), 1, 0), (burst(.07, 120, 900, 60, 230 + i), .6, 0)), 0) for i in (2, 6, 10)], -17); put('leaves_l', [norm(mix((fade(ru[i][:int(.8 * SR)], .003, .5), 1, 0), (fade(ru[i + 1][:int(.7 * SR)], .01, .4), .7, .07), (thump(88, 44, .2, 30), .9, 0)), 0) for i in (3, 9, 15)], -15)
    put('cloth_s', [one('mo_Cloth%02d' % i, 0, .4, 150) for i in (1, 2, 4)], -20); put('cloth_m', [one('ki_impactPunchmedium00%d' % i, 0, .3, 60, 2600) for i in (0, 1, 3)], -17); put('cloth_l', [low(one('wt_wettowelonfloor%02d' % i, 0, .5, 45, 2600), 86, 46, .16, .7) for i in (1, 5, 9)], -15)
    put('plastic_s', [one('mo_Plastic%02d' % i, 0, .35, 250) for i in (1, 4, 7, 10)], -18); put('plastic_m', [one('cd_plastic_smash_fail_plastic_%d' % i, 0, .5, 120) for i in (1, 2, 3)]); put('plastic_l', [low(one('cd_plastic_smash_fail_plastic_%d' % i, 0, .7, 60, p=.7), 120, 60, .14, .6) for i in (1, 2, 3)], -14)
    put('rubber_m', [norm(mix((thump(150 - 9 * i, 78, .12, 40), 1, 0), (modal([178, 262, 391], [34, 44, 60], [1, .6, .3], .2, i, .002), .5, 0), (burst(.03, 300, 1900, 140, 240 + i), .5, 0)), 0) for i in range(3)])
    put('body_s', [one('ki_impactPunchmedium00%d' % i, 0, .3, 70, 3400) for i in (2, 4)]); put('body_l', [low(one('ki_impactPunchheavy00%d' % i, 0, .5, 45, 2800), 92, 48, .17, .8) for i in (0, 2, 4)], -14)
    # water by size: slap, plunge, and the bubble that closes behind
    put('water_s', [splash_('wa_splash%02d' % i, 0, .5, 250 + i) for i in (1, 3, 5, 7)], -18); put('water_m', [splash_('wa_splash%02d' % i, 0, .9, 260 + i) for i in (9, 11, 13)], -16); put('water_l', [low(splash_('wp_splash%d' % (10 * (1 + i)), 0, 1.8, 270 + i), 74, 38, .3, .6) for i in range(2)], -13)
    put('snow_m', [one('ki_footstepsnow00%d' % i, 0, .4, 80) for i in (0, 2, 4)], -18)

def bullets():
    # a round arriving: the smack, the material answering, what flies off
    r = R(5); K = 'ki_impact'; smack = lambda s, lo=900, hi=9000: burst(.03, lo, hi, 170, s, 1, .0001)
    put('hit_wood', [chips(norm(mix((one('mw_woodhit0%d' % (1 + 2 * i), 0, .4, 90), .9, .001), (smack(300 + i), 1, 0), (thump(170, 82, .1, 46), .7, 0)), 0), 310 + i, .45, .7, 26, 'wood', .015, 4, (1.1, 2.4), 700) for i in range(4)], -13)
    put('hit_metal', [norm(mix((one('wm_metal%d' % i, 0, .7, 300), .9, .0005), (smack(320 + i, 1800, 12000), 1, 0), (norm(plate(330 + 60 * i, .7, 11, 40, .85, i), 0), .2, .0005), (thump(210, 120, .05, 80), .4, 0)), 0) for i in (1, 3, 5, 7)], -13)
    put('hit_sheet', [norm(mix((one('mw_metalsheet%02d' % i, 0, .7, 160), .8, .001), (smack(330 + i, 1500, 12000), 1, 0), (norm(plate(120 + 14 * i, .8, 6, 44, .8, i), 0), .45, .0005)), 0) for i in (1, 3, 5)], -13)
    put('hit_stone', [chips(norm(mix((one('bf_bfh1hit%02d' % (1, 5, 8, 9)[i], 0, .4, 160), .9, .0005), (smack(340 + i, 1500, 13000), 1, 0)), 0), 350 + i, .5, .8, 24, 'stone', .012, 4, (1., 2.2), 500) for i in range(4)], -13)
    put('hit_dirt', [chips(norm(mix((burst(.12, 70, 1400, 40, 360 + i, 1), 1, 0), (thump(128, 56, .14, 32), .9, 0), (smack(365 + i, 500, 5000), .5, 0)), 0), 370 + i, .6, 1., 46, 'dirt', .03, 3, (.8, 1.8), 250) for i in range(5)], -13)
    ru = [norm(bp(load(f'rustle{i}'), 500, 9500), 0) for i in range(1, 21)]
    put('hit_leaves', [norm(mix((burst(.1, 90, 1800, 48, 380 + i, 1), 1, 0), (thump(120, 58, .12, 34), .7, 0), (fade(ru[i * 3][:int(.5 * SR)], .001, .3), .75, .004), (smack(385 + i, 700, 6000), .5, 0)), 0) for i in range(4)], -14)
    put('hit_water', [norm(mix((one('wa_splash%02d' % (2 + 3 * i), 0, .7, 160), 1, .002), (smack(390 + i, 700, 8000), .8, 0), (thump(190, 90, .09, 50), .5, 0)), 0) for i in range(3)], -14)
    put('hit_glass', [norm(mix((one('cd_glass_smash_fail_glass_%d' % i, 0, .7, 400), 1, 0), (smack(395 + i, 2000, 14000), .8, 0)), 0) for i in (1, 2, 3)], -14)
    put('hit_body', [norm(mix((one('ki_impactPunchheavy00%d' % i, 0, .3, 55, 2400), 1, 0), (smack(400 + i, 400, 3000), .45, 0), (thump(120, 60, .1, 40), .6, 0)), 0) for i in (0, 1, 3)], -14)
    put('hit_plate', [norm(mix((bar(620 + 80 * i, .3, 22, 7, .8, i), .6, 0), (smack(405 + i, 1400, 9000), 1, 0), (one('ki_impactPunchheavy00%d' % i, 0, .3, 55, 1800), .8, .001)), 0) for i in range(2)], -14)
    # the armoured skin of a machine, with parts coming loose behind it
    put('hit_machine', [norm(mix((one('mw_metalhit%02d' % i, 0, .6, 180), .8, 0), (smack(410 + i, 1500, 12000), 1, 0), (norm(shell(260 + 45 * i, .5, 17, 12, i), 0), .2, .0005), (scatter('metal', .8, 420 + i, 7, 2, (.9, 1.8), 700), .22, .03)), 0) for i in (1, 2, 4)], -13)

def breaks():
    r = R(8); K = 'ki_impact'
    def wood(ks_, T, seed, f0, big=0):
        x = [one(k, 0, T, 60) for k in ks_]; y = mix(*[(a, g, t) for a, g, t in zip(x, (1, .8, .6), (0, .05, .13))], (scatter('wood', T, seed, 22 + 60 * big, 3, (.7, 1.8) if big < 1 else (.5, 1.4), 300), .6, .004), (thump(f0, f0 * .5, .2 + .1 * big, 22), .35 + .3 * big, 0)); return norm(y, 0)
    put('break_wood_s', [wood([k], .45, 420 + i, 170) for i, k in enumerate(('wd_crack01', 'wd_crack03', 'wd_crack05', 'wd_crack07'))], -14); put('break_wood_m', [wood([a, b], .9, 430 + i, 120, .5) for i, (a, b) in enumerate((('mw_woodbreaking01', 'wd_crack02'), ('bf_bfh1woodbreaking01', 'wd_crack04'), ('bf_bfh1woodbreaking03', 'wd_crack06')))], -13)
    put('break_wood_l', [wood([a, b, c], 1.9, 440 + i, 78, 1) for i, (a, b, c) in enumerate((('cd_wood_furn_smash_success_wood', 'mw_woodbreaking02', 'mw_woodfalling01'), ('bf_bfh1woodbreaking02', 'cd_door_wood_door_smash_success', 'mw_woodfalling03'), ('bf_bfh1woodbreaking04', 'mw_woodcracking02', 'bf_bfh1woodfalling01')))], -12)
    put('break_glass_s', [one(k, 0, .8, 300) for k in ('cd_glass_smash_fail_glass_2', 'bf_bfh1glassbreaking02', 'bf_bfh1glassbreaking05')], -15); put('break_glass_l', [one(k, 0, 1.7, 150) for k in ('cd_glass_smash_success_glass_1', 'cd_glass_smash_success_glass_2', 'cd_glass_smash_success_glass_3')], -13)
    put('break_metal_s', [one(k, 0, .8, 150) for k in ('sk_SmallCanCrush1', 'cd_metal_smash_fail_metal_1', 'cd_metal_smash_fail_metal_3')], -15); put('break_metal_l', [low(one(k, 0, 1.9, 45, p=p), 84, 40, .25, .5) for k, p in (('cd_metal_smash_success_metal_1', .9), ('cd_metal_smash_success_metal_2', .9), ('bf_bfh1metalfalling02', .75))], -12)
    put('break_stone_s', [one(k, 0, .8, 100) for k in ('bf_bfh1rockbreaking01', 'cd_brick_smash_fail_brick_1', 'cd_brick_smash_fail_brick_4')], -15); put('break_stone_l', [low(one(k, 0, 1.9, 40, p=p), 74, 34, .3, .7) for k, p in (('rb_rockbreak0', .9), ('cd_brick_smash_success_brick', .85), ('cd_concrete_smash_success_concrete', .85))], -12)
    put('break_plastic', [one(k, 0, .9, 120) for k in ('cd_plastic_smash_success_plastic_1', 'cd_plastic_smash_success_plastic_2', 'cd_plastic_smash_success_plastic_3')], -14)
    # things coming down and settling
    put('debris_wood', [one(k, 0, 1.6, 80) for k in ('mw_woodfalling02', 'mw_woodfalling05', 'bf_bfh1woodfalling02')], -17); put('debris_metal', [one(k, 0, 1.8, 120) for k in ('bf_bfh1metalfalling01', 'bf_bfh1metalfalling04', 'mw_metalfalling01')], -17); put('debris_stone', [one(k, 0, 1.6, 80) for k in ('bf_bfh1rockfalling02', 'bf_bfh1rockfalling05', 'bf_bfh1rockfalling08')], -17); put('debris_glass', [one(k, 0, 1.4, 300) for k in ('bf_bfh1glassfalling01', 'bf_bfh1glassfalling03')], -18)
    put('debris_dirt', [fade(norm(mix((scatter('dirt', 1.7, 450 + i, 170, 2.2, (.7, 1.8), 220, 1.2), 1, 0), (norm(bp(noise(int(1.6 * SR), 455 + i), 300, 3000), 0) * np.exp(-tt(1.6) * 3.2), .3, 0)), 0), .02, .6) for i in range(2)], -18)
    # cloth and rope giving way: stitches going one after another, faster and faster
    def tear(T, seed, f0=60, f1=420, lo=700, hi=8000): n = int(T * SR); y = stickslip(T, f0, f1, seed, .35, norm(burst(.012, lo, hi, 420, seed + 1), 0), .8); return fade(norm(y + .25 * norm(bp(noise(n, seed + 2), lo, hi), 0) * np.abs(y).max() * np.linspace(.3, 1, n), 0), .004, .04)
    put('tear', [tear(.42, 460), tear(.65, 464, 45, 300), tear(.32, 468, 80, 500)], -16); put('rope_snap', [norm(mix((tear(.22, 470, 50, 380, 400, 5000), .5, 0), (burst(.05, 500, 7000, 90, 472), 1, .2), (thump(180, 90, .08, 50), .7, .2)), 0)], -14)

def scrapes():
    def go(name, k, i=0, T=2., lo=80, hi=9000, p=1., add=None):
        x = act(k, i, gap=.6, maxs=4.5, floor=-28, lo=lo, hi=hi); x = pitch(x, p); x = even(x); y = loop_of(x, T); y = y if add is None else y / np.abs(y).max() + add * .5; save(name, y, True)
    go('scrape_wood', 'sc_scrape1', lo=90, hi=7000); go('scrape_stone', 'bo_moveboulder0', lo=60, hi=8000); go('scrape_metal', 'sc_scrape3', lo=200, hi=11000); go('scrape_sheet', 'sc_scrape6', lo=120, hi=11000, p=.8)
    n = int(2 * SR); g = lambda s, lo, hi, m=6: cbp(noise(n, s), lo, hi, 1) * wander(n, s + 50, .45, 1., m)
    save('scrape_cloth', g(480, 350, 3800), True); save('scrape_dirt', g(481, 120, 1500, 9) + 1.4 * loop_of(scatter('dirt', 2.6, 482, 150, .01, (.7, 1.6), 200, 1.), 2.), True); save('scrape_plastic', cbp(g(483, 500, 5200, 11) + .4 * loop_of(stickslip(2.4, 130, 150, 484, .3, norm(modal([620, 1140, 1900], [90, 110, 140], [1, .7, .4], .05), 0)), 2.), 300, 8000), True)
    ru = [norm(bp(load(f'rustle{i}'), 350, 9000), 0) for i in range(1, 21)]; r = R(9); n = int(3 * SR); y = np.zeros(n)
    for j in range(64): x = ru[r.integers(20)]; a = r.integers(max(1, len(x) - int(.3 * SR))); x = fade(x[a:a + int(r.uniform(.2, .5) * SR)], .05, .1); i = (r.integers(n) + np.arange(len(x))) % n; y[i] += x * r.uniform(.5, 1)
    save('scrape_leaves', y, True)
    # rolling: wheels, logs, barrels
    x = loop_of(even(act('br_qubodupbowlingroll', 0, gap=.6, maxs=4, lo=50, hi=3000)), 2.); save('roll_hard', x, True)

def creaks():
    # real hinges, boards and trunks, slowed until they are the right size. The sources are door creaks
    cr = lambda k, t, T, p=1., lo=90, hi=8000: fade(norm(expand(bp(pitch(load(k)[int(t * SR):int((t + T * p) * SR)], p), lo, hi), -38), 0), .03, .15)
    wb = lambda f, s: norm(modal(np.array(f), [28 + 9 * i for i in range(len(f))], [1 / (1 + .5 * i) for i in range(len(f))], .16, s, .0008), 0)
    put('creak_wood', [cr('e_doorwo_2_91912_A', 0, 1.2, .8), cr('e_doorwo_2_91912_B', 2.3, 1.1, .85), cr('e_doorwo_5_177779_A', .2, 1.3, .8), cr('e_doorwo_5_188606_A', .2, 1.1, .75), cr('e_doorwo_4_128659_A', 1., 1.2, .8), one('mw_woodsqueak01', 0, 1., 120)], -20)
    put('creak_big', [cr('e_doorwo_5_177779_A', .1, 2.6, .45, 50, 5000), cr('e_doorwo_2_91912_A', 0, 2.6, .42, 50, 5000), cr('e_doorwo_4_128659_A', 1., 2.8, .5, 50, 5000), cr('tk_treecreak', .2, 2.6, .8, 60, 5000)], -17)
    pl = lambda f, s: norm(plate(f, .3, 14, 24, .7, s), 0); put('creak_metal', [cr('e_doorwo_2_70367_A', 1.2, 1.6, .7, 120), cr('e_doorwo_5_181458_A', 2.2, 1.6, .6, 100), cr('e_doorwo_5_191497_A', 3., 1.1, .7, 100), one('tb_MetalHinge1', 0, 1.2, 150)], -19)
    put('creak_rope', [norm(bp(stickslip(.8, 28, 58, 505, 1.6, wb([330, 520, 870, 1400], 3), .7), 180, 4000), 0), norm(bp(stickslip(1.1, 44, 22, 506, 1.6, wb([290, 480, 790, 1250], 4), .7), 160, 4000), 0)], -21)

def saws():                                                     # single strokes: the loudest, cleanest swings in the hand saw clips
    out = []
    for k in keys('e_handsa'):
        x = bp(load(k), 120, None); e = env(x, .05); f = np.percentile(e, 12) / e.max()
        for a, b in acts(k, .07, -16):
            if .16 < b - a < .75: out.append((f + (.4 if k in [q[1] for q in out] else 0), k, a, b))
    out = sorted(out)[:6]; print('saw', [(k, round(a, 2), round(b - a, 2)) for _, k, a, b in out]); return [fade(norm(expand(sec(bp(load(k), 120, None), a - .02, b + .06), -30), 0), .015, .06) for _, k, a, b in out]
def tools():
    put('dig', [one('cb_digging10', 0, .9, 60), one('cb_digging20', 0, .9, 60), one('sh_shovel0', 0, .9, 60), one('cd_tool_shovel', 0, .9, 60)], -16); put('chop', [low(norm(mix((one(a, 0, .4, 80, p=.9), 1, 0), (one(b, 0, .3, 200), .6, .004), (scatter('wood', .4, 505 + i, 7, 3), .3, .02)), 0), 128, 66, .11, .7) for i, (a, b) in enumerate((('cd_tool_axe', 'wd_crack02'), ('mw_woodhit08', 'wd_crack04'), ('mw_woodmisc06', 'wd_crack08'), ('bf_bfh1woodhit03', 'wd_crack06')))], -13)
    # saw strokes: pull and push, cut from recordings of a hand saw
    put('saw_wood', saws(), -17); put('saw_metal', [one('cd_tool_hacksaw', 0, .6, 250), one('cd_tool_hacksaw', 1, .6, 250)], -17)
    put('hammer', [norm(mix((one('mw_hammer%02d' % i, 0, .4, 90), 1, 0), (thump(150, 90, .06, 60), .4, 0)), 0) for i in (1, 2, 3, 4)], -14); put('hammer_metal', [one('ha_forger0', 0, .6, 150), one('ci_21', 0, .7, 150), one('ci_28', 0, .7, 150)], -14)
    cr = lambda k, t, T, p: fade(norm(bp(pitch(load(k)[int(t * SR):int((t + T * p) * SR)], p), 100, 7000), 0), .02, .08)
    put('pry', [norm(mix((cr('e_doorwo_2_91912_B', 2.35, .5, .8), .8, 0), (one('mw_woodcracking01', 0, .8, 90), 1, .38)), 0), norm(mix((cr('e_doorwo_2_70367_A', 1.4, .45, .75), .5, 0), (one('mw_woodcracking03', 0, .8, 90), 1, .32)), 0)], -15)
    put('screw', [norm(grains(.7, [(.03 + .022 * i, fade(burst(.008, 1200, 7000, 500, 515 + i), .0002, .003), .6 + .3 * np.sin(i)) for i in range(26)]) + .2 * bp(stickslip(.7, 70, 120, 516, .2, norm(modal([700, 1300, 2300], [80, 100, 130], [1, .6, .4], .05), 0)), 300, 7000)[:int(.7 * SR)], 0)], -20); put('lash', [norm(mix((one('mo_Cloth05', 0, .5, 250), 1, 0), (cr('e_doorwo_5_188606_A', .3, .4, 1.5), .4, .08)), 0), norm(mix((one('mo_Cloth06', 0, .5, 250), 1, 0), (one('tb_PullTape1', 0, .4, 300), .3, .1)), 0)], -20); put('tape', [one('tb_PullTape2', 0, .7, 200), one('tb_PullTape3', 0, .7, 200)], -17)
    put('rummage', [one('tb_Rummage%d' % i, 0, 1., 120) for i in (1, 2, 3)], -19); put('nails', [one('tb_ShakeNailBox%d' % i, 0, .7, 300) for i in (1, 3)], -19); put('grab', [one('cb_grabbing%d0' % i, 0, .5, 120) for i in (1, 2, 3)], -20); put('snip', [one('vs_gardenshears01', 0, .5, 200), one('vs_gardenshears02', 0, .5, 200)], -18)
    # small fire tools
    n = int(1.4 * SR); t = tt(1.4); scr = bp(noise(n, 531), 1800, 9000, 1) * np.exp(-((t - .09) / .06) ** 2) * (1 + .7 * bp(noise(n, 532), None, 120) / bp(noise(n, 532), None, 120).std()); fl = bp(noise(n, 533), 350, 5000, 1) * np.clip((t - .13) / .05, 0, 1) * (np.exp(-np.maximum(0, t - .13) * 6.5) + .07 * np.exp(-t * 1.2))
    put('match', [fade(norm(mix((norm(scr, 0), 1, 0), (norm(fl, 0), .8, 0), (scatter('gravel', .5, 534, 10, 2, (1.8, 3), 1800), .12, .15)), 0), .004, .5)], -18); put('zippo', [one('zi_zipclick', 0, .8, 250)], -20)
    # pouring: the note climbs as the vessel fills, and splatter when it lands on the ground
    def loop_rec(name, k, a, T, lo=120): x = bp(load(k), lo, None); x = x / (env(x, .3) + .1 * env(x, .3).max()); n = int(T * SR); f = int(.4 * SR); i = int(a * SR); y = x[i:i + n + f].copy(); w = np.sqrt(np.linspace(0, 1, f)); y[:f] = y[:f] * w + y[n:n + f] * np.sqrt(1 - w ** 2); save(name, y[:n], True)
    P = sorted((lufs(load(k)), k) for k in FILES if k.startswith('e_pourin')); print('pour', [(round(a), k) for a, k in P[-8:]]); loop_rec('pour', P[-1][1], .5, 3.); loop_rec('pour_ground', P[-3][1], .5, 3.)
    save('gas_leak', norm(cbp(noise(2 * SR, 530), 1600, 9000, 1), 0), True)

def twigs():
    # dead sticks underfoot, branches, whole trees
    put('twig', [norm(mix((one('wd_crack%02d' % i, 0, .12, 700, p=1.5), 1, 0), (scatter('wood', .1, 540 + i, 6, 3, (1.8, 3.), 1200), .4, .002)), 0) for i in (1, 2, 5, 6, 8, 9)], -16); put('branch', [norm(mix((one('wd_crack%02d' % i, 0, .4, 160), 1, 0), (scatter('wood', .4, 550 + i, 14, 4, (1., 2.2), 500), .5, .006), (thump(200, 110, .07, 60), .4, 0)), 0) for i in (3, 4, 7, 10)], -14)
    r = R(12); ru = [norm(bp(load(f'rustle{i}'), 250, 8000), 0) for i in range(1, 21)]
    # a tree: fibres letting go one by one, then in a rush; the crown combing down through its neighbours; the ground
    def crack(T, seed): x = grains(T, [(T * (1 - q ** 1.7), pitch(one('wd_crack%02d' % (1 + int(h * 9.9)), 0, .5, 70), .55 + .25 * g), .25 + .75 * (1 - q) * g) for q, h, g in R(seed).random((16, 3))]); w = norm(loop_of(bp(pitch(load('e_doorwo_4_128659_A')[int(1. * SR):int(2.2 * SR)], .42), 50, 4000), T, .1), 0); return norm(mix((norm(x, 0), 1, 0), (w * np.linspace(.4, 1, len(w)), .6, 0)), 0)
    put('tree_crack', [crack(1.6, 560), crack(2.3, 565)], -14)
    y = []
    for s in (570, 575):
        r = R(s); T = 3.2; ev = [(T * (1 - (1 - q) ** .7) * .95, fade(pitch(ru[r.integers(20)], r.uniform(.6, 1.1))[:int(.6 * SR)], .05, .25), .3 + .7 * q) for q in r.random(80)] + [(T * q, pitch(one('wd_crack%02d' % r.integers(1, 10), 0, .3, 200), r.uniform(.7, 1.2)), .5 * q) for q in r.random(18)]; z = norm(grains(T + .6, ev), 0); w = cbp(noise(len(z), s), 90, 1400, 1); w = w / np.abs(w).max() * np.clip(np.arange(len(z)) / SR / T, 0, 1) ** 2; y.append(fade(norm(z + .9 * w, 0), .15, .4))
    put('tree_fall', y, -16); put('tree_land', [chips(low(norm(mix((one('mw_woodfalling0%d' % (1 + 2 * i), 0, 1.4, 45, p=.6), 1, 0), (thump(58, 24, .7, 9), 1.3, .002), (one('ki_impactSoftheavy00%d' % i, 0, .6, 30, p=.5), .9, 0), (fade(ru[5 + i][:int(1.2 * SR)], .001, .9), .5, .02)), 0), 90, 40, .3, .5), 580 + i, .35, 2., 90, 'wood', .08, 2.2, (.45, 1.3), 160) for i in range(2)], -11)

def fires():
    # recordings of real fires under a bed of modelled breath; pops kept apart so that no two minutes are alike
    C = sorted(((fast(load(k)) - lufs(load(k)), k) for k in FILES if k.startswith('e_crackl')), reverse=True); print('fire', [(round(a), k) for a, k in C[:6]], [(round(a), k) for a, k in C[-6:]])
    def bed(ks_, T, lo, hi, brg, seed):
        n = int(T * SR); f = int(.6 * SR); y = np.zeros((n, 2)); w = np.sqrt(np.linspace(0, 1, f))
        for c in range(2):
            for k in ks_[c::2]: x = bp(load(k), lo, hi); x = x / (lin(lufs(x)) + 1e-6) * .06; x = np.tanh(np.resize(x, n + f)); z = x[:n + f].copy(); z[:f] = z[:f] * w + z[n:n + f] * np.sqrt(1 - w ** 2); y[:, c] += z[:n]
            b = cbp(noise(n, seed + c), 35, 420, 1) * (1 + .5 * cbp(noise(n, seed + 5 + c), None, 5, 2) / cbp(noise(n, seed + 5 + c), None, 5, 2).std()); y[:, c] += b / np.abs(b).max() * np.abs(y[:, c]).max() * brg
        return y
    soft = [k for _, k in C[-10:]]; save('fire_s', bed(soft[:4], 5., 180, 10000, .08, 590).mean(1), True); save('fire_m', bed(soft[2:8], 6., 110, 9000, .35, 600), True, q=72); save('fire_l', bed(soft[4:10], 6., 70, 7000, 1.1, 610), True, q=72)
    put('fire_pop', [norm(mix((fade(burst(.012, 1200 - 90 * i, 9000, 520, 620 + i), .0001, .006), 1, 0), (norm(fracture(.09, 630 + i, 400, 34, 1500, 9000, (.0002, .0012)), 0), .5, .006), (thump(300 - 15 * i, 160, .03, 120), .3, 0)), 0) for i in range(6)], -18)
    put('ignite', [fade(norm(bp(noise(int(1.1 * SR), 640), 60, 1800, 1) * (np.minimum(1, tt(1.1) / .12) * np.exp(-tt(1.1) * 3.6)) + .15 * fracture(1.1, 641, 160, 1.5, 900, 7000, (.0004, .002)), 0), .01, .3), fade(norm(bp(noise(int(1.6 * SR), 642), 40, 1200, 1) * (np.minimum(1, tt(1.6) / .2) * np.exp(-tt(1.6) * 2.4)), 0), .01, .5)], -14)
    save('steam', fade(norm(bp(noise(int(1.8 * SR), 645), 1500, 10000, 1) * (np.minimum(1, tt(1.8) / .03) * np.exp(-tt(1.8) * 2.2)) * (1 + .4 * bp(noise(int(1.8 * SR), 646), None, 30)), 0), .01, .5))

def blasts():
    # near: a front you feel, gas, then ground and metal. The recording is real; the push under it and the debris are modelled
    def boom(k, p, T, f0, f1, tl, seed, g=2.4, deb=1.):
        x = one(k, 0, T, 28, p=p, gap=.8, tail=.3); x = pad(x, int(T * SR)); h = smash(x, 3, 3.4, 3, (1, .95, .7)); crack = burst(.05, 900, 12000, 90, seed, 1, .0001); y = mix((h, 1, .002), (crack, .8, 0), (thump(f0, f1, tl, 5 / tl), 1.2, .001), (norm(bp(noise(int(T * SR), seed + 1), 60, 1500, 1) * np.exp(-tt(T) * 5.5 / T), 0), .4, .01), (scatter('dirt', T, seed + 2, 60 * T, 1.6, (.5, 1.5), 160, 1.2, .1), .3 * deb, .08), (scatter('stone', T, seed + 3, 9 * T, 1.4, (.5, 1.2), 160, 1.2, .25), .22 * deb, .1)); return fade(push(shelf(shelf(pad(y, int(T * SR)), 500, 7), 90, -2, False), -8.6), .0005, T * .45)
    for n, (nm, k, q, T, f0, f1, tl) in enumerate((('s_1', 'bg_bang02', 1.05, 1.4, 120, 52, .3), ('s_2', 'bg_bang05', 1., 1.4, 128, 56, .3), ('m_1', 'cd_default_explosion_default_1', .95, 2.4, 92, 34, .55), ('m_2', 'bg_bang06', .8, 2.4, 88, 32, .55), ('m_3', 'cn_cannonfire0', 1., 2.6, 90, 33, .55), ('l_1', 'ck_ChunkyExplosion', .68, 4.2, 66, 24, .95), ('l_2', 'cn_cannonfire0', .62, 4.2, 62, 23, .95))): save('blast_' + nm, boom(k, q, T, f0, f1, tl, 650 + 5 * n), q=96)
    W = ir_woods(2.4, 23, 1500)
    for n, (k, p) in enumerate((('ck_ChunkyExplosion', .72), ('cd_default_explosion_default_1', .7))):
        x = boom(k, p, 3., 60, 26, .8, 680 + 5 * n); w = norm(conv(x, W), 0); y = air(pad(mix((x, .7, 0), (w, .9, .03)), int(4.6 * SR)), 380); save(f'far_blast_{n + 1}', fade(norm(bp(y, 26, None), 0), .004, 2.6), rate=32000, q=64)
    # short dry bangs: trip flash, tyre, breaching a door
    put('bang', [push(one('bg_bang05', 0, .7, 60, p=1.2), -10), push(one('bg_cannon03', 0, .8, 60, p=1.1), -10)], -10); save('tyre_burst', fade(push(mix((burst(.05, 300, 7000, 70, 690), 1, 0), (thump(150, 60, .2, 24), .9, 0), (norm(bp(noise(int(.8 * SR), 691), 600, 6000), 0) * np.exp(-tt(.8) * 5), .4, .03)), -12), .0005, .3))
    save('fuse', norm(loop_of(act('fu_fuse0', 0, maxs=2.6, lo=300), 2.), 0), True); save('spark_1', fade(norm(grains(.5, [(t, burst(.012, 1500, 12000, 500, int(700 + t * 999)), g) for t, g in R(3).random((26, 2)) * [.42, 1]]), 0), .001, .05)); save('spark_2', act('el_spark', 0, maxs=.7, lo=250)); save('arc', norm(loop_of(act('el_continuousspark', 0, maxs=2.6, lo=200), 2.), 0), True)

if __name__ == '__main__':
    want = sys.argv[1:] or ['impacts', 'bullets', 'breaks', 'scrapes', 'creaks', 'tools', 'twigs', 'fires', 'blasts']
    for w in want: globals()[w](); print(w, 'ok', len(META), flush=True)
    flush('matter' if not sys.argv[1:] else 'matter_' + '_'.join(want))
