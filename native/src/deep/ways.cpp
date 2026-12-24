// Ways in the halls: half-metre cells on the floors of three levels, only where one can walk, each with its up to eight neighbours, also over stairs from one level to the next. Made once from the pack.
// Searches may run on several workers at once (mind/nav.cpp): four desks, each search takes a free one. Doors that are locked are walls, open ones and shut ones are not (people and machines open them).
#include "deep.h"
#include "../core/pack.h"
#include "../farm/farm.h"
#include "../phys/phys.h"
#include <algorithm>
#include <atomic>
#include <cstring>
#include <thread>
namespace deep {
namespace {
constexpr f32 S = .5f; constexpr u32 LAYERS = 3, DESKS = 4;
struct Cell { f32 x, y, z; u32 next[8]; u8 cost, layer; }; struct Box_ { f32 x, z, yaw, hx, hz, y0, y1; u32 flags; };
struct Desk { std::vector<f32> g; std::vector<u32> from, seen; u32 run = 0; struct H { f32 f; u32 n; }; std::vector<H> heap; std::vector<u32> line; std::atomic<bool> busy{false}; };
struct Bar { u32 door; std::vector<u32> cells; };
struct Grid {
    std::vector<Cell> c; std::vector<u32> at[LAYERS]; f32 x0 = 0, z0 = 0; i32 nx = 0, nz = 0; Desk desk[DESKS]; std::vector<Bar> bars; std::vector<u8> shut; bool made = false;
    u32 find(i32 i, i32 k, u32 l) const { return (u32)i < (u32)nx && (u32)k < (u32)nz ? at[l][size_t(k) * nx + i] : NONE; }
};
Grid G;
std::span<const Box_> stands() { static const auto f = pack::find("data/world.lfw"); if (!f || f.bytes.size() < 8) return {}; const u8* b = f.bytes.data(); u32 n = 0; memcpy(&n, b + 4, 4); if (n > 64 || 8 + size_t(n) * 8 > f.bytes.size()) return {}; size_t a = (8 + size_t(n) * 8 + 15) & ~size_t(15); for (u32 i = 0; i < n; i++) { u32 s = 0; memcpy(&s, b + 12 + i * 8, 4); if (a + s > f.bytes.size()) return {}; if (!memcmp(b + 8 + i * 8, "DWAL", 4)) return {(const Box_*)(b + a), s / sizeof(Box_)}; a = (a + s + 15) & ~size_t(15); } return {}; }
void make() {
    if (G.made) return; G.made = true; auto& P = patches(); if (P.empty()) return; f32 x1 = -1e9f, z1 = -1e9f; G.x0 = G.z0 = 1e9f; for (auto& p : P) { f32 rx = std::abs(p.c) * p.hx + std::abs(p.s) * p.hz, rz = std::abs(p.s) * p.hx + std::abs(p.c) * p.hz; G.x0 = std::min(G.x0, p.x - rx); x1 = std::max(x1, p.x + rx); G.z0 = std::min(G.z0, p.z - rz); z1 = std::max(z1, p.z + rz); }
    G.x0 = std::floor(G.x0) - 1; G.z0 = std::floor(G.z0) - 1; G.nx = i32((x1 - G.x0) / S) + 3; G.nz = i32((z1 - G.z0) / S) + 3; std::vector<f32> y(size_t(G.nx) * G.nz);
    for (u32 l = 0; l < LAYERS; l++) {
        std::fill(y.begin(), y.end(), -1e9f); G.at[l].assign(y.size(), NONE);
        for (auto& p : P) { if (p.layer != l + 1) continue; f32 rx = std::abs(p.c) * p.hx + std::abs(p.s) * p.hz, rz = std::abs(p.s) * p.hx + std::abs(p.c) * p.hz; i32 i0 = std::max(0, i32((p.x - rx - G.x0) / S)), i1 = std::min(G.nx - 1, i32((p.x + rx - G.x0) / S)), k0 = std::max(0, i32((p.z - rz - G.z0) / S)), k1 = std::min(G.nz - 1, i32((p.z + rz - G.z0) / S)); for (i32 k = k0; k <= k1; k++) for (i32 i = i0; i <= i1; i++) { f32 x = G.x0 + (i + .5f) * S, z = G.z0 + (k + .5f) * S; if (p.in(x, z, .02f)) { f32& o = y[size_t(k) * G.nx + i]; o = std::max(o, p.at(x, z)); } } }
        for (auto& b : stands()) { f32 c = std::cos(b.yaw), s = std::sin(b.yaw), r = std::hypot(b.hx, b.hz) + .5f; i32 i0 = std::max(0, i32((b.x - r - G.x0) / S)), i1 = std::min(G.nx - 1, i32((b.x + r - G.x0) / S)), k0 = std::max(0, i32((b.z - r - G.z0) / S)), k1 = std::min(G.nz - 1, i32((b.z + r - G.z0) / S)); for (i32 k = k0; k <= k1; k++) for (i32 i = i0; i <= i1; i++) { f32& o = y[size_t(k) * G.nx + i]; if (o < -1e8f || b.y1 < o + .4f || b.y0 > o + 1.6f) continue; f32 dx = G.x0 + (i + .5f) * S - b.x, dz = G.z0 + (k + .5f) * S - b.z; if (std::abs(dx * c - dz * s) < b.hx + .22f && std::abs(dx * s + dz * c) < b.hz + .22f) o = -1e9f; } }
        for (auto& v : voids()) if (v.walk && v.h < 1.4f) for (i32 k = std::max(0, i32((v.z - v.hz - G.z0) / S)); k <= std::min(G.nz - 1, i32((v.z + v.hz - G.z0) / S)); k++) for (i32 i = std::max(0, i32((v.x - v.hx - G.x0) / S)); i <= std::min(G.nx - 1, i32((v.x + v.hx - G.x0) / S)); i++) if (f32& o = y[size_t(k) * G.nx + i]; o > v.y0 - .5f && o < v.y0 + 1) o = -1e9f;   // too low to walk: only the player crawls there
        for (i32 k = 0; k < G.nz; k++) for (i32 i = 0; i < G.nx; i++) if (f32 h = y[size_t(k) * G.nx + i]; h > -1e8f) { G.at[l][size_t(k) * G.nx + i] = (u32)G.c.size(); Cell c{}; c.x = G.x0 + (i + .5f) * S; c.y = h; c.z = G.z0 + (k + .5f) * S; c.layer = (u8)l; c.cost = 10; G.c.push_back(c); }
    }
    static const int DX[8] = {1, 0, -1, 0, 1, -1, -1, 1}, DZ[8] = {0, 1, 0, -1, 1, 1, -1, -1}; auto near_ = [&](const Cell& c, i32 i, i32 k) { for (u32 q = 0; q < LAYERS; q++) { u32 l = (c.layer + q) % LAYERS; u32 n = G.find(i, k, l); if (n != NONE && std::abs(G.c[n].y - c.y) < .46f) return n; } return NONE; };
    for (auto& c : G.c) { i32 i = i32((c.x - G.x0) / S), k = i32((c.z - G.z0) / S); u32 have = 0; for (int q = 0; q < 8; q++) { c.next[q] = NONE; u32 n = near_(c, i + DX[q], k + DZ[q]); if (n == NONE) continue; have++; if (q >= 4 && (near_(c, i + DX[q], k) == NONE || near_(c, i, k + DZ[q]) == NONE)) continue; c.next[q] = n; } c.cost = have < 8 ? 17 : 10; }
    for (auto& d : G.desk) { d.g.resize(G.c.size()); d.from.resize(G.c.size()); d.seen.assign(G.c.size(), 0); d.heap.reserve(G.c.size() * 4); d.line.reserve(4096); } G.shut.assign(G.c.size(), 0);
    auto& D = farm::doors(); for (u32 n = 0; n < D.size(); n++) { if (D[n].name == "deeplift" || !below(D[n].at)) continue; Bar b; b.door = n; for (u32 q = 0; q < G.c.size(); q++) { auto& c = G.c[q]; if (std::abs(c.x - D[n].at.x) < .7f && std::abs(c.z - D[n].at.z) < .7f && std::abs(c.y + D[n].height * .5f - D[n].at.y) < 1.2f) b.cells.push_back(q); } if (!b.cells.empty()) G.bars.push_back(std::move(b)); }
    LOG("deep: %zu cells to walk on, %zu doors, %zu voids", G.c.size(), G.bars.size(), voids().size());
}
u32 cellNear(V3 p, f32 reach) { i32 i = i32((p.x - G.x0) / S), k = i32((p.z - G.z0) / S), R = std::clamp(i32(reach / S), 1, 12); u32 best = NONE; f32 bd = 1e9f; for (i32 r = 0; r <= R; r++) { for (i32 b = -r; b <= r; b++) for (i32 a = -r; a <= r; a++) { if (std::max(std::abs(a), std::abs(b)) != r) continue; for (u32 l = 0; l < LAYERS; l++) { u32 n = G.find(i + a, k + b, l); if (n == NONE) continue; auto& c = G.c[n]; f32 dy = std::abs(c.y - p.y); if (dy > 1.6f) continue; f32 d = sq(c.x - p.x) + sq(c.z - p.z) + dy * dy * 4; if (d < bd) { bd = d; best = n; } } } if (best != NONE && r > 0) break; } return best; }
}
void waysLocks() { if (G.c.empty()) return; auto& D = farm::doors(); for (auto& b : G.bars) { if (b.door >= D.size()) continue; u8 s = D[b.door].locked && !D[b.door].gone && D[b.door].open < .3f; for (u32 q : b.cells) G.shut[q] = s; } }   // once in a while, from the step
void waysMake() { make(); }
bool clear(V3 a, V3 b) { u32 n = cellNear(a, .6f); if (n == NONE) return false; f32 l = std::hypot(b.x - a.x, b.z - a.z); i32 m = std::clamp((i32)std::ceil(l / .24f), 1, 400); f32 y = G.c[n].y; u32 layer = G.c[n].layer; for (i32 q = 1; q <= m; q++) { f32 t = f32(q) / f32(m), x = mix(a.x, b.x, t), z = mix(a.z, b.z, t); i32 i = i32((x - G.x0) / S), k = i32((z - G.z0) / S); u32 c = NONE; for (u32 w = 0; w < LAYERS; w++) { u32 e = G.find(i, k, (layer + w) % LAYERS); if (e != NONE && std::abs(G.c[e].y - y) < .46f) { c = e; break; } } if (c == NONE || G.shut[c]) return false; y = G.c[c].y; layer = G.c[c].layer; } return std::abs(y - b.y) < 1.2f; }
V3 nearest(V3 p, f32 reach) { if (G.c.empty()) return p; u32 n = cellNear(p, reach); return n == NONE ? p : V3{G.c[n].x, G.c[n].y, G.c[n].z}; }
bool way(V3 from, V3 to, std::vector<V3>& out, f32) {
    out.clear(); if (G.c.empty()) return false; u32 s = cellNear(from, 3), e = cellNear(to, 3); if (s == NONE || e == NONE) return false; if (clear(from, to)) { if (out.size() < out.capacity() || out.capacity() == 0) out.push_back({to.x, G.c[e].y, to.z}); return true; }
    u32 k = 0; for (u32 tries = 0;; tries++) { bool no = false; if (G.desk[k].busy.compare_exchange_strong(no, true, std::memory_order_acquire)) break; k = (k + 1) % DESKS; if (tries > DESKS) std::this_thread::yield(); } auto& d = G.desk[k];
    if (++d.run == 0) { std::fill(d.seen.begin(), d.seen.end(), 0u); d.run = 1; } d.heap.clear(); auto less = [](const Desk::H& a, const Desk::H& b) { return a.f > b.f || (a.f == b.f && a.n > b.n); }; auto h = [&](u32 n) { return dist(V3{G.c[n].x, G.c[n].y, G.c[n].z}, V3{G.c[e].x, G.c[e].y, G.c[e].z}); }; auto push = [&](f32 f, u32 n) { if (d.heap.size() >= d.heap.capacity()) return; d.heap.push_back({f, n}); std::push_heap(d.heap.begin(), d.heap.end(), less); };
    d.g[s] = 0; d.from[s] = NONE; d.seen[s] = d.run; push(h(s), s); bool ok = false; u32 guard = 0;
    while (!d.heap.empty() && guard++ < 160000) { std::pop_heap(d.heap.begin(), d.heap.end(), less); auto t = d.heap.back(); d.heap.pop_back(); if (t.f > d.g[t.n] + h(t.n) + 1e-3f) continue; if (t.n == e) { ok = true; break; } auto& c = G.c[t.n]; for (int q = 0; q < 8; q++) { u32 n = c.next[q]; if (n == NONE || G.shut[n]) continue; f32 g = d.g[t.n] + (q < 4 ? S : S * 1.4142f) * (c.cost + G.c[n].cost) * .05f + std::abs(G.c[n].y - c.y) * .3f; if (d.seen[n] == d.run && d.g[n] <= g) continue; d.seen[n] = d.run; d.g[n] = g; d.from[n] = t.n; push(g + h(n), n); } }
    if (ok) { d.line.clear(); for (u32 n = e; n != NONE && d.line.size() < d.line.capacity(); n = d.from[n]) d.line.push_back(n); std::reverse(d.line.begin(), d.line.end()); auto pt = [&](size_t i) { auto& c = G.c[d.line[i]]; return V3{c.x, c.y, c.z}; }; size_t a = 0, m = d.line.size(), most = out.capacity() ? out.capacity() : 200; while (a + 1 < m && out.size() < most) { size_t best = a + 1; for (size_t b = a + 2, miss = 0; b < m && b < a + 70; b++) { if (std::abs(pt(b).y - pt(a).y) < .3f || b < a + 12 ? clear(pt(a), pt(b)) : false) best = b, miss = 0; else if (++miss > 5) break; } out.push_back(pt(best)); a = best; } }
    d.busy.store(false, std::memory_order_release); return ok && !out.empty();
}
}
