// What of the weapons lies, sticks, hangs or flies in the picture: bolts, stones, cans, rounds of the forty, charges, burning stars, cases. The gun in the hands is drawn by player/.
#include "own.h"
#include "../post/post.h"
#include "../render/draw.h"
namespace guns {
using phys::Mat;
struct Pool { const char* model; u32 most; f32 size; res::ModelId id = 0; draw::Obj obj[32]; u32 used = 0, was = 0; };
static Pool pools[] = {{"kit/arrow", 24, 1}, {"gun/frag", 4, 1}, {"gun/stun", 4, 1}, {"kit/smoke", 4, 1}, {"gun/firebottle", 4, 1}, {"kit/round40", 6, 1}, {"kit/charge", 24, 1}, {"gun/bomb", 2, .6f}}; enum { PArrow, PFrag, PStun, PSmoke, PBottle, PForty, PCharge, PRocket };
struct Glow { draw::Lamp lamp; fx::Source smoke; }; static Glow glows[16]; static bool made;
static void put(int k, const Pose& p, bool jump) { Pool& q = pools[k]; if (!q.id || q.used >= q.most) return; draw::Obj o = q.obj[q.used++]; if (!o) return; if (q.used > q.was || jump) { draw::show(o, true); draw::jump(o, p); } else draw::move(o, p); }
// Spent tubes: the last four that he let go of. They fall, knock once, roll over and lie there on their long side
struct Shed { res::ModelId id = 0; draw::Obj obj; Pose at, was; V3 v, w; f32 low = .06f /* half its height, lying */; u8 hops = 0; bool used = false, lies = false, fresh = false; }; static Shed sheds[4]; static u32 nextShed;
u32 shedLying() { u32 n = 0; for (auto& t : sheds) n += t.used && t.lies; return n; }
void shed(const Spec& s, const Pose& from, V3 v) { Shed& t = sheds[nextShed++ % 4]; auto id = res::model(s.model); if (t.obj && t.id != id) { draw::drop(t.obj); t.obj = {}; } auto obj = t.obj; t = {}; t.obj = obj; t.id = id; t.at = t.was = from; t.v = v; t.w = rot(from.q, {.9f, .4f, 2.2f}); t.used = t.fresh = true; }
void shedStep(f32 dt) {
    for (auto& t : sheds) { if (!t.used || t.lies) continue; t.was = t.at; t.v.y -= 9.81f * dt; V3 to = t.at.p + t.v * dt, at, n{0, 1, 0}; Mat m = Mat::None; bool met = false; if (auto h = ask.ray(t.at.p, to - V3{0, t.low, 0}, phys::World | phys::Moving, W.player)) { at = h.at; n = h.normal; m = h.mat; met = true; } else if (ask.ground(t.at.p, to - V3{0, t.low, 0}, at, n, m)) met = true;
        f32 w = len(t.w); if (w > .01f) t.at.q = norm(axisAngle(t.w * (1 / w), w * dt) * t.at.q); if (!met) { t.at.p = to; if (to.y < -200) t.used = false; continue; }
        V3 axis = rot(t.at.q, {0, 0, 1}), flat_ = norm(axis - n * dot(axis, n), {1, 0, 0}); t.at.q = nlerp(t.at.q, lookAlong(flat_ * -1.f), t.hops ? 1.f : .6f); t.at.p = at + n * t.low; f32 hit = -dot(t.v, n); if (t.hops == 0) { bool soft = m == Mat::Earth || m == Mat::Hay || m == Mat::Cloth; sound(soft ? "case_dirt" : "case_hull", at, 1, .45f); noise(at, soft ? 9 : 22, Noise::Metal, W.player); }
        if (++t.hops > 2 || hit < .8f) { t.lies = true; continue; } t.v = (t.v - n * dot(t.v, n)) * .5f + n * (hit * .22f); t.w = t.w * .4f; }
}
static void shedShow(f32 part) { for (auto& t : sheds) { if (!t.used || !t.id) { if (t.obj) draw::show(t.obj, false); continue; } if (!t.obj) t.obj = draw::add(t.id, t.at); Pose p = t.lies ? t.at : Pose{mix(t.was.p, t.at.p, part), nlerp(t.was.q, t.at.q, part)}; if (t.fresh) { t.fresh = false; draw::show(t.obj, true); draw::jump(t.obj, p); } else draw::move(t.obj, p); } }
void showStart() { for (auto& t : sheds) { if (t.obj) draw::drop(t.obj); t = {}; } nextShed = 0; for (auto& q : pools) { for (auto& o : q.obj) { if (o) draw::drop(o); o = {}; } q.id = res::model(q.model); q.used = q.was = 0; if (q.id) for (u32 i = 0; i < q.most; i++) { q.obj[i] = draw::add(q.id, {}, {q.size, q.size, q.size}); draw::show(q.obj[i], false); } } for (auto& g : glows) { if (g.lamp) draw::drop(g.lamp); if (g.smoke) fx::stop(g.smoke); g = {}; } made = true; }
void show(f32 part) {
    if (!made) return; casesShow(part); shedShow(part); // what is seen through a sight: player/sights.cpp
    for (auto& q : pools) { q.was = q.used; q.used = 0; } f32 back = (1 - part) * W.dt;
    for (u32 i = 0; i < bulletCount; i++) { auto& b = bullets[i]; V3 p = b.p - b.v * back; Quat turn = len2(b.v) > .01f ? lookAlong(norm(b.v)) : Quat{}; if (b.fly == Fly::Arrow) put(PArrow, {p, turn}, false); else if (b.fly == Fly::Forty) put(PForty, {p, turn}, false); else if (b.fly == Fly::Rocket) put(PRocket, {p, turn}, false); else if (b.fly == Fly::Thrown && b.what < Stone) { f32 a = b.hops && len2(b.v) < .1f ? 1.4f : b.age * 11; put(PFrag + b.what, {p, axisAngle(norm(V3{.8f, .3f, .5f}), a)}, false); } }
    for (u32 i = arrowCount; i-- > 0;) if (!arrows[i].stone) put(PArrow, {arrows[i].p - arrows[i].dir * .30f, lookAlong(arrows[i].dir)}, false);
    for (auto& c : charge) { V3 t, s; frameOf(norm(c.n), t, s); put(PCharge, {c.at + norm(c.n) * .02f, fromTo({0, 1, 0}, norm(c.n))}, false); }
    for (auto& q : pools) for (u32 i = q.used; i < q.was; i++) draw::show(q.obj[i], false);
    for (u32 i = 0; i < 16; i++) { auto& g = glows[i]; if (i < flares.size()) { auto& f = flares[i]; f32 k = clampf(f.t / 3) * (.85f + .15f * std::sin(f32(W.time) * 31 + i * 2.f)); draw::Light l{f.p - f.v * back, 160, {60000 * k, 17000 * k, 9000 * k}, .06f}; if (!g.lamp) { g.lamp = draw::lamp(l); g.smoke = fx::source({fx::Smoke, f.p, {0, 1, 0}, .4f, 0, {.8f, .72f, .7f, 1}}, 12); } else { draw::set(g.lamp, l); fx::move(g.smoke, l.p, {0, 1, 0}); } } else if (g.lamp) { draw::drop(g.lamp); fx::stop(g.smoke); g = {}; } }
}
}
