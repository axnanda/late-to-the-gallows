// The wood for the game: who stands where, what hides whom, where it rustles. Quick grids on the processor; the picture is made in forest_draw.cpp from the same plants.
#include "wood.h"
#include "../land/land.h"
#include "../farm/farm.h"
#include "../farm/extra.h"
#include "../core/jobs.h"
#include <algorithm>
namespace forest {
static Wood S; Wood& wood() { return S; }
static std::vector<Tree> T; static Tree none;
static constexpr u32 TG = 256; static constexpr f32 TC = 8;                          // trunks in squares of 8 m; a trunk is listed in every square it touches
static std::vector<u32> tAt, tId;
static constexpr u32 VG = 1024; static constexpr f32 VC = 2;                         // brush in squares of 2 m
static std::vector<u8> veil, veilTop, crownLo, crownTop;                             // share of a view lost per metre (/400), height it reaches (/20 m); 4 m: where the crowns begin and end above the ground (/8 m)
static std::vector<u8> brushIn;                                      // shrubs, two numbers for each square (forest_brush.cpp)
struct Log { V3 a, b; f32 r; }; static std::vector<Log> logs; static std::vector<u32> lAt, lId;
struct Was { u32 at; u8 is; u8 which; }; static std::vector<Was> was;                       // brush and roof as they were before trees fell
static constexpr const char* SPECIES[] = {"hemlock", "spruce", "fir", "pine", "birch", "graybirch", "beech", "oak", "yellowbirch", "aspen", "ash", "tamarack", "apple", "snag", "redmaple", "sugarmaple", "low"};
static u32 cellOf(f32 v, f32 c, u32 n) { i32 i = (i32)std::floor((v + HALF) / c); return (u32)std::clamp(i, 0, (i32)n - 1); }
template <class F> static void lists(u32 count, u32 n, f32 c, std::vector<u32>& at, std::vector<u32>& id, F box) { // counting sort into squares
    at.assign(n * n + 1, 0); auto each = [&](auto f) { for (u32 i = 0; i < count; i++) { f32 x0, z0, x1, z1; box(i, x0, z0, x1, z1); u32 a = cellOf(x0, c, n), b = cellOf(x1, c, n), d = cellOf(z0, c, n), e = cellOf(z1, c, n); for (u32 j = d; j <= e; j++) for (u32 k = a; k <= b; k++) f(j * n + k, i); } };
    each([&](u32 q, u32) { at[q + 1]++; }); for (u32 q = 0; q < n * n; q++) at[q + 1] += at[q]; id.resize(at[n * n]); std::vector<u32> w(at.begin(), at.end() - 1); each([&](u32 q, u32 i) { id[w[q]++] = i; });
}
void load() {
    if (S.loaded) return; auto f = pack::find("data/forest-place.bin"); if (!f) { WARN("no wood: data/forest-place.bin is missing"); return; }
    u32 h[4]; memcpy(h, f.bytes.data(), 16); auto rows = std::span((const Row*)(f.bytes.data() + 16), h[1] + h[2]); auto dead = std::span((const DeadRow*)(f.bytes.data() + 16 + rows.size_bytes()), h[3]); S.trees = h[1]; S.low = h[2]; S.dead = h[3];
    if (auto v = pack::find("data/forest-mesh.bin")) { u32 n; memcpy(&n, v.bytes.data() + 4, 4); S.variants.resize(n); for (u32 i = 0; i < n; i++) memcpy(&S.variants[i], v.bytes.data() + 16 + i * 68, sizeof(Variant)); } else S.variants.assign(64, {15, 6, 3, .15f, 0});
    S.floorKeep = pack::find("data/forest-floor.bin"); S.floor = S.floorKeep.bytes; S.plants.resize(rows.size() + dead.size()); T.resize(S.trees);
    // plants keep the order of the file (the ids of the trees) but the file is sorted by cell for both groups
    jobs::each((u32)rows.size(), 4096, [&](u32 from, u32 to) { for (u32 i = from; i < to; i++) { auto& r = rows[i]; auto& p = S.plants[i]; auto& v = S.variants[std::min<size_t>(r.variant, S.variants.size() - 1)]; f32 s = r.s / 8192.f, y = r.y / 64.f; p.p = {r.x / 31.25f, y, r.z / 31.25f}; p.s = s;
        p.a = r.yaw | u32(r.girth) << 8 | u32(r.lean) << 16 | u32(r.dir) << 24; static const f32 LEFT[17] = {1, 1, 1, 1, .7f, .7f, .85f, .92f, .6f, .75f, 1, .9f, .6f, 1, .55f, .5f, 1};   // the place file stands at the 18th of October; a week of wind later maples and birches are nearly bare, oaks and young beeches hold on
        p.b = r.bow | u32(r.keep * LEFT[std::min<u32>(r.species, 16)]) << 8 | u32(r.variant) << 16; p.tint = r.red | u32(r.green) << 8 | u32(r.blue) << 16 | 255u << 24; p.c = (hash32(i) & 255) | 255u << 8 | u32(r.biome) << 24;
        if (i < S.trees) { auto& t = T[i]; t = {}; t.id = i; t.p = p.p; t.radius = std::max(.03f, r.radius / 1000.f) * 1.05f; t.height = v.H * s; t.crown = v.R * s; t.kind = r.species; t.evergreen = r.species <= 3; t.standing = true; t.lean = r.lean / 255.f; } } });
    // logs, stumps, slash
    logs.clear(); for (u32 i = 0; i < dead.size(); i++) { auto& d = dead[i]; auto& p = S.plants[rows.size() + i]; f32 s = d.s / 8192.f, hh = d.h / 255.f, age = d.age / 255.f, moss = d.moss / 255.f, yaw = d.yaw * (TAU / 256); p.p = {d.x / 31.25f, d.y / 64.f, d.z / 31.25f}; p.s = s;
        // which model: 46 birch, bark, bare, mossy, rot, hollow, thrownA, thrownB, slash, cut, cutOld, cutBig
        u32 k = d.type == 2 ? 8 : d.type == 1 ? (d.biome == 10 || age < .35f ? (hh < .25f ? 11 : 9) : 10) : d.thrown ? (hh < .5f ? 6 : 7) : age > .8f ? (hh < .4f ? 4 : 3) : age > .5f ? (hh < .3f ? 5 : moss > .35f ? 3 : 2) : hh < .3f ? 0 : age > .3f ? 2 : 1; f32 g = .8f + .4f * hh, pale = .85f + .3f * hh; u32 c = (u32)(127.5f * pale);
        p.p.y += d.up / 100.f; p.a = d.yaw | u32(g * 100) << 8; p.b = 255u << 8 | (46 + k) << 16; p.tint = c | c << 8 | c << 16 | 255u << 24; p.c = (hash32(i * 7 + 1) & 255) | 255u << 8 | u32(d.biome) << 24;
        static const f32 L[] = {6.5f, 7.5f, 6.6f, 6.8f, 5.6f, 4.6f, 13, 12.5f}, R[] = {.125f, .17f, .15f, .2f, .22f, .27f, .19f, .17f}; V3 q = p.p, ax{std::cos(yaw), 0, -std::sin(yaw)}; if (d.type == 0) logs.push_back({q - ax * (L[k] * s * .5f) + V3{0, R[k] * s * .7f, 0}, q + ax * (L[k] * s * .5f) + V3{0, R[k] * s * .7f, 0}, R[k] * s * g}); else if (d.type == 1) logs.push_back({q, q + V3{0, .4f * s, 0}, .26f * s}); }
    // where the compound was built the trees came down; they keep their numbers, a hand high and under the ground
    if (auto clear = farm::clearings(); !clear.empty()) { f32 x0 = 1e9f, x1 = -1e9f, z0 = 1e9f, z1 = -1e9f; for (auto& c : clear) { f32 R = c.hx + c.hz; x0 = std::min(x0, c.x - R); x1 = std::max(x1, c.x + R); z0 = std::min(z0, c.z - R); z1 = std::max(z1, c.z + R); } u32 n = 0; auto cleared = [&](V3 p) { if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) return false; for (auto& c : clear) if (c.has(p.x, p.z)) return true; return false; };
        for (u32 i = 0; i < S.plants.size(); i++) { auto& p = S.plants[i]; if (!cleared(p.p)) continue; p.s = .01f; p.p.y -= 1.5f; if (i < S.trees) { auto& t = T[i]; t.p.y = p.p.y; t.radius = .02f; t.height = .1f; t.crown = .02f; } n++; } std::erase_if(logs, [&](const Log& l) { return cleared((l.a + l.b) * .5f); }); LOG("wood: %u plants gave way to the compound", n); }
    // cells of 32 m
    S.cells.assign(GN * GN, {}); auto put = [&](u32 from, u32 to, bool low) { for (u32 i = from; i < to; i++) { auto& p = S.plants[i]; auto& c = S.cells[cellOf(p.p.z + .004f, CELL, GN) * GN + cellOf(p.p.x + .004f, CELL, GN)]; u32& n = low ? c.low : c.trees; u32& a = low ? c.firstLow : c.first; if (!n) a = i; n = i - a + 1; } };
    std::vector<Plant> low(S.plants.begin() + S.trees, S.plants.end()); auto key = [](const Plant& p) { return cellOf(p.p.z + .004f, CELL, GN) * GN + cellOf(p.p.x + .004f, CELL, GN); }; std::stable_sort(low.begin(), low.end(), [&](auto& a, auto& b) { return key(a) < key(b); }); std::copy(low.begin(), low.end(), S.plants.begin() + S.trees);
    for (u32 i = 1; i < S.trees; i++) if (key(S.plants[i]) < key(S.plants[i - 1])) { WARN("the wood is not sorted by cells"); break; }
    put(0, S.trees, false); put(S.trees, (u32)S.plants.size(), true);
    lists(S.trees, TG, TC, tAt, tId, [&](u32 i, f32& x0, f32& z0, f32& x1, f32& z1) { auto& t = T[i]; f32 r = t.radius + .05f; x0 = t.p.x - r; x1 = t.p.x + r; z0 = t.p.z - r; z1 = t.p.z + r; });
    lists((u32)logs.size(), TG, TC, lAt, lId, [&](u32 i, f32& x0, f32& z0, f32& x1, f32& z1) { auto& l = logs[i]; x0 = std::min(l.a.x, l.b.x) - l.r; x1 = std::max(l.a.x, l.b.x) + l.r; z0 = std::min(l.a.z, l.b.z) - l.r; z1 = std::max(l.a.z, l.b.z) + l.r; });
    // brush: what stands low takes from the view what its outline covers
    std::vector<f32> v(VG * VG, 0.f); veilTop.assign(VG * VG, 0); for (u32 i = S.trees; i < S.trees + S.low; i++) { auto& p = S.plants[i]; auto& q = S.variants[std::min<size_t>((p.b >> 16) & 255, S.variants.size() - 1)]; f32 R = std::max(.4f, q.R * p.s), H = q.H * p.s, keep = ((p.b >> 8) & 255) / 255.f, dense = 2 * R * std::min(H, 2.f) * (.05f + .12f * keep);
        u32 a = cellOf(p.p.x - R, VC, VG), b = cellOf(p.p.x + R, VC, VG), c = cellOf(p.p.z - R, VC, VG), d = cellOf(p.p.z + R, VC, VG); f32 k = dense / f32((b - a + 1) * (d - c + 1)) / (VC * VC * 2); for (u32 z = c; z <= d; z++) for (u32 x = a; x <= b; x++) { v[z * VG + x] += k; auto& t = veilTop[z * VG + x]; t = (u8)std::max<f32>(t, std::min(255.f, H * 20)); } }
    veil.resize(VG * VG); for (u32 i = 0; i < VG * VG; i++) { if (S.floor.size() >= VG * VG * 4) { u32 b = S.floor[i * 4], open = S.floor[i * 4 + 1]; if (b == 11 || b == 12) { v[i] += .055f * open / 255 * (1 - S.floor[i * 4 + 2] / 255.f); veilTop[i] = std::max<u8>(veilTop[i], 14); } } veil[i] = (u8)std::min(255.f, v[i] * 400); }
   
