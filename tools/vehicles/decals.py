# The printed things: gauge faces, labels, plates, stickers, papers. One sheet for all vehicles; RECT gives each picture's place (u0, v0, u1, v1; v up).
import json, math, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
S = 2048; K = 2; HERE = os.path.dirname(os.path.abspath(__file__)); img = Image.new('RGBA', (S * K, S * K), (0, 0, 0, 0)); RECT = {}; rnd = random.Random(7)
FD = '/usr/share/fonts/truetype/'
def font(n, s):
    for p in {'sans': ['dejavu/DejaVuSansCondensed.ttf', 'dejavu/DejaVuSans.ttf'], 'bold': ['dejavu/DejaVuSansCondensed-Bold.ttf', 'dejavu/DejaVuSans-Bold.ttf'], 'mono': ['dejavu/DejaVuSansMono.ttf'], 'serif': ['dejavu/DejaVuSerif.ttf', 'dejavu/DejaVuSans.ttf'], 'hand': ['dejavu/DejaVuSans-Oblique.ttf', 'dejavu/DejaVuSans.ttf']}[n]:
        if os.path.exists(FD + p): return ImageFont.truetype(FD + p, int(s * K))
    return ImageFont.load_default(int(s * K))
cur = [0, 0, 0]
def cell(name, w, h):
    x, y, row = cur
    if x + w + 4 > S: x = 0; y += row + 4; row = 0
    cur[:] = [x + w + 4, y, max(row, h)]; RECT[name] = [round((x + .5) / S, 5), round(1 - (y + h - .5) / S, 5), round((x + w - .5) / S, 5), round(1 - (y + .5) / S, 5)]; c = Image.new('RGBA', (w * K, h * K), (0, 0, 0, 0)); return c, ImageDraw.Draw(c), (x * K, y * K)
def put(c, p): img.paste(c, p)
def text(d, x, y, s, f, fill, anchor='mm', w=None):
    lim = (w or d.im.size[0] / K * .96) * K; b = d.textbbox((0, 0), s, font=f)
    if anchor == 'mm' and b[2] - b[0] > lim: f = ImageFont.truetype(f.path, int(f.size * lim / (b[2] - b[0])))
    d.text((x * K, y * K), s, font=f, fill=fill, anchor=anchor)
