# Machines: two engines, tyres, a van that rattles, drones you can place by ear, walking and rolling hunters, and the voices on the net.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
from matter import one, put, chips
R = np.random.default_rng
RU = [norm(bp(load(f'rustle{i}'), 250, 11000), 0) for i in range(1, 21)]
def add(y, x, k, g=1): n = len(y); m = min(len(x), n); y[(int(k) + np.arange(m)) % n] += x[:m] * g
def pan(x, p): return np.stack([x * np.cos(p * np.pi / 2), x * np.sin(p * np.pi / 2)], -1)
def sines(n, fs): t = np.arange(n) / SR; L = n / SR; return sum(np.sin(2 * np.pi * round(f * L) / L * t + p) * g for f, g, p in fs)     # partials that close on the loop
def lvl(x, d): return x * lin(d) / np.sqrt((x ** 2).mean())
def cyc(k, a, T, p=1.): return loop_of(pitch(load(k)[int(a * SR):int((a + T * p + .4) * SR)], p), T, .2)

def cars():
    # cross-plane V8: eight uneven pulses per cycle through two pipes and one tired muffler, with a real one's top end over it
    order = [0, 1, 0, 0, 1, 0, 1, 1]; mech = cbp(loop_of(load('engCI'), 4.2, .4), 900, 7000); mech /= np.abs(mech).max(); ext = cbp(loop_of(load('cd_v8_engine_working_external_v8_engine_working_external' if has('cd_v8_engine_working_external_v8_engine_working_external') else keys('cd_v8_engine_working_ext')[0]), 1.3, .12), 300, None); ext /= np.abs(ext).max()
    def v8(rpm, ld, cy, seed, idle=False):
        r = R(seed); T = 120 / rpm; n = int(round(cy * T * SR)); pipes = [np.zeros(n), np.zeros(n)]; cg = np.array([1, .93, 1.04, .88, 1.02, .95, .9, 1.06]); m = int(.02 * SR); t = np.arange(m) / SR
        for c in range(cy * 8):
            k = (c + r.normal(0, .03 if idle else .012)) / 8 * T * SR; g = cg[c % 8] * r.uniform(.72 if idle else .88, 1.05); p = (np.exp(-t / .0022) - np.exp(-t / .0005)) * g; p += np.exp(-t / .004) * r.standard_normal(m) * (.05 + .13 * ld) * g; add(pipes[order[c % 8]], p, int(k) % n)
        y = pipes[0] + .72 * np.roll(pipes[1], int(.0021 * SR)); f = np.fft.rfftfreq(n, 1 / SR); H = np.zeros(len(f), complex)
        for fr, q, g in [(50, 1.6, .34), (92, 2.2, .5), (148, 2.6, .62), (236, 3, .66), (385, 3.4, .62), (620, 3.6, .5 + .1 * ld), (980, 3.6, .34 + .16 * ld), (1650, 3.6, .16 + .2 * ld)]: H += g * (1j * f / (fr * q)) / (1 - (f / fr) ** 2 + 1j * f / (fr * q) + 1e-9)
        H *= 1 / (1 + (f / (1100 + 2600 * ld)) ** 2) + .05 * ld; y = np.fft.irfft(np.fft.rfft(y - y.mean()) * H * (f > 22), n); y = y / np.abs(y).max(); y = np.tanh(y * (1.2 + 1.1 * ld)); e = .55 + .45 * np.roll(np.abs(np.sin(np.pi * np.arange(n) / n * cy * 4)), 3)
        w = cbp(np.resize(mech, n) * e, 700, None); x = cbp(np.resize(ext, n) * e, 500, 6000); x /= np.abs(x).max(); it = cbp(r.standard_normal(n), 220, 900 + 900 * ld) * (.02 + .10 * ld) * (1 + .5 * np.sin(2 * np.pi * np.arange(n) / n * cy * 4)); y = y + 1.6 * cbp(y, 330, None, 1); y = np.tanh(y / np.abs(y).max() * 1.5); return y + w * (.16 if ld < .3 else .1) + x * (.14 + .12 * ld) + it
    for i, (rpm, c) in enumerate([(680, 18), (1300, 30), (2200, 44), (3400, 62)]):
        save(f'v8_low_{i + 1}', v8(rpm, .12, c, 20 + i, i == 0), True, q=56)
        if i: save(f'v8_high_{i + 1}', v8(rpm, .95, c, 40 + i), True, q=64)
    x = norm(bp(load('estart1'), 60, 6000), 0); s = norm(bp(load('estart2'), 45, 7000), 0); z = fade(norm(v8(1150, .6, 9, 77), 0)[:int(.9 * SR)] * np.linspace(1, 0, int(.9 * SR)), .06, .3); save('engine_start', fade(mix((s, 1, 0), (z, .55, 1.15)), .004, .5)); save('engine_crank', fade(sec(x, 0, 1.2), .004, .12))
    k = keys('cd_v8_engine_stop')[0]; save('engine_stop', fade(mix((norm(bp(load(k), 45, None), 0), 1, 0), (norm(v8(620, .05, 5, 79, True), 0)[:int(.8 * SR)] * np.linspace(1, 0, int(.8 * SR)) ** 1.5, .7, 0)), .01, .5))
    # the electric truck: motor whine by speed, inverter whistle on top of it, and almost nothing at a crawl
    n = 2 * SR; save('ev', sines(n, [(212, .5, 0), (424, .28, 1), (848, .2, 2), (1272, .07, 2.4), (1696, .12, .5), (2544, .05, .2), (3392, .035, .9)]) * (1 + .08 * sines(n, [(4, 1, 0)])) + cbp(noise(n, 4), 80, 700) * 2.4, True, q=56); save('ev_whistle', sines(n, [(3150, .5, 0), (3162, .3, 1), (6300, .15, 2), (4725, .1, .4)]) * (1 + .2 * sines(n, [(7, 1, 0)])) + cbp(noise(n, 5), 2500, 8000) * .5, True, q=48)
    # tyres by what is under them
    r = R(80); G = [norm(fade(bp(sec(load('fsGravel'), a, a + .09), 500, None), .001, .05), 0) for a in (.5, 1.28, 1.99, 3.45, 3.81, 4.05)] + [fade(b, .001, .03) for b in bits('gravel')[::9]]
    def roll(T, low, hi, stones, seed, k=.8):
        m = int(T * SR); y = np.stack([cbp(noise(m, seed + c), 55, 380, 1) * .9 * low + cbp(noise(m, seed + 4 + c), 900, 5200, 1) * .22 * hi * wander(m, seed + 6 + c, .6, 1.2, 6) for c in range(2)], -1); pk_ = np.abs(y).max()
        for i in range(stones): add(y, pan(pitch(G[r.integers(len(G))], r.uniform(.8, 1.8)), r.random()), r.integers(m), r.random() ** 2.2 * pk_ * k)
        return y
    save('tyres_dirt', roll(4., 1, 1, 420, 90), True, q=72); y = roll(4., .8, .35, 60, 100); m = len(y)
    for i in range(190): a = RU[r.integers(20)]; j = r.integers(max(1, len(a) - int(.2 * SR))); add(y, pan(fade(pitch(a[j:j + int(.2 * SR)], r.uniform(.8, 1.3)), .02, .1), r.random()), r.integers(m), r.random() * np.abs(y).max() * .55)
    save('tyres_leaves', y, True, q=72); y = roll(4., .7, 2.2, 0, 110) + np.stack([cbp(noise(4 * SR, 118 + c), 2500, 9000, 1) for c in range(2)], -1) * .25; save('tyres_wet', y, True, q=72)
    n = 2 * SR; y = cbp(noise(n, 91), 300, 2600, 1) * wander(n, 92, .6, 1, 9); m = np.abs(y).max()
    for i in range(320): add(y, G[r.integers(len(G))], r.integers(n), r.random() ** 2 * m * .9)
    save('skid_dirt', y, True, q=64)
    # the van's own noises
    n = int(3.2 * SR); y = np.zeros(n); IT = [one(k, 0, T, 90) for k, T in (('ws_clatter', .3), ('ws_metal_clatter', .35), ('mw_woodhit06', .2), ('beltk', .2), ('sk_SmallCanFlick', .2), ('mw_keys02', .2))]
    for i in range(46): add(y, pitch(IT[r.integers(6)], r.uniform(.6, 1.1)), r.integers(n), r.random() ** 2)
    save('van_rattle', cbp(y, 90, 5200), True, q=64); put('susp', [norm(mix((thump(95 + 9 * i, 48, .16, 34), 1, 0), (one('ki_impactSoftheavy00%d' % i, 0, .2, 60, 1500), .6, .002), (one('ws_clatter', i, .3, 300), .16, .015), (one('mw_metalsheet0%d' % (1 + i), 0, .3, 120, 3000, p=.8), .2, .004)), 0) for i in range(4)], -17)
    put('bottom', [norm(mix((one('cd_hit_vehicle_hit_vehicle_1', 0, .5, 50, 3000, p=.8), .8, 0), (fade(sec(loop_of(bp(load('sc_scrape3'), 150, 5000), .9, .1), 0, .6), .02, .3), .5, .03), (scatter('stone', .6, 120, 10, 2, (.6, 1.3), 200), .3, .03)), 0)], -14)
    put('brush', [norm(mix((scatter('leaf', .45, 130 + i, 20, 1.2, (.8, 1.5), 700), .8, 0), (scatter('wood', .4, 140 + i, 9, 1.5, (1.4, 2.8), 900), .6, .01), (one('mw_metalsheet0%d' % (2 + i % 3), 0, .3, 250, p=1.1), .22, .02)), 0) for i in range(4)], -18)
    C = lambda k, T=.6, lo=50: one(keys(k)[0], 0, T, lo); put('car_open', [C('cd_door_open_car'), C('cd_door_internal_open_car')], -19); put('car_close', [norm(mix((C('cd_door_close_car'), 1, 0), (thump(120, 60, .12, 40), .5, .0), (one('ws_clatter', 1, .2, 500), .08, .05)), 0), norm(mix((one(keys('cd_door_close_car')[-1], 0, .6, 50, p=.93), 1, 0), (thump(112, 58, .13, 40), .5, 0)), 0)], -15); save('car_door', fade(mix((C('cd_door_open_car'), .6, 0), (C('cd_door_close_car'), 1, .75), (thump(120, 60, .12, 40), .5, .79)), .002, .1)); put('trunk_open', [C('cd_trunk_open', .8)], -18); put('trunk_close', [norm(mix((C('cd_trunk_close', .5), 1, 0), (one('mw_metalsheet04', 0, .5, 70, p=.8), .5, .01), (thump(105, 50, .16, 36), .6, .01)), 0)], -14)
    n = int(.8 * SR); q = norm(bp(noise(n, 150), 150, 2600, 1) * np.sin(np.pi * np.arange(n) / n) ** .7 * wander(n, 151, .5, 1, 16), 0); save('van_slide', fade(norm(mix((q, .5, .06), (C('cd_door_open_car', .3), .5, 0), (C('cd_door_close_car', .5), 1, .82), (one('mw_metalsheet03', 0, .5, 60, p=.7), .5, .83)), 0), .002, .15)); put('gear', [one(keys('cd_gear_shift')[i], 1, .3, 60) for i in range(3)], -22); put('handbrake', [one('ws_ratchet2', 0, .45, 250)], -22); put('key_turn', [mix((one('mw_keys05', 0, .25, 700), .5, 0), (one('li_lightswitchturnon', 0, .1, 300), .8, .22))], -24)
    n = SR; save('horn', norm(sat(sines(n, [(349, 1, 0), (440, .9, 1), (698, .5, .5), (880, .5, .2), (1047, .4, 2), (1320, .4, .1), (1745, .2, 1), (2200, .18, 0), (3080, .08, 1)]), .8), 0), True, q=48); b = bp(load(keys('cd_rear_beeper')[0]), 400, 6000); n = SR; y = np.zeros(n); y[:len(b)][:n] += fade(b, .004, .02)[:n]; save('beeper', y, True, q=48)
    H = keys('cd_hit_vehicle'); put('crash_s', [norm(mix((one(H[i], 0, .6, 60), 1, 0), (one('ki_impactSoftheavy00%d' % i, 0, .25, 50), .5, 0)), 0) for i in range(2)], -13)
    put('crash_m', [norm(sat(mix((one(H[i + 1], 0, .7, 45, p=.85), 1, 0), (one('break_x', 0, .1) if has('break_x') else one('mw_metalsheet05', 0, .8, 60, p=.75), .6, .005), (thump(92, 40, .28, 24), .8, 0), (scatter('metal', .8, 160 + i, 12, 2, (.6, 1.4), 300), .25, .06), (scatter('glass', .7, 165 + i, 14, 2, (.8, 1.3), 1200), .22, .04)), 1.3), 0) for i in range(3)], -11)
    put('crash_l', [norm(sat(mix((one(H[i], 0, .7, 40, p=.62), 1, 0), (one(H[i + 2], 0, .7, 60, p=.9), .8, .035), (one('mw_metalsheet06', 0, 1.2, 50, p=.6), .7, .01), (thump(78, 30, .45, 14), 1, 0), (one('bf_bfh1glassbreaking02' if has('bf_bfh1glassbreaking02') else 'cd_glass_smash_success_glass_1', 0, .9, 400), .45, .05), (scatter('glass', 1.7, 170 + i, 40, 1.6, (.8, 1.4), 1200), .3, .1), (scatter('metal', 1.6, 175 + i, 22, 1.6, (.45, 1.3), 160), .4, .08)), 1.5), 0) for i in range(2)], -10); put('windshield', [chips(one('bf_bfh1glasshit02', 0, .5, 250), 180, .7, .6, 26, 'glass', .004, 4, (.9, 1.6), 1500)], -15)

