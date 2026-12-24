// Drawing the ground: rings of tiles round the eye, each ring's cells twice as wide as the last, .0625 m at the feet and 64 m at the hills. The chip reads the heights itself; we only say which tiles.
#include "../deep/deep.h"
#include "land_data.h"
#include "land_draw.h"
#include "../core/jobs.h"
#include "../render/light.h"
namespace land {
using namespace gpu;
Chip chip; static Pso pLand, pSun, pPatch; static Buf quads; static std::vector<V4> tiles; static u32 seenVersion = 0, seenVersionPic = 0; static bool made = false; static V3 at0;
constexpr u32 TC = 32, RING = 4, LEVELS = 12; constexpr f32 CELL0 = .0625f;                 // a tile has 32 x 32 cells; a ring is 8 x 8 tiles less its hole
struct LandCB { u32 height, normal, kindsA, kindsB, road, yard, noise, color, relief, far_, farN, stain; V4 yardAt, stainMap, misc, splash[8], holeAt[4], holeTurn[4]; };
Tex picture(const char* name, const char* what) {                                              // a .lft out of the packs, all layers and mips, now
    auto f = pack::find(name); if (!f) { WARN("%s is missing", name); return {}; } auto h = f.as<u32>(); u32 fmt = h[1], w = h[2], hh = h[3], d = std::max(1u, h[4]), m = std::max(1u, h[5]); Tex t = make(TexDesc{w, hh, d, m, Fmt(fmt), 0, {}, what}); u64 one = h[7] / d; for (u32 l = 0; l < d; l++) fill(t, f.bytes.subspan(32 + l * one, one), l); return t;
}
static Tex plainTex(u32 rgba, u32 layers, const char* n) { Tex t = make(TexDesc{4, 4, layers, 1, Fmt::RGBA8, 0, {}, n}); std::vector<u32> p(16, rgba); for (u32 l = 0; l < layers; l++) fill(t, {(const u8*)p.data(), 64}, l); return t; }
void startDraw() {
    if (!pack::has("data/land.height") || !pack::has("ground/land.kindsA.lft")) return;
    GfxDesc g; g.vs = "land.vs"; g.ps = "land.ps"; g.rt[0] = Fmt::RGBA8; g.rt[1] = Fmt::RGB10A2; g.rt[2] = Fmt::RGBA8; g.rt[3] = Fmt::RG16f; g.rt[4] = Fmt::RGBA16f; g.ds = Fmt::D32; g.name = "land"; pLand = pso(g);
    GfxDesc s; s.vs = "land_sun.vs"; s.ds = light::fmtSun; s.cull = Cull::None; s.slopeBias = -1.5f; s.bias = -1; s.clipDepth = false; s.name = "land sun"; pSun = pso(s); pPatch = pso("land_patch.cs");
    std::vector<u16> q; for (u32 j = 0; j < TC; j++) for (u32 i = 0; i < TC; i++) { u16 a = u16(j * (TC + 1) + i), b = u16(a + 1), c = u16(a + TC + 1), d = u16(c + 1); if ((i + j) & 1) for (u16 v : {a, c, b, b, c, d}) q.push_back(v); else for (u16 v : {a, c, d, a, d, b}) q.push_back(v); } quads = makeFilled({(const u8*)q.data(), q.size() * 2}, "land tile");
    chip.height = make(TexDesc{N, N, 1, 1, Fmt::R32f, Write, {}, "land height"}); chip.normal = make(TexDesc{N, N, 1, 8, Fmt::RG16f, Write, {}, "land normal"}); chip.kindsA = picture("ground/land.kindsA.lft", "land kinds a"); chip.kindsB = picture("ground/land.kindsB.lft", "land kinds b"); chip.road = picture("ground/land.road.lft", "land road"); chip.yard = picture("ground/land.yard.lft", "land yard"); chip.noise = picture("ground/land.noise.lft", "land noise");
    chip.color = picture("ground/land.color.lft", "land colour"); chip.relief = picture("ground/land.relief.lft", "land relief"); if (!chip.color) chip.color = plainTex(0xd0405068, 13, "land colour"); if (!chip.relief) chip.relief = plainTex(0xff808080, 13, "land relief"); if (!chip.noise) chip.noise = plainTex(0x80808080, 1, "land noise");
    auto& K = render::constants(); K.tabE.x = srv(chip.height); K.tabE.y = srv(chip.kindsA); K.landMap = {-1024.5f, -1024.5f, 1.f / f32(N), 1}; tiles.reserve(4096); startStones(); startWater(); startStains(); made = true;
}
static void sendAll() {                                                                       // all heights and normals: after loading and when a mission begins again
    auto& H = map(); fill(chip.height, {(const u8*)H.data(), H.size() * 4}); if (!chip.farH) { chip.farH = make(TexDesc{farN(), farN(), 1, 1, Fmt::R32f, 0, {}, "far heights"}); fill(chip.farH, {(const u8*)farMap().data(), farMap().size() * 4}); }
    std::vector<V2> m(size_t(N) * N); jobs::each(N, 64, [&](u32 a, u32 b) { for (u32 j = a; j < b; j++) for (u32 i = 0; i < N; i++) { i16 o[2]; normalAt(i, j, o); m[size_t(j) * N + i] = {o[0] / 32767.f, o[1] / 32767.f}; } });
    std::vector<u16> all; u32 w = N; std::vector<V2> up = m; for (u32 l = 0; l < 8; l++) { size_t k = all.size(); all.resize(k + size_t(w) * w * 2); for (size_t i = 0; i < size_t(w) * w; i++) { all[k + i * 2] = toHalf(up[i].x); all[k + i * 2 + 1] = toHalf(up[i].y); } u32 n = w / 2; std::vector<V2> dn(size_t(n) * n); for (u32 j = 0; j < n; j++) for (u32 i = 0; i < n; i++) { V2 a = up[size_t(j * 2) * w + i * 2], b = up[size_t(j * 2) * w + i * 2 + 1], c = up[size_t(j * 2 + 1) * w + i * 2], d = up[size_t(j * 2 + 1) * w + i * 2 + 1]; dn[size_t(j) * n + i] = (a + b + c + d) * .25f; } up = std::move(dn); w = n; }
    fill(chip.normal, {(const u8*)all.data(), all.size() * 2}); seenVersion = mapVersion(); seenVersionPic++; toSend().clear();
}
static void patches(Cmd& c) { for (auto& e : toSend()) {                                        // a crater: only its square goes to the chip
        u32 i0 = u32(std::max(1.f, e.x0 + HALF - 1)), j0 = u32(std::max(1.f, e.z0 + HALF - 1)), i1 = std::min(N - 2, u32(e.x1 + HALF + 1)), j1 = std::min(N - 2, u32(e.z1 + HALF + 1)), w = i1 - i0 + 3, h = j1 - j0 + 3; if (w * h > 60000) continue; Tmp t = tmp(u64(w) * h * 4, 16); auto* p = t.as<f32>(); for (u32 j = 0; j < h; j++) memcpy(p + size_t(j) * w, &map()[size_t(j0 - 1 + j) * N + i0 - 1], w * 4);
        c.write({chip.height, chip.normal}); c.use(pPatch); struct { u32 h, n, src, at, x, y, w, rows; } k{uav(chip.height), uav(chip.normal, 0), t.srv, t.at, i0, j0, w, h}; c.push(k); c.dispatchFor(w - 2, h - 2); c.read({chip.height, chip.normal}); } toSend().clear(); }
static bool boxSeen(const Frustum& f, V3 lo, V3 hi) { for (auto& p : f.p) { V3 v{p.x > 0 ? hi.x : lo.x, p.y > 0 ? hi.y : lo.y, p.z > 0 ? hi.z : lo.z}; if (dot(p.xyz(), v) + p.w < 0) return false; } return true; }
// every tile that is seen, near ones first. least: the ring that has no hole (coarser for the sun maps); most: one past the last ring
static u32 rings(V3 eye, const Frustum& f, u32 least, u32 most) {
    tiles.clear(); f32 hx = 0, hz = 0, hw = 0;
    for (u32 l = 0; l < most; l++) { f32 c = CELL0 * f32(1u << l), s = f32(TC) * c, x0 = (std::floor(eye.x / (2 * s)) * 2 + 1 - f32(RING)) * s, z0 = (std::floor(eye.z / (2 * s)) * 2 + 1 - f32(RING)) * s, w = 2 * f32(RING) * s;
        if (l >= least) for (u32 j = 0; j < 2 * RING; j++) for (u32 i = 0; i < 2 * RING; i++) { f32 x = x0 + f32(i) * s, z = z0 + f32(j) * s; if (l > least && x >= hx - .001f && z >= hz - .001f && x + s <= hx + hw + .001f && z + s <= hz + hw + .001f) continue; if (x >= FAR_HALF || z >= FAR_HALF || x + s <= -FAR_HALF || z + s <= -FAR_HALF) continue; MinMax m = bounds(x, z, s); if (!boxSeen(f, {x, m.lo - .4f, z}, {x + s, m.hi + .4f, z + s})) continue; if (tiles.size() < 4096) tiles.push_back({x, z, c, m.lo}); }
        hx = x0; hz = z0; hw = w; }
    return (u32)tiles.size();
}
void bindLand(Cmd& c) { LandCB k{srv(chip.height), srv(chip.normal), srv(chip.kindsA), srv(chip.kindsB), srv(chip.road), chip.yard ? srv(chip.yard) : 0, srv(chip.noise), srv(chip.color), srv(chip.relief), srv(chip.farH), farN(), chip.stain ? srv(chip.stain) : 0, {-80, 400, chip.yard ? 1.f / 128 : 0, 1.f / 108}, chip.stainMap, {HALF, FAR_HALF, 1, f32(std::fmod(W.time, 3600))}, {}}; ringsFor(k.splash); u32 n = 0; for (auto& h : deep::holes()) { if (n >= 4) break; k.holeAt[n] = {h.x, h.z, h.hx, h.hz}; k.holeTurn[n++] = {std::cos(h.yaw), std::sin(h.yaw), std::min(h.below, 9000.f), 1}; } c.pass(tmp(k)); }
void cullBelow(Cmd& c) { if (!made || map().empty()) return; if (seenVersion != mapVersion()) sendAll(); patches(c); prepareWater(); }
void cull(Cmd& c, const View& v) { if (!made || map().empty()) return; if (seenVersion != mapVersion()) sendAll(); patches(c); at0 = v.eye; cullStones(c, v); prepareWater(); drawStains(c, v.eye); }
static void go(Cmd& c, Pso p, u32 n, const M4* sun, f32 lower) {
    if (!n) return; Tmp t = tmp(std::span<const V4>(tiles)); c.use(p); bindLand(c); struct { u32 t, at; f32 lower; u32 spare; M4 m; } k{t.srv, t.at, lower, 0, sun ? *sun : M4{}}; c.push(k); c.index(quads, 0, false); c.drawIndexed(TC * TC * 6, n);
}
void gbuffer(Cmd& c, const View& v) { if (!made || map().empty()) return; u32 n = rings(v.eye, v.frustum, 0, LEVELS); static u32 said; if (said++ < 1) LOG("land: %u tiles, %u triangles in the first picture", n, n * TC * TC * 2); go(c, pLand, n, nullptr, 0); drawStones(c, v); }
void shadow(Cmd& c, const View&, const ShadowView& s) { if (!made || map().empty() || s.moving) return; u32 l = 0; while (l < 5 && CELL0 * f32(1u << l) < std::max(.24f, s.texel * 3)) l++; go(c, pSun, rings(at0, s.frustum, l, 8), &s.viewProj, .09f); shadowStones(c, s); }
}