    S.canopy.assign(512 * 512 * 2, 0); crownLo.assign(512 * 512, 0); crownTop.assign(512 * 512, 0); { std::vector<f32> a(512 * 512, 0.f), e(512 * 512, 0.f); for (auto& t : T) if (t.height > 6) { f32 R = std::max(1.6f, t.crown), cov = t.evergreen ? 1 : .35f + ((S.plants[t.id].b >> 8) & 255) / 255.f * .5f; u32 i0 = cellOf(t.p.x - R, 4, 512), i1 = cellOf(t.p.x + R, 4, 512), j0 = cellOf(t.p.z - R, 4, 512), j1 = cellOf(t.p.z + R, 4, 512); auto& q = S.variants[std::min<size_t>((S.plants[t.id].b >> 16) & 255, S.variants.size() - 1)];
        for (u32 j = j0; j <= j1; j++) for (u32 i = i0; i <= i1; i++) { f32 x = i * 4 - HALF, z = j * 4 - HALF, w = std::min(x + 4, t.p.x + R) - std::max(x, t.p.x - R), d = std::min(z + 4, t.p.z + R) - std::max(z, t.p.z - R); if (w <= 0 || d <= 0) continue; f32 s = w * d / 16 * cov * .8f; u32 k = j * 512 + i; a[k] += s; if (t.evergreen) e[k] += s; f32 lo = q.lo * S.plants[t.id].s; crownTop[k] = (u8)std::max<f32>(crownTop[k], std::min(255.f, t.height * 8)); crownLo[k] = crownLo[k] ? (u8)std::min<f32>(crownLo[k], lo * 8 + 1) : (u8)std::min(255.f, lo * 8 + 1); } }
        for (u32 k = 0; k < 512 * 512; k++) { S.canopy[k * 2] = (u8)(255 * (1 - std::exp(-a[k] * 1.35f))); S.canopy[k * 2 + 1] = (u8)(255 * (1 - std::exp(-e[k] * 1.35f))); } }
    f32 far_ = 0; for (auto& c : S.cells) { V3 lo{1e9f, 1e9f, 1e9f}, hi = -lo; auto add = [&](u32 a, u32 n) { for (u32 i = a; i < a + n; i++) { auto& p = S.plants[i]; auto& q = S.variants[std::min<size_t>((p.b >> 16) & 255, S.variants.size() - 1)]; f32 R = std::max(q.R, q.H * .25f) * p.s + 1; lo = min3(lo, p.p - V3{R, 1, R}); hi = max3(hi, p.p + V3{R, q.H * p.s + 1, R}); } }; add(c.first, c.trees); add(c.firstLow, c.low); if (c.trees + c.low) { c.mid = (lo + hi) * .5f; c.r = len(hi - lo) * .5f; c.top = hi.y; far_ = std::max(far_, c.r); } }
    brushPlan(); S.loaded = true; S.rubs.reserve(64); S.dirty.reserve(4096); LOG("wood: %u trees, %u saplings and bushes, %u logs and stumps", S.trees, S.low, S.dead);
}
void woodAsItWas();
// Shrubs: what they take from a view, in squares of 2 m, one number for the metre over the ground and one for the height of a standing man's eyes, where a shrub is thin and most have ended
static void brushVeil(V3 p, f32 R, f32 low, f32 high) {
    if (brushIn.empty()) return; R = std::max(R, .35f); u32 a = cellOf(p.x - R, VC, VG), b = cellOf(p.x + R, VC, VG), c = cellOf(p.z - R, VC, VG), d = cellOf(p.z + R, VC, VG);
    for (u32 z = c; z <= d; z++) for (u32 x = a; x <= b; x++) { f32 x0 = f32(x) * VC - HALF, z0 = f32(z) * VC - HALF, w = std::min(x0 + VC, p.x + R) - std::max(x0, p.x - R), l = std::min(z0 + VC, p.z + R) - std::max(z0, p.z - R); if (w <= 0 || l <= 0) continue; auto* q = &brushIn[(z * VG + x) * 2]; f32 s = w * l / (VC * VC) * 200; q[0] = (u8)std::clamp(q[0] + low * s, 0.f, 255.f); q[1] = (u8)std::clamp(q[1] + high * s, 0.f, 255.f); } }
