// What of the weapons lies, sticks, hangs or flies in the picture: bolts, stones, cans, rounds of the forty, charges, burning stars, cases. The gun in the hands is drawn by player/.
#include "own.h"
#include "../post/post.h"
#include "../render/draw.h"
namespace guns {
struct Pool { const char* model; u32 most; f32 size; res::ModelId id = 0; draw::Obj obj[32]; u32 used = 0, was = 0; };
static Pool pools[] = {{"kit/arrow", 24, 1}, {"gun/frag", 4, 1}, {"gun/stun", 4, 1}, {"kit/smoke", 4, 1}, {"gun/firebottle", 4, 1}, {"kit/round40", 6, 1}, {"kit/charge", 24, 1}, {"gun/bomb", 2, .6f}}; enum { PArrow, PFrag, PStun, PSmoke, PBottle, PForty, PCharge, PRocket };
struct Glow { draw::Lamp lamp; fx::Source smoke; }; static Glow glows[16]; static bool made;
static void put(int k, const Pose& p, bool jump) { Pool& q = pools[k]; if (!q.id || q.used >= q.most) return; draw::Obj o = q.obj[q.used++]; if (!o) return; if (q.used > q.was || jump) { draw::show(o, true); draw::jump(o, p); } else draw::move(o, p); }
void showStart() { for (auto& q : pools) { for (auto& o : q.obj) { if (o) draw::drop(o); o = {}; } q.id = res::model(q.model); q.used = q.was = 0; if (q.id) for (u32 i = 0; i < q.most; i++) { q.obj[i] = draw::add(q.id, {}, {q.size, q.size, q.size}); draw::show(q.obj[i], false); } } for (auto& g : glows) { if (g.lamp) draw::drop(g.lamp); if (g.smoke) fx::stop(g.smoke); g = {}; } made = true; }
void show(f32 part) {
    if (!made) return; casesShow(part); // what is seen through a sight: player/sights.cpp
    for (auto& q : pools) { q.was = q.used; q.used = 0; } f32 back = (1 - part) * W.dt;
    for (u32 i = 0; i < bulletCount; i++) { auto& b = bullets[i]; V3 p = b.p - b.v * back; Quat turn = len2(b.v) > .01f ? lookAlong(norm(b.v)) : Quat{}; if (b.fly == Fly::Arrow) put(PArrow, {p, turn}, false); else if (b.fly == Fly::Forty) put(PForty, {p, turn}, false); else if (b.fly == Fly::Rocket) put(PRocket, {p, turn}, false); else if (b.fly == Fly::Thrown && b.what < Stone) { f32 a = b.hops && len2(b.v) < .1f ? 1.4f : b.age * 11; put(PFrag + b.what, {p, axisAngle(norm(V3{.8f, .3f, .5f}), a)}, false); } }
    for (u32 i = arrowCount; i-- > 0;) if (!arrows[i].stone) put(PArrow, {arrows[i].p - arrows[i].dir * .30f, lookAlong(arrows[i].dir)}, false);
    for (auto& c : charge) { V3 t, s; frameOf(norm(c.n), t, s); put(PCharge, {c.at + norm(c.n) * .02f, fromTo({0, 1, 0}, norm(c.n))}, false); }
    for (auto& q : pools) for (u32 i = q.used; i < q.was; i++) draw::show(q.obj[i], false);
    for (u32 i = 0; i < 16; i++) { auto& g = glows[i]; if (i < flares.size()) { auto& f = flares[i]; f32 k = clampf(f.t / 3) * (.85f + .15f * std::sin(f32(W.time) * 31 + i * 2.f)); draw::Light l{f.p - f.v * back, 160, {60000 * k, 17000 * k, 9000 * k}, .06f}; if (!g.lamp) { g.lamp = draw::lamp(l); g.smoke = fx::source({fx::Smoke, f.p, {0, 1, 0}, .4f, 0, {.8f, .72f, .7f, 1}}, 12); } else { draw::set(g.lamp, l); fx::move(g.smoke, l.p, {0, 1, 0}); } } else if (g.lamp) { draw::drop(g.lamp); fx::stop(g.smoke); g = {}; } }
}
}
