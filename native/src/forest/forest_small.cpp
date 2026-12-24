// What lies and grows at your feet: loose leaves, twigs, grass, ferns, blueberry. Nothing of it is stored: every place on a fixed grid in the world decides by its own number what it holds,
// so it is always the same leaf in the same spot, and only squares in view around the eye are looked at. Real outlines cut from triangles, no holes, so the depth test can refuse them early.
#include "forest_small.h"
#include "wood.h"
#include "../core/jobs.h"
#include "../land/land.h"
#include "../farm/farm.h"
#include <algorithm>
#include <array>
#include <atomic>
namespace forest {
static f32 mixf(f32 a, f32 b, f32 t) { return a + (b - a) * t; }
static f32 vnoise(V2 p) { f32 x = std::floor(p.x), y = std::floor(p.y), u = p.x - x, v = p.y - y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); auto h = [&](i32 i, i32 j) { return (hash32((u32)((i32)x + i) * 73856093u ^ (u32)((i32)y + j) * 19349663u) >> 8) * (1.f / 16777216); }; return mixf(mixf(h(0, 0), h(1, 0), u), mixf(h(0, 1), h(1, 1), u), v); }
constexpr f32 TILE = 4, FARTHEST = 70; constexpr u32 FIRST = 58;
namespace {
enum What : u32 { LeafNear, LeafFar, Twig, Blades, Ferns, Berry, ShortNear, ShortFar, Hay, TurfCards, Heaps, Moss_, Sprouts, Branches, Sedges };
struct Layer { f32 step, from, to; What what; f32 fine; };             // one place every `step` metres, seen between `from` and `to`; nearer than `fine` with all its corners
constexpr Layer LAYERS[] = {{.17f, 0, 9, LeafNear, 4}, {.34f, 8, 30, LeafFar, 4}, {.80f, 0, 20, Twig, 9}, {.25f, 0, 10, Blades, 4}, {1.5f, 0, 46, Ferns, 12}, {1.3f, 0, 34, Berry, 9}, {.17f, 0, 7, ShortNear, 2.5f}, {.36f, 6.5f, 14, ShortFar, 0},
    {.46f, 0, FARTHEST, Hay, 9}, {.30f, 0, 30, TurfCards, 6}, {.40f, 0, 20, Heaps, 5}, {1.1f, 0, 26, Moss_, 6}, {1.55f, 0, 48, Sprouts, 11}, {2.3f, 0, 34, Branches, 9}, {.52f, 0, 26, Sedges, 5}};
constexpr auto LAYER_OF = [] { std::array<u8, 32> a{}; for (u32 i = 0; i < sizeof LAYERS / sizeof LAYERS[0]; i++) a[LAYERS[i].what] = u8(i); return a; }();
struct Ground { land::Kind kind; V3 n; u8 biome; f32 open, path, litter, road /* 1 on it, 0 a stride beyond its edge */; u32 sort /* of litter: 0 maple 1 oak and beech 2 birch 3 needles */; bool operator==(const Ground& o) const { return kind == o.kind && biome == o.biome && sort == o.sort && n.x == o.n.x && n.y == o.n.y && n.z == o.n.z && open == o.open && path == o.path && litter == o.litter && road == o.road; } };
// What grows in a tile does not depend on where one stands, only which of it is drawn, how fine and how pressed down. So it is kept, layer by layer as they are wanted, and a picture only goes through it: a sixth of the time (measured on our machine, tests/forest_trod.cpp).
struct Grow { V3 p; f32 s; u32 tint, a /* slope as it lies untrodden, turn */; u8 k, layer, g /* which of the 16 grounds */, l, own, pad[3]; }; static_assert(sizeof(Grow) == 32);
constexpr u32 CHUNK = 32, CHUNKS = 12288; struct Chunk { Grow g[CHUNK]; }; std::vector<Chunk> store; std::atomic<u32> after[CHUNKS]; std::atomic<u64> freeOnes{0}; std::atomic<bool> tight{false};   // 12.6 MB, taken once; a list of free chunks that several workers take from (upper half: a counter, so that nobody mistakes an old head for the new one)
u32 take() { u64 h = freeOnes.load(std::memory_order_acquire); for (;;) { u32 i = u32(h); if (i == NONE) return NONE; u64 to = ((h >> 32) + 1) << 32 | after[i].load(std::memory_order_relaxed); if (freeOnes.compare_exchange_weak(h, to, std::memory_order_acq_rel, std::memory_order_acquire)) return i; } }
void give(u32 i) { u64 h = freeOnes.load(std::memory_order_acquire); for (;;) { after[i].store(u32(h), std::memory_order_relaxed); if (freeOnes.compare_exchange_weak(h, ((h >> 32) + 1) << 32 | i, std::memory_order_acq_rel, std::memory_order_acquire)) return; } }
struct Kept { i32 x = 0, z = 0; f64 at = 0; bool is = false, dug = false; Ground g[16]; u32 layers = 0 /* a bit for each that `first` holds */, first = NONE, n = 0; }; Kept kept[64 * 64]; f32 keptMuch = -1;
void forget(Kept& k) { for (u32 c = k.first; c != NONE;) { u32 q = after[c]; give(c); c = q; } k.first = NONE; k.n = k.layers = 0; }
struct Pick { u32 bucket; Item item; };                                // private to this file: forest_draw.cpp has another Pick, and Microsoft's linker would share one vector code between the two
// How thick a kind of undergrowth stands in each kind of wood. Kinds of wood: tools/export/forest.mjs, assets/models/forest-biomes.bin
f32 ferns(u32 biome) { switch (biome) { case 6: case 14: return .34f; case 13: return .26f; case 9: return .20f; case 2: return .55f; case 3: return .6f; case 1: return .35f; case 5: return .4f; case 10: return .5f; case 8: return .5f; case 7: return .2f; case 11: return .35f; default: return .05f; } }
f32 sprouts(u32 biome) { switch (biome) { case 5: case 6: case 13: case 14: return .62f; case 9: return .42f; case 2: case 10: return .34f; case 3: case 4: case 8: return .28f; case 1: return .18f; case 11: case 12: return .02f; default: return .10f; } }
f32 sedges(u32 biome) { switch (biome) { case 5: case 13: return .95f; case 6: case 14: return .70f; case 4: return .8f; case 9: return .5f; case 10: return .4f; case 11: return .3f; case 12: return .12f; default: return .06f; } }
}
static u32 pack4(f32 a, f32 b, f32 c, f32 d) { auto q = [](f32 v) { return (u32)clampf(v * 255 + .5f, 0, 255); }; return q(a) | q(b) << 8 | q(c) << 16 | q(d) << 24; }
// What the ground is like, 16 times in a tile. It changes only when somebody digs: it is asked again every two to four seconds, and only when an answer changed is the tile planted anew. 64 x 64 tiles wrap around at 256 m; two tiles of one picture that shared a place would lie on opposite sides of the eye (it reaches 154 m at most, through a scope), and no picture shows both: the workers never meet.
static void look(i32 tx, i32 tz, Ground (&g)[16]) {
    auto& w = wood(); f32 x0 = tx * TILE, z0 = tz * TILE;  const farm::Room* near_[8] = {}; u32 rooms = 0; for (auto& r : farm::rooms()) if (rooms < 8 && std::hypot(r.at.p.x - x0 - 2, r.at.p.z - z0 - 2) < std::hypot(r.half.x, r.half.z) + 3) near_[rooms++] = &r;
    for (u32 i = 0; i < 16; i++) { f32 x = x0 + (i & 3) + .5f, z = z0 + (i >> 2) + .5f; auto& q = g[i]; auto s = land::spot(x, z); q.road = s.road; q.kind = s.water > .01f ? land::Water : s.road > .5f ? land::Asphalt : s.kind; q.n = land::normal(x, z); u32 a = (u32)clampf((x + 1024) * .5f, 0, 1023), b = (u32)clampf((z + 1024) * .5f, 0, 1023); const u8* f = w.floor.size() >= 1024 * 1024 * 4 ? &w.floor[(b * 1024 + a) * 4] : nullptr; q.biome = f ? f[0] : 6; q.open = f ? f[1] / 255.f : 0; q.path = f ? f[2] / 255.f : 0; q.litter = f ? (f[3] & 63) / 63.f : .7f; q.sort = f ? f[3] >> 6 : 0; for (u32 k = 0; k < rooms; k++) { V3 l = rot(conj(near_[k]->at.q), V3{x, near_[k]->at.p.y, z} - near_[k]->at.p); if (std::abs(l.x) < near_[k]->half.x + .4f && std::abs(l.z) < near_[k]->half.z + .4f) q.kind = land::Boards; } /* nothing grows through the floor of a house */ }
}
// Everything that grows in a tile, of the wanted layers, wherever the eye is
static void plant(i32 tx, i32 tz, const Ground (&g)[16], u32 layers, f32 much, std::vector<Grow>& out) {
    f32 x0 = tx * TILE, z0 = tz * TILE; for (auto& L : LAYERS) { if (!(layers >> L.what & 1)) continue; f32 st = L.step / std::sqrt(much); i32 a0 = (i32)std::ceil(x0 / st), a1 = (i32)std::ceil((x0 + TILE) / st), b0 = (i32)std::ceil(z0 / st), b1 = (i32)std::ceil((z0 + TILE) / st);
        for (i32 b = b0; b < b1; b++) for (i32 a = a0; a < a1; a++) {
            u32 h = hash32((u32)a * 73856093u ^ (u32)b * 19349663u ^ L.what * 83492791u); auto r = [&] { h = h * 1664525u + 1013904223u; return f32(h >> 8) * (1.f / 16777216); }; f32 x = (a + r() * .9f) * st, z = (b + r() * .9f) * st, pick = r(), c = r(), size = r(), yaw = r(), l = r(), own = r();
            auto& q = g[std::clamp((i32)std::floor(z - z0), 0, 3) * 4 + std::clamp((i32)std::floor(x - x0), 0, 3)]; if (q.kind == land::Water || q.kind == land::Boards || q.kind == land::Hay || q.kind == land::Rock) continue;
            bool road = q.kind == land::Asphalt || q.kind == land::Gravel, grass = q.kind == land::Grass || q.kind == land::Field || ((q.biome == 11 || q.biome == 12) && !road), bare = road || q.kind == land::Mud;
            f32 s = 1, up = .006f, walked = (1 - .85f * q.path) * (1 - .9f * smooth(.03f, .45f, q.road));   /* wheels keep the edge of the road short: a driver sees where it runs */ u32 k = 0; V3 tint{1, 1, 1}; auto soft = [&](f32 m, f32 o) { return vnoise({x / m + o, z / m + o * .7f}); }; auto grey = [&](f32 lo, f32 hi, V3 t) { f32 m = lo + (hi - lo) * l; tint = t * m; };
            // October in a hayfield nobody mowed: straw over what is still green, in drifts of a few strides
            auto hayTint = [&](f32 lo, f32 hi) { f32 green = smooth(.35f, .8f, soft(17, 90)), old = smooth(.4f, .75f, soft(7, 31)); grey(lo, hi, mix(mix(V3{1.f, .96f, .88f}, V3{.88f, .80f, .70f}, old), V3{.62f, .80f, .56f}, green)); };
            switch (L.what) {
            case LeafNear: case LeafFar: { f32 share = q.litter * (q.sort == 3 ? .30f : 1.f) * (road ? .10f : grass ? .22f : 1.f) * (1 - .55f * q.path); if (pick > share) continue; k = q.sort == 0 ? (c < .30f ? 58 : c < .55f ? 59 : c < .80f ? 60 : c < .92f ? 62 : 63) : q.sort == 1 ? (c < .48f ? 61 : c < .86f ? 62 : 60) : q.sort == 2 ? (c < .7f ? 63 : 60) : (c < .4f ? 63 : c < .7f ? 58 : 62);
                s = .75f + .6f * size; if (L.what == LeafFar) s *= 1.45f; up = .008f + .030f * l * l; f32 m = .40f + .52f * own * own; tint = {m * 1.0f, m * .92f, m * .84f}; break; }
            case Twig: if (pick > (grass || road ? .04f : .5f)) continue; k = 64 + (u32)(c * 2.99f); s = .7f + .7f * size; up = .004f; grey(.65f, 1.15f, {1, 1, 1}); break;
            case Blades: { f32 thick = grass ? .60f : smooth(.45f, .8f, q.open) * .4f; if (bare || pick > thick * walked) continue; f32 tall = soft(9, 300); k = c < .25f + .5f * tall ? 68 : c < .85f ? 67 : 69; s = (.55f + .55f * size) * (.65f + .6f * tall); up = -.02f; hayTint(.62f, 1.05f); break; }
            case ShortNear: case ShortFar: if (!grass || bare || pick > .85f * walked) continue; k = 69; s = (.75f + .60f * size) * (L.what == ShortFar ? 1.35f : 1.f) * (.7f + .5f * soft(2.3f, 80)); up = -.015f; hayTint(.55f, .95f); break;
            case Hay: { f32 thick = grass ? 1.f : smooth(.40f, .75f, q.open) * .6f, high = soft(9, 300), spot = soft(2.6f, 80); if (bare || pick > thick * walked * (.45f + .95f * spot)) continue; bool rod = soft(13, 510) > .66f && c < .30f; k = FIRST_GROWN + (rod ? Goldenrod : high > .50f - .2f * c ? HayTall : HayLow);
                s = (.62f + .50f * size) * (.62f + .72f * high); up = -.02f; if (rod) grey(.36f, .62f, {1.02f, .92f, .80f}); else hayTint(.70f, 1.12f); break; }
            case TurfCards: if (!(grass || q.open > .55f) || bare || pick > .92f * walked) continue; k = FIRST_GROWN + Turf; s = (.70f + .55f * size) * (.75f + .5f * soft(2.3f, 80)); up = -.02f; hayTint(.58f, .98f); break;
            case Heaps: { f32 share = q.litter * (road ? .0f : grass ? .10f : .85f) * (1 - .8f * q.path); if (pick > share) continue; k = FIRST_GROWN + (q.sort == 3 ? (c < .72f ? NeedleHeap : HeapB) : c < .4f ? HeapA : c < .7f ? HeapB : HeapC); s = .75f + .75f * size; up = -.004f; f32 m = .46f + .50f * l; tint = {m, m * .95f, m * .88f}; break; }
            case Moss_: { f32 share = (q.sort == 3 ? .15f : q.biome <= 3 ? .12f : .03f) * smooth(.40f, .62f, soft(6, 55)); if (grass || bare || pick > share) continue; k = FIRST_GROWN + MossHeap; s = .45f + .9f * size * size; up = -.016f; grey(.8f, 1.3f, {1.05f, 1.f, .85f}); break; }
            case Sprouts: { f32 share = sprouts(q.biome) * (.25f + 1.2f * smooth(.38f, .66f, soft(14, 140))); if (grass || bare || q.path > .4f || pick > share) continue; bool oak = q.sort == 1; k = FIRST_GROWN + (c < (oak ? .50f : .62f) ? BeechSprout : c < .78f ? (oak ? OakSprout : Hobble) : c < .92f ? MapleSprout : OakSprout); s = .55f + .95f * size; up = -.01f; grey(.62f, 1.02f, {1, 1, 1}); break; }
            case Branches: if (grass || road || q.path > .5f || pick > .55f) continue; k = FIRST_GROWN + (c < .4f ? BranchA : BranchB); s = .6f + .9f * size; up = -.006f; grey(.6f, 1.1f, {1, 1, 1}); break;
            case Sedges: { f32 share = sedges(q.biome) * smooth(.46f, .64f, soft(8, 210)); if (bare || pick > share * walked) continue; k = FIRST_GROWN + Sedge; s = .60f + .75f * size; up = -.015f; grey(.60f, 1.f, mix(V3{1.f, .92f, .74f}, V3{.60f, .82f, .48f}, smooth(.3f, .7f, soft(11, 77)))); break; }
            case Ferns: { if (road || grass || pick > ferns(q.biome) * smooth(.45f, .62f, soft(15, 21)) * 1.6f * (1 - q.path)) continue; k = c < .55f ? 70 : 71; s = .65f + .75f * size; up = -.01f; f32 g2 = .75f + .35f * l; bool brown = soft(30, 30) > .44f || q.biome == 9 || own < .35f; tint = brown ? V3{g2 * 1.7f, g2 * .92f, g2 * .70f} : V3{g2 * .84f, g2 * .78f, g2 * .70f}; break; }
            case Berry: { bool likes = q.biome == 11 || q.biome == 4 || q.biome == 5; if (road || pick > (likes ? .5f : .05f) * smooth(.4f, .6f, soft(11, 71)) * (1 - q.path)) continue; k = 72; s = .35f + .65f * size * size; up = -.02f; grey(.50f, .95f, {.95f, .92f, .82f}); break; }   // blueberry late in the year: dull wine red, small, half of it already brown
            }
            f32 slope = stands(k - FIRST) ? 60.f : 127.f; out.push_back({{x, land::height(x, z) + up, z}, s, pack4(tint.x * .5f, tint.y * .5f, tint.z * .5f, own), (u32)clampf(q.n.x * slope + 128, 0, 255) | (u32)clampf(q.n.z * slope + 128, 0, 255) << 8 | (u32)(yaw * 255) << 16, (u8)k, (u8)L.what, (u8)(&q - g), (u8)(l * 255), (u8)(own * 255), {}}); } }
}
// What of it this picture shows
static void show(const Grow* v, u32 n, const Ground* g, V3 eye, f32 reach, u32 want, std::vector<Pick>& out) {
    for (u32 i = 0; i < n; i++) { const Grow& w = v[i]; if (!(want >> w.layer & 1)) continue; const Layer& L = LAYERS[LAYER_OF[w.layer]]; f32 to = L.to * reach, dx = w.p.x - eye.x, dz = w.p.z - eye.z, d2 = dx * dx + dz * dz; if (d2 > to * to || d2 < L.from * L.from) continue; f32 d = std::sqrt(d2), s = w.s; u32 a = w.a, k = w.k; bool lies = !stands(k - FIRST);
        if (!lies && d < 48) if (Trod t = trod(w.p.x, w.p.z); t.much > .04f) { f32 l = w.l / 255.f, hard = k == FIRST_GROWN + BeechSprout || k == FIRST_GROWN + MapleSprout || k == FIRST_GROWN + OakSprout || k == FIRST_GROWN + Hobble ? .55f : 1.f; f32 off = (w.own / 255.f - .5f) * 1.7f, co = std::cos(off), si = std::sin(off), h = (1.35f + .75f * l) * hard; const V3& up = g[w.g].n;   /* each tuft a little its own way: no comb */
            a = (a & 0xff0000) | (u32)clampf((up.x + (t.x * co - t.z * si) * h) * 60 + 128, 0, 255) | (u32)clampf((up.z + (t.x * si + t.z * co) * h) * 60 + 128, 0, 255) << 8; s *= 1 - .22f * t.much * hard; }   // pressed down: it leans the way it was pushed, more than a slope ever does (see forest_small.vs)
        s *= 1 - smooth(to * .8f, to, d); if (s < .12f) continue; out.push_back({(k - FIRST) * 2 + (d > L.fine ? 1u : 0u), {w.p, a | (u32)clampf(s * 64, 1, 255) << 24, w.tint}}); }
}
static void tile(i32 tx, i32 tz, V3 eye, f32 much, f32 reach, std::vector<Pick>& out) {
    auto& q = kept[(tz & 63) * 64 + (tx & 63)]; bool same = q.is && q.x == tx && q.z == tz;
    if (!same || q.dug || W.time < q.at || W.time > q.at + 2 + ((tx * 5 + tz * 3) & 7) * .25) { Ground now[16]; look(tx, tz, now); if (!same || q.dug || !std::equal(now, now + 16, q.g)) { forget(q); std::copy(now, now + 16, q.g); } q.x = tx; q.z = tz; q.at = W.time; q.is = true; q.dug = false; }
    f32 mid = std::hypot(tx * TILE + 2 - eye.x, tz * TILE + 2 - eye.z); u32 want = 0; for (auto& L : LAYERS) if (mid - 2.9f <= L.to * reach && mid + 2.9f >= L.from) want |= 1u << L.what; if (!want) return;
    // Kept is exactly what the last visit wanted. One layer more or less comes every few strides: then the tile is planted anew
    if (q.layers != want) {
        static thread_local std::vector<Grow> all; all.clear(); if (all.capacity() < 4096) all.reserve(4096); plant(tx, tz, q.g, want, much, all); forget(q); u32 last = NONE, n = (u32)all.size(); bool room = true;
        for (u32 at = 0; at < n && room; at += CHUNK) { u32 c = take(); if (c == NONE) { room = false; tight.store(true, std::memory_order_relaxed); break; } after[c] = NONE; if (last == NONE) q.first = c; else after[last] = c; last = c; std::copy_n(&all[at], std::min(CHUNK, n - at), store[c].g); }
        if (room) q.n = n, q.layers = want; else forget(q);   // full: shown all the same, only not kept
        show(all.data(), n, q.g, eye, reach, want, out); return; }
    for (u32 c = q.first, left = q.n; c != NONE && left; c = after[c]) { u32 n = std::min(left, CHUNK); show(store[c].g, n, q.g, eye, reach, want, out); left -= n; }
}
// Before the workers start: room for what is kept, taken once; and all of it is thrown away when the thickness changes (a choice in Options)
static void begin(f32 much, V3 eye) { if (store.empty()) { store.resize(CHUNKS); for (u32 i = 0; i < CHUNKS; i++) after[i] = i + 1 < CHUNKS ? i + 1 : NONE; freeOnes = 0; } if (much != keptMuch) { for (auto& k : kept) forget(k); keptMuch = much; }
    if (tight.exchange(false)) for (auto& k : kept) if (k.layers && std::max(std::abs(k.x * TILE - eye.x), std::abs(k.z * TILE - eye.z)) > 100) forget(k);   /* full: what was left behind goes */ }
