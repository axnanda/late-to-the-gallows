// The way for everybody who walks: 2 km x 2 km in cells of 1 m. Costs from slope, ground, water, trunks and the walls of the farm; every 8 m tile knows its connected parts (regions).
// A way is a quick search over regions, then an exact one inside that corridor, then pulled tight. Asked in one step, worked on by the workers during the rest of it, collected at the start of the next.
// Nothing here looks at the clock: the same questions give the same ways.
#include "inner.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include <atomic>
#include <thread>
namespace mind {
#include "farm_data.inc"
std::span<const FarmBox> boxes() { return farmBoxes; } std::span<const FarmDoor> doors() { return farmDoors; } std::span<const FarmPost> posts() { return farmPosts; } std::span<const FarmRoute> routes() { return farmRoutes; } std::span<const FarmCover> covers() { return farmCover; }
V3 spotAt(const char* id, V3 other) { for (auto& s : farmSpots) if (!strcmp(s.id, id)) return {s.x, YARD + s.y, s.z}; return other; } const FarmPost* postAt(const char* id) { for (auto& s : farmPosts) if (!strcmp(s.id, id)) return &s; return nullptr; }
f32 floorAt(f32 x, f32 z) { f32 h = land::height(x, z); if (std::abs(x + 80) > 90 || std::abs(z - 400) > 90) return h; for (auto& f : farmFloors) { f32 rx = x - f.x, rz = z - f.z, lx = rx * f.c - rz * f.s, lz = rx * f.s + rz * f.c; if (lx > f.x0 && lx < f.x1 && lz > f.z0 && lz < f.z1) return std::max(h, YARD + f.y); } return h; }

constexpr i32 N = 2048, T = 256, FN = 192, FX = -176 + 1024, FZ = 304 + 1024; constexpr u32 REG = 4, SLOTS = 1400, CONTEXTS = 4, WAYS = 160; constexpr u8 BLOCK = 0;
static std::vector<u8> base /* never changes in a mission but where walls fall */, cost, wide /* 0 = only for the slim */, reg /* part of its tile, 255 none */, open_ /* 1 = no cover */; static std::vector<u8> regs /* parts per tile */, tileCost; static std::vector<i8> offX, offZ; static std::vector<u8> link; // farm window: where one stands in the cell, which neighbours can be reached
static std::vector<u16> near_[(FN / 8) * (FN / 8)]; static std::vector<u8> fallen; static bool made; static f64 madeIn;
struct Blocker { f32 x, z, r; }; static std::vector<Blocker> blockers; struct Change { V3 p; f32 r; u8 what /* 0 off, 1 on, 2 wall gone */; }; static std::vector<Change> changes;
static const int DX[8] = {1, 0, 1, -1, -1, 0, -1, 1}, DZ[8] = {0, 1, 1, 1, 0, -1, -1, -1}; static const f32 LEN[8] = {1, 1, 1.4142f, 1.4142f, 1, 1, 1.4142f, 1.4142f};
static bool inside(i32 i, i32 j) { return (u32)i < (u32)N && (u32)j < (u32)N; } static i32 cellOf(f32 x) { return (i32)std::floor(x + 1024); } static u32 at(i32 i, i32 j) { return (u32)j * N + (u32)i; } static bool onFarm(i32 i, i32 j) { return (u32)(i - FX) < (u32)FN && (u32)(j - FZ) < (u32)FN; } static u32 fat(i32 i, i32 j) { return u32(j - FZ) * FN + u32(i - FX); }
static f32 px(i32 i, i32 j) { return f32(i) - 1023.5f + (onFarm(i, j) ? offX[fat(i, j)] / 254.f : 0); } static f32 pz(i32 i, i32 j) { return f32(j) - 1023.5f + (onFarm(i, j) ? offZ[fat(i, j)] / 254.f : 0); }

// ---- the farm's walls, exactly
static f32 roomAt(f32 x, f32 z, f32& ax, f32& az) { // metres to the nearest wall (below 0: inside), and the way out of it
    f32 best = 2.5f; ax = az = 0; i32 a = cellOf(x) - FX, b = cellOf(z) - FZ; if ((u32)a >= (u32)FN || (u32)b >= (u32)FN) return best;
    for (u16 k : near_[(b >> 3) * (FN / 8) + (a >> 3)]) { if (fallen[k]) continue; auto& q = farmBoxes[k]; f32 c = std::cos(q.yaw), s = std::sin(q.yaw), rx = x - q.x, rz = z - q.z, lx = rx * c - rz * s, lz = rx * s + rz * c, ex = std::abs(lx) - q.hx, ez = std::abs(lz) - q.hz; if (ex >= best || ez >= best) continue; f32 g, nx, nz;
        if (ex > 0 && ez > 0) { g = std::sqrt(ex * ex + ez * ez); nx = (lx < 0 ? -ex : ex) / g; nz = (lz < 0 ? -ez : ez) / g; } else if (ex > ez) { g = ex; nx = lx < 0 ? -1.f : 1.f; nz = 0; } else { g = ez; nx = 0; nz = lz < 0 ? -1.f : 1.f; } if (g < best) { best = g; ax = nx * c + nz * s; az = -nx * s + nz * c; } }
    return best;
}
static bool boxLine(const FarmBox& q, f32 x0, f32 z0, f32 dx, f32 dz, f32 r) { f32 c = std::cos(q.yaw), s = std::sin(q.yaw), rx = x0 - q.x, rz = z0 - q.z, l[2] = {rx * c - rz * s, rx * s + rz * c}, e[2] = {dx * c - dz * s, dx * s + dz * c}, h[2] = {q.hx + r, q.hz + r}, lo = 0, hi = 1; for (int k = 0; k < 2; k++) { if (std::abs(e[k]) < 1e-9f) { if (std::abs(l[k]) > h[k]) return false; } else { f32 p = (-h[k] - l[k]) / e[k], u = (h[k] - l[k]) / e[k]; lo = std::max(lo, std::min(p, u)); hi = std::min(hi, std::max(p, u)); } } return lo <= hi; }
static bool wallsClear(f32 x0, f32 z0, f32 x1, f32 z1, f32 r) { // a circle of radius r slides from here to there past the walls of the farm
    i32 a0 = (cellOf(std::min(x0, x1)) - FX) >> 3, a1 = (cellOf(std::max(x0, x1)) - FX) >> 3, b0 = (cellOf(std::min(z0, z1)) - FZ) >> 3, b1 = (cellOf(std::max(z0, z1)) - FZ) >> 3; a0 = std::max(a0, 0); b0 = std::max(b0, 0); a1 = std::min(a1, FN / 8 - 1); b1 = std::min(b1, FN / 8 - 1);
    for (i32 b = b0; b <= b1; b++) for (i32 a = a0; a <= a1; a++) for (u16 k : near_[b * (FN / 8) + a]) if (!fallen[k] && boxLine(farmBoxes[k], x0, z0, x1 - x0, z1 - z0, r)) return false; return true;
}
static bool floored(f32 x, f32 z) { for (auto& f : farmFloors) { f32 rx = x - f.x, rz = z - f.z, lx = rx * f.c - rz * f.s, lz = rx * f.s + rz * f.c; if (lx > f.x0 - .3f && lx < f.x1 + .3f && lz > f.z0 - .3f && lz < f.z1 + .3f) return true; } return false; }
static bool onYard(f32 x, f32 z) { return sq(x + 80) + sq(z - 400) < 60 * 60; }   // banks and steps beside the buildings: steep, but people get up there
static void farmCell(i32 i, i32 j) { // where to stand in it, what it costs. Doors: in the middle of the doorway
    u32 q = at(i, j), f = fat(i, j); f32 x0 = f32(i) - 1023.5f, z0 = f32(j) - 1023.5f, x = x0, z = z0, ax, az, g = roomAt(x, z, ax, az); for (int t = 0; t < 5 && g < .62f; t++) { f32 m = g < 0 ? std::min(.46f, .3f - g) : .2f, nx = clampf(x + ax * m, x0 - .46f, x0 + .46f), nz = clampf(z + az * m, z0 - .46f, z0 + .46f), bx, bz, h = roomAt(nx, nz, bx, bz); if (h <= g) break; g = h; x = nx; z = nz; ax = bx; az = bz; }
    u8 c = base[q]; if (floored(x0, z0)) c = 10; else if (c == BLOCK) c = g < 2.4f && base[q] == BLOCK && onYard(x0, z0) ? 24 : BLOCK; bool door = false; for (auto& d : farmDoors) if (cellOf(d.x) == i && cellOf(d.z) == j && d.y < 1.2f) { f32 h = roomAt(d.x, d.z, ax, az); if (h > .26f) { x = d.x; z = d.z; g = std::max(h, .3f); door = true; if (c != BLOCK) c = (u8)std::min(120, c + 40); } }
    offX[f] = (i8)clampf((x - x0) * 254, -127, 127); offZ[f] = (i8)clampf((z - z0) * 254, -127, 127); cost[q] = g < .28f ? BLOCK : c; wide[q] = g >= .52f || (door && g > .42f);
}
static void farmLinks(i32 i, i32 j) { u8 m = 0; u32 q = at(i, j); if (cost[q] != BLOCK) for (int k = 0; k < 8; k++) { i32 a = i + DX[k], b = j + DZ[k]; if (!inside(a, b) || cost[at(a, b)] == BLOCK) continue; if (wallsClear(px(i, j), pz(i, j), px(a, b), pz(a, b), .27f)) m |= u8(1 << k); } link[fat(i, j)] = m; }
static bool canGo(i32 i, i32 j, int k, bool big) { // from this cell to its neighbour k
    i32 a = i + DX[k], b = j + DZ[k]; if (!inside(a, b)) return false; u32 q = at(a, b); if (cost[q] == BLOCK || (big && !wide[q])) return false; if (onFarm(i, j) && onFarm(a, b)) return link[fat(i, j)] >> k & 1; if (DX[k] && DZ[k]) return cost[at(a, j)] != BLOCK && cost[at(i, b)] != BLOCK; return true;
}

// ---- the parts of a tile
static void flood(i32 ti, i32 tj) {
    u32 t = (u32)tj * T + (u32)ti; i32 i0 = ti * 8, j0 = tj * 8; for (i32 j = 0; j < 8; j++) memset(&reg[at(i0, j0 + j)], 255, 8); u32 n = 0, sum = 0, cells = 0; i32 st[64];
    for (i32 s = 0; s < 64; s++) { i32 i = i0 + (s & 7), j = j0 + (s >> 3); if (cost[at(i, j)] == BLOCK || reg[at(i, j)] != 255) continue; if (n >= REG) { reg[at(i, j)] = u8(REG - 1); continue; } i32 h = 0; st[h++] = s; reg[at(i, j)] = (u8)n; while (h) { i32 c = st[--h], x = i0 + (c & 7), z = j0 + (c >> 3); sum += cost[at(x, z)]; cells++; for (int k = 0; k < 8; k++) { i32 a = x + DX[k], b = z + DZ[k]; if (a < i0 || b < j0 || a >= i0 + 8 || b >= j0 + 8 || reg[at(a, b)] != 255 || !canGo(x, z, k, false)) continue; reg[at(a, b)] = (u8)n; st[h++] = (b - j0) * 8 + (a - i0); } } n++; }
    regs[t] = (u8)n; tileCost[t] = (u8)(cells ? sum / cells : 255);
}
static void stampBlockers(i32 i0, i32 j0, i32 i1, i32 j1) { for (auto& b : blockers) { f32 R = b.r + .28f; i32 a0 = std::max(i0, cellOf(b.x - R)), a1 = std::min(i1, cellOf(b.x + R)), c0 = std::max(j0, cellOf(b.z - R)), c1 = std::min(j1, cellOf(b.z + R)); for (i32 j = c0; j <= c1; j++) for (i32 i = a0; i <= a1; i++) { f32 d = sq(px(i, j) - b.x) + sq(pz(i, j) - b.z); if (d < R * R) cost[at(i, j)] = BLOCK; else if (d < sq(R + .3f)) wide[at(i, j)] = 0; } } }
static void again(f32 x, f32 z, f32 r) { // the grid round here is made anew
    i32 i0 = std::max(0, cellOf(x - r - 1)), i1 = std::min(N - 1, cellOf(x + r + 1)), j0 = std::max(0, cellOf(z - r - 1)), j1 = std::min(N - 1, cellOf(z + r + 1)); for (i32 j = j0; j <= j1; j++) for (i32 i = i0; i <= i1; i++) { if (onFarm(i, j)) farmCell(i, j); else { u32 q = at(i, j); cost[q] = base[q]; wide[q] = base[q] != BLOCK && base[q] != 251; if (base[q] == 251) cost[q] = 30; } }
    stampBlockers(i0, j0, i1, j1); for (i32 j = std::max(j0 - 1, 0); j <= std::min(j1 + 1, N - 1); j++) for (i32 i = std::max(i0 - 1, 0); i <= std::min(i1 + 1, N - 1); i++) if (onFarm(i, j)) farmLinks(i, j); for (i32 b = std::max(0, (j0 - 1) >> 3); b <= std::min(T - 1, (j1 + 1) >> 3); b++) for (i32 a = std::max(0, (i0 - 1) >> 3); a <= std::min(T - 1, (i1 + 1) >> 3); a++) flood(a, b);
}

// ---- a search
struct Mind_ { // one worker's desk
    std::vector<f32> g; std::vector<u32> from, seen; u32 run = 0, opened = 0, tilesOpened = 0; std::vector<f32> fg; std::vector<u32> ffrom; std::vector<u8> fdone; std::vector<u16> slot; std::vector<u32> tiles; struct H { f32 f; u32 n; }; std::vector<H> heap; std::vector<u32> cells; std::vector<V3> raw;
    void make() { g.resize(T * T * REG); from.resize(T * T * REG); seen.assign(T * T * REG, 0); fg.resize(SLOTS * 64); ffrom.resize(SLOTS * 64); fdone.resize(SLOTS * 64); slot.assign(T * T, 0xffff); tiles.reserve(SLOTS); heap.reserve(1 << 17); cells.reserve(16384); raw.reserve(16384); }
    void push(f32 f, u32 n) { if (heap.size() == heap.capacity()) return; heap.push_back({f, n}); std::push_heap(heap.begin(), heap.end(), [](const H& a, const H& b) { return a.f > b.f || (a.f == b.f && a.n > b.n); }); } H pop() { std::pop_heap(heap.begin(), heap.end(), [](const H& a, const H& b) { return a.f > b.f || (a.f == b.f && a.n > b.n); }); H h = heap.back(); heap.pop_back(); return h; }
};
struct Ask { V3 a, b; f32 r = .3f; bool quiet = false; u16 life = 0; u8 state = 0 /* 0 free, 1 waits, 2 worked on, 3 done */; }; static Way ways[WAYS]; static Ask asks[WAYS]; static Mind_ desk[CONTEXTS]; static std::vector<u32> queue; static std::atomic<u32> desks[CONTEXTS]; /* 0 empty, 1 waits for a worker, 2 is searched, 3 done */ static u32 going[CONTEXTS], goingN, goingFor;
static bool freeNear(V3 p, f32 r, i32& oi, i32& oj) { i32 i = cellOf(p.x), j = cellOf(p.z); f32 best = 1e9f; bool ok = false; for (i32 k = 0; k <= 5 && !ok; k++) for (i32 b = -k; b <= k; b++) for (i32 a = -k; a <= k; a++) { if (std::max(std::abs(a), std::abs(b)) != k) continue; i32 x = i + a, z = j + b; if (!inside(x, z) || cost[at(x, z)] == BLOCK || (r > .45f && !wide[at(x, z)])) continue; if (onFarm(x, z) && k <= 2 && !wallsClear(p.x, p.z, px(x, z), pz(x, z), .02f)) continue; f32 d = sq(px(x, z) - p.x) + sq(pz(x, z) - p.z); if (d < best) { best = d; oi = x; oj = z; ok = true; } } return ok; }
static bool lineOk(f32 x0, f32 z0, f32 x1, f32 z1, bool big, f32 most) { // straight over the grid: nothing blocked, nothing dearer than `most`
    f32 dx = x1 - x0, dz = z1 - z0, l = std::sqrt(dx * dx + dz * dz); if (l < 1e-3f) return true; i32 n = (i32)std::ceil(l / .35f); for (i32 k = 1; k <= n; k++) { f32 t = f32(k) / f32(n); i32 i = cellOf(x0 + dx * t), j = cellOf(z0 + dz * t); if (!inside(i, j)) return false; u32 q = at(i, j); if (cost[q] == BLOCK || (big && !wide[q])) { if (!onFarm(i, j) || big) return false; f32 a, b; if (base[q] == BLOCK || roomAt(x0 + dx * t, z0 + dz * t, a, b) < .28f) return false; bool hit = false; for (auto& bl : blockers) if (sq(bl.x - x0 - dx * t) + sq(bl.z - z0 - dz * t) < sq(bl.r + .28f)) hit = true; if (hit) return false; } else if (cost[q] > most) return false; }
    if (std::max(x0, x1) > FX - 1024 && std::min(x0, x1) < FX - 1024 + FN && std::max(z0, z1) > FZ - 1024 && std::min(z0, z1) < FZ - 1024 + FN) return wallsClear(x0, z0, x1, z1, big ? .5f : .27f); return true;
}
static f32 step(u32 q, bool quiet) { f32 c = cost[q] * .1f; if (quiet && open_[q]) c *= 2.6f; return c; }
static bool search(Mind_& D, const Ask& A, Way& w) {
    i32 si, sj, gi, gj; bool big = A.r > .45f; w.pts.clear(); if (!freeNear(A.a, A.r, si, sj) || !freeNear(A.b, A.r, gi, gj)) return false;
    if (lineOk(A.a.x, A.a.z, A.b.x, A.b.z, big, A.quiet ? 13.f : 26.f)) { w.pts.push_back(A.b); w.pts[0].y = floorAt(A.b.x, A.b.z); return true; }
    // over regions
    auto node = [&](i32 i, i32 j) { return ((u32)(j >> 3) * T + (u32)(i >> 3)) * REG + reg[at(i, j)]; }; u32 S = node(si, sj), G = node(gi, gj); D.run++; D.heap.clear(); f32 gx = f32(gi >> 3), gz = f32(gj >> 3); auto h = [&](u32 t) { f32 dx = std::abs(f32(t % T) - gx), dz = std::abs(f32(t / T) - gz); return (std::max(dx, dz) + .4142f * std::min(dx, dz)) * 8 * 1.35f; };
    D.g[S] = 0; D.from[S] = NONE; D.seen[S] = D.run; D.push(h(S / REG), S); bool ok = false; u32 guard = 0;
    while (!D.heap.empty() && guard++ < 60000) { D.tilesOpened++; auto e = D.pop(); u32 n = e.n, t = n / REG; if (e.f > D.g[n] + h(t) + 1e-3f) continue; if (n == G) { ok = true; break; } i32 i0 = i32(t % T) * 8, j0 = i32(t / T) * 8; u8 r = u8(n % REG); u32 done[12]; u32 dn = 0;
        auto look = [&](i32 i, i32 j, int k) { if (reg[at(i, j)] != r || !canGo(i, j, k, big)) return; u32 m = node(i + DX[k], j + DZ[k]); if (m == n) return; for (u32 q = 0; q < dn; q++) if (done[q] == m) return; if (dn < 12) done[dn++] = m; f32 c = (tileCost[t] + tileCost[m / REG]) * .05f, cc = LEN[k] * 8 * c; if (A.quiet && open_[at(i + DX[k], j + DZ[k])]) cc *= 2.2f; f32 g = D.g[n] + cc; if (D.seen[m] == D.run && D.g[m] <= g) return; D.seen[m] = D.run; D.g[m] = g; D.from[m] = n; D.push(g + h(m / REG), m); };
        for (i32 k = 0; k < 8; k++) { look(i0 + 7, j0 + k, 0); look(i0 + k, j0 + 7, 1); look(i0, j0 + k, 4); look(i0 + k, j0, 5); } look(i0 + 7, j0 + 7, 2); look(i0, j0 + 7, 3); look(i0, j0, 6); look(i0 + 7, j0, 7); }
    if (!ok) return false;
    // the corridor: those tiles and their neighbours
    D.tiles.clear(); for (int round = 0; round < 2; round++) for (u32 n = G; n != NONE; n = D.from[n]) { i32 ti = i32(n / REG % T), tj = i32(n / REG / T); for (i32 b = -round; b <= round; b++) for (i32 a = -round; a <= round; a++) { i32 x = ti + a, z = tj + b; if ((u32)x >= (u32)T || (u32)z >= (u32)T) continue; u32 t = (u32)z * T + (u32)x; if (D.slot[t] != 0xffff || D.tiles.size() >= SLOTS) continue; D.slot[t] = (u16)D.tiles.size(); D.tiles.push_back(t); } }
    u32 used = (u32)D.tiles.size() * 64; for (u32 k = 0; k < used; k++) { D.fg[k] = 1e30f; D.fdone[k] = 0; } auto idx = [&](i32 i, i32 j) -> u32 { u16 s = D.slot[(u32)(j >> 3) * T + (u32)(i >> 3)]; return s == 0xffff ? NONE : u32(s) * 64 + u32((j & 7) * 8 + (i & 7)); };
    auto fh = [&](i32 i, i32 j) { f32 dx = std::abs(f32(i - gi)), dz = std::abs(f32(j - gj)); return (std::max(dx, dz) + .4142f * std::min(dx, dz)) * 1.3f; }; D.heap.clear(); u32 s0 = idx(si, sj); D.fg[s0] = 0; D.ffrom[s0] = NONE; D.push(fh(si, sj), at(si, sj)); ok = false;
    while (!D.heap.empty()) { D.opened++; auto e = D.pop(); i32 i = i32(e.n % N), j = i32(e.n / N); u32 n = idx(i, j); if (D.fdone[n]) continue; D.fdone[n] = 1; if (i == gi && j == gj) { ok = true; break; } for (int k = 0; k < 8; k++) { if (!canGo(i, j, k, big)) continue; i32 a = i + DX[k], b = j + DZ[k]; u32 m = idx(a, b); if (m == NONE || D.fdone[m]) continue; f32 g = D.fg[n] + LEN[k] * .5f * (step(e.n, A.quiet) + step(at(a, b), A.quiet)); if (g >= D.fg[m]) continue; D.fg[m] = g; D.ffrom[m] = e.n; D.push(g + fh(a, b), at(a, b)); } }
    D.cells.clear(); if (ok) for (u32 q = at(gi, gj); q != NONE && D.cells.size() < D.cells.capacity(); q = D.ffrom[idx(i32(q % N), i32(q / N))]) D.cells.push_back(q); for (u32 t : D.tiles) D.slot[t] = 0xffff; if (!ok) return false;
    // pulled tight, but not across what the search went round because it is dear
    D.raw.clear(); D.raw.push_back(A.a); for (size_t k = D.cells.size(); k-- > 0;) { i32 i = i32(D.cells[k] % N), j = i32(D.cells[k] / N); D.raw.push_back({px(i, j), 0, pz(i, j)}); } if (lineOk(D.raw.back().x, D.raw.back().z, A.b.x, A.b.z, big, 255)) D.raw.push_back(A.b);
    size_t a = 0, n = D.raw.size(); while (a + 1 < n) { size_t best = a + 1; f32 most = 0; auto dear = [&](size_t k) { i32 i = cellOf(D.raw[k].x), j = cellOf(D.raw[k].z); return inside(i, j) ? f32(cost[at(i, j)]) : 0.f; }; most = std::max(dear(a), dear(a + 1)) + 4; size_t miss = 0; for (size_t b = a + 2; b < n && b < a + 60; b++) { most = std::max(most, dear(b) + 4); if (lineOk(D.raw[a].x, D.raw[a].z, D.raw[b].x, D.raw[b].z, big, most)) { best = b; miss = 0; } else if (++miss > 6) break; } V3 p = D.raw[best]; p.y = floorAt(p.x, p.z); if (w.pts.size() < w.pts.capacity()) w.pts.push_back(p); a = best; }
    return !w.pts.empty();
}

// Long searches are `later` work: a wait() anywhere else on the main thread must never pick one up. The step in which a way is ready is counted, not measured; what no worker has begun by then is done here.
static void searchAt(u32 q) { u32 posted = 1; if (!desks[q].compare_exchange_strong(posted, 2, std::memory_order_acq_rel)) return; u32 i = going[q]; ways[i].found = search(desk[q], asks[i], ways[i]); desks[q].store(3, std::memory_order_release); }
static void allDone() { for (u32 q = 0; q < goingN; q++) { searchAt(q); while (desks[q].load(std::memory_order_acquire) != 3) std::this_thread::yield(); desks[q].store(0, std::memory_order_relaxed); } }

// ---- making the grid
static void makeBase() {
    base.assign(N * N, 10); open_.assign(N * N, 0); jobs::each(N / 16, 1, [&](u32 from, u32 to) { std::vector<f32> h((N + 1) * 2); std::vector<forest::Tree> trees; trees.reserve(256);
        for (u32 band = from; band < to; band++) { i32 j0 = (i32)band * 16; f32 *lo = h.data(), *hi = h.data() + N + 1; for (i32 i = 0; i <= N; i++) hi[i] = land::height(f32(i - 1024), f32(j0 - 1024)); land::Spot sp[N / 2 + 1]; for (i32 j = j0; j < j0 + 16; j++) { std::swap(lo, hi); for (i32 i = 0; i <= N; i++) hi[i] = land::height(f32(i - 1024), f32(j + 1 - 1024)); if (!(j & 1)) for (i32 i = 0; i < N / 2; i++) sp[i] = land::spot(f32(i * 2) - 1023, f32(j) - 1023);
            for (i32 i = 0; i < N; i++) { f32 gx = (lo[i + 1] + hi[i + 1] - lo[i] - hi[i]) * .5f, gz = (hi[i] + hi[i + 1] - lo[i] - lo[i + 1]) * .5f, g = gx * gx + gz * gz; auto& s = sp[i >> 1]; f32 c = 10 + g * 90 + (g > .49f ? 100.f : 0.f); switch (s.kind) { case land::Asphalt: case land::Gravel: case land::Boards: c -= 1; break; case land::Mud: c += 5; break; case land::Rock: c += 3; break; default: break; } if (s.road > .5f) c -= 1; if (s.water > .1f) c += 14 + s.water * 60; u32 q = at(i, j); base[q] = g > 1.32f || s.water > 1.1f ? BLOCK : (u8)clampf(c, 6, 240); open_[q] = s.kind == land::Field || s.kind == land::Grass || s.kind == land::Asphalt || s.kind == land::Gravel || s.road > .3f; } } } });
    // trunks: 251 marks a cell where only the slim get by
    jobs::each(64, 1, [&](u32 from, u32 to) { std::vector<forest::Tree> trees; trees.reserve(4096); for (u32 r = from; r < to; r++) for (i32 c = 0; c < 64; c++) { f32 x0 = f32(c * 32 - 1024), z0 = f32((i32)r * 32 - 1024); forest::near({x0 + 16, 300, z0 + 16}, 23, trees); for (auto& t : trees) { if (t.p.x < x0 || t.p.z < z0 || t.p.x >= x0 + 32 || t.p.z >= z0 + 32 || t.radius < .05f) continue; f32 R = t.radius + .28f; for (i32 j = std::max(cellOf(z0), cellOf(t.p.z - R)); j <= std::min(cellOf(z0) + 31, cellOf(t.p.z + R)); j++) for (i32 i = std::max(cellOf(x0), cellOf(t.p.x - R)); i <= std::min(cellOf(x0) + 31, cellOf(t.p.x + R)); i++) { f32 d = std::sqrt(sq(f32(i) - 1023.5f - t.p.x) + sq(f32(j) - 1023.5f - t.p.z)); u8& b = base[at(i, j)]; if (d < R) b = BLOCK; else if (d < R + .25f && b != BLOCK) b = 251; } } } });
    for (i32 k = 0; k < N; k++) base[at(k, 0)] = base[at(k, N - 1)] = base[at(0, k)] = base[at(N - 1, k)] = BLOCK;
}
static void farmBuckets() { for (auto& v : near_) v.clear(); fallen.assign(std::size(farmBoxes), 0); for (size_t k = 0; k < std::size(farmBoxes); k++) { auto& q = farmBoxes[k]; if ((q.flags & 1) || q.y1 < .75f) { fallen[k] = 1; /* doors, sills, steps */ continue; } f32 R = std::sqrt(q.hx * q.hx + q.hz * q.hz) + 3; i32 a0 = std::max(0, (cellOf(q.x - R) - FX) >> 3), a1 = std::min(FN / 8 - 1, (cellOf(q.x + R) - FX) >> 3), b0 = std::max(0, (cellOf(q.z - R) - FZ) >> 3), b1 = std::min(FN / 8 - 1, (cellOf(q.z + R) - FZ) >> 3); for (i32 b = b0; b <= b1; b++) for (i32 a = a0; a <= a1; a++) near_[b * (FN / 8) + a].push_back((u16)k); } }
void navStart() {
    allDone(); goingN = 0; f64 t = clk::now(); if (base.empty()) { offX.resize(FN * FN); offZ.resize(FN * FN); link.resize(FN * FN); wide.resize(N * N); reg.resize(N * N); regs.resize(T * T); tileCost.resize(T * T); blockers.reserve(512); changes.reserve(512); queue.reserve(WAYS); for (auto& d : desk) d.make(); for (auto& w : ways) w.pts.reserve(256); makeBase(); }
    farmBuckets(); blockers.clear(); changes.clear(); queue.clear(); goingN = goingFor = 0; for (u32 i = 0; i < WAYS; i++) { asks[i] = {}; ways[i].pts.clear(); ways[i].ready = ways[i].found = false; } cost = base; for (u32 q = 0; q < N * N; q++) { wide[q] = base[q] != BLOCK && base[q] != 251; if (base[q] == 251) cost[q] = 30; }
    // trunks of the first plan inside houses and yard do not count: the walls decide there
    jobs::each(FN, 8, [](u32 a, u32 b) { for (u32 j = a; j < b; j++) for (i32 i = 0; i < FN; i++) farmCell(FX + i, FZ + (i32)j); }); jobs::each(FN, 8, [](u32 a, u32 b) { for (u32 j = a; j < b; j++) for (i32 i = 0; i < FN; i++) farmLinks(FX + i, FZ + (i32)j); }); jobs::each(T, 8, [](u32 a, u32 b) { for (u32 j = a; j < b; j++) for (i32 i = 0; i < T; i++) flood(i, (i32)j); });
    made = true; madeIn = clk::now() - t;
}
f64 navSeconds() { return madeIn; } void navCount(u32& cells, u32& tiles) { cells = tiles = 0; for (auto& d : desk) { cells += d.opened; tiles += d.tilesOpened; d.opened = d.tilesOpened = 0; } }
void navBegin() { // a batch of long ways has three steps of time, a short one a single step: counted, not measured
    if (goingFor > 1) { goingFor--; return; } goingFor = 0; allDone(); for (u32 k = 0; k < goingN; k++) { u32 i = going[k]; if (asks[i].state == 2) { asks[i].state = 3; ways[i].ready = true; } else if (asks[i].state == 4) asks[i].state = 0; } goingN = 0;
    for (auto& c : changes) { if (c.what == 1) { if (blockers.size() < blockers.capacity()) blockers.push_back({c.p.x, c.p.z, c.r}); } else if (c.what == 0) { size_t best = blockers.size(); f32 d = .25f; for (size_t k = 0; k < blockers.size(); k++) { f32 e = sq(blockers[k].x - c.p.x) + sq(blockers[k].z - c.p.z); if (e < d) { d = e; best = k; } } if (best < blockers.size()) blockers.erase(blockers.begin() + (std::ptrdiff_t)best); } else { bool any = false; for (size_t k = 0; k < std::size(farmBoxes); k++) { auto& q = farmBoxes[k]; if (fallen[k] || sq(q.x - c.p.x) + sq(q.z - c.p.z) > sq(c.r + q.hx)) continue; f32 cs = std::cos(q.yaw), s = std::sin(q.yaw), rx = c.p.x - q.x, rz = c.p.z - q.z; if (std::abs(rx * cs - rz * s) < q.hx + .3f && std::abs(rx * s + rz * cs) < q.hz + .5f && q.y0 + YARD < c.p.y + .8f) { fallen[k] = 1; any = true; } } if (!any) continue; } again(c.p.x, c.p.z, c.r + 1.5f); } changes.clear();
}
void navEnd() { if (goingFor) return; goingN = 0; f32 far_ = 0; size_t k = 0; while (k < queue.size() && goingN < CONTEXTS) { u32 i = queue[k]; if (asks[i].state != 1) { k++; continue; } f32 d = dist(flat(asks[i].a), flat(asks[i].b)); if (goingN && far_ + d > 700) break; far_ += d; asks[i].state = 2; going[goingN++] = i; k++; } queue.erase(queue.begin(), queue.begin() + (std::ptrdiff_t)k); goingFor = !goingN ? 0 : far_ > 250 ? 10 : far_ > 60 ? 5 : 2; for (u32 q = 0; q < goingN; q++) { desks[q].store(1, std::memory_order_release); if (jobs::workers() > 1) jobs::later([q] { searchAt(q); }); } }
// ---- the door
u32 findWay(V3 a, V3 b, f32 r, bool quiet) { for (u32 i = 0; i < WAYS; i++) if (!asks[i].state) { auto& q = asks[i]; q.life = u16((q.life + 1) & 0x3fff); q.a = a; q.b = b; q.r = r; q.quiet = quiet; q.state = 1; ways[i].ready = ways[i].found = false; ways[i].pts.clear(); queue.push_back(i); return u32(q.life) << 16 | i; } return NONE; }
static i32 slotOf(u32 h) { u32 i = h & 0xffff; return h == NONE || i >= WAYS || asks[i].life != h >> 16 || !asks[i].state || asks[i].state == 4 ? -1 : (i32)i; }
const Way* way(u32 h) { i32 i = slotOf(h); return i < 0 ? nullptr : &ways[i]; } /* not ready: still thinking; null: no such question */
void dropWay(u32 h) { i32 i = slotOf(h); if (i < 0) return; if (asks[i].state == 2) { asks[i].state = 4; return; } if (asks[i].state == 1) for (size_t k = 0; k < queue.size(); k++) if (queue[k] == (u32)i) { queue.erase(queue.begin() + (std::ptrdiff_t)k); break; } asks[i].state = 0; }
bool openLine(V3 a, V3 b, f32 r) { return !made || lineOk(a.x, a.z, b.x, b.z, r > .45f, 60); }
void blockWay(V3 p, f32 r, bool on) { if (changes.size() < changes.capacity()) changes.push_back({p, r, u8(on)}); } void wallGone(V3 p, f32 r) { if (changes.size() < changes.capacity()) changes.push_back({p, r, 2}); }
bool stands(f32 x, f32 z) { i32 i = cellOf(x), j = cellOf(z); return !made || (inside(i, j) && cost[at(i, j)] != BLOCK); } f32 cellCost(f32 x, f32 z) { i32 i = cellOf(x), j = cellOf(z); return !made ? 10.f : inside(i, j) ? cost[at(i, j)] : 0.f; }
V3 standAt(V3 p, f32 r) { i32 i, j; if (!made || (stands(p.x, p.z) && lineOk(p.x, p.z, p.x, p.z, r > .45f, 255)) || !freeNear(p, r, i, j)) return {p.x, floorAt(p.x, p.z), p.z}; f32 x = px(i, j), z = pz(i, j); return {x, floorAt(x, z), z}; }
}