def power():
    # the farm's diesel, and what the dark sounds like after it dies
    mech = cbp(loop_of(load('engCI'), 4.2, .4), 900, 7000); mech /= np.abs(mech).max(); y = cbp(loop_of(load('gen'), 4.2, .4), 30, None); n = len(y); t = np.arange(n) / SR; f0 = round(30 * n / SR) * SR / n; g = lvl(cbp(y, 55, None), -18) + lvl(cbp(np.resize(mech, n), 300, 4500) * (1 + .5 * np.sin(2 * np.pi * f0 * t)), -21) + lvl(sum(np.sin(2 * np.pi * f0 * k * t + k) * a for k, a in [(2, .6), (3, .4), (4, .8), (6, .6), (8, .5), (12, .35), (16, .2)]), -21); save('generator', g, True, q=72); G = norm(np.tile(g, 3), 0)
    up = lambda T, a, b: (lambda q: np.interp((np.cumsum(q) - q[0]), np.arange(len(G)), G))(np.linspace(a, b, int(T * SR)) ** 1.)
    save('gen_start', fade(norm(mix((one('estart1', 0, 1., 80, 5000), .6, 0), (up(2.4, .3, 1.) * np.linspace(.3, 1, int(2.4 * SR)), 1, .8)), 0), .004, .5)); save('gen_stop', fade(norm(up(3., 1., .08) * np.linspace(1, .15, 3 * SR) ** 1.4, 0), .01, .4))
    n = 2 * SR; hum = sines(n, [(60 * k, a, k * 1.7) for k, a in [(2, 1), (4, .55), (6, .4), (8, .18), (10, .22), (14, .1), (22, .05)]]); save('hum', hum + cbp(noise(n, 2), 3000, 9000) * .03, True, q=48); save('buzz', norm(sat(hum, 2.5), 0) * wander(n, 200, .5, 1, 14) + cbp(noise(n, 201), 2000, 8000) * .12 * (hum > .8), True, q=48)
    put('breaker', [norm(mix((one('cd_trunk_close_car_trunk' if has('cd_trunk_close_car_trunk') else keys('cd_trunk_close')[0], 0, .3, 90), .8, 0), (one('li_lightswitchturnoff', 0, .2, 200, p=.6), 1, 0), (thump(110, 60, .14, 30), .6, .0)), 0)], -15); save('power_down', fade(norm(np.sin(2 * np.pi * np.cumsum(120 * np.exp(-tt(2.4) * 1.3)) / SR) * np.exp(-tt(2.4) * 1.5) + .5 * np.sin(2 * np.pi * np.cumsum(480 * np.exp(-tt(2.4) * 1.5)) / SR) * np.exp(-tt(2.4) * 1.8), 0), .003, .4))
    save('oven', norm(cyc('fd_Microwave', 4, 4.), 0), True, q=48); n = 3 * SR; save('fan', norm(cyc('fd_ComputerFan', 5, 3.), 0) * .7 + sines(n, [(1180, .05, 0), (2360, .03, 1)]), True, q=48)
    n = 3 * SR; b = np.zeros(n); r = R(210)
    for i in range(75): add(b, fade(np.sin(2 * np.pi * r.uniform(260, 620) * (tt(.05) + 8 * tt(.05) ** 2)), .004, .03), r.integers(n), r.random() ** 2 * .3)
    save('pump', norm(sines(n, [(48, .8, 0), (96, 1, 1), (192, .4, 2), (288, .3, .4), (576, .1, 1)]) * (1 + .3 * sines(n, [(3, 1, 0)])), 0) * .7 + b + cbp(noise(n, 211), 300, 2500) * .05, True, q=48)

