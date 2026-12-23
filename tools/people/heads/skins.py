# skins.py [ids]: every head without hair and beard, 1024 x 1024 in the stretched layout of common.py: tx/<id>_bare.png, and what was taken off: tx/<id>_hair.png (grey, mask)
import sys; sys.path.insert(0, sys.path[0]); from common import *
y, x = np.mgrid[0:S, 0:S] / S; ax = np.abs(x - .5)
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s) if s < 25 else cv2.resize(cv2.GaussianBlur(cv2.resize(a, (256, 256), interpolation=cv2.INTER_AREA), (0, 0), s / 4), (S, S), interpolation=cv2.INTER_LINEAR)
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); lum = lambda c: c @ np.array([.3, .59, .11], np.float32)
ear = np.maximum(1 - ss(.85, 1.1, np.hypot((ax - .352) / .048, (y - .50) / .115)), 0)                         # both ears
face = 1 - ss(.92, 1.05, np.hypot(ax / .255, (y - .47) / .21))                                               # brows to chin, no hair of the head there
brow = 1 - ss(.9, 1.1, np.hypot((ax - .115) / .085, (y - .355) / .045)); eyes = 1 - ss(.8, 1.1, np.hypot((ax - .10) / .065, (y - .385) / .035))
used = lambda c: lum(c) > .02
def tone(src, dst, ok, s=70):
    """src in the colours of dst: the slow part of the difference, learnt where ok"""
    e = ok.astype(np.float32); w = blur(e, s) + blur(e, 200) * .02 + 1e-5; r = [(blur(np.log((dst[..., c] + .02) / (src[..., c] + .02)).astype(np.float32) * e, s) + .02 * blur(np.log((dst[..., c] + .02) / (src[..., c] + .02)).astype(np.float32) * e, 200)) / w for c in range(3)]
    return np.clip(src * np.exp(np.clip(np.stack(r, -1), -2.2, .8)), 0, 1)
def jawmask():
    k = 2048 / 160; P = [(46, 51), (51, 53), (55, 60.5), (64, 64), (69, 60.5), (74, 58.6), (86, 58.6), (91, 60.5), (96, 64), (104, 60.5), (108, 53), (113, 51), (116, 66), (114, 82), (100, 93), (80, 99), (60, 93), (46, 84), (44, 66)]
    from PIL import ImageDraw, ImageFilter; m = Image.new('L', (2048, 2048), 0); ImageDraw.Draw(m).polygon([(a * k, b * k) for a, b in P], fill=255); m = np.asarray(m.filter(ImageFilter.GaussianBlur(.9 * k))) / 255.; l = Image.new('L', (2048, 2048), 0); ImageDraw.Draw(l).ellipse((71.5 * k, 61.3 * k, 88.5 * k, 68 * k), fill=255)
    return np.clip(cell((m * (1 - np.asarray(l.filter(ImageFilter.GaussianBlur(.5 * k))) / 255.)).astype(np.float32))[..., 0], 0, 1)
WHO.update({k: (DONORS[k], 30, 0, '') for k in ('swept', 'curly', 'wavy')}); RAW = {k: cell(tex(n, 'head_color')).astype(np.float32) for k, (n, *_) in WHO.items() if k in ('cole', 'harlan') or len(sys.argv) < 2 or k in sys.argv[1:]}; JM = jawmask(); BALD = RAW['cole']
# the bald head has no edge of its own: fill what lies outside its net
def fill(c, ok, s=9):
    from scipy.ndimage import distance_transform_edt; i = distance_transform_edt(~ok, return_distances=False, return_indices=True); f = c[i[0], i[1]]; return np.where(ok[..., None], c, np.stack([blur(f[..., k], s) for k in range(3)], -1))