def squash(c, x, y, w, h, s, fill):  # tall narrow figures, as pressed plates have them
    f = font('bold', 120); t = Image.new('RGBA', (1600 * K // 2, 200 * K), (0, 0, 0, 0)); td = ImageDraw.Draw(t); td.text((20, 20), s, font=f, fill=fill); t = t.crop(t.getbbox()); c.alpha_composite(t.resize((int(w * K), int(h * K)), Image.LANCZOS), (int((x - w / 2) * K), int((y - h / 2) * K)))
WH = (222, 220, 208, 255); OR = (214, 96, 30, 255); BK = (14, 14, 15, 255)
def dial(name, r, vals, a0, a1, minor, label, sub='', red=None, big=1., bg=BK):
    c, d, p = cell(name, 2 * r, 2 * r); d.ellipse([1, 1, 2 * r * K - 2, 2 * r * K - 2], fill=bg); n = (len(vals) - 1) * minor
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); m = i % minor == 0; r0 = r * (.80 if m else .86); col = OR if red is not None and i / n >= red else WH; x, y = math.cos(a), -math.sin(a); d.line([(r + x * r0) * K, (r + y * r0) * K, (r + x * r * .93) * K, (r + y * r * .93) * K], fill=col, width=int((r * .030 if m else r * .016) * K))
    for i, v in enumerate(vals): a = math.radians(a0 + (a1 - a0) * i / (len(vals) - 1)); text(d, r + math.cos(a) * r * .64, r - math.sin(a) * r * .64, str(v), font('bold', r * .17 * big), WH)
    text(d, r, r * 1.42, label, font('sans', r * .13 * big), WH); text(d, r, r * 1.62, sub, font('sans', r * .10 * big), (150, 148, 140, 255)); put(c, p)
dial('speed', 200, [0, 10, 20, 30, 40, 50, 60, 70, 80, 90], 225, -45, 2, 'MPH')
c, d, p = cell('odo', 120, 22); d.rectangle([0, 0, 120 * K, 22 * K], fill=(6, 6, 6, 255)); [(d.rectangle([(3 + i * 19) * K, 2 * K, (20 + i * 19) * K, 20 * K], fill=(24, 24, 24, 255) if i < 5 else (200, 196, 180, 255)), text(d, 11.5 + i * 19, 11, '218463'[i], font('mono', 15), WH if i < 5 else (20, 20, 20, 255))) for i in range(6)]; put(c, p)
dial('fuel', 90, ['E', '½', 'F'], 215, -35, 2, 'FUEL', big=1.35); dial('temp', 90, ['C', '', 'H'], 215, -35, 3, 'TEMP', red=.84, big=1.35); dial('oil', 90, [0, 30, 60], 215, -35, 3, 'OIL', 'PSI', big=1.35); dial('volt', 90, [8, 13, 18], 215, -35, 5, 'VOLTS', big=1.35)
dial('tach', 150, [0, 5, 10, 15, 20, 25, 30], 215, -35, 5, 'RPM x100', 'HOURS', red=.8); dial('rpm', 150, [0, 1, 2, 3, 4, 5, 6], 225, -45, 2, 'RPM', 'x1000', red=.82)
c, d, p = cell('prnd', 260, 34); d.rectangle([0, 0, 260 * K, 34 * K], fill=BK); [text(d, 24 + i * 35, 17, s, font('bold', 22), WH) for i, s in enumerate(['P', 'R', 'N', 'D', '3', '2', '1'])]; put(c, p)
c, d, p = cell('radio', 360, 104); d.rounded_rectangle([0, 0, 359 * K, 103 * K], 6 * K, fill=(16, 16, 17, 255)); d.rounded_rectangle([74 * K, 14 * K, 286 * K, 50 * K], 3 * K, fill=(9, 24, 16, 255)); text(d, 180, 32, 'FM 101.9', font('mono', 24), (120, 236, 160, 255)); [(d.rounded_rectangle([(76 + i * 36) * K, 64 * K, (106 + i * 36) * K, 84 * K], 2 * K, fill=(42, 42, 44, 255)), text(d, 91 + i * 36, 74, str(i + 1), font('bold', 12), WH)) for i in range(6)]; text(d, 180, 94, 'AM · FM STEREO · CASSETTE', font('sans', 9), (170, 168, 160, 255)); put(c, p)
c, d, p = cell('hvac', 360, 90); d.rounded_rectangle([0, 0, 359 * K, 89 * K], 5 * K, fill=(15, 15, 16, 255))
for y, L in ((22, ['OFF', 'MAX', 'VENT', 'HEAT', 'DEF']), (66, ['COOL', '', '', '', 'WARM'])):
    d.rectangle([28 * K, (y + 9) * K, 332 * K, (y + 13) * K], fill=(3, 3, 3, 255)); [text(d, 36 + i * 72, y - 5, s, font('bold', 12), WH) for i, s in enumerate(L)]
    if y > 40: [d.rectangle([(36 + i * 14) * K, (y - 10) * K, (48 + i * 14) * K, (y - 3) * K], fill=(int(40 + 180 * i / 20), 50, int(210 - 180 * i / 20), 255)) for i in range(4, 17)]
put(c, p)
c, d, p = cell('switches', 200, 60); d.rectangle([0, 0, 200 * K, 60 * K], fill=(15, 15, 16, 255)); [text(d, 26 + i * 50, 12, s, font('bold', 11), WH) for i, s in enumerate(['LIGHTS', 'WIPER', 'HAZARD', 'FAN'])]; put(c, p)
def number(name, t, top='New Hampshire', bot='LIVE FREE OR DIE', w=360, h=180, tint=(226, 226, 216)):
    c, d, p = cell(name, w, h); g = Image.new('RGBA', c.size)
    gd = ImageDraw.Draw(g)
    for y in range(h * K): k = y / (h * K); q = max(0, 1 - abs(k - .55) * 2.4); gd.line([0, y, w * K, y], fill=(int(tint[0] - 26 * q), int(tint[1] - 10 * q), int(tint[2] - 16 * q), 255))
    gd.polygon([(0, h * .82 * K), (w * .16 * K, h * .55 * K), (w * .27 * K, h * .66 * K), (w * .42 * K, h * .46 * K), (w * .60 * K, h * .68 * K), (w * .78 * K, h * .52 * K), (w * K, h * .76 * K), (w * K, h * K), (0, h * K)], fill=(176, 194, 180, 255)); m = Image.new('L', c.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, w * K - 1, h * K - 1], 12 * K, fill=255); c.paste(g, (0, 0), m); d.rounded_rectangle([5 * K, 5 * K, (w - 5) * K, (h - 5) * K], 9 * K, outline=(28, 74, 50, 255), width=2 * K); text(d, w / 2, 26, top, font('serif', 24), (24, 70, 46, 255)); squash(c, w / 2, 96, w * .84, 78, t, (20, 62, 42, 255)); text(d, w / 2, 160, bot, font('bold', 17), (24, 70, 46, 255))
    for x in (.2, .8): d.ellipse([(w * x - 7) * K, 16 * K, (w * x + 7) * K, 30 * K], fill=(90, 88, 84, 255))
    put(c, p)
