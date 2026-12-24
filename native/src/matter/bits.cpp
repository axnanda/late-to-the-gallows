#include "bits.h"
#include "mesh.h"
#include "../cars/cars.h"
#include "../fx/fx.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../player/player.h"
#include "../snd/snd.h"
namespace matter {
namespace {
constexpr u32 Most = 1500, Rays = 90 /* a step */, Shapes = 4;
struct Small { V3 p, v, w; Quat q; f32 k = 1, low = .004f; draw::Obj o; f64 born = 0; u8 what = 0, shape = 0; bool on = false, rest = false, moved = false; }; std::vector<Small> B; std::vector<u16> live; /* those that move */ u32 next_, turn_, onN; u32 models[(u32)Bit::Kinds][Shapes]; bool made;
Rng G_;
u32 pebble(V3 z, u32 seed, u32 look, u32 core) { V3 s[2]{}; Rng g(seed); for (auto& p : s) p = {g.range(-.4f, .4f) * z.x, g.range(-.4f, .4f) * z.y, g.range(-.4f, .4f) * z.z}; V3 all[6] = {{}, s[0] + z * .9f, s[1] - z * .8f, V3{z.x, -z.y, z.z} * .75f, V3{-z.x, z.y, z.z} * .7f, V3{z.x * .8f, z.y * .3f, -z.z * .8f}}; Crumb c[MostCells]; u32 n = fracture(z * 1.6f, all, {1, 1, 1}, look, core, .5f, false, c, seed); u32 best = 0; f32 d = 1e9f; for (u32 k = 0; k < n; k++) { f32 e = len2(c[k].mid); if (e < d) d = e, best = k; } for (u32 k = 0; k < n; k++) if (k != best) dropMade(c[k].model); return n ? c[best].model : 0; }
void shapes() {
    if (made) return; made = true; for (u32 k = 0; k < Shapes; k++) {
        Plank p; p.axis = 2; p.look = stuffLook(Mat::Board); p.skin = CoreWood; p.size = {.007f + .004f * k, .0035f + .001f * (k & 1), .05f + .02f * k}; p.jag[0] = p.jag[1] = .03f; p.seed[0] = 31 + k; p.seed[1] = 77 + k; models[(u32)Bit::Splinter][k] = plank(p);
        p.skin = k & 1 ? (u32)CoreWood : 0u; p.look = stuffLook(k & 1 ? Mat::Board : Mat::Wood); p.size = {.018f + .010f * k, .009f, .16f + .06f * k}; p.jag[0] = p.jag[1] = .07f; p.seed[0] = 131 + k; p.seed[1] = 177 + k; models[(u32)Bit::Long][k] = plank(p);
        V3 z{.030f + .006f * k, .022f, .034f}; models[(u32)Bit::Clay][k] = pebble(z, 5 + k, stuffLook(Mat::Brick), CoreClay); models[(u32)Bit::Lime][k] = pebble(k < 2 ? V3{.05f, .009f, .045f} : z, 15 + k, stuffLook(Mat::Concrete), CoreLime); models[(u32)Bit::Stone][k] = pebble(z, 25 + k, stuffLook(Mat::Rock), CoreStone);
        models[(u32)Bit::Glass][k] = shard({.035f + .02f * k, .0032f, .03f + .012f * k}, 41 + k, stuffLook(Mat::Glass)); models[(u32)Bit::Tin][k] = torn({.07f + .03f * k, .001f, .035f + .012f * k}, 51 + k, stuffLook(Mat::Sheet), CoreSteel);
        M.clear(1); M.core = CoreWool; lumpInto({.05f + .02f * k, .018f + .006f * (k & 1), .04f + .012f * k}, {}, 61 + k, .75f); M.core = 0; models[(u32)Bit::Wool][k] = finish(stuffLook(Mat::Cloth));
        M.clear(1); for (u32 q = 0; q < 5; q++) { Rng g(q * 9 + k * 71); f32 a = g.f() * TAU; V3 d{std::cos(a), g.range(-.1f, .15f), std::sin(a)}, s{-d.z, 0, d.x}, c{g.range(-.03f, .03f), .002f * q, g.range(-.03f, .03f)}; M.core = CoreHay; f32 l = g.range(.03f, .08f); M.tri(c - d * l - s * .0012f, c - d * l + s * .0012f, c + d * l, {0, 1, 0}, d); M.tri(c - d * l - s * .0012f, c - d * l + s * .0012f, c + d * l, {0, -1, 0}, d); } M.core = 0; models[(u32)Bit::Straw][k] = finish(stuffLook(Mat::Hay)); }
}
struct How { f32 bounce, slow, air, low; }; constexpr How how[(u32)Bit::Kinds] = {{.22f, .55f, .5f, .003f}, {.25f, .6f, .25f, .006f}, {.30f, .55f, .1f, .014f}, {.16f, .5f, .2f, .010f}, {.34f, .6f, .1f, .014f}, {.20f, .7f, .15f, .002f}, {.26f, .6f, .9f, .004f}, {.02f, .2f, 3.2f, .012f}, {.02f, .3f, 2.6f, .004f}};
void start(Small& b, V3 v, V3 w) { b.v = v; b.w = w; if (b.rest) { b.rest = false; if (live.size() < Most) live.push_back((u16)(&b - B.data())); } }
}
u32 bits() { return onN; } u32 bitsAwake() { return (u32)live.size(); }
void bitsStart() { if (B.empty()) { B.resize(Most); live.reserve(Most); } for (auto& b : B) { if (b.o) draw::drop(b.o); b = {}; } live.clear(); next_ = turn_ = onN = 0; G_ = Rng(W.seed * 77 + 5); shapes(); }
void bitsOut(Bit what, V3 at, V3 dir, f32 speed, u32 count, V3 spread, const Quat& turn, f32 size) {
    if (B.empty() || !made || !isPlace(at) || !isPlace(dir)) return; f32 far_ = dist(at, player::me().p); if (far_ > 120) return; if (far_ > 45) count = (count + 2) / 3; count = std::min(count, 60u); dir = norm(dir, {0, 1, 0}); const How& H = how[(u32)what];
    for (u32 n = 0; n < count; n++) { u32 slot = next_; next_ = (next_ + 1) % Most; auto& b = B[slot]; bool was = b.on && !b.rest; if (b.o) draw::drop(b.o); if (!b.on) onN++; b = {}; b.on = true; b.what = (u8)what; b.shape = (u8)G_.below(Shapes); b.k = size * G_.range(.6f, 1.5f); b.low = H.low * b.k; b.born = W.time; b.p = at + rot(turn, V3{G_.range(-1, 1) * spread.x, G_.range(-1, 1) * spread.y, G_.range(-1, 1) * spread.z}); b.q = norm(Quat{G_.gauss(), G_.gauss(), G_.gauss(), G_.gauss()}); V3 r{G_.gauss(), G_.gauss(), G_.gauss()}; b.v = dir * (speed * G_.range(.25f, 1.1f)) + r * (speed * .28f + .35f); b.w = V3{G_.gauss(), G_.gauss(), G_.gauss()} * 9.f;
        b.o = draw::add(models[(u32)what][b.shape], {b.p, b.q}, {b.k, b.k, b.k}, b.k > 1.1f && (what == Bit::Long || what == Bit::Clay || what == Bit::Stone || what == Bit::Wool) ? 0u : (u32)draw::NoShadow); if (!was && live.size() < Most) live.push_back((u16)slot); }
}
void bitsOf(Mat m, V3 at, V3 dir, f32 speed, u32 n, V3 s, const Quat& t, f32 z) {
    switch (m) { case Mat::Wood: case Mat::Board: case Mat::WoodLive: bitsOut(Bit::Splinter, at, dir, speed, n - n / 3, s, t, z); bitsOut(Bit::Long, at, dir, speed * .8f, n / 3, s, t, z); break; case Mat::Brick: bitsOut(Bit::Clay, at, dir, speed, n, s, t, z); break; case Mat::Concrete: bitsOut(Bit::Lime, at, dir, speed, n, s, t, z); break; case Mat::Rock: bitsOut(Bit::Stone, at, dir, speed, n, s, t, z); break; case Mat::Glass: case Mat::Ice: bitsOut(Bit::Glass, at, dir, speed, n, s, t, z); break; case Mat::Sheet: case Mat::Metal: bitsOut(Bit::Tin, at, dir, speed, (n + 1) / 2, s, t, z); break; case Mat::Hay: bitsOut(Bit::Straw, at, dir, speed * .6f, n * 2, s, t, z); break; case Mat::Cloth: bitsOut(Bit::Wool, at, dir, speed * .6f, n / 2, s, t, z); break; default: break; }
}
void bitsWake(V3 at, f32 r, V3 push) { u32 n = 0; for (auto& b : B) if (b.on && b.rest && dist2(b.p, at) < r * r) { start(b, push * G_.range(.3f, 1.1f) + V3{G_.gauss(), std::fabs(G_.gauss()), G_.gauss()} * .3f, V3{G_.gauss(), G_.gauss(), G_.gauss()} * 5.f); if (++n > 200) break; } }
void bitsStep() {
    if (!onN) return; turn_++; ev::each<Blast>([](const Blast& b) { f32 r = std::min(9.f, 4 * std::cbrt(std::max(b.kg, .01f))); for (auto& q : B) if (q.on) if (f32 d = dist(q.p, b.at); d < r) { V3 v = (norm(q.p - b.at, {0, 1, 0}) + V3{0, .5f, 0}) * (14 * (1 - d / r) * G_.range(.4f, 1.1f)); start(q, q.v * .2f + v, V3{G_.gauss(), G_.gauss(), G_.gauss()} * 12.f); } });
    // feet: a quarter of the pool is asked in each step
    { static f32 rustle; rustle -= W.dt; auto& me = player::me(); f32 walks = len(flat(me.v)); struct Foot { V3 p, v; f32 r; } feet[12]; u32 n = 0; if (walks > .6f && !me.inCar) feet[n++] = {me.p, me.v, .34f}; for (auto& m : mind::men()) if (n < 9 && m.alive && !m.car && dist2(m.p, me.p) < 900) if (V3 v = m.v; len2(flat(v)) > .5f) feet[n++] = {m.p, v, .3f}; for (auto& c : cars::all()) if (n < 12 && c.body) if (V3 v = phys::vel(c.body); len2(v) > 2) feet[n++] = {c.at.p, v, 2.2f};
        if (n) { u32 hits = 0; for (u32 i = turn_ & 3; i < Most; i += 4) { auto& b = B[i]; if (!b.on || !b.rest) continue; for (u32 f = 0; f < n; f++) if (std::fabs(b.p.y - feet[f].p.y) < .5f && dist2(flat(b.p - feet[f].p), {}) < sq(feet[f].r)) { if (G_.chance(.35f)) start(b, feet[f].v * G_.range(.25f, .7f) + V3{G_.gauss() * .4f, G_.range(.2f, 1.1f), G_.gauss() * .4f}, V3{G_.gauss(), G_.gauss(), G_.gauss()} * 7.f); if (!f) hits++; break; } } if (hits && rustle <= 0) { rustle = .32f; snd::Play p; p.at = me.p; p.gain = .5f; p.vary = .12f; snd::play("step_gravel", p); ev::send(Noise{W.player, me.p, 9, Noise::Step}); } } }
    u32 rays = 0; const f32 dt = W.dt; for (size_t k = 0; k < live.size();) { auto& b = B[live[k]]; if (!b.on || b.rest) { live[k] = live.back(); live.pop_back(); continue; } const How& H = how[b.what]; k++;
        V3 old = b.p; b.v.y -= 9.81f * dt; b.v = b.v * std::max(0.f, 1 - H.air * dt); if (H.air > 2) b.v += (wind(b.p) - b.v) * std::min(1.f, dt * .5f); V3 to = b.p + b.v * dt; f32 spin = len(b.w); if (spin > .01f) b.q = norm(axisAngle(b.w / spin, spin * dt) * b.q); b.moved = true;
        // a ray for the way of the next three steps, or the bare ground when many fly at once
        bool hit = false; V3 n{0, 1, 0}; f32 g = land::height(to.x, to.z); if (((turn_ + live[k - 1]) % 3 == 0 || len2(b.v) < 4) && rays < Rays) { rays++; V3 a = old + V3{0, .02f, 0}, e = old + b.v * (dt * 3) - V3{0, b.low + .01f, 0}; if (auto r = phys::ray(a, e, phys::World); r) { hit = r.dist < len(b.v) * dt + .03f + b.low; n = r.normal; if (hit) to = r.at + n * b.low; else b.v = b.v * 1.f; if (!hit && r.dist < len(b.v) * dt * 3) { to = r.at + n * b.low; hit = true; } } } if (!hit && to.y < g + b.low) { hit = true; n = land::normal(to.x, to.z); to.y = g + b.low; } b.p = to;
        if (hit) { f32 in = dot(b.v, n); if (in < 0) { V3 t = b.v - n * in; b.v = t * H.slow - n * (in * H.bounce); b.w = b.w * .55f + cross(n, t) * (6.f * (1 - H.slow)); } if (len2(b.v) < .16f || W.time - b.born > 9) { // lies flat on what it fell on
            b.rest = true; b.v = b.w = {}; V3 up = rot(b.q, V3{0, 1, 0}); if (dot(up, n) < 0) up = -up; b.q = norm(fromTo(up, norm(n + V3{G_.gauss(), G_.gauss(), G_.gauss()} * .06f, n)) * b.q); } }
        if (b.p.y < g - 40) { b.on = false; onN--; if (b.o) draw::drop(b.o); b.o = {}; } }
}
void bitsShow(f32) { for (u32 i = 0; i < B.size(); i++) if (auto& b = B[i]; b.on && b.moved) { draw::move(b.o, {b.p, b.q}); if (b.rest) { b.moved = false; draw::jump(b.o, {b.p, b.q}); } } }
}
