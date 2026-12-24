// Water: ribbons along the brooks (five points across, one step a metre) and nets of 3 m squares over the ponds. The ground hides what lies under it, so the shore is where depth says it is.
#include "../deep/deep.h"
#include "land_draw.h"
#include "land_data.h"
namespace land {
using namespace gpu;
struct WP { V3 p; f32 fx, fz, white, deep, side; }; struct Piece { u32 first, count; V3 mid; f32 r; bool hall = false; };                   // 32 bytes: place, flow in m/s, white water 0..1, depth in the middle, -1..1 across (9 = pond)
static Pso pWater; static Buf points, corners; static std::vector<Piece> pieces; static bool made = false, tried = false;
void startWater() { GfxDesc g; g.vs = "land_water.vs"; g.ps = "land_water.ps"; g.rt[0] = Fmt::RGBA16f; g.ds = Fmt::D32; g.depthWrite = false; g.cull = Cull::None; g.blend[0] = Blend::Premul; g.name = "water"; pWater = pso(g); }
static void build() {
    tried = true; std::vector<WP> v; std::vector<u32> ix; auto close = [&](u32 v0, u32 i0) { if (ix.size() == i0) return; V3 lo{1e9f, 1e9f, 1e9f}, hi{-1e9f, -1e9f, -1e9f}; for (size_t k = v0; k < v.size(); k++) { auto& a = v[k].p; lo = {std::min(lo.x, a.x), std::min(lo.y, a.y), std::min(lo.z, a.z)}; hi = {std::max(hi.x, a.x), std::max(hi.y, a.y), std::max(hi.z, a.z)}; } pieces.push_back({i0, u32(ix.size()) - i0, (lo + hi) * .5f, len(hi - lo) * .5f + .2f}); };
    constexpr f32 AT[5] = {-1.35f, -.6f, 0, .6f, 1.35f};
    for (auto& b : brooks()) for (size_t a = 0; a + 2 < b.line.size(); a += 40) { u32 v0 = (u32)v.size(), i0 = (u32)ix.size(), n = 0; for (size_t k = a; k <= a + 40 && k < b.line.size(); k += 2, n++) { auto& p = b.line[k]; f32 half = p.half + .15f; for (f32 s : AT) v.push_back({{p.x + p.nx * s * half, p.level, p.z + p.nz * s * half}, p.nz * p.speed, -p.nx * p.speed, p.white, p.depth, s}); }
        if (n > 1 && a + 2 < b.line.size()) { auto &p = b.line[a], &q = b.line[a + 2]; f32 f = p.nz * (q.x - p.x) - p.nx * (q.z - p.z) < 0 ? -1.f : 1.f; for (size_t k = v0; k < v.size(); k++) { v[k].fx *= f; v[k].fz *= f; } }
        for (u32 j = 0; j + 1 < n; j++) for (u32 i = 0; i < 4; i++) { u32 q = v0 + j * 5 + i; for (u32 x : {q, q + 1, q + 5, q + 1, q + 6, q + 5}) ix.push_back(x); } close(v0, i0); }
    constexpr f32 S = 3; for (auto& p : ponds()) for (f32 cz = p.z0 - S; cz < p.z1 + S; cz += 16 * S) for (f32 cx = p.x0 - S; cx < p.x1 + S; cx += 16 * S) { u32 v0 = (u32)v.size(), i0 = (u32)ix.size(); for (u32 j = 0; j < 16; j++) for (u32 i = 0; i < 16; i++) { f32 x = cx + f32(i) * S, z = cz + f32(j) * S; if (x > p.x1 + S || z > p.z1 + S) continue; bool wet = false; for (u32 k = 0; k < 9 && !wet; k++) wet = std::abs(waterLevel(x + f32(k % 3) * S * .5f, z + f32(k / 3) * S * .5f) - p.level) < .3f; if (!wet) continue; u32 q = (u32)v.size(); for (u32 k = 0; k < 4; k++) v.push_back({{x + f32(k & 1) * S, p.level, z + f32(k >> 1) * S}, 0, 0, 0, 1.5f, 9}); for (u32 y : {q, q + 1, q + 2, q + 1, q + 3, q + 2}) ix.push_back(y); } close(v0, i0); }
    if (auto* w = deep::pool()) for (f32 cz = w->z - w->hz; cz < w->z + w->hz - .01f; cz += 8) for (f32 cx = w->x - w->hx; cx < w->x + w->hx - .01f; cx += 8) { u32 v0 = (u32)v.size(), i0 = (u32)ix.size(); f32 x1 = std::min(cx + 8, w->x + w->hx), z1 = std::min(cz + 8, w->z + w->hz); for (u32 k = 0; k < 4; k++) v.push_back({{k & 1 ? x1 : cx, w->level, k >> 1 ? z1 : cz}, 0, 0, 0, w->level - w->bed, 12}); for (u32 y : {v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2}) ix.push_back(y); close(v0, i0); if (!pieces.empty()) pieces.back().hall = true; }   // the flooded quarry
    if (ix.empty()) return; points = makeFilled({(const u8*)v.data(), v.size() * sizeof(WP)}, "water points"); corners = makeFilled({(const u8*)ix.data(), ix.size() * 4}, "water corners"); made = true; LOG("water: %zu pieces, %zu triangles", pieces.size(), ix.size() / 3);
}
void prepareWater() { if (!tried && !map().empty()) build(); }
void water(Cmd& c, const View& v, Shots& s) {
    if (!made) return; bool first = true; const bool in = deep::under(v.eye), day = deep::closed(v.eye) < 1; for (auto& p : pieces) { if ((p.hall ? !in : !day) || dist(p.mid, v.eye) - p.r > 700 || !v.frustum.sees({p.mid, p.r})) continue; if (first) { first = false; c.use(pWater); bindLand(c); struct { u32 points, depth; } k{srv(points), srv(s.depth)}; c.push(k); c.index(corners); } c.drawIndexed(p.count, 1, p.first, 0); }
}
}
