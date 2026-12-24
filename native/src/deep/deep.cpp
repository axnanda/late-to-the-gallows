// Where there is air in the rock. Read from data/world.lfw (blocks DVOI, DWLK, DHOL, DWET); a pack without them gives a farm without halls and every question here says "no".
#include "deep.h"
#include "../core/pack.h"
#include "../land/land.h"
#include <cstring>
namespace deep {
namespace {
std::span<const u8> block(const char* tag) {
    static const auto f = pack::find("data/world.lfw"); if (!f || f.bytes.size() < 8) return {}; const u8* b = f.bytes.data(); u32 n = 0; memcpy(&n, b + 4, 4); if (memcmp(b, "LFW1", 4) || n > 64 || 8 + size_t(n) * 8 > f.bytes.size()) return {}; size_t at = (8 + size_t(n) * 8 + 15) & ~size_t(15);
    for (u32 i = 0; i < n; i++) { u32 size = 0; memcpy(&size, b + 12 + i * 8, 4); if (at + size > f.bytes.size()) return {}; if (!memcmp(b + 8 + i * 8, tag, 4)) return {b + at, size}; at = (at + size + 15) & ~size_t(15); } return {};
}
template <class T> std::span<const T> table(const char* tag) { auto b = block(tag); return {(const T*)b.data(), b.size() / sizeof(T)}; }
struct DVoid { u32 name; f32 x, z, yaw, hx, hz, y0, y1, h; u32 walk; }; struct DPatch { f32 x, z, yaw, hx, hz, y0, y1; u32 layer; };
constexpr i32 CELL = 8;                                               // a coarse net over the halls: which voids and patches lie in each square
struct Net { std::vector<Void> v; std::vector<Patch> p; std::span<const Hole> h; Pool pool{}; bool wet = false; f32 x0 = 0, z0 = 0, x1 = -1, z1 = -1, top = -1e9f, low = 1e9f; i32 nx = 0, nz = 0; std::vector<u16> vAt, vIn, pAt, pIn;
    template <class T, class R> void sort(const std::vector<T>& a, std::vector<u16>& at, std::vector<u16>& in, R reach) { at.assign(size_t(nx * nz) + 1, 0); in.clear(); for (i32 k = 0; k < nz; k++) for (i32 i = 0; i < nx; i++) { at[size_t(k * nx + i)] = (u16)in.size(); f32 cx = x0 + (i + .5f) * CELL, cz = z0 + (k + .5f) * CELL; for (u32 q = 0; q < a.size(); q++) if (reach(a[q], cx, cz)) in.push_back((u16)q); } at.back() = (u16)in.size(); }
    Net() {
        for (auto& d : table<DVoid>("DVOI")) { auto s = block("STRS"); Void o; o.name = d.name && d.name < s.size() ? (const char*)s.data() + d.name : ""; o.x = d.x; o.z = d.z; o.c = std::cos(d.yaw); o.s = std::sin(d.yaw); o.hx = d.hx; o.hz = d.hz; o.y0 = d.y0; o.y1 = d.y1; o.h = d.h; o.walk = d.walk != 0; v.push_back(std::move(o)); } if (v.empty()) return;
        for (auto& d : table<DPatch>("DWLK")) p.push_back({d.x, d.z, std::cos(d.yaw), std::sin(d.yaw), d.hx, d.hz, d.y0, d.y1, d.layer}); h = table<Hole>("DHOL"); if (auto w = table<Pool>("DWET"); !w.empty()) { pool = w[0]; wet = true; }
        x0 = z0 = 1e9f; x1 = z1 = -1e9f; for (auto& o : v) { f32 r = std::hypot(o.hx, o.hz) + 1; if (o.s == 0) { x0 = std::min(x0, o.x - o.hx); x1 = std::max(x1, o.x + o.hx); z0 = std::min(z0, o.z - o.hz); z1 = std::max(z1, o.z + o.hz); } else { x0 = std::min(x0, o.x - r); x1 = std::max(x1, o.x + r); z0 = std::min(z0, o.z - r); z1 = std::max(z1, o.z + r); } top = std::max(top, std::max(o.y0, o.y1) + o.h); low = std::min(low, std::min(o.y0, o.y1)); }
        x0 -= 2; z0 -= 2; x1 += 2; z1 += 2; nx = i32((x1 - x0) / CELL) + 1; nz = i32((z1 - z0) / CELL) + 1; auto reach = [](const auto& o, f32 cx, f32 cz) { f32 dx = cx - o.x, dz = cz - o.z, e = CELL * .5f * (std::abs(o.c) + std::abs(o.s)) + 2; return std::abs(dx * o.c - dz * o.s) <= o.hx + e && std::abs(dx * o.s + dz * o.c) <= o.hz + e; }; sort(v, vAt, vIn, reach); sort(p, pAt, pIn, reach);
    }
    i32 cell(f32 x, f32 z) const { if (!(x > x0 && x < x1 && z > z0 && z < z1)) return -1; return i32((z - z0) / CELL) * nx + i32((x - x0) / CELL); }
};
const Net& net() { static const Net n; return n; }
}
bool any() { return !net().v.empty(); } const std::vector<Void>& voids() { return net().v; } std::span<const Hole> holes() { return net().h; } const std::vector<Patch>& patches() { return net().p; } const Pool* pool() { return net().wet ? &net().pool : nullptr; }
const Void* in(V3 p, f32 e) { auto& n = net(); if (!(p.y < n.top + e)) return nullptr; i32 c = n.cell(p.x, p.z); if (c < 0 || p.y < n.low - 2 - e) return nullptr; const Void* best = nullptr; for (u32 k = n.vAt[c]; k < n.vAt[c + 1]; k++) { auto& v = n.v[n.vIn[k]]; if (v.has(p, e) && (!best || (best->name.empty() && !v.name.empty()))) best = &v; } return best; }
bool under(V3 p) { auto& n = net(); if (!(p.y < n.top)) return false; i32 c = n.cell(p.x, p.z); if (c < 0 || p.y < n.low - 3) return false; for (u32 k = n.vAt[c]; k < n.vAt[c + 1]; k++) if (n.v[n.vIn[k]].has(p, .2f, .5f)) return true; return false; }
bool below(V3 p) { auto& n = net(); if (!(p.y < n.top - 1) || p.y < n.low - 4) return false; i32 c = n.cell(p.x, p.z); if (c < 0) return false; for (u32 k = n.vAt[c]; k < n.vAt[c + 1]; k++) if (n.v[n.vIn[k]].has(p, 1.9f, 1)) return true; return false; }
bool hole(f32 x, f32 z, f32 y, f32 e) { for (auto& h : net().h) { f32 dx = x - h.x, dz = z - h.z; if (std::abs(dx) + std::abs(dz) > 9) continue; f32 c = std::cos(h.yaw), s = std::sin(h.yaw); if (std::abs(dx * c - dz * s) <= h.hx + e && std::abs(dx * s + dz * c) <= h.hz + e && y < h.below) return true; } return false; }
f32 floor(V3 p) {
    auto& n = net(); i32 c = n.cell(p.x, p.z); f32 best = -1e9f; if (c < 0 || !(p.y < n.top + 2)) return best; for (u32 k = n.pAt[c]; k < n.pAt[c + 1]; k++) { auto& a = n.p[n.pIn[k]]; if (!a.in(p.x, p.z, .1f)) continue; f32 y = a.at(p.x, p.z); if (y < p.y + .7f) best = std::max(best, y); }
    if (best < -1e8f || (n.wet && best < n.pool.level)) for (u32 k = n.vAt[c]; k < n.vAt[c + 1]; k++) { auto& v = n.v[n.vIn[k]]; f32 dx = p.x - v.x, dz = p.z - v.z, b = dx * v.s + dz * v.c; if (std::abs(dx * v.c - dz * v.s) > v.hx + .2f || std::abs(b) > v.hz + .2f || !v.walk) continue; f32 y = v.y0 + (v.y1 - v.y0) * clampf((b + v.hz) / (2 * v.hz)); if (y < p.y + .7f) best = std::max(best, y); } return best;
}
f32 ground(f32 x, f32 z, f32 y) { V3 p{x, y + .05f, z}; if (under(p)) if (f32 f = floor(p); f > -1e8f) return f; return land::height(x, z); }
f32 water(f32 x, f32 z, f32 y) { if (!under({x, y + .05f, z})) return land::waterLevel(x, z); auto* w = pool(); return w && y < w->level + 1 && std::abs(x - w->x) <= w->hx + .3f && std::abs(z - w->z) <= w->hz + .3f ? w->level : -1e9f; }
f32 closed(V3 e) { if (!under(e)) return 0; f32 d = 1e9f; for (auto& h : net().h) { f32 q = std::hypot(e.x - h.x, e.z - h.z) - std::max(h.hx, h.hz) * .5f, dy = land::height(h.x, h.z) - e.y; d = std::min(d, std::max(q - 2.2f, dy > 4 && q > 1 ? 3 + q : 0.f)); } return smooth(1.f, 5.f, d); }
}
