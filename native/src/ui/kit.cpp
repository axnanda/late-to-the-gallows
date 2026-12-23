// The drawing kit: gathers quads, lays out letters from the distance atlas (tools/ui_font.py), sends everything as one draw.
#include "kit.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../render/passes.h"
#include "../snd/snd.h"
namespace ui {
struct Face { f32 asc, desc, xh; u32 first, count; }; struct Glyph { u32 code; u16 x, y, w, h; f32 l, t, adv; };
static Quad list[MAXQUADS]; static u32 count, over, sent; static f32 K = 1; static V2 off; static U2 out{1920, 1080}; static u16 clipNow[4] = {0, 0, 65535, 65535}; static Face faces[4]; static std::vector<Glyph> glyphs; static f32 em = 80, range = 16; static u32 aw = 1, ah = 1, fontTex; static bool haveFont; static u16 look[4][256]; static std::vector<i16> kern; constexpr u32 KN = 176;
static gpu::Pso pipe, pipe8; struct Pic { std::string name; u32 srv = 0; V2 size; }; static std::vector<Pic> pics;
static gpu::Tex texture(const char* file, V2* size = nullptr) { // a small reader of our own: the interface must stand before anything else has loaded
    auto f = pack::find(file); if (!f || f.bytes.size() < 32) return {}; u32 h[8]; memcpy(h, f.bytes.data(), 32); if (memcmp(h, "LFT1", 4)) return {}; gpu::TexDesc d; d.fmt = gpu::Fmt(h[1]); d.w = h[2]; d.h = h[3]; d.d = h[4]; d.mips = h[5]; d.name = "interface picture"; auto t = gpu::make(d); gpu::fill(t, f.bytes.subspan(32)); if (size) *size = {f32(d.w), f32(d.h)}; return t;
}
static void readFont() {
    auto f = pack::find("ui/font.bin"); if (!f || f.bytes.size() < 32 || memcmp(f.bytes.data(), "LFF1", 4)) { WARN("no font in the packs: ui/font.bin"); return; } const u8* p = f.bytes.data() + 4; auto u = [&] { u32 v; memcpy(&v, p, 4); p += 4; return v; }; auto fl = [&] { f32 v; memcpy(&v, p, 4); p += 4; return v; };
    u32 nf = u(), ng = u(), np = u(); aw = u(); ah = u(); em = fl(); range = fl(); if (nf > 4 || ng > 4096 || f.bytes.size() < 32 + nf * 20 + size_t(ng) * 24 + size_t(np) * 8) return; for (u32 i = 0; i < nf; i++) { auto& a = faces[i]; a.asc = fl(); a.desc = fl(); a.xh = fl(); a.first = u(); a.count = u(); }
    glyphs.resize(ng); for (auto& g : glyphs) { g.code = u(); memcpy(&g.x, p, 8); p += 8; g.l = fl(); g.t = fl(); g.adv = fl(); } for (u32 i = 0; i < nf; i++) for (u32 k = 0; k < faces[i].count; k++) { u32 c = glyphs[faces[i].first + k].code; if (c < 256) look[i][c] = u16(k + 1); }
    kern.assign(4 * KN * KN, 0); for (u32 i = 0; i < np; i++) { u16 a, b; memcpy(&a, p, 2); memcpy(&b, p + 2, 2); p += 4; f32 v = fl(); u32 fi = a >> 14; a &= 0x3fff; if (a < KN && b < KN) kern[(fi * KN + a) * KN + b] = i16(v * 8192); } haveFont = true;
}
void kitStart() {
    if (!haveFont) readFont();
    gpu::GfxDesc d; d.vs = "ui.vs"; d.ps = "ui.ps"; d.depth = gpu::Cmp::Off; d.depthWrite = false; d.cull = gpu::Cull::None; d.blend[0] = gpu::Blend::Premul; d.name = "interface"; d.rt[0] = gpu::screen().x ? gpu::desc(gpu::backBuffer()).fmt : gpu::Fmt::RGB10A2; pipe = gpu::pso(d);
    if (auto t = texture("ui/font.lft")) fontTex = gpu::srv(t);
}
bool fontReady() { return haveFont; }
void begin(U2 o) { static bool tried; if (!haveFont && !tried) { tried = true; readFont(); } if (o.x && o.y) out = o; count = 0; K = std::min(out.x / W_, out.y / H_); off = {(out.x - W_ * K) * .5f, (out.y - H_ * K) * .5f}; noClip(); }
Rect full() { return {-off.x / K, -off.y / K, out.x / K, out.y / K}; } u32 quads() { return count; } u32 lost() { return over; }
void send(gpu::Cmd& c, gpu::Tex to) {
    if (!count) return; auto t = gpu::tmp(std::span<const Quad>(list, count)); c.targets({to}); c.use(pipe); struct { u32 list, at, a, b; f32 x, y; } k{t.srv, t.at, 0, 0, 2.f / out.x, 2.f / out.y}; c.push(k); c.draw(count * 6); sent = count;
}
static u32 pack8(V4 c) { auto b = [](f32 x) { return u32(clampf(x) * 255 + .5f); }; return b(c.x) | b(c.y) << 8 | b(c.z) << 16 | b(c.w) << 24; }
static Quad* put(u32 kind, u32 tex, V4 c0, V4 c1) { if (c0.w <= 0 && c1.w <= 0) return nullptr; if (count >= MAXQUADS) { over++; return nullptr; } Quad& q = list[count++]; q = {}; q.kindTex = kind << 24 | tex; q.c0 = pack8(c0); q.c1 = pack8(c1); memcpy(q.clip, clipNow, 8); return &q; }
static void box(Quad& q, Rect r) { q.box[0] = r.x * K + off.x; q.box[1] = r.y * K + off.y; q.box[2] = r.w * K; q.box[3] = r.h * K; }
void rect(Rect r, V4 c, f32 round) { if (auto* q = put(0, 0, c, c)) { box(*q, r); q->p0 = round * K; } }
void fade(Rect r, V4 a, V4 b, bool down, f32 round) { if (auto* q = put(0, 0, a, b)) { box(*q, r); q->p0 = round * K; q->p1 = down ? 2.f : 1.f; } }
void shadow(Rect r, V4 c, f32 soft, f32 round) { if (auto* q = put(6, 0, c, c)) { box(*q, r); q->p0 = round * K; q->p1 = soft * K; } }
void frame(Rect r, V4 c, f32 w, f32 round) { if (auto* q = put(1, 0, c, c)) { box(*q, r); q->p0 = round * K; q->p1 = std::max(1.f, w * K); } }
void image(Rect r, u32 tex, V4 tint, Rect uv) { imageRound(r, tex, tint, uv, 0); }
void imageRound(Rect r, u32 tex, V4 tint, Rect uv, f32 round) { if (!tex) return; if (auto* q = put(3, tex, tint, tint)) { box(*q, r); q->p0 = round * K; q->uv[0] = uv.x; q->uv[1] = uv.y; q->uv[2] = uv.x + uv.w; q->uv[3] = uv.y + uv.h; } }
void dashed(V2 a, V2 b, f32 w, V4 c, f32 on, f32 gap) { if (auto* q = put(4, 0, c, c)) { q->box[0] = a.x * K + off.x; q->box[1] = a.y * K + off.y; q->box[2] = b.x * K + off.x; q->box[3] = b.y * K + off.y; q->p0 = std::max(.5f, w * K * .5f); q->p1 = on * K; q->p2 = gap * K; } }
void line(V2 a, V2 b, f32 w, V4 c) { dashed(a, b, w, c, 0, 0); }
void arcSoft(V2 c, f32 r, f32 mid, f32 half, f32 width, V4 col, f32 soft) {
    half = std::min(half, PI); auto* q = put(5, 0, col, col); if (!q) return; f32 x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f; auto add = [&](f32 a) { for (f32 k : {r - width * .5f, r + width * .5f}) { f32 x = c.x + std::cos(a) * k, y = c.y + std::sin(a) * k; x0 = std::min(x0, x); x1 = std::max(x1, x); y0 = std::min(y0, y); y1 = std::max(y1, y); } };   // only the box around the piece that shows
    add(mid - half); add(mid + half); for (int i = -4; i <= 4; i++) if (std::fabs(i * PI / 2 - mid) <= half) add(i * PI / 2); if (half >= PI) for (int i = 0; i < 4; i++) add(i * PI / 2);
    box(*q, {x0, y0, x1 - x0, y1 - y0}); q->uv[0] = c.x * K + off.x; q->uv[1] = c.y * K + off.y; q->uv[2] = r * K; q->uv[3] = std::max(.5f, width * K * .5f); q->p0 = wrapAngle(mid); q->p1 = half; q->p2 = soft;
}
void arc(V2 c, f32 r, f32 a0, f32 a1, f32 width, V4 col) { arcSoft(c, r, (a0 + a1) * .5f, std::fabs(a1 - a0) * .5f, width, col, 0); }
void clip(Rect r) { auto k = [](f32 v) { return u16(clampf(v, 0, 65535)); }; clipNow[0] = k(std::floor(r.x * K + off.x)); clipNow[1] = k(std::floor(r.y * K + off.y)); clipNow[2] = k(std::ceil((r.x + r.w) * K + off.x)); clipNow[3] = k(std::ceil((r.y + r.h) * K + off.y)); }
void noClip() { clipNow[0] = clipNow[1] = 0; clipNow[2] = clipNow[3] = 65535; }
// ---- letters
static u32 next(const char*& s) { u32 c = (u8)*s++; if (c < 0x80) return c; int n = c >= 0xf0 ? 3 : c >= 0xe0 ? 2 : 1; c &= 0x3f >> n; while (n-- && (*s & 0xc0) == 0x80) c = c << 6 | (*s++ & 0x3f); return c; }
static u32 faceOf(Font f) { return f == Font::Body ? 0 : f == Font::Mono ? 2 : f == Font::Hand ? 3 : 1; }
static u32 find(u32 fi, u32 c) { if (c < 256) { u32 k = look[fi][c]; if (k) return k - 1; } else for (u32 k = 0; k < faces[fi].count; k++) if (glyphs[faces[fi].first + k].code == c) return k; if (c > 255 || c < 32) return c == 0x2212 ? find(fi, '-') : NONE; return look[fi]['?'] ? u32(look[fi]['?'] - 1) : NONE; }
static f32 kernOf(u32 fi, u32 a, u32 b) { return a < KN && b < KN ? kern[(fi * KN + a) * KN + b] / 8192.f : 0; }
struct Line { const char *a, *b; f32 w; };                             // one line: from, to, width in em
static bool nextLine(const char*& s, u32 fi, f32 wrap /* em */, Line& l) {
    if (!s || !*s) return false; l.a = s; f32 w = 0, wAt = 0; const char* at = nullptr; u32 last = NONE; const char* p = s;
    while (*p && *p != '\n') { const char* here = p; u32 c = next(p); if (c == ' ') { at = here; wAt = w; } u32 g = find(fi, c); if (g == NONE) continue; w += glyphs[faces[fi].first + g].adv + (last != NONE ? kernOf(fi, last, g) : 0); last = g; if (wrap > 0 && w > wrap && c != ' ' && here != l.a) { if (at) { l.b = at; l.w = wAt; s = at + 1; } else { l.b = here; l.w = wrap; s = here; } return true; } }
    l.b = p; l.w = w; s = *p ? p + 1 : p; return true;
}
V2 measure(const char* s, f32 size, Font f, f32 wrap) { if (!haveFont) return {f32(s ? strlen(s) : 0) * size * .5f, size * LINE}; V2 r{0, 0}; Line l; u32 fi = faceOf(f); while (nextLine(s, fi, wrap / size, l)) { r.x = std::max(r.x, l.w * size); r.y += size * LINE; } return r; }
f32 text(V2 at, const char* s, f32 size, V4 col, Font f, Align al, f32 wrap) {
    if (!haveFont || !s) return size * LINE; u32 fi = faceOf(f); Line l; f32 y = at.y; f32 px = size * K; f32 soft = std::max(1.f, px * range / em), heavy = px < 34 ? .06f : 0; auto& F = faces[fi]; f32 base = (LINE - (F.asc - F.desc)) * .5f + F.asc; if (fi == 3) base = .92f;
    while (nextLine(s, fi, wrap / size, l)) {
        f32 x = at.x - (al == Align::Mid ? l.w * size * .5f : al == Align::Right ? l.w * size : 0); f32 pen = x * K + off.x, by = std::round((y + base * size) * K + off.y); u32 last = NONE; const char* p = l.a;
        while (p < l.b) { u32 g = find(fi, next(p)); if (g == NONE) continue; auto& G = glyphs[F.first + g]; if (last != NONE) pen += kernOf(fi, last, g) * px; last = g;
            if (G.w) { if (auto* q = put(2, fontTex, col, col)) { f32 k = px / em; q->box[0] = pen + G.l * px; q->box[1] = by + G.t * px; q->box[2] = G.w * k; q->box[3] = G.h * k; q->uv[0] = f32(G.x) / aw; q->uv[1] = f32(G.y) / ah; q->uv[2] = f32(G.x + G.w) / aw; q->uv[3] = f32(G.y + G.h) / ah; q->p0 = heavy; q->p1 = soft; } } pen += G.adv * px; }
        y += size * LINE;
    }
    return y - at.y;
}
u32 picture(const char* n) { for (auto& p : pics) if (p.name == n) return p.srv; Pic p; p.name = n; if (gpu::device()) { if (auto t = texture((std::string("ui/") + n + ".lft").c_str(), &p.size)) p.srv = gpu::srv(t); } else if (plat::option("see") != "") p.srv = 1000 + (u32)pics.size(); pics.push_back(p); return p.srv; }
void see() {
    static const int every = atoi(plat::option("see", "0").c_str()), from = atoi(plat::option("seefrom", "0").c_str()); static int k; if (every <= 0) return; if (int n = k++ - from; n < 0 || n % every) return; std::string b("LFQ1"); u32 h[4] = {out.x, out.y, count, (u32)pics.size()}; b.append((const char*)h, sizeof h); for (auto& p : pics) { char t[40] = ""; snprintf(t, sizeof t, "%s", p.name.c_str()); b.append(t, sizeof t); b.append((const char*)&p.srv, 4); } b.append((const char*)list, count * sizeof(Quad)); char t[32]; snprintf(t, sizeof t, "see-%05d.quads", k - 1); writeFile(plat::info().write + t, {(const u8*)b.data(), b.size()});
}
V2 pictureSize(const char* n) { picture(n); for (auto& p : pics) if (p.name == n) return p.size; return {}; }
bool toScreen(V3 w, V2& at) { V4 c = render::view().viewProjClean * v4(w, 1); if (c.w < .02f) return false; at = {((c.x / c.w * .5f + .5f) * out.x - off.x) / K, ((.5f - c.y / c.w * .5f) * out.y - off.y) / K}; return true; }
// ---- signs of buttons, drawn, never letters from a font of somebody else
static const char* keyFor(Btn b) { switch (b) { case Btn::A: return "Enter"; case Btn::B: return "Esc"; case Btn::X: return "E"; case Btn::Y: return "H"; case Btn::LB: return "Tab"; case Btn::RB: return "F"; case Btn::LT: return "M"; case Btn::RT: return "J"; case Btn::LS: return "WASD"; case Btn::RS: return "Mouse"; case Btn::L3: return "Shift"; case Btn::R3: return "Ctrl"; case Btn::View: return "N"; case Btn::Menu: return "Esc"; case Btn::DUp: return "T"; case Btn::DDown: return "V"; case Btn::DLeft: return "L"; case Btn::DRight: return "K"; default: return "Arrows"; } }
f32 sign(V2 at, Btn b, f32 s, f32 al) {
    f32 h = s * 1.28f; V4 ink = a_(INK, al), dark{.08f, .08f, .075f, .82f * al}, edge = a_(INK, .55f * al); V2 c{at.x + h * .5f, at.y + h * .5f}; auto cap = [&](const char* t, f32 r) { f32 w = std::max(h, measure(t, s * .78f, Font::Bold).x + s * .7f); rect({at.x, at.y, w, h}, dark, r); frame({at.x, at.y, w, h}, edge, 1.6f, r); text({at.x + w * .5f, at.y + h * .5f - s * .78f * LINE * .5f}, t, s * .78f, ink, Font::Bold, Align::Mid); return w; };
    if (!padSigns) return cap(keyFor(b), s * .2f);
    auto face = [&](const char* t, V4 col) { rect({at.x, at.y, h, h}, dark, h * .5f); frame({at.x, at.y, h, h}, a_(col, al), 2.4f, h * .5f); text({c.x, c.y - s * .84f * LINE * .5f}, t, s * .84f, a_(col, al), Font::Bold, Align::Mid); return h; };
    switch (b) { case Btn::A: return face("A", {.55f, .78f, .45f, 1}); case Btn::B: return face("B", {.88f, .45f, .38f, 1}); case Btn::X: return face("X", {.47f, .67f, .88f, 1}); case Btn::Y: return face("Y", {.90f, .76f, .36f, 1}); case Btn::LB: return cap("LB", s * .3f); case Btn::RB: return cap("RB", s * .3f); case Btn::LT: return cap("LT", s * .5f); case Btn::RT: return cap("RT", s * .5f);
    case Btn::LS: case Btn::RS: case Btn::L3: case Btn::R3: { rect({at.x, at.y, h, h}, dark, h * .5f); frame({at.x, at.y, h, h}, edge, 1.6f, h * .5f); frame({at.x + h * .17f, at.y + h * .17f, h * .66f, h * .66f}, a_(INK, .3f * al), 1.4f, h); text({c.x, c.y - s * .66f * LINE * .5f}, b == Btn::LS || b == Btn::L3 ? "L" : "R", s * .66f, ink, Font::Bold, Align::Mid); if (b == Btn::L3 || b == Btn::R3) { line({c.x - s * .2f, at.y - 3}, {c.x, at.y + 1}, 2, ink); line({c.x + s * .2f, at.y - 3}, {c.x, at.y + 1}, 2, ink); } return h; }
    case Btn::View: rect({at.x, at.y, h, h}, dark, h * .5f); frame({at.x, at.y, h, h}, edge, 1.6f, h * .5f); frame({c.x - s * .28f, c.y - s * .24f, s * .36f, s * .3f}, ink, 1.8f, 2); frame({c.x - s * .1f, c.y - s * .06f, s * .36f, s * .3f}, ink, 1.8f, 2); return h;
    case Btn::Menu: rect({at.x, at.y, h, h}, dark, h * .5f); frame({at.x, at.y, h, h}, edge, 1.6f, h * .5f); for (int i = -1; i < 2; i++) line({c.x - s * .24f, c.y + i * s * .19f}, {c.x + s * .24f, c.y + i * s * .19f}, 2, ink); return h;
    default: { f32 w = h * .32f, k = h * .5f; V4 lit = ink, off_ = a_(INK, .26f * al); bool all = b == Btn::DPad; rect({c.x - w * .5f, at.y, w, k - w * .5f}, all || b == Btn::DUp ? lit : off_, 3); rect({c.x - w * .5f, c.y + w * .5f, w, k - w * .5f}, all || b == Btn::DDown ? lit : off_, 3); rect({at.x, c.y - w * .5f, k - w * .5f, w}, all || b == Btn::DLeft ? lit : off_, 3); rect({c.x + w * .5f, c.y - w * .5f, k - w * .5f, w}, all || b == Btn::DRight ? lit : off_, 3); return h; } }
}
f32 hint(V2 at, Btn b, const char* what, f32 size, f32 al) { f32 w = sign(at, b, size, al); text({at.x + w + size * .42f, at.y + size * .01f}, what, size, a_(INK, .85f * al)); return w + size * .42f + measure(what, size).x; }
static f32 signWidth(Btn b, f32 s) { u32 keep = count; f32 w = sign({0, 0}, b, s, 1); count = keep; return w; }
void hints(std::initializer_list<Hint> l) { f32 x = W_ - 96; for (auto i = l.end(); i != l.begin();) { --i; f32 w = signWidth(i->b, 27) + 27 * .42f + measure(i->what, 27).x; x -= w; shadow({x - 6, H_ - 90, w + 12, 34}, {.02f, .022f, .02f, .62f}, 22, 10); hint({x, H_ - 92}, i->b, i->what, 27); x -= 40; } }
bool hot(Rect r) { return N.pointerMoved && N.pointer.x >= r.x && N.pointer.y >= r.y && N.pointer.x < r.x + r.w && N.pointer.y < r.y + r.h; }
void sound(const char* n, f32 g) { snd::Play p; p.gain = g; p.inHead = true; p.bus = 1; snd::play(n, p); }
}
