// The stones: 45 shapes in three grades, 47,785 places. Every picture the processor walks the squares of 32 m that can be seen, picks the grade and hands one list per shape and grade to the chip (plain instanced draws: no indirect ones, those were never seen running on the console).
#include "land_draw.h"
#include "land_data.h"
#include "../render/light.h"
namespace land {
using namespace gpu;
struct Shape { V3 lo, hi; struct L { u32 first, count, base; f32 scale; V3 off; } lod[3]; }; struct Item { V3 p; f32 r; u32 id; u16 shape; };
static Pso pStone, pSun; static Buf points, index, rows; static Tex skin, skinN; static std::vector<Shape> sh; static std::vector<Item> it; static std::vector<u32> at, list, bins; static std::vector<f32> cellLo, cellHi; static u32 nShapes = 0; static bool ready = false; constexpr u32 NC = 64; constexpr f32 CELL = 32; static V3 eyeNow;
void startStones() {
    if (!pack::has("data/land.shapes")) return; GfxDesc g; g.vs = "land_stone.vs"; g.ps = "land_stone.ps"; g.rt[0] = Fmt::RGBA8; g.rt[1] = Fmt::RGB10A2; g.rt[2] = Fmt::RGBA8; g.rt[3] = Fmt::RG16f; g.rt[4] = Fmt::RGBA16f; g.ds = Fmt::D32; g.cull = Cull::None; g.name = "stones"; pStone = pso(g);
    GfxDesc s; s.vs = "land_stonesun.vs"; s.ds = light::fmtSun; s.cull = Cull::None; s.slopeBias = -1.5f; s.bias = -1; s.clipDepth = false; s.name = "stones sun"; pSun = pso(s);
    auto f = pack::get("data/land.shapes"); auto h = f.as<u32>(); nShapes = h[1]; u32 nv = h[2], ni = h[3]; sh.resize(nShapes); static_assert(sizeof(Shape) == 27 * 4); memcpy(sh.data(), f.bytes.data() + 16, nShapes * sizeof(Shape)); size_t a = 16 + nShapes * sizeof(Shape); points = makeFilled(f.bytes.subspan(a, size_t(nv) * 16), "stone points"); { std::vector<u32> x(ni); memcpy(x.data(), f.bytes.data() + a + size_t(nv) * 16, size_t(ni) * 4); for (auto& q : sh) for (auto& l : q.lod) if (l.base != NONE) { for (u32 i = 0; i < l.count; i++) if (x[l.first + i] < 0x80000000u) x[l.first + i] = (x[l.first + i] + l.base) | 0x80000000u; } for (u32& i : x) i &= 0x7fffffffu; index = makeFilled({(const u8*)x.data(), x.size() * 4}, "stone corners"); }   // SV_VertexID does not know the base vertex: the numbers in the list are made whole here
    skin = picture("ground/land.skin.lft", "stone skins"); skinN = picture("ground/land.skin-n.lft", "stone reliefs"); ready = skin && skinN;
}
static void sortIn() {
    auto& S = stones(); it.clear(); at.assign(NC * NC + 1, 0); cellLo.assign(NC * NC, 1e9f); cellHi.assign(NC * NC, -1e9f); auto cell = [](V3 p) { return u32(clampf((p.z + HALF) / CELL, 0, NC - 1)) * NC + u32(clampf((p.x + HALF) / CELL, 0, NC - 1)); };
    std::vector<f32> up(S.size() * 16); std::vector<u32> k2; for (u32 k = 0; k < S.size(); k++) { auto& s = S[k]; f32* o = &up[size_t(k) * 16]; o[0] = s.p.x; o[1] = s.p.y; o[2] = s.p.z; o[4] = s.q.x; o[5] = s.q.y; o[6] = s.q.z; o[7] = s.q.w; o[8] = s.s.x; o[9] = s.s.y; o[10] = s.s.z; o[12] = s.moss; o[13] = s.tone; o[14] = s.water; if (s.shape < nShapes) { at[cell(s.p) + 1]++; k2.push_back(k); } }
    rows = makeFilled({(const u8*)up.data(), up.size() * 4}, "stones"); for (u32 i = 0; i < NC * NC; i++) at[i + 1] += at[i]; auto to = at; it.resize(k2.size());
    for (u32 k : k2) { auto& s = S[k]; auto& h = sh[s.shape]; f32 r = len((h.hi - h.lo) * s.s) * .5f; u32 c = cell(s.p); V3 mid = s.p + rot(s.q, (h.hi + h.lo) * .5f * s.s); it[to[c]++] = {mid, r, k, u16(s.shape)}; cellLo[c] = std::min(cellLo[c], mid.y - r); cellHi[c] = std::max(cellHi[c], mid.y + r); }
    for (u32 c = 0; c < NC * NC; c++) std::sort(it.begin() + at[c], it.begin() + at[c + 1], [](const Item& a, const Item& b) { return a.r > b.r; }); list.reserve(16384); bins.reserve(nShapes * 3);
}
struct Pick { u32 key, id; }; static std::vector<Pick> pick;
// what is seen from f, no smaller than `least` metres of radius per metre of distance
static void gather(const Frustum& f, f32 least, f32 far_, f32 fine, u32 minLod) {
    pick.clear(); for (u32 j = 0; j < NC; j++) for (u32 i = 0; i < NC; i++) { u32 c = j * NC + i; if (at[c] == at[c + 1]) continue; f32 x0 = f32(i) * CELL - HALF, z0 = f32(j) * CELL - HALF, dx = std::max({x0 - eyeNow.x, eyeNow.x - x0 - CELL, 0.f}), dz = std::max({z0 - eyeNow.z, eyeNow.z - z0 - CELL, 0.f}), d = std::sqrt(dx * dx + dz * dz); if (d > far_) continue; if (!f.sees({{x0 + CELL / 2, (cellLo[c] + cellHi[c]) / 2, z0 + CELL / 2}, 24 + (cellHi[c] - cellLo[c]) / 2})) continue;
        for (u32 k = at[c]; k < at[c + 1]; k++) { auto& a = it[k]; if (a.r < d * least) break; f32 e = dist(a.p, eyeNow); if (a.r < e * least || !f.sees({a.p, a.r})) continue; f32 g = a.r * fine / std::max(e, .1f); u32 l = std::max(minLod, g > 1 ? 0u : g > .28f ? 1u : 2u); pick.push_back({a.shape * 3u + l, a.id}); } }
}
static void go(Cmd& c, Pso p, const M4* sun, const View* v) {
    if (pick.empty()) return; u32 nb = nShapes * 3; bins.assign(nb + 1, 0); for (auto& q : pick) bins[q.key + 1]++; for (u32 i = 0; i < nb; i++) bins[i + 1] += bins[i]; list.resize(pick.size()); auto to = bins; for (auto& q : pick) list[to[q.key]++] = q.id;
    Tmp t = tmp(std::span<const u32>(list)); c.use(p); if (v) bindLand(c); c.index(index); struct K { u32 list, at, stones, points; V3 off; f32 scale; u32 h, spare, skin, skinN; } k{t.srv, 0, srv(rows), srv(points), {}, 0, srv(chip.height), 0, srv(skin), srv(skinN)}; static_assert(sizeof(K) == 48);
    for (u32 i = 0; i < nb; i++) if (u32 n = bins[i + 1] - bins[i]) { auto& l = sh[i / 3].lod[i % 3]; k.at = t.at + bins[i] * 4; k.off = l.off; k.scale = l.scale; c.push(&k, sun ? 8 : 12, 0); if (sun) c.push(sun, 16, 8); c.drawIndexed(l.count, n, l.first, 0); }
}
void cullStones(Cmd&, const View& v) { if (!ready) return; if (it.empty() && !stones().empty()) sortIn(); eyeNow = v.eye; }
void drawStones(Cmd& c, const View& v) { if (!ready || it.empty()) return; f32 more = sq(render::options().reach) /* 1.56 with Ultra */; gather(v.frustum, 1 / (260.f * more) * v.fovY, 420 * more, 22 * more / v.fovY, 0); static u32 said; if (said++ < 1) { size_t t = 0; for (auto& q : pick) t += sh[q.key / 3].lod[q.key % 3].count / 3; LOG("stones: %zu, %zu triangles in the first picture", pick.size(), t); } go(c, pStone, nullptr, &v); }
void shadowStones(Cmd& c, const ShadowView& s) { if (!ready || it.empty() || s.moving) return; gather(s.frustum, std::max(1 / 160.f, s.texel * .02f), 300, 9, 1); go(c, pSun, &s.viewProj, nullptr); }
}