static f32 highOf(f32 H, f32 dense) { return dense * .30f * clampf((H - 1.4f) / .8f); }
void veilGive(V3 p, f32 R, f32 H, f32 dense) { brushVeil(p, R, dense * std::min(1.f, H / 1.1f), highOf(H, dense)); }
void veilTake(V3 p, f32 R, f32 H, f32 dense) { brushVeil(p, R, -.8f * dense * std::min(1.f, H / 1.1f), -highOf(H, dense)); }   // broken down: a heap still lies there
static void floors();
void start() { // on the ground as it is today; every tree stands again
    if (!S.loaded) load(); if (!S.loaded) return; fellStart(); trodStart(); S.rubs.clear();
    f64 off = 0; u32 n = 0; for (u32 i = 0; i < S.trees; i += 97) { off += std::abs(land::height(T[i].p.x, T[i].p.z) - T[i].p.y); n++; } if (n && off / n > .15) { for (u32 i = 0; i < S.plants.size(); i++) { auto& p = S.plants[i]; p.p.y = land::height(p.p.x, p.p.z) - .05f; if (i < S.trees) T[i].p.y = p.p.y; } S.dirty.assign(1, NONE); LOG("wood: set on the ground, %.2f m", off / n); for (auto& c : S.cells) if (c.trees + c.low) { c.mid.y = land::height(c.mid.x, c.mid.z) + 10; c.r += 6; } }
    woodAsItWas(); brushIn.assign(size_t(VG) * VG * 2, 0); brushStart(); floors();
}
// weeds and saplings do not grow through the floor of a house: called by start(), the farm is loaded by then
static void floors() {
    u32 n = 0; for (auto& r : farm::rooms()) { Pose in = inverse(r.at); f32 R = std::hypot(r.half.x, r.half.z) + 1; u32 a = cellOf(r.at.p.x - R, CELL, GN), b = cellOf(r.at.p.x + R, CELL, GN), c = cellOf(r.at.p.z - R, CELL, GN), d = cellOf(r.at.p.z + R, CELL, GN);
        for (u32 z = c; z <= d; z++) for (u32 x = a; x <= b; x++) { auto& q = S.cells[z * GN + x]; for (u32 i = q.firstLow; i < q.firstLow + q.low; i++) { auto& p = S.plants[i]; V3 l = in * V3{p.p.x, r.at.p.y, p.p.z}; if (std::abs(l.x) > r.half.x + .25f || std::abs(l.z) > r.half.z + .25f || std::abs(p.p.y - r.at.p.y) > 4 || (p.c >> 16 & Gone)) continue; p.c |= u32(Gone) << 16; n++; if (S.dirty.empty() || S.dirty[0] != NONE) S.dirty.push_back(i); } } }
    if (n) LOG("wood: %u weeds taken out of the houses", n);
}
void step() { fellStep(); f64 t = W.time; while (!S.rubs.empty() && t - S.rubs.front().at > 3) S.rubs.erase(S.rubs.begin()); trodStep(); brushStep(); }
void save(Out& o) { fellSave(o); brushSave(o); }
void load(In& in) { start(); fellLoad(in); brushLoad(in); }
void near(V3 p, f32 r, std::vector<Tree>& out) {
    out.clear(); if (tAt.empty()) return; u32 a = cellOf(p.x - r, TC, TG), b = cellOf(p.x + r, TC, TG), c = cellOf(p.z - r, TC, TG), d = cellOf(p.z + r, TC, TG);
    for (u32 j = c; j <= d; j++) for (u32 i = a; i <= b; i++) for (u32 k = tAt[j * TG + i]; k < tAt[j * TG + i + 1]; k++) { auto& t = T[tId[k]]; f32 R = r + t.radius; if (!t.standing || len2(flat(t.p - p)) > R * R) continue; if (cellOf(std::max(t.p.x - t.radius - .05f, p.x - r), TC, TG) != i || cellOf(std::max(t.p.z - t.radius - .05f, p.z - r), TC, TG) != j) continue; out.push_back(t); }   // listed in several squares: taken from the first one that is looked at
}
const Tree& tree(u32 id) { return id < T.size() ? T[id] : none; }
static f32 veilAt(f32 x, f32 z, f32 h) { if (h < 0) return 2; u32 k = cellOf(z, VC, VG) * VG + cellOf(x, VC, VG); f32 top = veilTop[k] * .05f; f32 sum = top <= 0 ? 0 : veil[k] * (1 / 400.f) * clampf((top * 1.15f - h) / (top * .4f + .01f)); if (brushIn.size() > k * 2 + 1 && h < 3.2f) { auto* q = &brushIn[k * 2]; f32 low = clampf((1.35f - h) * 2); sum += (q[0] * low + q[1] * (1 - low) * clampf((3.2f - h) * 1.25f)) * (1 / 200.f); } return sum; }
f32 cover(V3 a, V3 b) {
    if (tAt.empty()) return 0; f32 dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz, L = std::sqrt(L2); if (L < .05f) return 0; if (a.y < land::height(a.x, a.z) - 1.6f && b.y < land::height(b.x, b.z) - 1.6f) return 0; /* both in the halls: no leaves in the rock */ f32 dy = b.y - a.y, sum = 0, inv = 1 / L2;
    // trunks and logs: walk the squares of 8 m that the line crosses
    f32 fx = (a.x + HALF) / TC, fz = (a.z + HALF) / TC, gx = dx / TC, gz = dz / TC; i32 i = (i32)std::floor(fx), j = (i32)std::floor(fz), i1 = (i32)std::floor((b.x + HALF) / TC), j1 = (i32)std::floor((b.z + HALF) / TC), si = gx > 0 ? 1 : -1, sj = gz > 0 ? 1 : -1; f32 ti = gx ? ((gx > 0 ? i + 1 : i) - fx) / gx : 1e9f, tj = gz ? ((gz > 0 ? j + 1 : j) - fz) / gz : 1e9f, di = gx ? std::abs(1 / gx) : 1e9f, dj = gz ? std::abs(1 / gz) : 1e9f;
    for (i32 n = std::abs(i1 - i) + std::abs(j1 - j) + 1; n > 0; n--) {
        if ((u32)i < TG && (u32)j < TG) { u32 c = (u32)j * TG + (u32)i; for (u32 k = tAt[c]; k < tAt[c + 1]; k++) { auto& t = T[tId[k]]; f32 px = t.p.x - a.x, pz = t.p.z - a.z, s = (px * dx + pz * dz) * inv; if (s < .2f / L || s > 1 - .2f / L) continue; f32 e = px * dz - pz * dx; if (e * e > t.radius * t.radius * L2 || !t.standing) continue; f32 y = a.y + dy * s - t.p.y; if (y < t.height * .8f) { if (t.radius > .06f) return 1; sum += .25f; } }
            for (u32 k = lAt[c]; k < lAt[c + 1]; k++) { auto& l = logs[lId[k]]; f32 ex = l.b.x - l.a.x, ez = l.b.z - l.a.z, det = dx * ez - dz * ex; if (std::abs(det) < 1e-4f) continue; f32 px = l.a.x - a.x, pz = l.a.z - a.z, s = (px * ez - pz * ex) / det, u = (px * dz - pz * dx) / det; if (s < 0 || s > 1 || u < 0 || u > 1) continue; f32 y = a.y + dy * s, ly = l.a.y + (l.b.y - l.a.y) * u; if (std::abs(y - ly) < l.r) return 1; } }
        if (ti < tj) { i += si; ti += di; } else { j += sj; tj += dj; }
    }
    if (fellHides(a, b)) return 1;
    // brush low down, crowns higher up
    // (in short steps by the eye and by the other end, so that the shrub somebody crouches behind is never stepped over)
    f32 far_ = std::max(3.f, (L - 12) / 40); for (f32 gone = 0, st = 0; gone < L - .01f && sum < 4.5f; gone += st) { st = std::min(gone < 6 || L - gone < 7 ? 1.5f : std::min(far_, L - gone - 6), L - gone); f32 s = (gone + st * .5f) / L, x = a.x + dx * s, z = a.z + dz * s, h = a.y + dy * s - land::height(x, z); if (h < -.05f) return 1; if (h < 5) sum += st * veilAt(x, z, h); if (h > 3) { u32 k = cellOf(z, 4, 512) * 512 + cellOf(x, 4, 512); f32 top = crownTop[k] * .125f; if (h < top) sum += st * S.canopy[k * 2] / 255.f * (h > crownLo[k] * .125f ? .075f : .012f); } }
    f32 k = 1 - std::exp(-sum); return k > .985f ? 1 : k;
}
f32 roof(V3 p, bool green) { if (S.canopy.empty()) return 0; f32 u = clampf((p.x + HALF) / 4 - .5f, 0, 510.99f), v = clampf((p.z + HALF) / 4 - .5f, 0, 510.99f); u32 i = (u32)u, j = (u32)v, g = green; f32 a = u - i, b = v - j; auto* c = &S.canopy[(j * 512 + i) * 2 + g]; return mix(mix(c[0], c[2], a), mix(c[1024], c[1026], a), b) / 255.f; }
f32 bush(V3 p) { if (veil.empty()) return 0; f32 h = std::max(0.f, p.y - land::height(p.x, p.z)); return clampf(1 - std::exp(-12 * veilAt(p.x, p.z, std::min(h, .3f)))); }
void fell(u32 id, V3 push, f32 at, Id by) { if (id < T.size() && T[id].standing) { LOG("wood: a tree of %.0f m comes down at %.1f, %.1f, %.1f s into the evening", T[id].height, T[id].p.x, T[id].p.z, W.time); begun(id, push, at, by); } }
Tree& treeOf_(u32 id) { return T[id]; } u32 treeCount() { return (u32)T.size(); }
void thinRoof(u32 id) { auto& t = T[id]; f32 R = std::max(1.6f, t.crown); for (u32 j = cellOf(t.p.z - R, 4, 512); j <= cellOf(t.p.z + R, 4, 512); j++) for (u32 i = cellOf(t.p.x - R, 4, 512); i <= cellOf(t.p.x + R, 4, 512); i++) for (u32 g = 0; g < 2; g++) { u32 k = (j * 512 + i) * 2 + g; auto& c = S.canopy[k]; if (was.size() < was.capacity()) was.push_back({k, c, 0}); c = (u8)(c * .65f); } }
void brushOf(V3 p, f32 r, f32 dense, f32 top) { if (veil.empty()) return; for (u32 j = cellOf(p.z - r, VC, VG); j <= cellOf(p.z + r, VC, VG); j++) for (u32 i = cellOf(p.x - r, VC, VG); i <= cellOf(p.x + r, VC, VG); i++) { u32 k = j * VG + i; if (was.size() + 2 > was.capacity()) return; u8 v = (u8)std::min(255.f, dense * 400), t = (u8)std::min(255.f, top * 20); if (v > veil[k]) was.push_back({k, veil[k], 1}), veil[k] = v; if (t > veilTop[k]) was.push_back({k, veilTop[k], 2}), veilTop[k] = t; } }
void woodAsItWas() { if (was.capacity() < 16384) was.reserve(16384); for (size_t i = was.size(); i-- > 0;) (was[i].which == 0 ? S.canopy : was[i].which == 1 ? veil : veilTop)[was[i].at] = was[i].is; was.clear(); }
void rub(V3 p, f32 r, f32 strength) { if (strength < .02f) return; for (auto& q : S.rubs) if (dist2(q.p, p) < .25f) { q.dir = p - q.p; q.p = p; q.strength = std::max(q.strength * .9f, strength); q.at = W.time; q.r = std::max(q.r, r); return; } if (S.rubs.size() >= 32) S.rubs.erase(S.rubs.begin()); S.rubs.push_back({p, r, strength, W.time, {}}); }
}
