#include "test.h"
#include "../src/core/clock.h"
#include "../src/core/pack.h"
#include "../src/mission/mission.h"
#include "../src/mission/inside.h"
#include "../src/land/land.h"
#include "../src/mind/mind.h"
#include "../src/cars/cars.h"
#include "../src/guns/guns.h"
#include "../src/forest/forest.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include "../src/sky/sky.h"
#include <cstdlib>
using namespace mission;
// Only this part steps here: the others stand still, so each test proves the rules of the evening and nothing else.
static bool have() { static bool once = [] { if (pack::has("data/land.height")) land::load(); return pack::has("data/land.height"); }(); return once; }   // the real ground, if it is cooked
static void begin_(u32 seed = 3, Hard hard = Hard::Hard) { W = {}; W.seed = seed; W.rng = Rng(seed); W.hard = hard; W.player = makeId(Kind::Player, 1); W.dt = 1.f / 60; W.weather.windSpeed = 0; loadout() = ready()[2]; static bool sky_ = (sky::start(), true); (void)sky_; mind::start(); mission::start(); mission::leaveVan(); }
static void run(f32 secs) { for (i32 i = 0, n = i32(secs * 60 + .5f); i < n; i++) { W.dt = 1.f / 60; W.time += W.dt; W.hour += W.dt * W.worldSpeed / 3600; mission::step(); ev::turn(); } }
static void at(f32 x, f32 z) { player::write().p = {x, land::height(x, z), z}; }
static void doIt(u32 code, u32 n = 0) { player::Offer o; o.at = player::me().p; o.code = (0x4d0000 + code) | n << 24; mission::act(o); }
enum { FUSE = 1, LINE, GEN, NEST, GUY, CHARGE, FIRE, LIFT, WEDGE, FEEL, OPEN, TIN, UNTIN, REST, HOME, PRY, CAMP, LOCAL, KEY, HOOK, THINGS };
TEST("mission: clothes and kit are lawful, ready loads can leave the van") {
    EXPECT(items().size() > 40); for (auto& i : items()) { EXPECT(!i.key.empty() && !i.name.empty() && !i.text.empty()); EXPECT(i.kg >= 0 && i.kg < 10); EXPECT(i.slot < player::Slots || i.slot == KitSlot); EXPECT(item(i.key) == &i); }
    EXPECT(ready().size() == 4); for (auto& l : ready()) { for (auto& w : wrong(l)) testFail(__FILE__, __LINE__, "%s: %s", l.name.c_str(), w.c_str()); EXPECT(l.pockets() >= 0); auto f = facts(l); EXPECT(f.size() >= 5); }
    EXPECT(modsOf(ready()[0]).busy == 0); EXPECT(modsOf(ready()[0]).radio == 0); EXPECT(modsOf(ready()[1]).radio > 1); EXPECT(ready()[0].digital() == 0); EXPECT(ready()[1].digital() > .5f);
}
TEST("mission: every piece says what it changes, and it is true") {
    Loadout l = ready()[2]; Mods a = modsOf(l); wear(l, "moccasins"); Mods b = modsOf(l); EXPECT(b.tread < a.tread * .7f); wear(l, "coldsheet"); EXPECT(modsOf(l).heat < b.heat * .4f); wear(l, "plates"); EXPECT(modsOf(l).kg > b.kg + 6); EXPECT(modsOf(l).plates == 6); for (auto& i : items()) { auto f = factsOf(i.key, ready()[2]); EXPECT(f.size() <= 3); } EXPECT(!factsOf("moccasins", ready()[2]).empty());
    Loadout h; for (auto* k : {"cap", "flannel", "barncoat", "orange", "canvaspants", "pacboots", "leather", "pump"}) take(h, k); EXPECT(std::string(seems(h)) == "Hunter"); take(h, "plates"); EXPECT(std::string(seems(h)) == "Soldier"); wear(h, "theirjacket"); EXPECT(std::string(seems(h)) == "Guard"); leave(h, "pump"); EXPECT(h.gun[0].empty());
}
TEST("mission: cloth hides warmth and hiding it costs warmth") { Loadout l = ready()[2]; f32 clo = modsOf(l).clo, heat = modsOf(l).heat; l.wear[player::Shell].clear(); EXPECT(modsOf(l).clo < clo); EXPECT(modsOf(l).heat > heat); }
TEST("mission: fuse, generator, then six minutes and the mast is silent") { if (!have()) return;
    begin_(); at(-397, 363); EXPECT(now().power && now().mast); doIt(FUSE); run(1); EXPECT(!now().grid && now().power); run(11); EXPECT(now().generator && now().power); EXPECT(!(now().legs & Power)); doIt(GEN); run(1); EXPECT(!now().power && (now().legs & Power)); EXPECT(now().mast); run(340); EXPECT(now().mast); run(30); EXPECT(!now().mast); EXPECT(now().legs & Mast); EXPECT(now().shutter > .9f);
}
TEST("mission: the count ends at 00:40 if nobody disturbs it, and empty chairs delay it") { if (!have()) return;
    begin_(); run(2); NEAR(now().count, 24.667f, .05f); f32 h = now().hoursSigned; EXPECT(h > 960 && h < 1000); W.hour = 23.99f; f32 was = now().hoursSigned; run(1); EXPECT(now().hoursSigned > was); begin_(); W.hour = 24.5f; EXPECT(!now().unbound);
}
TEST("mission: charge drops the mast, one blast opens the shutter, a second kills the drive") { if (!have()) return;
    begin_(); ev::send(Blast{W.player, {-131, land::height(-131, 403) + 1, 403}, 1.3f, .3f}); run(.1f); EXPECT(!now().mast && (now().legs & Mast)); EXPECT(now().shutter >= 0); run(2); EXPECT(now().shutter > .9f); V3 s = standShutter(); ev::send(Blast{W.player, s, 1.3f, .3f}); run(1); EXPECT(now().shutter < .1f && now().shock && !now().driveDead); ev::send(Blast{W.player, s, 1.3f, .3f}); run(.1f); EXPECT(now().driveDead);
}
TEST("mission: guy wires bring it down too, and a rifle does not") { if (!have()) return; begin_(); ev::send(Hit{W.player, {}, {-131, land::height(-131, 403) + 1, 403}, {}, {}, 3500, 0, 0}); run(.1f); EXPECT(now().mast); doIt(GUY, 0); run(.2f); EXPECT(now().mast); doIt(GUY, 1); run(.2f); EXPECT(!now().mast); }
TEST("mission: the warm case, twelve seconds, and away unseen wins") { if (!have()) return;
    begin_(); u32 warm = X.rack; at(-95, 385); doIt(OPEN, (warm + 1) % 3); EXPECT(!now().hasDrive); doIt(OPEN, warm); EXPECT(now().hasDrive && (now().legs & Drive)); doIt(GUY, 0); doIt(GUY, 1); run(.5f); EXPECT(now().phase == Phase::Out); run(5); EXPECT(now().away == 0); at(300, 500); run(19); EXPECT(now().phase == Phase::Out); run(2); EXPECT(now().phase == Phase::Won); EXPECT(!card().half); EXPECT(card().did.size() >= 2); EXPECT(W.over);
}
TEST("mission: half is possible, nothing is not") { if (!have()) return; begin_(); at(20, -315); run(1); EXPECT(now().phase != Phase::Out); u32 warm = X.rack; doIt(OPEN, warm); run(1); EXPECT(now().phase == Phase::Out); doIt(HOME); EXPECT(now().phase == Phase::Won && card().half); }
TEST("mission: held once is a room, twice is the end, on the fair and the hard night the third time; the next night remembers") { if (!have()) return;
  for (int fair = 0; fair < 2; fair++) {
    begin_(); W.hard = fair ? Hard::Hard : Hard::Real; at(-90, 390); doIt(LINE); run(.1f); EXPECT(now().legs & Line); player::write().grabbedBy[0] = makeId(Kind::Robot, 1); player::write().grabbedBy[1] = makeId(Kind::Robot, 2); run(4.2f); EXPECT(now().phase == Phase::Held); EXPECT(!player::me().grabbedBy[0]); EXPECT(now().bare); doIt(HOOK); EXPECT(now().phase == Phase::Yard); doIt(THINGS); EXPECT(!now().bare); player::write().grabbedBy[0] = makeId(Kind::Robot, 1); player::write().grabbedBy[1] = makeId(Kind::Robot, 2); run(4.2f); if (fair) { EXPECT(now().phase == Phase::Held); doIt(HOOK); player::write().grabbedBy[0] = makeId(Kind::Robot, 1); player::write().grabbedBy[1] = makeId(Kind::Robot, 2); run(4.2f); } EXPECT(now().phase == Phase::Lost); player::write().grabbedBy[0] = player::write().grabbedBy[1] = {}; }
}
TEST("mission: what is saved comes back the same") { if (!have()) return;
    begin_(5); doIt(FUSE); run(20); u32 warm = X.rack; doIt(OPEN, warm); run(3); Out o; mission::save(o); State a = now(); size_t marks = story().size(); std::vector<std::string> kit = loadout().kit; run(30); begin_(5); In i{o.b}; mission::load(i); EXPECT(!i.bad); EXPECT(i.at == o.b.size()); EXPECT(now().phase == a.phase && now().legs == a.legs && now().hasDrive == a.hasDrive && now().generator == a.generator); NEAR(now().hoursSigned, a.hoursSigned, 1e-3); NEAR(now().driveBattery, a.driveBattery, 1e-3); EXPECT(story().size() == marks); EXPECT(loadout().kit == kit); EXPECT(now().aim == a.aim);
}
TEST("mission: same seed, same evening; four rumours of seven; difficulty") { if (!have()) return; u32 r[2]; f32 c[2]; for (int k = 0; k < 2; k++) { begin_(9); doIt(OPEN, X.rack); run(70); r[k] = rng.u(); c[k] = now().hoursSigned; } EXPECT(r[0] == r[1]); EXPECT(c[0] == c[1]); u32 n = 0; for (auto* k : {"split", "sugar", "dam", "narrows", "blowdown", "camp", "cellar"}) n += live(k); EXPECT(n == 4); W.hard = Hard::Fair; EXPECT(rules().riders == 2); W.hard = Hard::LiveFree; EXPECT(!rules().arc && rules().pictures == 6); EXPECT(ways().size() == 8 && ways()[0].near_() && ways()[1].near_() && !ways()[2].near_() && exits().size() >= 4 && forecast()[0]); }
TEST("mission: deep water kills the drive; a tin keeps it quiet") { if (!have()) return; begin_(); doIt(OPEN, X.rack); doIt(TIN); EXPECT(now().silent); run(1); EXPECT(now().driveBattery < 600); X.water = 2.99f; S.driveDead = true; S.hasDrive = false; doIt(GUY, 0); doIt(GUY, 1); at(300, 500); run(22); EXPECT(now().phase == Phase::Won && card().half); }
TEST("mission: the step is cheap") { if (!have()) return; begin_(); run(5); f64 a = clk::now(); run(20); f64 us = (clk::now() - a) * 1e6 / 1200; if (us > 60) testFail(__FILE__, __LINE__, "%.1f us a step", us); }
TEST("mission: an order lifts the shutter as long as it holds; wedged it stays up") { if (!have()) return; begin_(); W.alarm = Alarm::Look; run(3); EXPECT(now().shutter > .9f); mission::order("shutter", 1); run(5); EXPECT(now().shutter < .1f); run(30); EXPECT(now().shutter > .9f); mission::order("shutter", 1); run(5); doIt(WEDGE); run(40); EXPECT(now().shutter < .1f); W.alarm = Alarm::Calm; }
TEST("mission: what costs memory in the middle of the evening: nothing") { if (!have()) return; begin_(); at(-397, 363); run(5); const char* a = now().aim.c_str(); size_t n = story().capacity(); run(60); EXPECT(now().aim.c_str() == a); EXPECT(story().capacity() == n); }
TEST("mission: the kit is counted, and what is used is gone") { Loadout l = ready()[0]; loadout() = l; if (!have()) return; begin_(); loadout() = ready()[0]; mission::start(); u32 n = left("dressings"); EXPECT(n > 0); EXPECT(use("dressings")); EXPECT(left("dressings") == n - 1); give("dressings", 2); EXPECT(left("dressings") == n + 1); EXPECT(!use("trigger", 9)); }
// The first minute: he stands near something worth doing, words say what, the long drive is only there when it was asked for, and never comes back by itself
TEST("start: near the farm, with something to do, and no drive before every try") {
    if (!have()) return; land::load(); forest::load(); phys::load(); auto wayTo = [](const char* way) { mission::loadout().way = way; mission::leaveVan(); C = {}; for (int i = 0; i < 30; i++) game::step({}); };
    game::startMission(1, Hard::Fair); EXPECT(mission::loadout().way == "park"); wayTo("park"); V3 g, me = player::me().p; EXPECT(mission::goal(g)); f32 d = dist(g, me); auto* v = cars::find(cars::van()); printf("   the first thing to do lies %.0f m away, the farm %.0f m, the van %.1f m; %s\n", d, dist(flat(me), {-80, 0, 400}), dist(v->at.p, me), now().aim.c_str());
    EXPECT(d > 45 && d < 110); EXPECT(dist(v->at.p, me) < 9); EXPECT(cars::isOpen(v->id, 2)); EXPECT(std::abs(me.y - land::height(me.x, me.z)) < .6f); EXPECT(rot(v->at.q, {0, 1, 0}).y > .97f); EXPECT(!now().aim.empty()); EXPECT(!phys::ray(v->at.p + V3{0, 6, 0}, v->at.p + V3{0, 2.6f, 0}, phys::World)); { V3 a = v->at.p; for (int i = 0; i < 180; i++) game::step({}); EXPECT(dist(a, cars::find(v->id)->at.p) < .3f); /* it stays where it was parked */ }
    game::startMission(1, Hard::Fair); wayTo("landing"); EXPECT(mission::goal(g)); d = dist(g, player::me().p); printf("   from the landing road %.0f m: %s\n", d, now().aim.c_str()); EXPECT(d > 30 && d < 110);
    game::startMission(1, Hard::Fair); wayTo("road"); EXPECT(dist(flat(player::me().p), {20, 0, -315}) < 15);   // whoever wants the drive has it
    mission::restart(false); game::startMission(1, Hard::Fair); EXPECT(mission::loadout().way == "park"); mission::S.legs = Power; mission::restart(true); EXPECT(mission::loadout().way == "landing"); EXPECT(mission::now().phase == Phase::Van);
}
TEST("start: the line that says what to do follows what he broke, and a burning charge stays where it is") {
    if (!have()) return; land::load(); forest::load(); phys::load(); game::startMission(1, Hard::Fair); mission::leaveVan(); V3 g; auto step_ = [](int n) { for (int i = 0; i < n; i++) game::step({}); }; step_(5); EXPECT(mission::goal(g) && dist(g, mission::X.t[mission::TPole].at) < 1);
    { V3 p = mission::X.t[mission::TPole].at + V3{1.2f, 0, 0}; p.y = land::height(p.x, p.z); player::teleport(p, PI / 2); player::Offer o; o.code = 0x4d0002; o.at = mission::X.t[mission::TSplice].at; mission::act(o); step_(5); EXPECT(now().legs & Line); EXPECT(now().aim.find("fuse box") != std::string::npos); }
    mission::X.t[mission::TPole].dead = true; step_(5); EXPECT(mission::goal(g) && dist(g, mission::X.t[mission::TGen].at) < 1);   // the pole is dead, their own generator is what is left of their light
    V3 me = player::me().p; guns::place(me + V3{.5f, .8f, 0}, {0, 0, 1}, .1f, 40, {}, W.player); step_(3); bool back = false; for (auto& o : player::offers()) back |= o.verb == "Take back"; EXPECT(!back); guns::place(me + V3{-.5f, .8f, 0}, {0, 0, 1}, .1f, -1, {}, W.player); step_(3); for (auto& o : player::offers()) back |= o.verb == "Take back"; EXPECT(back);
}
TEST("start: a save of the new start brings him, his van and the evening back, also in the middle of a fight") {
    if (!have()) return; land::load(); forest::load(); phys::load(); for (u32 secs : {5u, 60u}) { game::startMission(1, Hard::Fair); mission::leaveVan(); Input in; in.pad.on = true; if (secs > 5) { V3 p = mission::X.t[mission::TPole].at + V3{3, 0, 2}; p.y = land::height(p.x, p.z); player::teleport(p, 0); ev::send(Blast{W.player, p + V3{12, 0, 0}, 1.f, 0}); }
        for (u32 i = 0; i < secs * 60; i++) game::step(in); V3 me = player::me().p, van = cars::find(cars::van())->at.p; auto b = game::save(); printf("   %u s: %zu bytes, alarm %d\n", secs, b.size(), (int)W.alarm); bool ok = game::load(b); EXPECT(ok); if (!ok) continue; game::step(in); EXPECT(dist(player::me().p, me) < .6f); EXPECT(dist(cars::find(cars::van())->at.p, van) < .3f); EXPECT(now().phase != Phase::Van && !W.inVan); for (int i = 0; i < 120; i++) game::step(in); }
}
TEST("mission: who rests out of sight does not wait: the mast's battery and the shutter's quiet time run with the clock") {
    if (!have()) return; begin_(3, Hard::Fair); at(-397, 361.5f); doIt(FUSE); at(-86.5f, 365); doIt(GEN); run(14); EXPECT(!now().power); EXPECT(now().mast); f32 b = now().mastBattery; EXPECT(b > 300); at(-300, -100); f64 t0 = W.time; int rests = 0; while (now().mast && rests < 4) { doIt(REST); rests++; run(4); } printf("     %.0f s of battery gone after %d rests, %.0f s\n", b, rests, W.time - t0); EXPECT(!now().mast); EXPECT(rests <= 2); EXPECT(!now().resting);
}
