# The interface: dry little sounds, close and quiet. Paper and a phone, not a spaceship.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
from matter import one, put
def hit(k, t, T): x = load(k); a = max(0, int((t - .06) * SR)); s = np.abs(x[a:a + int(.12 * SR)]); i = a + int(np.argmax(s > .3 * s.max())); return x[max(0, i - 30):i + int(T * SR)]
def tick(f, T, g=1): x = tt(T); return np.sin(2 * np.pi * f * x) * np.exp(-x * 7 / T) * (1 - np.exp(-x * 1800)) * g
def click(k, at, T=.05, hi=6500): return norm(bp(hit(k, at, T), 500, hi), 0)
def ui():
    S_ = lambda n, *a, e=.03: save(n, fade(mix(*a), 0, e))
    S_('ui_tick', (click('eq1', 1.09), .5, 0), (tick(1870, .05), .35, 0), e=.01); S_('ui_pick', (click('eq2', .14, .09), .8, 0), (tick(620, .08), .3, .002), e=.02); S_('ui_ok', (click('eq1', .57), .5, 0), (tick(880, .12), .4, .0), (tick(1174.7, .2), .4, .07), e=.04); S_('ui_no', (click('eq1', 2.27), .5, 0), (tick(330, .16), .6, 0), e=.04)
    S_('ui_tag', (tick(1318.5, .09), .5, 0), (tick(1318.5, .12), .35, .09)); S_('ui_warn', (tick(698.5, .2), .6, 0), (tick(659.3, .3), .6, .19), e=.06); S_('ui_on', (tick(523.3, .12), .5, 0), (tick(784, .22), .45, .08), e=.05); S_('ui_off', (tick(784, .1), .45, 0), (tick(523.3, .22), .5, .08), e=.05)
    n = int(1.2 * SR); y = np.zeros(n); r = np.random.default_rng(6)
    for i in range(12): x = tick([988, 1108.7, 1318.5, 740][r.integers(4)], .045) * r.uniform(.3, 1); k = int(i / 12 * n + r.integers(1500)); y[(k + np.arange(len(x))) % n] += x
    save('hack', y, True, q=48); S_('hitmark', (click('eq2', 1.94, .04, 3200), 1, 0), e=.01); S_('hitmark_machine', (click('ws_ping', .19, .12), .8, 0), e=.05)
    # making something: a thing accepted, a thing finished, a thing refused by the world rather than by the menu
    S_('make_start', (one('ws_rummaging_through_nails', 0, .5, 300), .5, 0), (one('mo_Cloth03', 0, .4, 200), .5, .1), e=.15); S_('make_done', (one('mw_woodhit06', 0, .2, 200), .7, 0), (one('ws_clink1', 0, .3, 500), .3, .09), (tick(587, .2), .22, .1), e=.08); S_('make_no', (one('wm_wood14', 0, .1, 200), .6, 0), (one('wm_wood17', 0, .12, 160, p=.85), .7, .11), e=.04); S_('pickup', (one('mo_Cloth05', 0, .3, 250), .7, 0), (one('cl_smallmetalclasp', 0, .15, 600), .3, .07), e=.1); S_('drop_item', (one('ki_impactSoftmedium000', 0, .25, 80), .8, 0), (one('mo_Cloth02', 0, .25, 250), .4, .01), e=.1)
if __name__ == '__main__': ui(); flush('ui')
