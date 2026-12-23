// The buildings of the farm break: with real data (farm.pack), else there is nothing to test.
#include "test.h"
#include "../src/cars/cars.h"
#include "../src/core/clock.h"
#include "../src/farm/farm.h"
#include "../src/fx/fx.h"
#include "../src/land/land.h"
#include "../src/matter/inner.h"
#include "../src/player/player.h"
using namespace matter;
static bool have() { static bool once = [] { farm::load(); land::load(); return true; }(); (void)once; return !farm::structures().empty(); }
static void fresh(u32 seed = 1) { withFarm = true; W = {}; W.seed = seed; W.rng = Rng(seed); W.player = makeId(Kind::Player, 1); W.dt = 1.f / 60; W.weather.wetness = .5f; land::start(); phys::start(); farm::start(); matter::start(); }
struct Cost_ { f64 worst = 0, sum = 0; u32 n = 0; f64 farm = 0; }; static Cost_ run(f32 seconds) { Cost_ r; for (int k = 0; k < (int)(seconds * 60 + .5f); k++) { W.time += W.dt; f64 a = clk::now(); farm::step(); f64 b = clk::now(); matter::step(); f64 c = clk::now(); r.worst = std::max(r.worst, c - b); r.farm = std::max(r.farm, b - a); r.sum += c - b; r.n++; phys::step(); ev::turn(); } return r; }
static u32 partOfKind(const char* s, u16 flags, f32 minHalf, u32 nth = 0) { auto& S = farm::structures()[(size_t)farm::structure(s)]; for (u32 i = S.firstPart; i < S.firstPart + S.parts; i++) { auto& p = farm::parts()[i]; if ((p.flags & flags) == flags && !(p.flags & farm::Gone) && std::max({p.half.x, p.half.y, p.half.z}) >= minHalf && !nth--) return i; } return NONE; }
TEST("matter farm: every board is a node, and all stands while nobody touches it") {
    if (!have()) return; f64 a = clk::now(); fresh(); f64 b = clk::now(); EXPECT(partCount() == farm::parts().size()); auto r = run(2); u32 less = 0; for (auto& s : farm::structures()) if (whole(s.name) < .999f) { less++; if (less < 6) printf("   %s stands at %.2f\n", s.name.c_str(), whole(s.name)); } EXPECT(less == 0); printf("   start %.0f ms, step of a resting farm %.3f ms, worst %.3f\n", (b - a) * 1e3, r.sum / r.n * 1e3, r.worst * 1e3);
}
TEST("matter farm: one board, one post: the barn stays") {
    if (!have()) return; fresh(); run(.2f); u32 p = partOfKind("barn", 0, .8f, 40); breakPart(p, partPose(p).p, {1, 0, 0}, 1e6f, {}); run(3); f32 one = whole("barn"); u32 q = partOfKind("barn", farm::Holds, 1.2f, 3); breakPart(q, partPose(q).p, {1, 0, 0}, 1e7f, {}); run(5); f32 two = whole("barn"); printf("   barn: %.3f after a board, %.3f after a post\n", one, two); EXPECT(farm::gone(p)); EXPECT(one > .985f); EXPECT(two > .85f);
}
TEST("matter farm: a blast opens a wall, a big one brings part of the house down, bounded") {
    if (!have()) return; fresh(); run(.2f); auto& S = farm::structures()[(size_t)farm::structure("house")]; V3 at{S.box.lo.x - .4f, S.at.p.y + 1.2f, S.at.p.z}; ev::send(Blast{{}, at, 1.3f, .5f}); auto r = run(6); f32 one = whole("house"); u32 g = S.gone; printf("   house after 1.3 kg outside: %.3f, %u parts gone, matter step mean %.3f worst %.3f ms, farm step worst %.3f ms, awake %u\n", one, g, r.sum / r.n * 1e3, r.worst * 1e3, r.farm * 1e3, awake()); EXPECT(g > 10); EXPECT(one > .6f);
    ev::send(Blast{{}, S.at.p + V3{0, 1.2f, 0}, 8, .5f}); u32 most = 0; Cost_ all; for (int k = 0; k < 40; k++) { auto q = run(.25f); all.worst = std::max(all.worst, q.worst); all.farm = std::max(all.farm, q.farm); all.sum += q.sum; all.n += q.n; most = std::max(most, awake()); } printf("   house after 8 kg inside: %.3f, mean %.3f worst %.3f ms, farm step worst %.3f ms, most awake %u, pictures %u\n", whole("house"), all.sum / all.n * 1e3, all.worst * 1e3, all.farm * 1e3, most, madeModels()); EXPECT(whole("house") < one); EXPECT(most <= 220);
}
TEST("matter farm: the mast stands on two legs with its wires, falls without") {
    if (!have() || farm::structure("mast") < 0) return; fresh(); run(.2f); u32 leg = partOfKind("mast", farm::Holds, 1.2f, 0); breakPart(leg, partPose(leg).p, {1, 0, 0}, 1e6f, {}); run(2); EXPECT(farm::gone(leg)); EXPECT(farm::standing((u32)farm::structure("mast"))); u32 cut = 0; for (auto& c : farm::cables()) if (c.alive && (c.from == (u32)farm::structure("guyfoot1") || c.to == (u32)farm::structure("guyfoot1"))) { farm::cutCable(c.id, c.b, {}); cut++; } EXPECT(cut == 3); run(.5f); EXPECT(!farm::standing((u32)farm::structure("mast"))); auto r = run(6); printf("   mast: %.2f stands, worst step %.3f ms\n", whole("mast"), r.worst * 1e3);
}
TEST("matter farm: a truck goes through a shed wall and loses speed") {
    if (!have()) return; fresh(); run(.2f); auto& S = farm::structures()[(size_t)farm::structure("machine")]; phys::Def d; d.shapes.resize(1); d.shapes[0].half = {.9f, .7f, 2.3f}; d.mass = 2300; d.mat = phys::Mat::Sheet; d.owner = makeId(Kind::Car, 900); V3 to = S.box.mid(), from{to.x, S.box.lo.y + 1.4f, S.box.lo.z - 5}; d.at = {from, {}}; d.vel = {0, 0, 14}; d.sleeps = false; phys::Body b = phys::add(d); auto r = run(1.2f); V3 p = phys::pose(b).p, v = phys::vel(b); printf("   truck: %.1f m further, %.1f m/s left, %u parts gone, worst step %.3f ms\n", p.z - from.z, v.z, S.gone, r.worst * 1e3); EXPECT(S.gone > 3); run(5); printf("   machine shed stands at %.2f\n", whole("machine"));
}