grow = lambda m, r: cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)) > 0
less = lambda m, r: cv2.erode(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)) > 0
BALD = fill(BALD, less(used(BALD), 6)); y0 = int(.13 * S); BALD[:y0] = np.where((ax[:y0] < .09)[..., None], blur(BALD, 20)[y0 + 40][None], BALD[:y0])  # the notch in the crown
def bare(k):
    c = RAW[k]; in_ = less(used(c), 4); C = c.copy(); beard = WHO[k][3]; age = WHO[k][1]
    skinish = in_ & (face > .5) & (JM < .02) & (brow < .1) & (eyes < .1); q = np.array([np.exp(np.median(np.log((c[skinish][:, i] + .02) / (BALD[skinish][:, i] + .02)))) for i in range(3)], np.float32); ref = np.clip(BALD * q, 0, 1); d = np.log((lum(c) + .03) / (lum(ref) + .03)); chroma = c[..., 0] - c[..., 2]; rc = ref[..., 0] - ref[..., 2]
    back = (ax > .385) & (y > .30) & (y < .72); up = (y < .60 - .1 * ss(.36, .46, ax)) | back; hair = up & (ear < .35) & (face < .55) & ((np.abs(blur(d.astype(np.float32), 2)) > .20) | (np.abs(blur((chroma - rc).astype(np.float32), 3)) > .085) | ~in_)
    hair |= back & (blur(d.astype(np.float32), 2) < -.28) if k != 'marcus' else back & (y < .62)
    if k in ('kay', 'erik'): hair |= back & (y < .60) | up & (face < .25) & (ear < .3)
    if k == 'kay': hair |= (y < .33) & (brow < .02) & (x < .5); hair |= (y < .315) & (x < .56) & (brow < .02)
    if k == 'wes': hair |= ((y < .30) & (blur(lum(c), 3) < .30)) | ((ear > .1) & (lum(c) < .25) & (y < .50))
    if k in ('harlan', 'orrin'): hair |= up & (ear < .35) & (face < .3) & (ax > .20) & (y < .47)
    if k == 'thib' or k == 'gil' or k == 'orrin': hair |= up & (face < .1) & (y < .12)
    hair = grow(less(grow(hair, 6), 9), 12) & up; m = blur(hair.astype(np.float32), 7); m = np.clip(m * 1.35, 0, 1) * (1 - ear * .9 * (k != 'wes')) * (1 - ss(.55, .9, face)); top = (ear > .05) & (y < .50) & (d < -.30); m = np.maximum(m, blur(grow(top, 4).astype(np.float32), 4) * (ear > .02)); m = np.maximum(m, ~in_ * 1.)
    good = in_ & (m < .05) & (JM < .05) & (brow < .1) & (eyes < .1) & (y > .1) & ~grow(back & (m > .02), 25) & ((ax < .30) | (y > .62)); ref2 = tone(BALD, c, good, 60); out = ref2 * m[..., None] + c * (1 - m[..., None])
    if beard:
        src = RAW['harlan'] if age > 55 else BALD; jm = np.clip(JM * 1.0, 0, 1); 
        if beard == 'full': jm = np.maximum(jm, blur(((lum(c) < .27) & (y > .42) & (y < .80) & (eyes < .05) & (ear < .5) & ((y > .6) | (ax > .13))).astype(np.float32), 9) ** .5)
        ok = in_ & (jm < .04) & (ax < .40) & (y > .40) & (y < .86) & (eyes < .1) & (m < .1); t = tone(src, c, ok, 45); out = t * jm[..., None] + out * (1 - jm[..., None])
    else: jm = np.zeros_like(m)
    g = lum(c) / np.maximum(blur(lum(c) * (m > .5), 40) / (blur((m > .5).astype(np.float32), 40) + 1e-3), .02); save(f'{H}/tx/{k}_bare.png', out); save(f'{H}/tx/{k}_hairmask.png', m); save(f'{H}/tx/{k}_jaw.png', jm); print(k, 'hair', round(float(m.mean()), 3), flush=True); return out
if __name__ == '__main__':
    o = [cv2.resize(bare(k), (420, 420), interpolation=cv2.INTER_AREA) for k in RAW]; save(f'{H}/out/bare.jpg', np.concatenate([np.concatenate((o + [o[0] * 0] * 5)[i:i + 6], 1) for i in range(0, len(o), 6)], 0))
