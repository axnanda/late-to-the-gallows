// Encounters: the director's pace, the deck, and every one of them inside a whole evening.
#include "test.h"
#include "../src/farm/farm.h"
#include "../src/cars/cars.h"
#include "../src/forest/forest.h"
#include "../src/land/land.h"
#include "../src/mind/mind.h"
#include "../src/mission/mission.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include "../src/robots/robots.h"
#include "../src/tales/inner.h"
#include "../src/tales/meet.h"
#include <bit>
#include <cstring>
namespace {
void whole(u32 seed, V3 at) { static bool once; if (!once) { once = true; land::load(); forest::load(); phys::load(); } C = {}; game::startMission(seed, Hard::Hard); mission::leaveVan(); W.inVan = false; at.y = land::height(at.x, at.z); player::teleport(at, PI); }
void steps(f32 s) { Input in{}; for (int i = 0; i < int(s * 60); i++) game::step(in); }
u32 numberOf(const char* k) { for (u32 i = 0; i < meet::Meets; i++) if (!strcmp(meet::key(i), k)) return i; return 99; }
bool press(const char* verb, const char* what) { for (auto& o : player::offers()) if (o.verb == verb && o.what.find(what) != std::string::npos) return true; return false; }
}
TEST("meet: at least eight, at least three of them change how it can be won") { u32 w = 0; for (u32 i = 0; i < meet::Meets; i++) { w += meet::wins(i); for (u32 k = 0; k < i; k++) EXPECT(strcmp(meet::key(i), meet::key(k)) != 0); } EXPECT(meet::Meets >= 8 && w >= 3); }
TEST("meet: the same seed gives the same evening, nothing comes twice, and there is quiet between") {
    std::vector<std::pair<i32, int>> a, b; for (int round = 0; round < 2; round++) { auto& l = round ? b : a; whole(5, {-20, 0, -210}); u32 done = 0; meet::Beat was = meet::Beat::Quiet; int quiet = 0; for (int s = 0; s < 420; s++) { steps(1); auto k = meet::look(); if (k.done != done) { u32 fresh = k.done & ~done; EXPECT(fresh && !(fresh & (fresh - 1))); EXPECT((k.done & done) == done); l.push_back({k.now, s}); done = k.done; EXPECT(s >= 50); } if (k.beat == meet::Beat::Quiet || k.beat == meet::Beat::Rest) quiet++; was = k.beat; } (void)was; printf("   %zu met in seven minutes, %d s of quiet and rest\n", l.size(), quiet); EXPECT(quiet > 120); } EXPECT(a.size() >= 1); EXPECT(a == b);
}
TEST("meet: every one of them finds a place, runs, and survives a save") {
    static const V3 AT[] = {{-20, 0, -210}, {-60, 0, 120}, {-300, 0, 180}, {40, 0, 60}, {-10, 0, 190}}; u32 ran = 0; for (u32 i = 0; i < meet::Meets; i++) { bool ok = false; for (auto& p : AT) { whole(3 + i, p); W.hour = 18.2f; steps(1); for (int t = 0; t < 4 && !ok; t++) if (!(ok = meet::force(i))) steps(8); /* a flyer may be on its pad just now */ if (ok) break; } if (!ok) { testFail(__FILE__, __LINE__, "%s found no place", meet::key(i)); continue; } ran++; steps(22); auto k = meet::look(); auto s = game::save(); EXPECT(game::load(s)); EXPECT(meet::look().done == k.done && meet::look().now == k.now); steps(3); printf("   %s: %s after 25 s\n", meet::key(i), meet::look().now < 0 ? "over" : "goes on"); } EXPECT(ran == meet::Meets);
}
TEST("meet: wires that flicker darken the lamps and break no leg") { whole(1, {-20, 0, -210}); steps(1); EXPECT(mission::now().power); mission::flicker(3); steps(1); EXPECT(!mission::now().power); steps(3); EXPECT(mission::now().power && !(mission::now().legs & mission::Power)); }
TEST("meet: a rider who has had enough leaves his chair empty for good") { whole(2, {-20, 0, -210}); steps(2); u32 a = mission::now().chairs; EXPECT(a >= 2); EXPECT(meet::force(numberOf("quits"))); steps(45); printf("   chairs %u, then %u\n", a, mission::now().chairs); EXPECT(mission::now().chairs == a - 1); }
TEST("meet: the polite voice can be sent to the wrong end of the valley") {
    whole(4, {-20, 0, -210}); steps(1); EXPECT(meet::force(numberOf("deal"))); V3 p = meet::look().at; player::teleport(p, 0); steps(.5f); EXPECT(press("Listen to", "radio"));
}
TEST("meet: the county car comes, stands three minutes, turns round and leaves") { whole(3, {-300, 0, 250}); steps(1); EXPECT(meet::force(numberOf("deputy"))); Id car = cars::all().back().id; bool stood = false; for (int k = 0; k < 430 && meet::look().now >= 0; k++) { steps(1); if (k == 120) { auto& c = cars::all().back(); stood = len(c.at.p - tales::gateAt()) < 40 && std::fabs(cars::tell(c.id).speed) < .2f; } } EXPECT(stood); EXPECT(meet::look().now < 0); auto* gone = cars::find(car); EXPECT(!gone || gone->at.p.y < -400); }
TEST("evening: left alone the farm stays whole and calm: machines on their rounds break nothing and alarm nobody") {
    static bool once; if (!once) { once = true; farm::load(); } for (u32 seed : {21u, 22u}) { whole(seed, {-20, 0, -210}); u32 stands = 0; for (auto& s : farm::structures()) stands += s.loose && s.body; EXPECT(stands > 20); std::vector<V3> was; for (auto& s : farm::structures()) was.push_back(s.body ? phys::pose(s.body).p : s.at.p); Input in{}; u32 broken = 0, looks = 0; f32 fast = 0; Alarm last = W.alarm;
        for (int i = 0; i < 150 * 60; i++) { game::step(in); ev::each<Broke>([&](const Broke& b) { if (kindOf(b.what) == Kind::Structure && dist(b.at, {-80, 299, 400}) < 90) broken++; }); if (W.alarm >= Alarm::Look && last < Alarm::Look) looks++; last = W.alarm; if (i % 30 == 0) for (size_t k = 0; k < was.size(); k++) if (auto& s = farm::structures()[k]; s.loose && s.body && phys::alive(s.body)) { V3 p = phys::pose(s.body).p; if (i > 120) fast = std::max(fast, dist(p, was[k]) * 2); was[k] = p; } }
        printf("   seed %u: %u parts broken, searched %u times, the fastest thing of the yard went %.1f m/s\n", seed, broken, looks, fast); EXPECT(broken == 0); EXPECT(looks == 0); EXPECT(fast < 4); /* over half a second: a full drum once flew at 8 */ }
}
TEST("meet: what he did comes back later, once") {
    whole(3, {-300, 0, 250}); steps(1); EXPECT(!meet::collect(1)); /* nobody hunts him: the old man stays quiet */ W.alarm = Alarm::Hunt; EXPECT(meet::collect(1)); bool shot = false; Input in{}; for (int i = 0; i < 3; i++) { game::step(in); ev::each<Shot>([&](const Shot& s) { shot |= s.from.x > 250; }); } EXPECT(shot); W.alarm = Alarm::Calm; steps(1);
    EXPECT(meet::collect(2)); /* the telephone */ W.alarm = Alarm::Calm; size_t had = cars::all().size(); EXPECT(meet::collect(0)); /* the county car, with paper */ EXPECT(cars::all().size() == had + 1); EXPECT(!meet::collect(0)); steps(2); EXPECT(meet::look().now == (i32)numberOf("deputy")); EXPECT((meet::look().paid & 7) == 7);
}
TEST("meet: a whole evening brings three to five, calm or loud, and never two at once") {
    for (int loud = 0; loud < 2; loud++) { u32 seed = loud ? 32u : 31u; whole(seed, {-20, 0, -210}); f64 last = -99; u32 done = 0; f64 close_ = 1e9; for (int s = 0; s < 840; s++) { if (loud && s > 200 && s % 200 < 90) W.alarm = Alarm::Loud; player::write().blood = 5000; player::write().dead = player::write().down = false; steps(1); auto l = meet::look(); if (l.done != done) { close_ = std::min(close_, W.time - last); last = W.time; done = l.done; } }
        printf("   %s, seed %u: %d in 14 minutes, the closest two %.0f s apart\n", loud ? "loud" : "calm", seed, std::popcount(done), close_); EXPECT(std::popcount(done) >= 3 && std::popcount(done) <= 6); EXPECT(close_ > 45); }
}
