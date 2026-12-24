#include "plume.h"
#include "../game/world.h"
#include "../land/land.h"
#include "../render/passes.h"
#include <algorithm>
#include <cmath>
namespace fx {
namespace {
constexpr f32 EVERY = .45f, LIFE = EVERY * f32(PARCELS - 2);
struct Parcel { V3 p, v; f32 r = 0, r0 = 0, way = 0, age = 0, thick = 0, up0 = 1, turn = 0 /* the way its eddy looks */; };
struct Plume { bool on = false, fed = false; V3 at, color, lo, hi; f32 size = 1, thick = 1, way = 0, due = 0, seed = 0; V3 fireAt, fire; f32 half = .3f; u32 puffs = 0; Parcel p[PARCELS]; u32 n = 0; /* p[0] is the oldest */ };
Plume plumes[PLUMES]; u32 seeds = 1;
f32 speedOf(f32 size) { return .7f + 1.9f * std::sqrt(size); }
f32 footOf(f32 size) { return .10f + .24f * size; }
f32 dice(f32 seed, u32 n) { f32 x = std::sin(seed * 12.9f + f32(n % 4096) * 78.233f) * 43758.547f; return x - std::floor(x); }   // the same puffs for the same fire
f32 puffAt(const Plume& a, u32 n) { return footOf(a.size) * (n ? .74f + .62f * dice(a.seed, n) : 1.f); }
Parcel born(const Plume& a) { Parcel q; q.p = a.at; q.up0 = speedOf(a.size); q.v = {0, q.up0, 0}; q.r = q.r0 = puffAt(a, a.puffs); q.turn = f32(a.puffs % 512) * 2.1f + 2.4f * dice(a.seed, a.puffs + 77);   /* a fire breathes: no puff is as wide as the last */ q.way = a.way; q.thick = 4.2f * a.thick / std::pow(q.r0, .75f); return q; }
f32 swallows(const Parcel& q) { f32 k = clampf(q.age / LIFE), out = 1 - k; return q.thick * sq(q.r0 / q.r) * q.up0 / std::max(len(q.v), .6f) * std::min(1.f, out * 3) * (.55f + .45f * out); }   // the same soot in ever more air
}
void plumeStart(u32 seed) { for (auto& a : plumes) a = {}; seeds = seed * 7 + 1; }
u32 plumeNew(V3 at, f32 size, V3 color, f32 thick) { for (u32 i = 0; i < PLUMES; i++) if (!plumes[i].on) { Plume& a = plumes[i]; a = {}; a.on = a.fed = true; a.at = a.lo = a.hi = at; a.size = clampf(size, .05f, 6); a.color = {clampf(color.x), clampf(color.y), clampf(color.z)}; a.thick = clampf(thick, .02f, 2); a.seed = f32((seeds++ * 37) % 101) * .37f; return i + 1; } return 0; }
void plumeMove(u32 p, V3 at, f32 size) { if (p - 1 < PLUMES && plumes[p - 1].fed) { plumes[p - 1].at = at; plumes[p - 1].size = clampf(size, .05f, 6); } }
void plumeFire(u32 p, V3 at, V3 candela, f32 half) { if (p - 1 < PLUMES) { auto& a = plumes[p - 1]; a.fireAt = at; a.fire = candela; a.half = half; } }
void plumeEnd(u32 p) { if (p - 1 < PLUMES) { plumes[p - 1].fed = false; plumes[p - 1].fire = {}; } }
void plumeStep(f32 dt) {
    for (auto& a : plumes) if (a.on) {
        if (a.fed) a.way += speedOf(a.size) * dt;
        for (u32 i = 0; i < a.n; i++) { Parcel& q = a.p[i]; q.age += dt; f32 above = q.p.y - land::height(q.p.x, q.p.z); V3 w = wind(q.p) * (.30f + .70f * clampf(above / 9)); f32 up = q.up0 * std::pow(1 + q.age * 1.1f, -.38f), k = 1 - std::exp(-dt * 1.6f); f32 eddy = .30f * up / (1 + .10f * q.age), way = q.turn + q.age * .8f; q.v += (V3{w.x + std::cos(way) * eddy, up, w.z + std::sin(way) * eddy} - q.v) * k; q.p += q.v * dt; q.r += (.135f * q.v.y + .085f * std::hypot(q.v.x, q.v.z) + .03f) * dt; }
        while (a.n && a.p[0].age > LIFE) { for (u32 i = 1; i < a.n; i++) a.p[i - 1] = a.p[i]; a.n--; }
        if ((a.due -= dt) <= 0) { a.due += EVERY; if (a.fed && a.n < PARCELS) { a.p[a.n++] = born(a); a.puffs++; } }
        a.lo = a.hi = a.at; for (u32 i = 0; i < a.n; i++) { V3 r{a.p[i].r * 2.2f, a.p[i].r * 2.2f, a.p[i].r * 2.2f}; a.lo = min3(a.lo, a.p[i].p - r); a.hi = max3(a.hi, a.p[i].p + r); }
        if (!a.fed && !a.n) a.on = false;
    }
}
f32 plumeThick(V3 a, V3 b) {
    f32 tau = 0; f32 l = dist(a, b); if (l < .01f) return 0;
    V3 lo = min3(a, b), hi = max3(a, b); for (auto& s : plumes) if (s.on && lo.x < s.hi.x && lo.y < s.hi.y && lo.z < s.hi.z && hi.x > s.lo.x && hi.y > s.lo.y && hi.z > s.lo.z) for (u32 i = 0; i < s.n; i++) { auto& q = s.p[i]; f32 u = alongSegment(q.p, a, b); f32 d2 = dist2(q.p, a + (b - a) * u), r = q.r * 1.1f; if (d2 > 4 * r * r) continue; f32 gap = i + 1 < s.n ? dist(q.p, s.p[i + 1].p) : r; tau += swallows(q) * std::exp(-d2 / (r * r * .6f)) * 1.4f * std::min(r, l) * std::min(1.f, gap / r) * (u <= 0 || u >= 1 ? .5f : 1.f); }
    return tau;
}
u32 plumeRows(std::span<PlumeRow> out, const View& v) {
    struct Seen { u32 i; f32 far_, area; V4 rect; f32 near_; }; Seen s[PLUMES]; u32 n = 0; V3 R{v.view.c[0].x, v.view.c[1].x, v.view.c[2].x}, U{v.view.c[0].y, v.view.c[1].y, v.view.c[2].y}, F{-v.view.c[0].z, -v.view.c[1].z, -v.view.c[2].z}; f32 ty = std::tan(v.fovY * .5f), tx = ty * f32(v.size.x) / f32(v.size.y);
    for (u32 i = 0; i < PLUMES; i++) { auto& a = plumes[i]; if (!a.on || !a.n) continue; V4 b{1, 1, -1, -1}; f32 near_ = 1e9f; bool inside = false; auto ball = [&](V3 p, f32 r) { V3 d = p - v.eye; f32 z = dot(d, F); if (z < -r) return; near_ = std::min(near_, z - r); if (z < r * 1.05f + .05f) { inside = true; return; } f32 x = dot(d, R), y = dot(d, U), q = std::sqrt(std::max(z * z - r * r, 1e-4f)); /* seen under a slant a ball reaches a little further than r / z */ f32 X = x / z, Y = y / z, e = r / q * 1.12f; b.x = std::min(b.x, (X - e * std::sqrt(1 + X * X)) / tx); b.z = std::max(b.z, (X + e * std::sqrt(1 + X * X)) / tx); b.y = std::min(b.y, (Y - e * std::sqrt(1 + Y * Y)) / ty); b.w = std::max(b.w, (Y + e * std::sqrt(1 + Y * Y)) / ty); };
        for (u32 k = 0; k < a.n; k++) ball(a.p[k].p, a.p[k].r * 1.35f + (k + 1 < a.n ? .3f * dist(a.p[k].p, a.p[k + 1].p) : 0)); if (a.fed) ball(a.at, footOf(a.size) * 1.4f + .1f); if (inside) b = {-1, -1, 1, 1}; b = {std::max(b.x, -1.f), std::max(b.y, -1.f), std::min(b.z, 1.f), std::min(b.w, 1.f)}; if (b.x >= b.z || b.y >= b.w || near_ > 900) continue; s[n++] = {i, dist(a.p[a.n / 2].p, v.eye), (b.z - b.x) * (b.w - b.y) * .25f, b, near_}; }
    u32 most = std::min((u32)out.size(), PLUMES_SEEN); std::sort(s, s + n, [](const Seen& a, const Seen& b) { return a.area > b.area; }); n = std::min(n, most); f32 all = 0; for (u32 k = 0; k < n; k++) all += s[k].area; std::sort(s, s + n, [](const Seen& a, const Seen& b) { return a.far_ > b.far_; }); f32 steps = clampf(24 / std::max(all / .8f, 1.f), 6, 24);
    for (u32 k = 0; k < n; k++) {
        Plume& a = plumes[s[k].i]; PlumeRow& o = out[k]; Parcel c[PARCELS + 1]; f32 at[PARCELS + 1]; u32 m = 0; if (a.fed) { c[m] = born(a); if (a.puffs) c[m].r = mix(puffAt(a, a.puffs - 1), puffAt(a, a.puffs), clampf(1 - a.due / EVERY)); m++; } for (u32 i = a.n; i-- > 0;) c[m++] = a.p[i]; if (m == 1) { c[m] = c[0]; c[m++].p.y += .1f; }   // from the foot on
        V3 foot = c[0].p, A = norm(norm(c[m - 1].p - foot, {0, 1, 0}) + V3{0, .75f, 0}); at[0] = 0; for (u32 i = 1; i < m; i++) { at[i] = dot(c[i].p - foot, A); if (at[i] < at[i - 1] + .02f) { c[i].p += A * (at[i - 1] + .02f - at[i]); at[i] = at[i - 1] + .02f; } }   // seen along that way each is further than the one before
        f32 all_ = at[m - 1]; o.rect = s[k].rect; o.axis = v4(A, all_); o.foot = v4(foot, std::max(s[k].near_, v.near_ * 1.5f)); o.color = v4(a.color, std::floor(steps)); o.fire = v4(a.fireAt, std::max(a.half, .1f)); o.glow = v4(a.fire, a.seed); u32 j = 0;
        for (u32 l = 0; l < LEVELS; l++) { f32 t = f32(l) / (LEVELS - 1), y = all_ * t * t; while (j + 2 < m && at[j + 1] < y) j++; auto &p = c[j], &q = c[j + 1]; f32 u = clampf((y - at[j]) / std::max(at[j + 1] - at[j], 1e-3f)); o.n[l].at = v4(mix(p.p, q.p, u), mix(p.r, q.r, u)); o.n[l].in = {mix(swallows(p), swallows(q), u), mix(p.way, q.way, u), 0, clampf(mix(p.age, q.age, u) / LIFE)}; }
        for (int pass = 0; pass < 2; pass++) { V4 was = o.n[0].at; for (u32 l = 1; l + 1 < LEVELS; l++) { V4 me = o.n[l].at; V3 side = (was.xyz() + o.n[l + 1].at.xyz()) * .5f - me.xyz(); side -= A * dot(side, A); o.n[l].at = v4(me.xyz() + side * .5f, me.w); was = me; } }   // two puffs beside each other are one wide one, not an arm
        for (u32 l = 0; l < LEVELS; l++) { f32 gap = 0; auto P = [&](u32 i) { return o.n[i].at.xyz(); }; if (l) gap = dist(P(l), P(l - 1)); if (l + 1 < LEVELS) gap = std::max(gap, dist(P(l), P(l + 1))); o.n[l].in.z = o.n[l].at.w * 1.35f + gap * .5f; }
    }
    return n;
}
}
