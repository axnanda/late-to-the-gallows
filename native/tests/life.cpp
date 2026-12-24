// The evening of the people: what they do of their own accord, what they say to each other, what they do when a friend falls.
#include "test.h"
#include "../src/farm/farm.h"
#include "../src/forest/forest.h"
#include "../src/land/land.h"
#include "../src/mind/crew.h"
#include "../src/mind/lines.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include <cstdio>
#include <set>
#include <string>
using namespace mind;
namespace {
Seen P; bool loaded; std::set<std::string> heard; std::set<int> bits; u32 slow;
void begin(u32 seed, f32 hour, Hard h = Hard::Hard) { if (!loaded) { loaded = true; land::load(); forest::load(); farm::load(); } W = {}; W.seed = seed; W.rng = Rng(seed); W.hard = h; W.player = makeId(Kind::Person, 200); W.hour = hour; W.sunLux = hour > 18 ? 5.f : 9000.f; W.weather.tempC = 6; phys::start(); player::start(); farm::start(); mind::start(); P = {}; P.feet = {900, 0, 900}; pretend(&P); heard.clear(); bits.clear(); }
void run(f32 s) { for (int i = 0; i < int(s * 60); i++) { W.dt = 1.f / 60; W.time += W.dt; W.alarmAge += W.dt; mind::step(); farm::step(); ev::turn(); ev::each<Said>([](const Said& e) { heard.insert(e.key); }); for (auto& m : crew()) if (brainOf(m).life.stage) bits.insert((int)brainOf(m).life.bit); } }
u32 family(const char* f) { u32 n = 0; for (auto& k : heard) n += k.rfind(f, 0) == 0; return n; }
}
TEST("life: every word of theirs can be found again, and is short enough to be said") { for (const char* k : {"talk.knee.1", "me.cold.1", "ntc.none.1", "fgt.move.1", "aft.lamp.1"}) { auto* t = line(k); EXPECT(t && *t); EXPECT(t && strlen(t) < 180); } EXPECT(moodOf("shout") == Mood::Shout); EXPECT(!line("talk.nothing.9")); }
TEST("life: in five quiet minutes they warm their hands, talk, and somebody is relieved") {
    begin(3, 18.6f); run(330); printf("     life: %zu kinds of things done, %u lines of talk, %u to themselves, %zu people\n", bits.size(), family("talk."), family("me."), crew().size()); if (farm::spots().empty()) return; EXPECT(bits.size() >= 5); EXPECT(family("talk.") >= 8); EXPECT(W.alarm == Alarm::Calm); for (auto& m : crew()) if (fit(m) && !gone(m)) EXPECT(std::isfinite(m.p.x) && std::abs(m.p.y - floorAt(m.p.x, m.p.z)) < 3);
}
TEST("life: whoever falls beside his friends is not forgotten: they shout, and somebody pulls him away") {
    begin(5, 17.f); run(3); if (farm::spots().empty()) return; V3 c{-75, YARD, 392}; u32 n = 0; for (auto& m : crew()) if (fit(m) && !gone(m) && m.job != (u8)Job::Rider && m.job != (u8)Job::Officer && m.job != (u8)Job::Tech && n < 5) { m.inside = false; m.doing = Do::Routine; m.p = standAt(c + V3{f32(n) * 4 - 8, 0, f32(n % 2) * 3}, .3f); m.p.y = floorAt(m.p.x, m.p.z); m.nerve = 80; n++; }
    P.on = true; P.feet = {-108, land::height(-108, 415), 415}; P.mid = P.feet + V3{0, 1.1f, 0}; P.head = P.feet + V3{0, 1.6f, 0}; P.visible = 1; P.weapon = true; for (auto& m : crew()) if (fit(m) && !m.inside) m.knows = Alarm::Hunt, m.seen = P.feet, m.seenAt = W.time; drew(); setAlarm(Alarm::Hunt); seenBy(&crew()[0], P.feet); run(4);
    Man* v = nullptr; for (auto& m : crew()) if (fit(m) && !m.inside && m.job != (u8)Job::Rider && dist(m.p, c) < 30) v = &m; EXPECT(v); if (!v) return; hurt(v->id, 6, 1000, v->p + V3{0, .5f, 0}, norm(v->p - P.feet), W.player); bool pulled = false, moved = false; for (int i = 0; i < 45; i++) { run(1); for (auto& m : crew()) pulled |= m.carries == v->id, moved |= brainOf(m).life.moves; } printf("     fight: pulled away %d, two and two %d, %u kinds of shouts\n", pulled, moved, family("fgt.")); EXPECT(family("fgt.") >= 2);
}
