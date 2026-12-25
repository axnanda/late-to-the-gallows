#include "boil.h"
#include "../game/world.h"
#include "../land/land.h"
#include "../render/passes.h"
#include <algorithm>
#include <cmath>
namespace fx {
namespace {
struct Body { bool on = false; Boil b; V3 c, v, foot; f32 age = 0, r = 0, roll = 0, seed = 0, skirt = 0; };
Body bodies[BOILS]; u32 seeds = 1;
// it is thrown out to half its size at once, takes in air and grows on for as long as it lives
f32 sizeOf(const Boil& b, f32 t) { return b.wide * ((1 - std::exp(-t * 9)) * .78f + .22f * std::min(1.f, t) + .16f * std::sqrt(std::max(0.f, t - .25f)) + .035f * t); }
f32 skirtOf(const Boil& b, f32 t) { return b.skirt * (1 - std::exp(-t * 2.3f)) * (1 + .05f * t); }
}
void boilStart(u32 seed) { for (auto& a : bodies) a = {}; seeds = seed * 13 + 1; }
void boil(const Boil& b) {
    Body* to = &bodies[0]; for (auto& a : bodies) { if (!a.on) { to = &a; break; } if (a.age / a.b.life > to->age / to->b.life) to = &a; }
    for (auto& a : bodies) if (a.on && a.age < .25f && dist2(a.b.at, b.at) < sq(.7f * a.b.wide)) { a.b.wide = std::min(std::cbrt(a.b.wide * a.b.wide * a.b.wide + b.wide * b.wide * b.wide), 14.f); a.b.skirt = std::min(a.b.skirt + .3f * b.skirt, 30.f); a.b.hot = std::max(a.b.hot, b.hot); a.b.burns = std::max(a.b.burns, b.burns); a.b.life = std::max(a.b.life, b.life); return; }   // several charges side by side make one cloud
    *to = {}; to->on = true; to->b = b; to->b.wide = clampf(b.wide, .2f, 14); to->c = b.at + V3{0, .35f * b.wide, 0}; to->foot = {b.at.x, b.ground, b.at.z}; to->v = {0, b.rise, 0}; to->seed = f32((seeds++ * 53) % 211) * .173f;
}
void boilStep(f32 dt) {
    for (auto& a : bodies) if (a.on) {
        a.age += dt; if (a.age > a.b.life) { a.on = false; continue; }
        const bool in = a.b.roomHalf.x > 0; V3 w = in ? V3{} : wind(a.c); f32 above = clampf((a.c.y - a.b.ground) / 9), up = a.b.lift * std::pow(1 + a.age * .55f, -.7f), k = 1 - std::exp(-dt * 1.9f); a.v += (V3{w.x * (.16f + .55f * above), up, w.z * (.16f + .55f * above)} - a.v) * k; a.c += a.v * dt;
        V3 wf = in ? V3{} : wind(a.foot + V3{0, 1, 0}); a.foot.x += wf.x * .16f * dt; a.foot.z += wf.z * .16f * dt; if (!in) a.foot.y = std::max(land::height(a.foot.x, a.foot.z), a.b.ground - 1.5f); else { f32 top = a.b.room.p.y + a.b.roomHalf.y - .3f * a.r; if (a.c.y > top) a.c.y = top, a.v.y = 0; }
        a.r = sizeOf(a.b, a.age); a.skirt = skirtOf(a.b, a.age); a.roll += dt * (3.4f * std::max(a.v.y, .25f) / std::max(a.r, .3f) * .55f + .10f);
        if (a.b.stem > 0 || a.b.skirt > 0) a.c.y = std::max(a.c.y, a.foot.y + .42f * a.r);
    }
}
u32 boilRows(std::span<BoilRow> out, const View& v) {
    struct Seen { u32 i; f32 far_, area, near_; V4 rect, lo, hi; } s[BOILS]; u32 n = 0; V3 R{v.view.c[0].x, v.view.c[1].x, v.view.c[2].x}, U{v.view.c[0].y, v.view.c[1].y, v.view.c[2].y}, F{-v.view.c[0].z, -v.view.c[1].z, -v.view.c[2].z}; f32 ty = std::tan(v.fovY * .5f), tx = ty * f32(v.size.x) / f32(v.size.y);
    for (u32 i = 0; i < BOILS; i++) {
        auto& a = bodies[i]; if (!a.on || a.r < .05f) continue; f32 r = a.r * 1.30f; V3 lo = a.c - V3{r, r, r}, hi = a.c + V3{r, r, r}; f32 low = a.foot.y - .6f - .06f * a.skirt; if (a.b.skirt > 0) { f32 q = a.skirt * 1.18f + .5f; lo = min3(lo, V3{a.foot.x - q, low, a.foot.z - q}); hi = max3(hi, V3{a.foot.x + q, a.foot.y + .30f * a.skirt + .4f, a.foot.z + q}); } if (a.b.stem > 0) lo.y = std::min(lo.y, low); if (a.b.stem > 0 || a.b.skirt > 0) lo.y = std::max(lo.y, low);
        f32 cs = 1, sn = 0; if (a.b.roomHalf.x > 0) { // as wide as the cloud, but never through the walls
            V3 X = rot(a.b.room.q, {1, 0, 0}); f32 l = std::max(1e-4f, std::hypot(X.x, X.z)); cs = X.x / l; sn = X.z / l; auto to = [&](V3 p) { return V3{p.x * cs + p.z * sn, p.y, p.z * cs - p.x * sn}; }; V3 m = to((lo + hi) * .5f), h = (hi - lo) * .5f, c = to(a.b.room.p); const V3 rh = a.b.roomHalf; lo = max3(m - h, c - rh); hi = min3(m + h, c + rh); if (lo.x >= hi.x || lo.y >= hi.y || lo.z >= hi.z) continue; }
        V4 b{1, 1, -1, -1}; f32 near_ = 1e9f; bool inside = false; for (int k = 0; k < 8; k++) { V3 p{k & 1 ? hi.x : lo.x, k & 2 ? hi.y : lo.y, k & 4 ? hi.z : lo.z}; p = {p.x * cs - p.z * sn, p.y, p.x * sn + p.z * cs}; V3 d = p - v.eye; f32 z = dot(d, F); near_ = std::min(near_, z); if (z < .2f) { inside = true; continue; } f32 x = dot(d, R) / (z * tx), y = dot(d, U) / (z * ty); b = {std::min(b.x, x), std::min(b.y, y), std::max(b.z, x), std::max(b.w, y)}; }
        if (near_ > 900) continue; if (inside) { if (!v.frustum.sees({a.c, len(hi - lo) * .5f})) continue; b = {-1, -1, 1, 1}; } b = {std::max(b.x, -1.f), std::max(b.y, -1.f), std::min(b.z, 1.f), std::min(b.w, 1.f)}; if (b.x >= b.z || b.y >= b.w) continue; s[n++] = {i, dist(a.c, v.eye), (b.z - b.x) * (b.w - b.y) * .25f, std::max(near_, v.near_ * 1.5f), b, v4(lo, cs), v4(hi, sn)}; }
    u32 most = std::min((u32)out.size(), BOILS_SEEN); std::sort(s, s + n, [](const Seen& a, const Seen& b) { return a.area > b.area; }); n = std::min(n, most); f32 all = 0; for (u32 k = 0; k < n; k++) all += s[k].area; std::sort(s, s + n, [](const Seen& a, const Seen& b) { return a.far_ > b.far_; }); f32 steps = std::floor(clampf(34 / std::sqrt(std::max(all / .5f, 1.f)), 16, 34));
    for (u32 k = 0; k < n; k++) {
        auto& a = bodies[s[k].i]; auto& o = out[k]; f32 old = a.age / a.b.life, thin = sq(a.r / a.b.wide), hot = a.b.hot > 0 ? clampf(1 - a.age / std::max(a.b.burns, .05f)) : 0; hot = std::sqrt(hot) * std::min(1.f, .55f + a.b.hot);
        o.rect = s[k].rect; o.cap = v4(a.c, a.r); o.foot = v4(a.foot, a.b.stem * a.r * (1 + .15f * a.age / a.b.life)); o.soot = v4(a.b.soot, a.b.thick * 9 / std::max(a.b.wide, .3f) / std::max(thin, .5f) * (1 - .72f * smooth(.12f, .60f, old)) * (1 - smooth(.60f, 1.f, old))); o.soil = v4(a.b.soil, a.b.soiled); o.heat = {hot, a.roll, steps, a.seed};
        o.skirt = {a.skirt, (.05f + .10f * (1 - std::exp(-a.age * 1.2f))) * a.b.skirt + .12f, (1 - smooth(.35f, .85f, old)) * std::min(1.f, a.age * 12), s[k].near_}; o.form = {smooth(.10f, 1.3f, a.age * 1.2f) * (a.b.stem > .5f ? .35f : a.b.stem > 0 ? 1.f : .25f), old, a.b.stem > 0 || a.b.skirt > 0 ? a.foot.y : -1e5f, a.age}; o.lo = s[k].lo; o.hi = s[k].hi;
    }
    return n;
}
}
