// Grass, ferns, sprouts give way to whoever walks, lies or drives there, and to a blast, and stand up again in a few minutes. A square of 102 m around the player in cells of 40 cm that wraps around; nothing is allocated, nothing is saved: after loading the grass stands.
#include "wood.h"
#include "forest_small.h"
#include "../land/land.h"
#include "../cars/cars.h"
#include "../mind/mind.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../fx/fx.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
namespace forest {
namespace {
constexpr i32 N = 256; constexpr f32 CELL_ = .4f, SEEN = N * CELL_ * .5f - 4;
struct Cell_ { i16 x, z; f32 at; u8 much; i8 dx, dz; u8 was /* how flat it lay before the last press */; }; static_assert(sizeof(Cell_) == 12);
Cell_ cells[N * N] = {};                                               // 786 KB
struct Way { Id id; V3 p; f32 gone; }; Way ways[192] = {}; u32 nWays = 0;   // where each of them was when it last pressed the grass
Cell_& at(i32 x, i32 z) { return cells[(z & (N - 1)) * N + (x & (N - 1))]; }
f32 still(const Cell_& c, f64 t) { f32 a = c.much / 255.f, age = f32(t) - c.at; if (a <= 0 || age < 0) return 0; if (age < .22f) { f32 k = age / .22f, b = c.was / 255.f; return b + (a - b) * k * (2 - k); } /* it goes down in a fifth of a second, not from one picture to the next */ return a * clampf(1.25f - age / (50 + 260 * a), 0, 1); }   // half pressed: up again after three minutes, flat: after six
Way* way(Id id, V3 p) { for (u32 i = 0; i < nWays; i++) if (ways[i].id == id) return &ways[i]; if (nWays == 192) nWays = 0; ways[nWays] = {id, p, 0}; return &ways[nWays++]; }
void leaves(V3 p, V3 v, f32 much) { auto s = land::spot(p.x, p.z); if (s.kind != land::Leaves || W.weather.wetness > .5f || s.water > .01f) return; f32 l = len(v); fx::burst({fx::Leaves, p + V3{0, .06f, 0}, v * (1 / std::max(l, .1f)) + V3{0, .7f, 0}, clampf(much, .15f, 1.4f), 0}); }
void walks(Id id, V3 p, V3 v, f32 r, f32 much, V3 eye, bool kicks) {
    if (dist2(p, eye) > SEEN * SEEN || std::abs(p.y - land::height(p.x, p.z)) > .7f) return; Way* w = way(id, p); f32 d = std::hypot(p.x - w->p.x, p.z - w->p.z); if (d < .30f) return; V3 dir = norm(V3{p.x - w->p.x, 0, p.z - w->p.z}, {1, 0, 0}); w->p = p; if (d > 4) return;
    press(p, r, much, dir); if (dist2(p, eye) < 24 * 24) land::ring(p, .5f + .2f * std::hypot(v.x, v.z)); w->gone += d; f32 speed = std::hypot(v.x, v.z); if (kicks && speed > 2.4f && w->gone > 1.1f) { w->gone = 0; leaves(p, v, (speed - 1.5f) * .16f); }
}
}
void press(V3 p, f32 r, f32 much, V3 dir) {
    r = clampf(r, .2f, 9); if (much > .97f) brushBreak(p, r, dir); /* wheels and blasts break shrubs */ if (f32 L = std::hypot(dir.x, dir.z); L > 1.5f) { for (f32 x = .5f; x < std::min(L, 40.f); x += 1.2f) brushBreak(p + dir * (x / L - .5f), .7f, dir * (1 / L)); dir = dir * (1 / L); } /* a direction in metres: a trunk lies there with its middle at p (fell.cpp), and what stood under it lies too */ if (much < .03f || std::abs(p.x) > 1020 || std::abs(p.z) > 1020) return; i32 x0 = (i32)std::floor((p.x - r) / CELL_), x1 = (i32)std::floor((p.x + r) / CELL_), z0 = (i32)std::floor((p.z - r) / CELL_), z1 = (i32)std::floor((p.z + r) / CELL_); bool out = std::abs(dir.x) + std::abs(dir.z) < .01f;
    for (i32 z = z0; z <= z1; z++) for (i32 x = x0; x <= x1; x++) { V3 d{(f32(x) + .5f) * CELL_ - p.x, 0, (f32(z) + .5f) * CELL_ - p.z}; f32 l = std::hypot(d.x, d.z), k = much * clampf(1.35f - l / r, 0, 1); if (k < .03f) continue; auto& c = at(x, z); bool same = c.x == x && c.z == z; f32 had = same ? still(c, W.time) : 0; V3 to = out ? d * (1 / std::max(l, .05f)) : dir; V3 old{c.dx / 127.f, 0, c.dz / 127.f}; if (same && had > .05f) to = norm(old * had + to * k, to); f32 now = clampf(std::max(k, had) + .25f * std::min(k, had)); c = {(i16)x, (i16)z, (f32)W.time, (u8)std::lround(now * 255), (i8)std::lround(clampf(to.x, -1, 1) * 127), (i8)std::lround(clampf(to.z, -1, 1) * 127), (u8)std::lround(clampf(std::min(had, now)) * 255)}; }
}
Trod trod(f32 x, f32 z) { i32 a = (i32)std::floor(x / CELL_), b = (i32)std::floor(z / CELL_); const Cell_& c = at(a, b); if (!c.much || c.x != a || c.z != b) return {}; f32 k = still(c, W.time); return {k, c.dx / 127.f * k, c.dz / 127.f * k}; }
void trodStart() { for (auto& c : cells) c = {}; nWays = 0; }
void trodStep() {
    for (auto& c : land::changed()) dugSmall(c.x0, c.z0, c.x1, c.z1);
    if (auto o = plat::option("press"); !o.empty()) { f32 x, z, r, m, dx = 0, dz = 0; if (sscanf(o.c_str(), "%f,%f,%f,%f,%f,%f", &x, &z, &r, &m, &dx, &dz) >= 4) { if (dx || dz) for (f32 t = 0; t < 12; t += .3f) press({x + dx * t, 0, z + dz * t}, r, m, {dx, 0, dz}); else press({x, 0, z}, r, m, {}); } }   // --press=x,z,radius,how much[,dx,dz: a track of 12 m] : for pictures
    auto& me = player::me(); V3 eye = me.p; if (len2(eye) == 0) return; if (!cars::find(me.inCar)) { walks(W.player, me.p, me.v, .38f, .55f, eye, true); if (me.stance > 1.4f || me.down) press(me.p, .7f, .8f, {}); }
    for (auto& m : mind::men()) { if (m.car && m.seat >= 0) continue; if (m.alive && !m.down) walks(m.id, m.p, m.v, .38f, .50f, eye, dist2(m.p, eye) < 30 * 30); else if (dist2(m.p, eye) < SEEN * SEEN) { Way* w = way(m.id, m.p + V3{9, 0, 0}); if (dist2(w->p, m.p) > .04f) { w->p = m.p; press(m.p, .95f, .95f, {}); } } }
    for (auto& r : robots::all()) if (!r.below && r.type != robots::Type::Hunter && r.type != robots::Type::Thread && r.type != robots::Type::Bird) walks(r.id, r.p, r.v, .36f, .5f, eye, false);
    for (auto& c : cars::all()) { if (dist2(c.at.p, eye) > SEEN * SEEN) continue; Way* w = way(c.id, c.at.p + V3{9, 0, 0}); if (dist2(w->p, c.at.p) < .25f * .25f) continue; w->p = c.at.p; V3 f = rot(c.at.q, V3{0, 0, -1}), s = rot(c.at.q, V3{1, 0, 0}), d = norm(V3{f.x, 0, f.z}, {0, 0, -1}); for (i32 i = 0; i < 4; i++) press(c.at.p + s * (i & 1 ? .78f : -.78f) + f * (i & 2 ? 1.35f : -1.35f), .34f, 1, d); press(c.at.p, .9f, .35f, d); if (dist2(c.at.p, eye) < 24 * 24) { land::ring(c.at.p + s * .78f + f * 1.35f, 1.6f); land::ring(c.at.p - s * .78f + f * 1.35f, 1.6f); } }
    ev::each<Blast>([&](const Blast& b) { f32 g = land::height(b.at.x, b.at.z); if (b.at.y - g > 4) return; f32 r = clampf(3.4f * std::cbrt(std::max(b.kg, .01f)), .8f, 9); press({b.at.x, g, b.at.z}, r, 1, {}); rub({b.at.x, g + .8f, b.at.z}, r * 2.8f, 1); /* the wave runs through grass and brush far beyond what it lays flat */ if (r > 1.5f && dist2(b.at, eye) < 60 * 60) for (u32 i = 0; i < 7; i++) { f32 a = f32(i) * .8976f + b.at.x; V3 o{std::cos(a), 0, std::sin(a)}, p = V3{b.at.x, 0, b.at.z} + o * (r * (.55f + .12f * f32(i % 3))); p.y = land::height(p.x, p.z); leaves(p, o * 6, 1.2f); } });
}
}