void dugSmall(f32 x0, f32 z0, f32 x1, f32 z1) { for (i32 z = (i32)std::floor(z0 / TILE); z <= (i32)std::floor(z1 / TILE); z++) for (i32 x = (i32)std::floor(x0 / TILE); x <= (i32)std::floor(x1 / TILE); x++) { auto& k = kept[(z & 63) * 64 + (x & 63)]; if (k.x == x && k.z == z) k.dug = true; } }
void countSmall(V3 eye, f32 much, f32 farther, u32 (&n)[SMALL * 2]) { for (auto& q : n) q = 0; begin(much, eye); f32 R = FARTHEST * farther; std::vector<Pick> o; for (i32 z = (i32)std::floor((eye.z - R) / TILE); z <= (i32)std::floor((eye.z + R) / TILE); z++) for (i32 x = (i32)std::floor((eye.x - R) / TILE); x <= (i32)std::floor((eye.x + R) / TILE); x++) { o.clear(); tile(x, z, eye, much, farther, o); for (auto& p : o) n[p.bucket]++; } }
void scatter(SmallSeen& s, const View& v, f32 much, f32 zoom, f32 farther) {
    s.items = {}; for (auto& r : s.r) r = {}; if (!wood().loaded || much <= 0) return; f32 reach = clampf(farther / std::max(.05f, zoom), 1, 2.2f), R = FARTHEST * reach; struct T { f32 d; i32 x, z; }; static std::vector<T> tiles; tiles.clear(); i32 x0 = (i32)std::floor((v.eye.x - R) / TILE), x1 = (i32)std::floor((v.eye.x + R) / TILE), z0 = (i32)std::floor((v.eye.z - R) / TILE), z1 = (i32)std::floor((v.eye.z + R) / TILE);
    if (v.eye.y - land::height(v.eye.x, v.eye.z) > 30) return;
    for (i32 z = z0; z <= z1; z++) for (i32 x = x0; x <= x1; x++) { V3 c{x * TILE + 2, 0, z * TILE + 2}; if (std::fabs(c.x) > 1020 || std::fabs(c.z) > 1020) continue; f32 d = std::hypot(c.x - v.eye.x, c.z - v.eye.z); if (d > R + 3) continue; c.y = land::height(c.x, c.z); if (v.frustum.sees({c, 4.2f})) tiles.push_back({d, x, z}); } std::sort(tiles.begin(), tiles.end(), [](auto& a, auto& b) { return a.d < b.d; });
    begin(much, v.eye); static std::vector<std::vector<Pick>> parts; if (parts.size() < tiles.size()) parts.resize(tiles.size()); jobs::each((u32)tiles.size(), 4, [&](u32 a, u32 b) { for (u32 i = a; i < b; i++) { parts[i].clear(); tile(tiles[i].x, tiles[i].z, v.eye, much, reach, parts[i]); } });
    u32 n = 0, at[SMALL * 2] = {}; for (size_t i = 0; i < tiles.size(); i++) for (auto& p : parts[i]) s.r[p.bucket].n++; for (u32 i = 0; i < SMALL * 2; i++) { s.r[i].at = at[i] = n; n += s.r[i].n; } s.count = n; if (!n) return; s.items = gpu::tmp(n * sizeof(Item) + 16, 256); auto* o = s.items.as<Item>(); for (size_t i = 0; i < tiles.size(); i++) for (auto& p : parts[i]) o[at[p.bucket]++] = p.item;
}
}