def drones():
    def props(fs, L, sd, br=.5, top=22, spread=.004, tone=1.):
        n = int(L * SR); t = np.arange(n) / SR; y = np.zeros(n); r = R(sd)
        for j, f in enumerate(fs):
            f = round(f * L) / L; w = cbp(noise(n, sd + j), None, 3); w = w / np.abs(w).max() * spread * f; ph = 2 * np.pi * (f * t + np.cumsum(w - w.mean()) / SR)
            for k in range(1, top): y += tone * np.sin(k * ph + r.uniform(0, 6.28)) * k ** -.85 * (1 if k % 2 == 0 or k < 3 else .62) * (1 / (1 + (k * f / 5200) ** 2))
            y += cbp(noise(n, sd + 20 + j), 900, 8500, 1) * br * (.6 + .4 * np.sin(ph)) ** 2
        return y
    # tone and air apart: from the side you hear blades, from below you hear wash. The runtime mixes them by where it is and how hard it works
    save('quad', cbp(props([236, 243, 251, 229], 3.2, 100, .22), 160, None), True, q=64); save('quad_air', cbp(props([236, 243, 251, 229], 2.4, 140, 1., 1), 300, None), True, q=56); save('hexa', cbp(props([122, 126, 119, 128, 124, 131], 3.2, 160, .35, 30), 90, None), True, q=64); save('fpv', cbp(props([512, 530, 498, 541], 2., 180, .3, 14, .012), 300, None), True, q=64)
    save('uav', cbp(props([74, 75.4], 4, 200, .35, 26, .002), 50, 1500, 1), True, q=48)
    q = norm(np.tile(norm(cbp(props([236, 243, 251, 229], 3.2, 100, .4), 160, None), 0), 3), 0); wr = lambda sp: np.interp(np.cumsum(sp) % (len(q) - 1), np.arange(len(q)), q)
    save('drone_up', fade(norm(wr(np.linspace(.12, 1.05, int(1.8 * SR)) ** .8) * np.linspace(.15, 1, int(1.8 * SR)), 0), .02, .25)); u = tt(1.7); save('drone_down', fade(norm(wr((1.15 - .3 * u) * (1 + .22 * np.sin(2 * np.pi * (5 + 3 * u) * u))) * (1 - .35 * (np.sin(2 * np.pi * 11 * u) > .3)) * (1 - .3 * u / 1.7) + .3 * bp(noise(len(u), 220), 900, 6000) * (np.sin(2 * np.pi * 27 * u) > .5), 0), .005, .15))
    P = one('cd_break_plastic' if has('cd_break_plastic') else keys('mo_Plastic')[0], 0, .4, 250); put('drone_crash', [norm(mix((one(keys('cd_hit_vehicle')[i], 0, .4, 150, p=1.5), .8, 0), (P, .4, .01), (scatter('metal', .7, 230 + i, 10, 2, (1.2, 2.4), 700), .4, .02), (fade(bp(RU[4 + i][:int(.5 * SR)], 400), .003, .3), .5, .01), (norm(sum(np.exp(-(((tt(.5) * 60 - j) * 3) ** 2)) for j in range(0, 22, 2)) * bp(noise(int(.5 * SR), 235 + i), 700, 6000) * np.exp(-tt(.5) * 5), 0), .5, .03)), 0) for i in range(2)], -13); put('rotor_hit', [norm(mix((burst(.05, 900, 9000, 90, 240 + i), 1, 0), (norm(bar(1450 + 140 * i, .14, 26, 4, .8, i), 0), .3, 0), (scatter('wood', .15, 243 + i, 5, 2, (2, 3), 1500), .4, .01)), 0) for i in range(3)], -17)

