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
TEST("matter farm: shots into the lock open a locked door, shots into the leaf do not") {
    if (!have()) return; fresh(); run(.2f); auto& D = farm::doors(); u32 tried = 0; for (u32 i = 0; i < D.size() && tried < 3; i++) {
        if (D[i].slides || D[i].gone || D[i].open > .05f) continue; u32 leaf = NONE, lock = NONE; f32 b0 = 1e9f, b1 = 1e9f; V3 edge = D[i].at * 2.f - D[i].hinge; edge.y = D[i].at.y; V3 in = edge + norm(D[i].hinge - edge) * .08f; auto& S = farm::structures()[D[i].structure];
        for (u32 p = S.firstPart; p < S.firstPart + S.parts; p++) { auto& q = farm::parts()[p]; if (!(q.flags & farm::Leaf)) continue; if (f32 d = dist(q.at, in); d < b0) { b0 = d; lock = p; } if (f32 d = dist(q.at, D[i].at); d < b1) { b1 = d; leaf = p; } } if (lock == NONE || b1 > .8f) continue;
        tried++; farm::lockDoor(i, true); run(.1f); V3 dir = D[i].out * -1.f; hitPart(leaf, D[i].at, dir, 3000, {}, true); run(.1f); EXPECT(D[i].locked); hitPart(lock, in, dir, 3000, {}, true); run(1); EXPECT(!D[i].locked); EXPECT(D[i].open > .1f); printf("   %s: open %.2f\n", D[i].name.c_str(), D[i].open); }
    EXPECT(tried > 0);
}
TEST("matter farm: a window breaks out of the middle, teeth stay in the frame until the frame goes") {
    if (!have()) return; fresh(); run(.2f); auto& P = farm::parts(); u32 panes = 0, teeth = 0, left = 0; for (u32 i = 0; i < P.size() && panes < 6; i++) {
        auto& p = P[i]; if (p.mat != phys::Mat::Glass || (p.flags & (farm::Gone | farm::Glows))) continue; f32 lo = std::min({p.half.x, p.half.y, p.half.z}), hi = std::max({p.half.x, p.half.y, p.half.z}); if (p.half.x + p.half.y + p.half.z - lo - hi < .1f) continue; panes++; std::vector<Id> was; for (u32 k = 0; k < T.size(); k++) if (X[k].is == Is::Fixed && X[k].piece) was.push_back(T[k].id);
        hitPart(i, p.at, {0, 0, 1}, 400, {}, true); run(.4f); EXPECT(farm::gone(i)); std::vector<Id> now; for (u32 k = 0; k < T.size(); k++) if (X[k].is == Is::Fixed && X[k].piece && std::find(was.begin(), was.end(), T[k].id) == was.end()) { now.push_back(T[k].id); EXPECT(dist(T[k].at.p, p.at) < hi * 1.6f); } teeth += (u32)now.size();
        if (now.empty()) continue; u32 held = partOfId(X[indexOf(now[0])].tied[0]); breakPart(held, partPose(held).p, {0, 0, 1}, 1e7f, {}); run(1.5f); for (Id t : now) if (find(t) && X[indexOf(t)].is == Is::Fixed) left++; }
    printf("   %u panes, %u teeth, %u of them hang in the air\n", panes, teeth, left); if (panes) { EXPECT(teeth >= panes); EXPECT(left == 0); }
}
TEST("matter farm: along the wall, in by the small back door of the barn and out again") {
    if (!have()) return; fresh(); run(.2f); i32 d = farm::door("barnback"); EXPECT(d >= 0); if (d < 0) return; auto& D = farm::doors()[(u32)d]; V3 along = norm(flat(D.hinge - D.at)), out = norm(cross(along, {0, 1, 0})); if (dot(out, V3{-104.6f, 0, 380.6f} - flat(D.at)) < 0) out = -out; farm::lockDoor((u32)d, false);
    farm::openDoor((u32)d, 1, W.player); run(1.6f); V3 from = D.at + along * 4.f + out * 1.0f; auto h = phys::ray(from + V3{0, 1.5f, 0}, from - V3{0, 3, 0}, phys::World); EXPECT(h); auto w = phys::walker(h.at + V3{0, .05f, 0}, 1.78f, .28f, 80, W.player, true); phys::WalkState q{};
    for (V3 to : {D.at + along * 1.6f + out * .62f, D.at + out * .55f, D.at - out * 1.4f, D.at + out * .55f, D.at + along * 1.6f + out * .62f, from}) { f32 left = 9; for (int k = 0; k < 300 && left > .3f; k++) { phys::step(); q = phys::walk(w, norm(flat(to - q.p), {1, 0, 0}) * (k ? 1.4f : 0.f), false, W.dt); left = len(flat(to - q.p)); } printf("   %.2f m left to (%.1f, %.1f), at (%.2f, %.2f)\n", left, to.x, to.z, q.p.x, q.p.z); EXPECT(left < .3f); }
    V3 a = D.at + out * 1.05f; a.y = 299.15f; EXPECT(land::height(a.x, a.z) < 299.45f); EXPECT(land::height(-103.6f, 377.6f) > 301.5f /* the ramp itself stands */);
    phys::drop(w);
}
TEST("matter farm: a man walks through every open door, both ways, or climbs a sill that is there to be climbed") {
    if (!have()) return; fresh(); run(.2f); u32 stops = 0; static const char* const high[] = {"cellardoor", "ellshed", "cribdoor", "haydoor", "latrinedoor", "privydoor", "trailerend", "serverbayR" /* a rack stands behind it */};   // small rooms, sills of half a metre and more: A, or stooping
    auto go = [](f32 s) { for (int k = 0; k < int(s * 60); k++) { W.time += W.dt; farm::step(); phys::step(); ev::turn(); } };
    for (u32 i = 0; i < farm::doors().size(); i++) {
        auto& d = farm::doors()[i]; if (d.slides || d.gone || d.width > 3) continue; f32 before = d.goal; farm::lockDoor(i, false); farm::openDoor(i, 1, W.player); go(1.6f); V3 a = norm(cross({0, 1, 0}, flat(d.at - d.hinge)), {1, 0, 0});
        for (f32 s : {1.f, -1.f}) { V3 from = d.at + a * s * 1.1f; auto h = phys::ray(from + V3{0, .3f, 0}, from - V3{0, 2.5f, 0}, phys::World); if (!h) continue; auto w = phys::walker(h.at + V3{0, .05f, 0}, 1.78f, .28f, 80, W.player, true); f32 best = 1.1f; for (int k = 0; k < 130; k++) { phys::step(); auto q = phys::walk(w, a * -s * 1.4f, false, W.dt); best = std::min(best, dot(q.p - d.at, a) * s); } phys::drop(w);
            if (best > -.5f) { bool known = false; for (auto* n : high) known |= d.name == n; if (!known) stops++; printf("   %s from side %.0f: stops at %.2f%s\n", d.name.c_str(), s, best, known ? " (known)" : ""); } }
        farm::openDoor(i, before, W.player); go(1.6f);
    }
    EXPECT(stops == 0);
}
TEST("matter farm: fire thrown at the foot of the barn wall takes hold and climbs") {
    if (!have()) return; fresh(); W.weather.wetness = .1f; run(.3f); u32 p = NONE; { auto& S = farm::structures()[(size_t)farm::structure("barn")]; f32 low = 1e9f, front = 1e9f; u32 q = NONE; for (u32 i = S.firstPart; i < S.firstPart + S.parts; i++) if (partThere(i) && partBurns(i) && partHalf(i).y > .8f) { V3 a = partPose(i).p; f32 h = std::fabs(a.y - land::height(a.x, a.z) - 1.2f); if (h < low) low = h, p = i; if (f32 d = a.x * .633f + a.z * .774f; d < front && h < 1) front = d, q = i; } if (q != NONE) printf("   front %.1f %.1f\n", partPose(q).p.x, partPose(q).p.z); } if (p == NONE) return;
    V3 at = partPose(p).p; at.y -= partHalf(p).y * .8f; ignite(at, 1.7f, 1); run(12); f32 w = 0; for (auto& f : fires()) w += f.watt; printf("   after 12 s: %u flames, %.0f kW\n", burning(), w / 1000); EXPECT(burning() > 8 && w > 5e5f);
}