number('plate_van', '304 ZQT'); number('plate_pickup', '518 LKE'); number('plate_farm', 'F 2217', bot='FARM'); number('plate_suv', 'WS 0417', bot='COMMERCIAL')
def paper(name, w, h, title, lines, col=(232, 228, 214), ink=(40, 42, 60), stain=False):
    c, d, p = cell(name, w, h); d.rectangle([0, 0, w * K, h * K], fill=(*col, 255)); text(d, w / 2, 20, title, font('bold', 17), (*ink, 255)); d.line([12 * K, 36 * K, (w - 12) * K, 36 * K], fill=(*ink, 255), width=K)
    for i, l in enumerate(lines): text(d, 14, 52 + i * 18, l, font('hand', 12), (*ink, 255), 'lm')
    if stain: s = Image.new('RGBA', c.size); sd = ImageDraw.Draw(s); sd.ellipse([w * .5 * K, h * .55 * K, (w * .5 + 80) * K, (h * .55 + 80) * K], outline=(110, 66, 26, 130), width=5 * K); s = s.filter(ImageFilter.GaussianBlur(1.6 * K)); c.alpha_composite(s)
    put(c, p)
paper('paper1', 200, 270, 'FEED & HARDWARE', ['2  tarp 10x12 ........ 31.98', '1  chain 3/8 x 20 .... 44.50', '4  lag bolt 1/2 ....... 6.20', '1  thermos ............ 27.00', '6  hand warmers ....... 8.94', '', 'TOTAL ............... 118.62', '', 'PAID CASH   10/14/31', '', 'thank you, come again'], stain=True)
paper('paper2', 200, 260, 'TOWN OF GILBERTS GAP', ['Notice of road closure', 'Old Mill Hill Rd from', 'the bridge to the ridge', 'until further notice.', '', 'By order of the', 'county roads office', '', 'Oct 9, 2031'], (238, 236, 226), (30, 30, 30))
c, d, p = cell('map', 300, 210); d.rectangle([0, 0, 300 * K, 210 * K], fill=(206, 214, 186, 255))
for j in range(16):
    q = []; a = rnd.random() * 6
    for i in range(31): q.append(((i * 10) * K, (6 + j * 14 + 9 * math.sin(i * .35 + a * .1 + j * .5) + 5 * math.sin(i * .8 + j)) * K))
    d.line(q, fill=(164, 126, 84, 255), width=K + (j % 4 == 0) * K)