def hunters():
    r = R(250); whir = lambda T, f0, f1, s, g=.25: (lambda t: (np.sin(p := 2 * np.pi * np.cumsum(np.interp(t / T, [0, .25, .75, 1], [f0, f1, f1, f0])) / SR) + .5 * np.sin(2 * p) + .3 * np.sin(6 * p) + .16 * np.sin(12 * p) + g * bp(noise(len(t), s), 900, 5000) ) * np.sin(np.pi * t / T) ** .5)(tt(T))
    n = int(1.6 * SR); save('servo', sines(n, [(180, .6, 0), (360, .4, 0), (1440, .3, 0), (2880, .12, 0)]) * (1 + .25 * sines(n, [(15, 1, 0)])) + cbp(noise(n, 9), 900, 4000) * .25, True, q=48); n = 2 * SR; save('dog_motor', sines(n, [(95, .5, 0), (190, .6, 1), (570, .3, 2), (1140, .25, .3), (2280, .14, 1), (3420, .06, 0)]) * (1 + .3 * sines(n, [(6, 1, 0), (12, .5, 1)])) + cbp(noise(n, 251), 700, 5000) * .4, True, q=48)
    put('servo_move', [fade(norm(whir(T, a, b, 260 + i), 0), .004, .05) for i, (T, a, b) in enumerate(((.28, 140, 300), (.4, 120, 240), (.22, 170, 360), (.55, 100, 210)))], -23)
    put('dogstep', [norm(mix((bump(105 + 8 * i, .07), .8, .03), (burst(.02, 700, 4200, 220, 270 + i), .4, .03), (norm(whir(.15, 210, 420 + 30 * i, 275 + i), 0), .3, 0), (fade(bp(RU[i * 3][:int(.12 * SR)], 500, 8000), .003, .08), .45, .03)), 0) for i in range(4)], -21)
    put('bodystep', [norm(mix((thump(100 + 5 * i, 46, .2, 26), 1, .08), (one('ki_impactPlateheavy00%d' % i, 0, .3, 90, 2600), .35, .085), (norm(whir(.3, 95, 190 + 12 * i, 280 + i), 0), .28, 0), (fade(bp(RU[i * 4 + 1][:int(.25 * SR)], 350, 7000), .003, .16), .55, .085)), 0) for i in range(4)], -17)
    k = one('ws_metal_drop', 0, .3, 80, p=.5); save('sentry_step', fade(mix((thump(110, 50, .18, 20), .9, 0), (k, .35, .0), (norm(bp(load('rustle9'), 300, 5000), 0), .4, .01)), .001, .12)); save('sentry_turn', fade(norm(whir(.9, 90, 165, 290, .4), 0), .01, .06))
    ch = lambda *f: norm(mix(*[(fade(np.sin(2 * np.pi * a * tt(d)) + .25 * np.sin(4 * np.pi * a * tt(d)), .003, .012), g, t) for a, d, g, t in f]), 0); save('machine_seen', ch((1760, .06, .8, 0), (2349, .1, 1, .08))); save('machine_ask', ch((1175, .07, .7, 0), (1175, .07, .7, .13), (1397, .1, .8, .26))); save('machine_lock', ch(*[(2637, .035, .8, .07 * i) for i in range(5)])); save('machine_lost', ch((1568, .08, .8, 0), (1046, .16, .8, .1)))
    t = tt(1.5); f = 420 * np.exp(-t * 1.9) + 30; save('machine_die', fade(norm(mix((norm(np.sin(2 * np.pi * np.cumsum(f) / SR) + .5 * np.sin(4 * np.pi * np.cumsum(f) / SR) + .2 * np.sin(12 * np.pi * np.cumsum(f) / SR), 0) * np.exp(-t * 1.7), .7, .05), (one('ki_impactPlateheavy002', 0, .4, 70), .8, .0), (scatter('metal', .8, 291, 8, 1, (.6, 1.5), 250), .3, .5)), 0), .001, .2)); n = SR; save('machine_fault', (sines(n, [(100, 1, 0), (200, .7, 1), (300, .5, 2), (700, .3, 0), (1900, .15, 1)]) * (wander(n, 292, 0, 1, 18) > .42) + cbp(noise(n, 293), 2000, 9000) * .3 * (wander(n, 294, 0, 1, 25) > .6)), True, q=48)
    n = 2 * SR; save('jammer', sines(n, [(118, .35, 0), (236, .25, 1), (1830, .1, 0), (1911, .09, 2), (3660, .05, 1)]) * (1 + .2 * sines(n, [(9, 1, 0)])) + cbp(noise(n, 295), 3000, 9500) * .5 * wander(n, 296, .4, 1, 11), True, q=48); t = tt(1.1); save('jam', fade(bp(noise(len(t), 66), 600, 4200) * (.5 + .5 * np.sign(np.sin(2 * np.pi * (9 + 22 * t) * t))) * np.minimum(1, t * 6), .01, .3)); n = 2 * SR; save('siren', fade(norm(sat(np.sin(2 * np.pi * np.cumsum(cbp(np.where(np.arange(n) < n // 2, 620., 470.), None, 8)) / SR), 3), 0), 0, 0) if False else norm(sat(sines(n, [(466, 1, 0), (587, .9, 1)]) * (.55 + .45 * sines(n, [(2, 1, 0)])), 2.2), 0), True, q=48)
def bump(f, T=.11): return norm(bp(thump(f * 1.8, f, T, 40) + .12 * bp(noise(int(T * SR), int(f)), 60, 500) * np.exp(-tt(T) * 45), 35, 900), 0)

def tick_(f, T): x = tt(T); return np.sin(2 * np.pi * f * x) * np.sin(np.pi * x / T) ** .5
def voices():
    def rad(x, seed, drive=4., nz=.045): n = len(x); x = norm(bp(x, 380, 2900, 3), 0); x = np.round(np.tanh(x * drive) * 28) / 28; x = bp(x, 360, 3100, 2); fl = 1 - .5 * (cbp((wander(n, seed, 0, 1, 7) > .88) * 1., None, 60)); return norm(x * fl, 0) + bp(noise(n, seed), 500, 3000) * nz
    rn = load('rnoise'); sq = lambda T, a=4: norm(fade(bp(sec(rn, a, a + T), 400, 3200), .001, .02), 0); clk = one('li_lightswitchturnon', 0, .06, 400); trim = lambda x, k=.03: (lambda e: x[max(0, e[0] - 200):e[-1] + 400])(np.where(np.abs(x) > k * np.abs(x).max())[0])
    wrap = lambda y, s: fade(mix((clk, .3, 0), (sq(.05), .35, .02), (y, .9, .08), (sq(.05 + .1 * R(s).random(), 5), .5, .08 + len(y) / SR)), .001, .04); V = {k: trim(load('v_' + k)) for k in ('hold', 'ready', 'war_call_for_backup', 'war_cover_me', 'war_get_down', 'war_go_go_go', 'war_look_out', 'war_medic', 'war_reloading', 'war_sniper', 'war_target_destroyed', 'war_target_engaged', 'war_watch_my_back')}
    names = [['war_target_engaged'], ['war_call_for_backup'], ['hold', 'war_look_out'], ['war_target_destroyed'], ['war_cover_me', 'war_go_go_go'], ['war_watch_my_back'], ['ready'], ['war_sniper', 'war_get_down']]
    for i, v in enumerate(names): save(f'radio_chat_{i + 1}', wrap(rad(np.concatenate([np.pad(pitch(V[a], .93 + .03 * (i % 3)), (0, int(.16 * SR))) for a in v]), 300 + i), i), q=56)
    # murmur: real speech cut into syllables and dealt out again. A man talking on a bad channel; the subtitle says what he means
    SY = []
    for k, x in V.items():
        x = bp(x, 90, 6000); e = env(x, .03); e = e / e.max(); lo = S.argrelmin(np.convolve(e, np.hanning(1200) / 600, 'same'), order=int(.05 * SR))[0]; c = [0, *lo, len(x)]; SY += [fade(x[a:b] / max(1e-6, np.sqrt((x[a:b] ** 2).mean())) * .1, .012, .02) for a, b in zip(c[:-1], c[1:]) if .08 * SR < b - a < .42 * SR and e[a:b].max() > .25]
    print('syllables', len(SY))
    for i, (T, p) in enumerate(((.8, .95), (1.2, .88), (1.5, .97), (1.9, .9), (2.3, .94), (2.7, .87), (3.2, .96), (1.1, .84), (2., 1.0), (3.6, .91))):
        r = R(320 + i); y = np.zeros(int((T + 1) * SR)); q = 0.; w = 0
        while q < T: x = pitch(SY[r.integers(len(SY))], p * (1.06 - .13 * q / T) * r.uniform(.97, 1.03)); k = int(q * SR); m = min(len(x), len(y) - k); y[k:k + m] += x[:m] * r.uniform(.6, 1); q += len(x) / SR - .025; w += 1; q += r.uniform(.12, .3) if w % r.integers(4, 8) == 0 else 0
        save(f'murmur_{i + 1}', wrap(rad(trim(y), 340 + i, 3.), 10 + i), q=56)
    y = loop_of(bp(sec(rn, 8, 14), 420, 2900), 5, .5); n = len(y); save('static', norm(y, 0) * wander(n, 7, .5, 1, 2), True, q=48); save('squelch', fade(mix((clk, .5, 0), (sq(.12), .7, .01)), .001, .03)); put('radio_key', [fade(mix((clk, .6, 0), (sq(.04), .5, .01)), .001, .015), fade(mix((sq(.09, 6), .7, 0), (clk, .4, .08)), .001, .015)], -24)
    # WARDEN's own voice on the net: even, close, a little too clean
    for i, v in enumerate([['BREACH_AT', 'SECTOR', 'FOUR'], ['SECTOR', 'SEVEN', 'ACTIVATED'], ['NO_INFO', 'SECTOR', 'TWO'], ['ACCESS_DENIED']]):
        x = norm(bp(np.concatenate([(lambda x: np.pad(x / np.sqrt((x ** 2).mean()) * .12, (0, int(.05 * SR))))(trim(load('ai_' + a))) for a in v]), 260, 3900), 0); y = pitch(x, .94); y = mix((y, .8, 0), (y, .18, .011), (y, .12, .019)); save(f'warden_{i + 1}', fade(mix((tick_(740, .07), .2, 0), (y, .9, .12)), .002, .05), q=56)
    # guards across a yard: a raised voice, driven a little, with trees round it
    W = ir_woods(1.2, 44, 3600)
    for k, v, p in [('contact', 'war_look_out', .95), ('sniper', 'war_sniper', .96), ('cover', 'war_cover_me', .92), ('backup', 'war_call_for_backup', .94), ('reload', 'war_reloading', .93), ('down', 'war_get_down', .95), ('go', 'war_go_go_go', .92), ('hold', 'hold', .93), ('flank', 'war_watch_my_back', .95), ('fire', 'war_target_engaged', .93), ('medic', 'war_medic', .94)]:
        x = norm(peak(bp(pitch(V[v], p * 1.02), 170, 6500), 2600, 5), 0); x = sat(x, 1.6); save('shout_' + k, fade(mix((x, .9, 0), (norm(conv(x, W), 0), .2, 0)), .003, .35), q=64)
    for i, (T, p) in enumerate(((1.1, .94), (1.6, .9), (.7, .97), (2.2, .92))):       # two men talking low by a fire, not for you
        r = R(360 + i); y = np.zeros(int((T + 1) * SR)); q = 0.
        while q < T: x = pitch(SY[r.integers(len(SY))], p * r.uniform(.95, 1.03) * (1.03 - .1 * q / T)); k = int(q * SR); m = min(len(x), len(y) - k); y[k:k + m] += x[:m] * r.uniform(.5, 1); q += len(x) / SR - .02
        save(f'talk_{i + 1}', fade(norm(shelf(bp(trim(y), 110, 5200), 1800, -5), 0), .01, .08), q=56)

if __name__ == '__main__':
    want = sys.argv[1:] or ['cars', 'power', 'drones', 'hunters', 'voices']
    for w in want: globals()[w](); print(w, 'ok', len(META), flush=True)
    flush('machines' if not sys.argv[1:] else 'machines_' + '_'.join(want))
