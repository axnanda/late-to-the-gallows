#include "light.h"
#include "../core/log.h"
#include "../game/world.h"
#include "../land/land.h"
#include "rays.h"
#include "scene.h"
#include <bit>
#if __has_include("../../shaders/scene.hlsli")
#define LF_SCENE 1                                                     // the drawing of models is there: scene::lamps() can be asked
#endif
#include "../platform/platform.h"
namespace light {
using namespace gpu;
static Tex sunMap, sunWork, half /* mirrors of half size */, aoRaw, ao, mask, pyr, metres, last, lastN, nearRaw, nearLit[2]; static U2 full; static Pso pPyr, pMask, pShade, pMetres, pCorners, pCalm, pLast, pNear, pNear2, pMirror; constexpr u32 LAMPS = 64, SLOTS = 12 /* LAMP_SLOTS in shaders/lamps.hlsli */, BINS = 64, LSIDE = 1024; static Tex lampMap; static ShadowView views[CASCADES + 4]; static u32 nViews; static V4 ranges;
static f32 HALF[CASCADES] = {12, 40, 160, 1000}, DEEP[CASCADES] = {260, 320, 600, 2600}; constexpr f32 AHEAD[CASCADES] = {.72f, .7f, .6f, .1f}; static bool best /* Ultra: maps of 4096 texels that reach half as far again */; static bool askedSide; constexpr u32 PYRAMID = 8; static u32 SIDE = 2048 /* --sunside=512: quick maps for machines without a chip */;   // half width of each map, how far ahead of the eye it lies, metres from its near to its far plane
static bool again; static Pso pPaint; static Buf paint /* colours of the sides of the near box model: 128 x 32 x 128 cells x 6 sides x 4 bytes = 12.6 MB */; static bool nearOk, traced; static u32 nearNow; static Tex around, sunNow /* the mask made sharper by rays */;                               // the light from what is near is kept for the next picture
static void makeSun() { for (Tex* t : {&sunMap, &sunWork}) if (*t) { drop(*t); *t = {}; } sunMap = make(TexDesc{SIDE, SIDE, CASCADES, 1, fmtSun, Depth, {}, "sun maps"}); sunWork = make(TexDesc{SIDE, SIDE, 2, 1, fmtSun, Depth, {}, "sun maps in the making"}); }
// Maps with Ultra: 28 m at .7 cm a texel, 112 m at 2.7 cm, 480 m at 12 cm, 2.8 km at 68 cm; 192 MB. Full: 24 m at 1.2 cm, 80 m at 3.9 cm, 320 m at 16 cm, 2 km at 98 cm; 48 MB. Too little memory left on this machine: 3072 texels (108 MB)
void level(i32 g) {
    bool b = g > 2; if (b == best) return; best = b; static constexpr f32 W0[2][CASCADES] = {{12, 40, 160, 1000}, {14, 56, 240, 1400}}, D0[2][CASCADES] = {{260, 320, 600, 2600}, {260, 360, 800, 3400}}; for (u32 i = 0; i < CASCADES; i++) HALF[i] = W0[b][i], DEEP[i] = D0[b][i];
    u32 side = !b ? 2048u : caps().budget && bytesUsed() + (400ull << 20) > caps().budget ? 3072u : 4096u; if (!askedSide && side != SIDE) { SIDE = side; makeSun(); } again = true; LOG("light: %s, sun maps of %u x %u", b ? "Ultra" : "Full or less", SIDE, SIDE);
}
void start() {
    pPyr = pso("light_pyramid.cs"); pMask = pso("light_mask.cs"); pShade = pso("light_shade.cs"); pMetres = pso("light_metres.cs"); pCorners = pso("light_corners.cs"); pCalm = pso("light_calm.cs"); pLast = pso("light_last.cs"); pNear = pso("light_near.cs"); pNear2 = pso("light_near2.cs"); pPaint = pso("light_paint.cs"); pMirror = pso("light_mirror.cs"); rays::start(); paint = make(BufDesc{128 * 32 * 128 * 6 * 4, Write, "paint"});
    if (auto o = plat::option("sunside"); !o.empty()) SIDE = std::max(256u, u32(std::atoi(o.c_str()))), askedSide = true;
    makeSun(); lampMap = make(TexDesc{LSIDE, LSIDE, SLOTS, 1, fmtSun, Depth, {}, "lamp maps"});
}
void targets(U2 f) {
    full = f; for (Tex* t : {&aoRaw, &ao, &mask, &pyr, &metres, &last, &lastN, &nearRaw, &nearLit[0], &nearLit[1], &half}) if (*t) { drop(*t); *t = {}; }
    ao = make(TexDesc{f.x, f.y, 1, 1, Fmt::R8, Write, {}, "corners"}); aoRaw = make(TexDesc{f.x, f.y, 1, 1, Fmt::R8, Write, {}, "corners raw"}); metres = make(TexDesc{(f.x + 7) & ~7u, (f.y + 7) & ~7u, 1, 4, Fmt::R32f, Write, {}, "depth in metres"}); mask = make(TexDesc{f.x, f.y, 1, 1, Fmt::R8, Write, {}, "sun mask"});
    last = make(TexDesc{(f.x + 3) / 4, (f.y + 3) / 4, 1, 1, Fmt::R11G11B10, Write, {}, "last light"}); lastN = make(TexDesc{(f.x + 3) / 4, (f.y + 3) / 4, 1, 1, Fmt::RG8, Write, {}, "last light normal"}); nearRaw = make(TexDesc{f.x / 2, f.y / 2, 1, 1, Fmt::R11G11B10, Write, {}, "near light raw"}); for (Tex& t : nearLit) t = make(TexDesc{f.x / 2, f.y / 2, 1, 1, Fmt::RGBA16f, Write, {}, "near light"}); nearOk = false; half = make(TexDesc{(f.x + 1) / 2, (f.y + 1) / 2, 1, 1, Fmt::RGBA16f, Write, {}, "mirrors"});
    U2 h{(f.x + 255) / 256 * 128, (f.y + 255) / 256 * 128}; pyr = make(TexDesc{h.x, h.y, 1, PYRAMID, Fmt::R32f, Write, {}, "depth pyramid"});   // whole multiples of 256 pixels: 8 steps without a rest (shaders/cull.hlsli)
}
// ---- the sun. Map 0 is drawn in every picture, map 1 in every second; maps 2 and 3 are made in quarters on a spare map and copied when they are whole: never more than two pieces of work in a picture, so no picture is dearer than the others. A map keeps the matrix it was drawn with.
static V3 mapSun; static M4 sunMats[CASCADES]; struct Making { bool on = false, whole = false; u32 part = 0; M4 m; V3 mid, L; Quat q; }; static Making making[CASCADES]; static u32 firstPart;   // firstPart: bit i = view i starts with an empty map
void forget() { again = true; }
static void sunViews(const View& v, FrameCB& cb, bool cut) {
    V3 to = cb.sun.xyz(), now = norm(to.y < .04f ? V3{to.x, .04f, to.z} : to); f32 same = dot(now, mapSun); if (same < .9f) cut = true; if (same < 1 - 1.4e-7f || cut) mapSun = now;   // the light turns in steps of .03 degrees: between them the texels stand still
    Quat q = lookAlong(-mapSun, std::fabs(mapSun.y) > .98f ? V3{1, 0, 0} : V3{0, 1, 0}); V3 f = norm(flat(rot(draw::camera().at.q, {0, 0, -1})), {0, 0, -1}); if (dist2(v.eye, v.prevEye) > 100 || again) cut = true; again = false; firstPart = 0;
    static V3 anchor; if (cut || dist2(anchor, v.eye) > 90 * 90) anchor = v.eye;   // the squares of the maps are counted from a point near by: counted from the middle of the world every small turn of the sun moved them by any part of a texel, and all edges of shadows jumped at once
    static const M4 half{{{.5f, 0, 0, 0}, {0, -.5f, 0, 0}, {0, 0, 1, 0}, {.5f, .5f, 0, 1}}}; u32 n = v.frame;
    for (u32 i = 0; i < CASCADES; i++) {
        f32 h = HALF[i], t = 2 * h / SIDE, deep = DEEP[i], up = deep * .62f; bool turn = cut || i == 0 || (i == 1 && n % 2 == 1) || (i == 2 && n % 2 == 0 && n % 16 != 0) || (i == 3 && n % 16 == 0), parts = i >= 2 && !cut; auto& w = making[i]; if (cut) w = {};
        if (turn) {
            if (!parts || !w.on) { V3 l = rot(conj(q), v.eye - anchor + f * (h * AHEAD[i])); l.x = std::floor(l.x / (t * 8)) * t * 8; l.y = std::floor(l.y / (t * 8)) * t * 8; l.z = std::floor(l.z / 16) * 16; w.mid = anchor + rot(q, l); w.L = mapSun; w.q = q; w.m = ortho(h, h, 0, deep) * viewOf({w.mid + w.L * up, q}); w.part = 0; w.on = parts; }
            ShadowView& s = views[nViews]; s = {}; s.viewProj = w.m; s.texel = t; s.map = parts ? sunWork : sunMap; s.slice = parts ? i - 2 : i; s.sun = (i32)i; if (!parts || w.part == 0) firstPart |= 1u << nViews; nViews++;
            if (parts) { V3 c = w.mid + rot(w.q, {w.part & 1 ? h * .5f : -h * .5f, w.part & 2 ? h * .5f : -h * .5f, 0}); s.frustum = frustumOf(ortho(h * .5f, h * .5f, 0, deep) * viewOf({c + w.L * up, w.q})); if (++w.part == 4) { w.on = false; w.whole = true; } } else s.frustum = frustumOf(s.viewProj);
            if (!parts || w.whole) sunMats[i] = half * w.m;
        }
        cb.sunMat[i] = sunMats[i]; (&cb.sunRange.x)[i] = h; (&cb.sunTexel.x)[i] = t; (&ranges.x)[i] = deep;
    }
}
// ---- lamps: a bit per lamp and tile of 32 x 32 pixels, and a bit per lamp and slice of depth, worked out here (64 lamps at most: .05 ms); up to 8 have a shadow map, at most two of those are drawn per picture
 struct Slot { u32 id = 0, last = 0; V3 p, dir; M4 m; V4 info; }; static Slot slots[SLOTS]; static struct { u32 tiles, tilesAt, tilesX, binsAt; } lampK; static std::vector<u64> tileBits;
constexpr f32 BINSCALE = 6.1f;
static void lampViews(const View& v) {
#ifdef LF_SCENE
    auto rows = scene::lamps(); u32 want[SLOTS], n = 0; for (u32 i = 0; i < std::min<u32>((u32)rows.size(), LAMPS) && n < SLOTS; i++) if (rows[i].id && scene::wantsShadow(rows[i].id)) want[n++] = i;
    for (auto& s : slots) if (s.id) { bool in = false; for (u32 k = 0; k < n; k++) in |= rows[want[k]].id == s.id; if (!in) { scene::setShadow(s.id, NONE); s = {}; } }
    // Who gets one of the two maps of this picture: what moves and has waited longest, among equals the brightest; lamps that hang still are only looked at now and then, for the people who walk before them. No lamp waits for ever.
    for (u32 round = 0; round < 2; round++) {
        Slot* best_ = nullptr; u32 row_ = 0; f32 most = 0;
        for (u32 k = 0; k < n; k++) {
            auto& r = rows[want[k]]; Slot* s = nullptr; for (auto& x : slots) if (x.id == r.id) s = &x; if (!s) for (auto& x : slots) if (!x.id) { s = &x; *s = {}; s->id = r.id; break; } if (!s || s->last == v.frame) continue;
            bool never = !s->last, moved = never || dist2(s->p, r.p) > 1e-4f || (r.cosOut > -.99f && dot(s->dir, r.dir) < .9999f); f32 waits = f32(std::min(v.frame - s->last, 600u)), worth = never ? 1e6f - f32(k) : moved ? 1e3f + waits * 8 / f32(k + 1) : waits - f32(8 + k * 5); if (worth > most) most = worth, best_ = s, row_ = want[k];
        }
        if (!best_) break; auto& r = rows[row_]; Slot* s = best_; bool round_ = r.cosOut < -.5f, wide = r.cosOut > .4f && r.cosOut < .7f; const V3 face = r.cosOut <= -.99f && r.dir.y > 0 ? V3{0, -1, 0} /* its row holds the walls of its room instead */ : r.dir;
        s->last = v.frame; s->p = r.p; s->dir = face; f32 half = round_ ? 1.27f : std::min(1.27f, std::acos(clampf(r.cosOut, -1, 1)) * (wide ? .92f : 1.f) + .02f), zn = round_ ? .16f /* its own glass and socket throw no shadow */ : dist(r.p, v.eye) < 1.4f ? .62f /* his own torch: his hands and the barrel right before it took a third of the picture away */ : .08f; M4 vp = perspective(half * 2, 1, zn) * viewOf({r.p, lookAlong(face, std::fabs(face.y) > .95f ? V3{1, 0, 0} : V3{0, 1, 0})});
        ShadowView& o = views[nViews++]; o = {}; o.viewProj = vp; o.frustum = frustumOf(vp); o.map = lampMap; o.slice = u32(s - slots); o.sun = -1; o.reach = r.range; o.from = r.p; o.texel = 2 * std::tan(half) * 6 / LSIDE; s->m = vp; s->info = {zn, .012f + o.texel, std::max(r.radius, .012f) / (2 * std::tan(half)), 2e-5f}; scene::setShadow(r.id, o.slice);
    }
#else
    (void)v;
#endif
}
static void lampTiles(const View& v) {
    U2 t{(v.size.x + 31) / 32, (v.size.y + 31) / 32}; u64 bins[BINS]{}; lampK = {}; lampK.tilesX = t.x;
#ifdef LF_SCENE
    if (tileBits.size() < size_t(t.x) * t.y) tileBits.resize(size_t(t.x) * t.y); std::fill_n(tileBits.begin(), size_t(t.x) * t.y, 0); auto rows = scene::lamps(); f32 ty = std::tan(v.fovY * .5f), tx = ty * f32(v.outSize.x) / f32(v.outSize.y);
    for (u32 i = 0; i < std::min<u32>((u32)rows.size(), LAMPS); i++) {
        auto& l = rows[i]; V3 p = l.p; f32 r = l.range; if (l.cosOut > .7072f) { r = l.range / (2 * l.cosOut); p = l.p + l.dir * r; } else if (l.cosOut > 0) { p = l.p + l.dir * (l.range * l.cosOut); r = l.range * std::sqrt(1 - sq(l.cosOut)); }
        V3 c = point(v.view, p); f32 z = -c.z; if (z + r < v.near_) continue; f32 x0 = 0, x1 = 1, y0 = 0, y1 = 1;
        if (z - r > v.near_) { auto span = [&](f32 a, f32 k, f32& lo, f32& hi) { f32 q = r * std::sqrt(std::max(0.f, a * a + z * z - r * r)), d = z * z - r * r; lo = clampf((a * z - q) / d / k * .5f + .5f); hi = clampf((a * z + q) / d / k * .5f + .5f); }; span(c.x, tx, x0, x1); span(-c.y, ty, y0, y1); if (x1 <= x0 || y1 <= y0) continue; }
        u32 a = std::min(u32(x0 * f32(v.size.x)) / 32, t.x - 1), b = std::min(u32(x1 * f32(v.size.x)) / 32, t.x - 1), e = std::min(u32(y0 * f32(v.size.y)) / 32, t.y - 1), g = std::min(u32(y1 * f32(v.size.y)) / 32, t.y - 1); u64 bit = 1ull << i; for (u32 y = e; y <= g; y++) for (u32 x = a; x <= b; x++) tileBits[size_t(y) * t.x + x] |= bit;
        auto bin = [](f32 d) { return (u32)clampf(std::log2(std::max(d, .01f) * 4) * BINSCALE, 0, BINS - 1); }; for (u32 k = bin(z - r); k <= bin(z + r); k++) bins[k] |= bit;
    }
#endif
    u32 n = t.x * t.y * 8, k = (n + 15) & ~15u; Tmp m = tmp(k + sizeof bins, 16); u8* o = m.as<u8>(); if (tileBits.size() * 8 >= n) memcpy(o, tileBits.data(), n); else memset(o, 0, n); memcpy(o + k, bins, sizeof bins);
    lampK.tiles = m.srv; lampK.tilesAt = m.at; lampK.binsAt = m.at + k;
}
void constants(const View& v, FrameCB& cb, bool cut) { nViews = 0; sunViews(v, cb, cut); lampViews(v);
    { struct Row { M4 m; V4 info; }; Tmp m = tmp(sizeof(Row) * SLOTS, 16); auto* q = m.as<Row>(); for (u32 i = 0; i < SLOTS; i++) q[i] = {slots[i].m, slots[i].id && slots[i].last ? slots[i].info : V4{}}; cb.tabH = {srv(lampMap), m.srv, m.at, land::height(v.eye.x, v.eye.z) - v.eye.y > 1.2f ? 1u : 0u}; }   // for the light, the haze, dust, smoke: shaders/lamps.hlsli
    cb.tabB.x = srv(sunMap); cb.tabB.y = srv(mask); cb.tabB.z = srv(ao); cb.tabD.z = srv(pyr); cb.tabG.x = srv(metres); cb.tabG.y = render::options().near_ > 0 ? srv(nearLit[nearNow ^ 1]) : 0; cb.tabG.z = u32(render::options().fine > 0 ? 0 : 1) | (u32)std::clamp(render::options().fine, 0, 3) << 1; if (Tex t = rays::shown()) cb.tabG.y = srv(t); cb.tabG.w = srv(paint); }
std::span<const ShadowView> shadowViews() { return {views, nViews}; }
void sunMaps(Cmd& c, const View& v, void (*more)(Cmd&, const View&, const ShadowView&)) {
    static const char* names[] = {"map 0", "map 1", "map 2", "map 3"}; GPU_PASS(c, "shadow maps"); for (u32 i = 0; i < nViews; i++) c.to(views[i].map, St::Depth);
    for (u32 i = 0; i < nViews; i++) {
        auto& s = views[i]; bool sun = s.map != lampMap; GPU_PASS(c, sun ? names[s.map == sunWork ? s.slice + 2 : s.slice] : "lamp map"); if (!sun || firstPart >> i & 1) c.clear(s.map, V4{}, s.slice); c.targets({}, s.map, s.slice); c.frameVa(v.cb);
        if (sun) { land::shadow(c, v, s); } forest::shadow(c, v, s); if (more) more(c, v, s);
    }
    for (u32 i = 2; i < CASCADES; i++) if (making[i].whole) { c.copySlice(sunMap, i, sunWork, i - 2); making[i].whole = false; }
    c.read({sunMap, lampMap});
}
// Three groups of passes that do not need each other, so the chip works on them at once and waits only twice: (depth pyramid 1-4, metres, sun mask) (pyramid 5-8, corners) (calm)
void afterGbuffer(Cmd& c, const View& v, Shots& s) {
    { GPU_PASS(c, "paint"); static bool clean; if (!clean) { clean = true; c.clearBuf(paint); } c.read({s.color, s.normal, s.misc, s.depth, s.motion}); c.write({paint}); c.use(pPaint); struct { u32 t[5], to; } k{{srv(s.color), srv(s.normal), srv(s.misc), srv(s.depth), srv(s.motion)}, uav(paint)}; c.push(k); c.dispatch((v.size.x + 63) / 64, (v.size.y + 63) / 64); c.read({paint}); }
    auto pyramid = [&](u32 m, U2 a, u32 from) { struct { u32 src, d[4], w, h; } k{from, {uav(pyr, m), uav(pyr, m + 1), uav(pyr, m + 2), uav(pyr, m + 3)}, a.x, a.y}; c.use(pPyr); c.push(k); c.dispatchFor(desc(pyr).w >> m, desc(pyr).h >> m); };
    { GPU_PASS(c, "depth, sun mask"); c.read({s.depth, s.normal, sunMap}); for (i32 i = 0; i < 4; i++) c.to(pyr, St::Write, i); c.write({metres, mask}); pyramid(0, full, srv(s.depth));
        c.use(pMetres); struct { u32 src, d[4]; } a{srv(s.depth), {uav(metres, 0), uav(metres, 1), uav(metres, 2), uav(metres, 3)}}; c.push(a); c.dispatchFor(v.size.x, v.size.y);
        c.use(pMask); struct { u32 depth, normal, dst, still; V4 range; } k{srv(s.depth), srv(s.normal), uav(mask), best ? 1u : 0u, ranges}; c.push(k); c.dispatchFor(v.size.x, v.size.y); s.sunShadow = mask; }
    { GPU_PASS(c, "corners"); c.to(pyr, St::Read, 3); for (i32 i = 4; i < 8; i++) c.to(pyr, St::Write, i); c.read({metres}); c.write({aoRaw}); pyramid(4, {desc(pyr).w >> 3, desc(pyr).h >> 3}, srvMip(pyr, 3));
        c.use(pCorners); struct { u32 metres, normal, dst, steps; } b{srv(metres), srv(s.normal), uav(aoRaw), render::options().near_ > 0 ? 3u : 2u}; c.push(b); c.dispatchFor(v.size.x, v.size.y); }
    { GPU_PASS(c, "calm"); c.read({aoRaw, pyr}); c.write({ao}); c.use(pCalm); struct { u32 src, metres, dst; } d{srv(aoRaw), srv(metres), uav(ao)}; c.push(d); c.dispatchFor(v.size.x, v.size.y); s.ao = ao; s.depthPrev = pyr; }
    bool ray = rays::on(); if (ray) rays::gather(c, v); sunNow = ray ? rays::sun(c, v, {metres, s.normal, s.misc, s.motion, full}, mask) : Tex{}; if (sunNow) s.sunShadow = sunNow;
    around = ray ? rays::around(c, v, {metres, s.normal, s.misc, s.motion, full}) : Tex{}; traced = bool(around);
    if (!traced && render::options().near_ > 0) { GPU_PASS(c, "near light"); bool lit = render::constants().tabD.w != 0; U2 q{(v.size.x + 3) / 4, (v.size.y + 3) / 4}, h{(v.size.x + 1) / 2, (v.size.y + 1) / 2}; V2 qf{f32(q.x), f32(q.y)}, hf{f32(h.x), f32(h.y)}; u32 a = nearNow ^= 1, b = a ^ 1;
        c.read({s.motion}); c.write({last, lastN}); c.use(pLast); struct { u32 motion, depth, normal, light, n; V2 size; } k{srv(s.motion), srv(s.depth), srv(s.normal), uav(last), uav(lastN), qf}; c.push(k); c.dispatchFor(q.x, q.y);
        c.read({last, lastN}); c.write({nearRaw}); c.use(pNear); struct { u32 metres, normal, last, lastN, dst; V2 size; u32 steps; } m{srv(metres), srv(s.normal), srv(last), srv(lastN), uav(nearRaw), hf, best && render::options().forest > 2 ? 7u : 4u}; c.push(m); c.dispatchFor(h.x, h.y);
        c.read({nearRaw, nearLit[b]}); c.write({nearLit[a]}); c.use(pNear2); struct { u32 src, metres, normal, motion, old, dst; V2 size; } o{srv(nearRaw), srv(metres), srv(s.normal), srv(s.motion), srv(nearLit[b]), uav(nearLit[a]), hf}; c.push(o); c.dispatchFor(h.x, h.y); nearOk = lit; c.read({nearLit[a]}); } else nearOk = false;
}
void shade(Cmd& c, const View& v, Shots& s, Tex to) {
    const Tex byRays = traced ? rays::mirrors() : Tex{}; const bool small = !byRays && !render::options().fullMirrors && !render::options().thermal; const f32 sharp = byRays ? -1.f : render::options().fine > 2 ? .12f : 0.f;   // --mirrors=full: every pixel for itself, to compare
    c.read({s.color, s.normal, s.misc, s.depth, s.hdr, ao, mask, lampMap});
    if (small) { GPU_PASS(c, "mirrors"); c.write({half}); c.use(pMirror); U2 h{(v.size.x + 1) / 2, (v.size.y + 1) / 2}; struct { u32 depth, normal, misc, dst; V2 n; f32 least, most; } m{srv(s.depth), srv(s.normal), srv(s.misc), uav(half), {f32(h.x), f32(h.y)}, 0, render::options().fine <= 0 ? .16f : traced ? .5f : .34f}; c.push(m); c.dispatchFor(h.x, h.y); c.read({half}); }
    GPU_PASS(c, "light"); c.write({to}); lampTiles(v); c.use(pShade);
    struct { u32 color, normal, misc, depth, glow, ao, mask, dst, tiles, tilesAt, tilesX, binsAt, maps, mats, matsAt, show; f32 scale; u32 nearLit, mirrors, traced; f32 sharp; } k{srv(s.color), srv(s.normal), srv(s.misc), srv(s.depth), srv(s.hdr), srv(ao), srv(sunNow ? sunNow : mask), uav(to), lampK.tiles, lampK.tilesAt, lampK.tilesX, lampK.binsAt, 0, 0, 0, render::options().thermal ? 1u : 0u, BINSCALE, traced ? srv(around) : nearOk ? srv(nearLit[nearNow]) : 0, byRays ? srv(byRays) : small ? srv(half) : 0, traced ? 1u : 0u, sharp}; c.push(k); c.dispatchFor(v.size.x, v.size.y);
}
}
