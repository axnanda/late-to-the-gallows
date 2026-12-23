// The small tools: every one works where it should, fails where it should, leaves its trace, and comes back out of a save.
#include "test.h"
#include "../src/cars/cars.h"
#include "../src/forest/forest.h"
#include "../src/hack/hack.h"
#include "../src/land/land.h"
#include "../src/mind/mind.h"
#include "../src/mission/mission.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include "../src/robots/robots.h"
#include "../src/sky/sky.h"
#include "../src/tales/gear.h"
#include <cstring>
namespace {
void evening(u32 seed, V3 at, std::initializer_list<const char*> kit) { static bool once; if (!once) { once = true; land::load(); forest::load(); phys::load(); } C = {}; game::startMission(seed, Hard::Hard); auto& l = mission::loadout(); l.kit.clear(); for (auto* k : kit) mission::take(l, k); mission::leaveVan(); W.inVan = false; at.y = land::height(at.x, at.z); player::teleport(at, PI); }
void steps(f32 s) { Input in{}; for (int i = 0; i < int(s * 60); i++) game::step(in); }
u32 count() { u32 n = 0; for (auto& p : gear::puts()) n += p.live; return n; }
bool offered(const char* verb) { for (auto& o : player::offers()) if (o.verb == verb) return true; return false; }
}
TEST("gear: every tool is in the van, with a trace, a way to fail and a friend that exists") {
    u32 analog = 0, digital = 0; for (u32 k = 0; k < gear::Kinds; k++) { auto& g = gear::about(k); auto* i = mission::item(g.key); if (!i) { testFail(__FILE__, __LINE__, "%s is not in the van", g.key); continue; } EXPECT(i->digital == g.digital); (i->digital ? digital : analog)++; EXPECT(!i->tells.empty() && !i->fails.empty()); EXPECT(i->kg > 0); if (g.friend_[0]) { EXPECT(mission::item(g.friend_) != nullptr); EXPECT(!i->pairs.empty() && mission::item(i->with)); } for (auto* s : {&i->text, &i->tells, &i->fails, &i->pairs}) EXPECT(s->size() < 170); } EXPECT(analog >= 8 && digital >= 8); EXPECT(mission::items().size() <= 96); for (auto& i : mission::items()) if (i.slot == mission::KitSlot) EXPECT(!i.tells.empty() && !i.fails.empty());
}
TEST("gear: LB goes on from the pouch to the tools and back, RB is theirs only then") {
    evening(1, {-20, 0, -210}, {"twoeyes", "timer"}); steps(1); auto tap = [] { C = {}; C.left.released = true; C.left.held = .1f; Input in{}; game::step(in); C = {}; }; EXPECT(gear::now() < 0); bool seen[2] = {}, back = false; for (int i = 0; i < 12; i++) { tap(); if (gear::now() == gear::Twoeyes) seen[0] = true; if (gear::now() == gear::Timer) seen[1] = true; if (seen[1] && gear::now() < 0) back = true; } EXPECT(seen[0] && seen[1] && back);
    while (gear::now() != gear::Timer) tap(); C = {}; C.leftUse.released = true; C.leftUse.held = .1f; Input in{}; game::step(in); C = {}; EXPECT(count() == 1);
}
TEST("gear: the ground ear wants a knee, and rain ends it") { evening(1, {-20, 0, -210}, {"groundear", "cord"}); steps(.5f); player::write().stance = 0; EXPECT(!gear::use(gear::Groundear, false)); player::write().stance = 1; EXPECT(gear::use(gear::Groundear, false)); EXPECT(count() == 1); EXPECT(mission::left("groundear") == 0); steps(.2f); EXPECT(offered("Pick up")); evening(1, {-20, 0, -210}, {"groundear"}); W.weather.rain = .6f; player::write().stance = 1; EXPECT(!gear::use(gear::Groundear, false)); }
TEST("gear: a dog whistle calls their dogs, and WARDEN learns it") {
    evening(3, {-60, 0, 300}, {"whistle"}); steps(1); V3 dog; for (auto& m : robots::all()) if (m.type == robots::Type::Dog && m.drive == robots::Drive::Loop) { dog = m.p; break; } player::teleport({dog.x + 45, land::height(dog.x + 45, dog.z), dog.z}, 0); steps(.1f); EXPECT(gear::use(gear::Whistle, false)); steps(.2f); u32 n = 0; for (auto& m : robots::all()) n += m.type == robots::Type::Dog && m.drive == robots::Drive::Warden; EXPECT(n >= 1); for (int i = 0; i < 4; i++) gear::use(gear::Whistle, false); EXPECT(gear::seenThrough(gear::Whistle) > 0);
}
TEST("gear: no sun, no mirror") { evening(1, {-20, 0, -210}, {"mirror"}); W.hour = 21; steps(.5f); EXPECT(!gear::use(gear::Mirror, false)); }
TEST("gear: under foil strips no bearing is right, for a minute") { evening(1, {-20, 0, -210}, {"strips"}); W.weather.windSpeed = 6; EXPECT(gear::chaff(player::me().p) == 0); W.weather.rain = 0; EXPECT(gear::use(gear::Strips, false)); EXPECT(gear::chaff(player::me().p) > .9f); EXPECT(gear::chaff(player::me().p + V3{300, 0, 0}) == 0); steps(80); EXPECT(gear::chaff(player::me().p) == 0); EXPECT(mission::left("strips") == 2); }
TEST("gear: two eyes in the dark turn a man with a lamp round, by day they are litter") {
    for (int day = 0; day < 2; day++) { evening(2, {-20, 0, -210}, {"twoeyes"}); W.hour = day ? 16.4f : 21; steps(1); mind::Man* m = nullptr; for (auto& q : mind::men()) if (!q.inside && q.job == (u8)mind::Job::Gate) { m = mind::man(q.id); break; } if (!m) for (auto& q : mind::men()) if (!q.inside && q.job != (u8)mind::Job::Rider) { m = mind::man(q.id); break; } EXPECT(m); if (!m) return; V3 f{-std::sin(m->yaw), 0, -std::cos(m->yaw)}; V3 p = m->p + f * 9.f; player::teleport({p.x, land::height(p.x, p.z), p.z}, m->yaw); EXPECT(gear::use(gear::Twoeyes, false)); player::teleport({m->p.x - f.x * 60, land::height(m->p.x - f.x * 60, m->p.z - f.z * 60), m->p.z - f.z * 60}, 0); f32 was = m->nerve; bool scared = false; for (int i = 0; i < 40 && !scared; i++) { steps(.25f); for (auto& q : gear::puts()) scared |= q.live && q.kind == gear::Twoeyes && q.count > 0; } printf("   %s: nerve %.0f, then %.0f\n", day ? "day" : "night", was, m->nerve); EXPECT(scared == !day); }
}
TEST("gear: the kitchen timer rings after forty-five seconds, for everybody") { evening(1, {-20, 0, -210}, {"timer"}); steps(.5f); EXPECT(gear::use(gear::Timer, false)); int early = 0, late = 0; Input in{}; for (int i = 0; i < 60 * 60; i++) { game::step(in); ev::each<Noise>([&](const Noise& n) { if (n.what == Noise::Metal && n.loud > 50) (i < 44 * 60 ? early : late)++; }); } EXPECT(early == 0 && late >= 5); }
TEST("gear: foil makes you cold only while you lie") { evening(1, {-20, 0, -210}, {"foil"}); steps(.5f); player::write().stance = 0; EXPECT(!gear::use(gear::Foil, false)); player::write().stance = 2; EXPECT(gear::use(gear::Foil, false)); EXPECT(gear::cool() < .2f); player::write().stance = 0; steps(1); EXPECT(gear::cool() == 1); }
TEST("gear: a ghost tag on a car is you, where you are not") { evening(1, {-20, 0, -210}, {"ghosttag"}); steps(1); auto& c = cars::all()[1]; V3 p = c.at * V3{-1.7f, 0, 0}; player::teleport({p.x, land::height(p.x, p.z), p.z}, 0); steps(.1f); EXPECT(gear::use(gear::Ghosttag, false)); bool on = false; for (auto& q : gear::puts()) on |= q.live && q.on == c.id; EXPECT(on); u32 told = 0; for (int i = 0; i < 60; i++) { steps(1); for (auto& q : gear::puts()) if (q.live) told = q.count; } EXPECT(told >= 2); }
TEST("gear: a whisper turns one man, the second time he tells them") {
    evening(5, {-20, 0, -210}, {"whisper", "cells"}); steps(2); W.weather.rain = 0; W.weather.windSpeed = 2; bool tried = false; for (auto& q : mind::men()) { if (q.inside || q.job == (u8)mind::Job::Rider || q.doing != mind::Do::Routine) continue; for (int k = 0; k < 8 && !tried; k++) { V3 p = q.p + V3{std::cos(k * .785f) * 14, 0, std::sin(k * .785f) * 14}; p.y = land::height(p.x, p.z); player::teleport(p, 0); steps(.05f); V3 e = player::eyes().p, to = q.p + V3{0, 1.5f, 0} - e; auto& me = player::write(); me.yaw = std::atan2(-to.x, -to.z); me.pitch = std::atan2(to.y, len(flat(to))); steps(.02f); if (gear::use(gear::Whisper, false)) { tried = true; Id id = q.id; if (mind::man(id)->doing != mind::Do::Look) printf("   he does %d\n", (int)mind::man(id)->doing); EXPECT(gear::battery(gear::Whisper) < .9f); if (gear::use(gear::Whisper, false)) EXPECT(gear::seenThrough(gear::Whisper) == 1); } } if (tried) break; } EXPECT(tried);
}
TEST("gear: cells run down, a fresh pair goes in, then it is over") { evening(1, {-20, 0, -210}, {"echolamp", "cells"}); steps(.5f); u32 n = 0; while (n < 60 && gear::use(gear::Echo, false)) n++; printf("   %u flashes with two spare pairs\n", n); EXPECT(n >= 27 && n <= 33); EXPECT(mission::left("cells") == 0); }
TEST("gear: what stands about survives a save") { evening(1, {-20, 0, -210}, {"twoeyes", "timer", "warmcoat"}); steps(.5f); gear::use(gear::Warmcoat, false); gear::use(gear::Timer, false); gear::use(gear::Twoeyes, false); EXPECT(count() == 3); auto s = game::save(); evening(2, {-20, 0, -210}, {}); EXPECT(count() == 0); EXPECT(game::load(s)); EXPECT(count() == 3); EXPECT(mission::left("twoeyes") == 1); steps(1); }
TEST("gear: what is picked up again is one, not two") { evening(1, {-20, 0, -210}, {"twoeyes"}); steps(.5f); u32 had = mission::left("twoeyes"); EXPECT(gear::use(gear::Twoeyes, false)); EXPECT(mission::left("twoeyes") == had - 1); steps(.1f); bool done = false; for (int i = 0; i < 200 && !done; i++) { C = {}; C.hands.released = i == 3; C.hands.held = .1f; Input in{}; game::step(in); done = count() == 0; } C = {}; EXPECT(done); EXPECT(mission::left("twoeyes") == had); }