d.line([(0, 150 * K), (80 * K, 130 * K), (150 * K, 160 * K), (230 * K, 90 * K), (300 * K, 70 * K)], fill=(190, 52, 40, 255), width=3 * K); d.line([(120 * K, 0), (140 * K, 60 * K), (110 * K, 120 * K), (150 * K, 210 * K)], fill=(70, 120, 170, 255), width=3 * K); d.ellipse([214 * K, 74 * K, 244 * K, 104 * K], outline=(20, 20, 20, 255), width=2 * K); put(c, p)
c, d, p = cell('inspect', 64, 64); d.rectangle([0, 0, 64 * K, 64 * K], fill=(214, 172, 40, 255)); text(d, 32, 28, '10', font('bold', 34), (20, 20, 20, 255)); text(d, 32, 54, 'NH 2031', font('bold', 11), (20, 20, 20, 255)); put(c, p)
c, d, p = cell('warn', 200, 84); d.rectangle([0, 0, 200 * K, 84 * K], fill=(226, 222, 208, 255)); d.rectangle([0, 0, 200 * K, 20 * K], fill=(222, 122, 20, 255)); text(d, 100, 10, '! WARNING', font('bold', 14), (10, 10, 10, 255)); [text(d, 100, 32 + i * 13, s, font('sans', 9.5), (20, 20, 20, 255)) for i, s in enumerate(['DO NOT REMOVE CAP WHEN HOT', 'KEEP HANDS CLEAR OF FAN', 'BELTS MUST BE WORN', 'SEE OWNER MANUAL'])]; put(c, p)
c, d, p = cell('tirelabel', 150, 80); d.rectangle([0, 0, 150 * K, 80 * K], fill=(206, 204, 196, 255)); [text(d, 8, 12 + i * 15, s, font('sans', 10), (20, 20, 20, 255), 'lm') for i, s in enumerate(['GVWR 7700 LB', 'FRONT LT235/85R16  50 PSI', 'REAR LT235/85R16  65 PSI', 'MFD 04/89', 'MADE IN U.S.A.'])]; put(c, p)
c, d, p = cell('cb', 170, 60); d.rectangle([0, 0, 170 * K, 60 * K], fill=(18, 18, 18, 255)); d.rectangle([56 * K, 10 * K, 104 * K, 42 * K], fill=(24, 4, 3, 255)); text(d, 80, 26, '19', font('mono', 30), (255, 70, 40, 255)); d.rectangle([112 * K, 12 * K, 160 * K, 40 * K], fill=(216, 206, 160, 255)); d.line([136 * K, 40 * K, 146 * K, 16 * K], fill=(150, 20, 10, 255), width=K); text(d, 28, 48, 'VOL  SQL', font('sans', 9), WH); put(c, p)
c, d, p = cell('sticker', 220, 90); d.rounded_rectangle([0, 0, 219 * K, 89 * K], 8 * K, fill=(22, 52, 36, 255)); text(d, 110, 34, 'LIVE FREE', font('bold', 38), (228, 224, 204, 255)); text(d, 110, 68, 'NEW HAMPSHIRE 1788', font('bold', 14), (228, 224, 204, 255)); put(c, p)
c, d, p = cell('warden', 420, 110); text(d, 210, 42, 'WARDEN', font('bold', 78), (214, 218, 222, 255)); text(d, 210, 92, 'SITE SECURITY  ·  UNIT 7', font('bold', 22), (214, 218, 222, 255)); put(c, p)
c, d, p = cell('unit', 130, 110); text(d, 65, 55, '07', font('bold', 100), (214, 218, 222, 255)); put(c, p)
c, d, p = cell('hazard', 256, 40); d.rectangle([0, 0, 256 * K, 40 * K], fill=(216, 160, 20, 255)); [d.polygon([((i * 40 - 20) * K, 40 * K), ((i * 40) * K, 40 * K), ((i * 40 + 30) * K, 0), ((i * 40 + 10) * K, 0)], fill=(16, 16, 16, 255)) for i in range(8)]; put(c, p)
c, d, p = cell('evscreen', 420, 240); d.rectangle([0, 0, 420 * K, 240 * K], fill=(5, 8, 11, 255)); d.rectangle([0, 0, 420 * K, 26 * K], fill=(12, 18, 24, 255)); text(d, 60, 13, 'WARDEN FLEET', font('bold', 13), (150, 190, 210, 255)); text(d, 380, 13, '3°C', font('sans', 13), WH); d.rectangle([8 * K, 34 * K, 260 * K, 232 * K], fill=(16, 26, 24, 255))
for i in range(9): d.arc([(40 + i * 9) * K, (60 + i * 7) * K, (240 - i * 7) * K, (220 - i * 6) * K], 0, 360, fill=(38, 62, 52, 255), width=K)
d.line([(20 * K, 220 * K), (90 * K, 170 * K), (120 * K, 120 * K), (180 * K, 100 * K), (250 * K, 50 * K)], fill=(90, 170, 210, 255), width=4 * K); d.polygon([(118 * K, 110 * K), (112 * K, 126 * K), (125 * K, 126 * K)], fill=(240, 240, 240, 255)); [(d.rounded_rectangle([270 * K, (36 + i * 50) * K, 410 * K, (78 + i * 50) * K], 4 * K, fill=(16, 23, 29, 255)), text(d, 340, 57 + i * 50, s, font('bold', 13), col)) for i, (s, col) in enumerate([('CAM FRONT', (170, 190, 200, 255)), ('DRONE LINK 3', (100, 220, 150, 255)), ('GATE N  LOCKED', (230, 150, 60, 255)), ('PATROL 07', (170, 190, 200, 255))])]; put(c, p)
c, d, p = cell('evdash', 420, 120); d.rectangle([0, 0, 420 * K, 120 * K], fill=(5, 7, 9, 255)); text(d, 60, 98, 'P R N D', font('bold', 20), (110, 120, 128, 255)); text(d, 330, 98, '71 %   248 mi', font('sans', 18), (150, 200, 170, 255)); d.rectangle([250 * K, 40 * K, 400 * K, 54 * K], outline=(70, 90, 96, 255), width=K); d.rectangle([252 * K, 42 * K, 356 * K, 52 * K], fill=(70, 170, 120, 255)); put(c, p)
for i in range(10): c, d, p = cell('d%d' % i, 40, 64); text(d, 20, 32, str(i), font('bold', 62), (232, 238, 242, 255)); put(c, p)
c, d, p = cell('gearplate', 130, 130); d.ellipse([2, 2, 129 * K, 129 * K], fill=(12, 12, 12, 255)); [d.line([(x * K, 34 * K), (x * K, 96 * K)], fill=WH, width=3 * K) for x in (36, 65, 94)]; d.line([(36 * K, 65 * K), (94 * K, 65 * K)], fill=WH, width=3 * K); [text(d, x, y, s, font('bold', 18), WH) for x, y, s in ((36, 22, '1'), (36, 108, '2'), (65, 22, '3'), (65, 108, '4'), (94, 22, '5'), (94, 108, 'R'))]; put(c, p)
c, d, p = cell('tyretext', 512, 40); text(d, 128, 20, 'ALL TERRAIN', font('bold', 32), (150, 148, 140, 210)); text(d, 384, 20, 'LT235/85R16 120/116Q', font('sans', 22), (110, 108, 102, 170)); put(c, p)
c, d, p = cell('tractor', 300, 70); text(d, 150, 36, 'HILLSIDE 45', font('bold', 48), (226, 220, 196, 255)); put(c, p)
c, d, p = cell('atv', 260, 60); text(d, 130, 30, 'RIDGE 700', font('bold', 42), (206, 204, 196, 255)); put(c, p)
used = cur[1] + cur[2] + 4; H = (used + 63) // 64 * 64; print('decals use', used, 'of', S)
for r in RECT.values(): r[1] = round(1 - (1 - r[1]) * S / H, 5); r[3] = round(1 - (1 - r[3]) * S / H, 5)
out = img.crop((0, 0, S * K, H * K)).resize((S, H), Image.LANCZOS)
# colour spreads under the clear parts, so edges do not darken when seen from afar
a = out.getchannel('A'); base = out.convert('RGB'); spread = base.filter(ImageFilter.GaussianBlur(3)); m = a.point(lambda v: 255 if v > 200 else 0); base = Image.composite(base, spread, m); out = Image.merge('RGBA', (*base.split(), a))
ROOT = os.path.abspath(HERE + '/../..'); os.makedirs(ROOT + '/assets/models/vehicles', exist_ok=True); out.save(ROOT + '/assets/models/vehicles/decals.webp', quality=88, method=6); json.dump(RECT, open(HERE + '/decals.json', 'w')); print(os.path.getsize(ROOT + '/assets/models/vehicles/decals.webp') // 1024, 'KB')
