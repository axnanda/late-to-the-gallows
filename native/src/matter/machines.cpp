// Machines that are shot, rammed or blown up: craters that go with the limb, plates that fly off and stay, oil that runs from the joint for a while, sparks after the blow. robots::hurt() says what fails; this is only what one sees of it.
// At most 16 of them run or spark at once. Nothing is made in here but plates out of matter's own pool.
#include "inner.h"
#include "../fx/fx.h"
#include "../fx/wounds.h"
#include "../player/player.h"
#include "../robots/robots.h"
namespace matter {
namespace {
struct Bleed { Id who; V3 at, out; f32 oil = 0 /* s left */, spark = 0, next = 0; }; Bleed bleeds[16]; u32 at_, tick_;
bool machine(Id i) { Kind k = kindOf(i); return k == Kind::Robot || k == Kind::Drone; }
void bleed(Id who, V3 at, V3 out, f32 oil, f32 spark) { auto* m = robots::find(who); if (!m) return; Pose in = inverse(Pose{m->p, m->q}); V3 l = in * at; for (auto& b : bleeds) if (b.who == who && dist2(b.at, l) < .04f) { b.oil = std::min(14.f, b.oil + oil * .5f); b.spark = std::max(b.spark, spark); return; } Bleed* q = &bleeds[at_++ % std::size(bleeds)]; for (auto& b : bleeds) if (!b.who) { q = &b; break; } *q = {who, l, rot(in.q, norm(out, {0, 1, 0})), oil, spark, .3f}; }
}
void machinesStart() { for (auto& b : bleeds) b = {}; at_ = tick_ = 0; }
f32 plateChance(f32 joule) { return joule <= 0 ? 0 : clampf((joule - 900) / 9000, 0, .6f); }                                                    // a rifle now and then, a heavy gun every other time, a pistol never
void machinesStep() {
    tick_++; ev::each<Hit>([](const Hit& h) { if (!machine(h.on) || h.joule < 40 || !isPlace(h.at)) return; if (h.gun) { fx::Cut c; c.in = fx::Into::Plate; c.at = h.at; c.dir = h.dir; c.normal = h.normal; c.r = std::min(.009f + .012f * h.joule / (h.joule + 2500), .022f); c.thick = .02f; c.through = false; fx::woundRobot(h.on, c); }
        if (R.chance(plateChance(h.joule))) { V3 out = norm(h.normal, {0, 1, 0}); scrap(h.at + out * .06f, {R.range(.025f, .06f), .002f, R.range(.02f, .045f)}, out * R.range(1.f, 3.5f) + V3{R.gauss(), 1.6f + std::fabs(R.gauss()), R.gauss()} * .8f, R.u()); }
        if (h.joule > 500 && R.chance(clampf(h.joule / 5000, .1f, .8f))) bleed(h.on, h.at, h.normal, R.range(2.f, 5.f), 0); });
    ev::each<Broke>([](const Broke& b) { if (!machine(b.what) || !isPlace(b.at)) return; auto* m = robots::find(b.what); V3 v = m ? m->v : V3{}; u32 n = u32(clampf(1 + b.mass * .35f, 2, 5)); for (u32 k = 0; k < n; k++) { V3 r{R.range(-1, 1), R.range(.2f, 1), R.range(-1, 1)}; scrap(b.at + r * .10f, {R.range(.03f, .085f), .0022f, R.range(.025f, .055f)}, v + r * R.range(1.2f, 4.f), R.u()); } fx::burst({fx::Sparks, b.at, {0, 1, 0}, 1.3f, 0, {}, (u32)Mat::Metal}); bleed(b.what, b.at, {R.range(-1, 1), .2f, R.range(-1, 1)}, R.range(6.f, 11.f), R.range(1.5f, 4.f)); });
    V3 eye = player::me().p; for (auto& b : bleeds) { if (!b.who) continue; auto* m = robots::find(b.who); if (!m || (b.oil <= 0 && b.spark <= 0)) { b = {}; continue; } b.oil -= W.dt; b.spark -= W.dt; Pose p{m->p, m->q}; V3 at = p * b.at, out = rot(p.q, b.out); if (dist2(at, eye) > 45 * 45) continue; if (b.oil > 0 && tick_ % 3 == 0) fx::jet(at, m->v + out * clampf(b.oil * .12f, .1f, .8f), true, .0025f); if (b.spark > 0 && (b.next -= W.dt) <= 0) { b.next = R.range(.12f, .9f); fx::burst({fx::Sparks, at, out + V3{0, .5f, 0}, R.range(.2f, .7f), 0, {}, (u32)Mat::Metal}); } }
}
}
