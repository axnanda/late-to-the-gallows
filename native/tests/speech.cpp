// People speak: only what he can make out is written, one lets the other finish, a shout cuts off chatter, nobody repeats himself soon.
#include "test.h"
#include "../src/forest/forest.h"
#include "../src/land/land.h"
#include "../src/mind/mind.h"
#include "../src/mission/mission.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include "../src/snd/desk.h"
#include "../src/snd/spoken.h"
#include "../src/snd/words.h"
#include <cstdio>
#include <cstring>
#include <set>
namespace {
void evening(u32 seed) { static bool once; if (!once) { once = true; land::load(); forest::load(); phys::load(); snd::load(); } C = {}; game::startMission(seed, Hard::Hard); mission::leaveVan(); W.inVan = false; W.weather.rain = 0; W.weather.windSpeed = 1; }
void hear_(f32 s) { for (int i = 0; i < int(s * 60); i++) { W.dt = 1.f / 60; W.time += W.dt; Pose h; h.p = player::me().p + V3{0, 1.65f, 0}; snd::ears(h, {}, 0, 0, 0); snd::step(); } }
mind::Man* put(const char* name, f32 dx, f32 dz) { for (auto& m : mind::men()) if (!strcmp(m.name, name)) { auto* q = mind::man(m.id); V3 p = player::me().p + V3{dx, 0, dz}; p.y = land::height(p.x, p.z); q->p = p; return q; } return nullptr; }
const V3 FIELD{-20, 0, -210};
void stand() { player::teleport({FIELD.x, land::height(FIELD.x, FIELD.z), FIELD.z}, 0); for (auto& m : mind::men()) mind::man(m.id)->p = {900, 200, 900}; }
}
TEST("speech: a talker is written near by and not far away, a shout much farther") {
    evening(1); stand(); hear_(1); auto* a = put("Pell", 5, 0); if (!a) { EXPECT(a); return; } snd::say(a->id, a->p, "nothing"); hear_(.8f); auto* l = snd::caption(); if (!l) std::printf("   speaks %d, one can hear %.2f, noise here %.2f, between %.2f, words %s\n", snd::speaking(a->id), snd::audible(a->p + V3{0, 1.6f, 0}, 13, a->id), snd::masking(player::me().p + V3{0, 1.65f, 0}), snd::between(a->p + V3{0, 1.6f, 0}, a->id), snd::firstWay("nothing")); EXPECT(l && !strcmp(l->name, "Pell") && l->clear > .5f); hear_(6); EXPECT(!snd::caption());
    put("Pell", 34, 0); snd::say(a->id, a->p, "nothing"); hear_(.8f); EXPECT(!snd::caption()); hear_(6); snd::say(a->id, a->p, "shout.contact"); hear_(.8f); EXPECT(snd::caption()); hear_(6); put("Pell", 190, 0); snd::say(a->id, a->p, "shout.contact"); hear_(.8f); EXPECT(!snd::caption()); }
TEST("speech: who walks away in the middle of a sentence loses its caption, though it is said to the end; the mouth moves") {
    evening(1); stand(); hear_(1); auto* a = put("Pell", 3, 0); if (!a) { EXPECT(a); return; } const char* key = nullptr; for (auto* k : {"phone", "talk.knee.1", "me.bored.1", "me.cold.1", "nothing"}) if (snd::lasts(a->id, k) > 1.9f) { key = k; break; } EXPECT(key); if (!key) return; const f32 T = snd::lasts(a->id, key); snd::say(a->id, a->p, key);
    f32 wide = 0; for (int i = 0; i < 60; i++) { hear_(1 / 60.f); wide = std::max(wide, snd::jaw(a->id)); } EXPECT(wide > .1f); EXPECT(snd::caption() && snd::caption()->clear > .5f); player::teleport({FIELD.x - 30, land::height(FIELD.x - 30, FIELD.z), FIELD.z}, 0); hear_(.6f); std::printf("   %s: %.1f s, mouth %.2f, still speaks %d, written %d\n", key, T, wide, snd::speaking(a->id), snd::caption() != nullptr); EXPECT(snd::speaking(a->id)); EXPECT(!snd::caption()); }
TEST("speech: one lets the other finish, a shout cuts him off") {
    evening(1); stand(); hear_(1); auto *a = put("Pell", 4, 0), *b = put("Ortiz", 4, 3); if (!a || !b) { EXPECT(a && b); return; } snd::say(a->id, a->p, "phone"); hear_(.2f); snd::say(b->id, b->p, "afraid"); hear_(.1f); EXPECT(snd::speaking(a->id) && !snd::speaking(b->id)); snd::say(b->id, b->p, "shout.contact"); hear_(.1f); EXPECT(snd::speaking(b->id) && !snd::speaking(a->id)); }
TEST("speech: the same words do not come back soon") { evening(2); stand(); hear_(1); auto* a = put("Moody", 4, 0); if (!a) { EXPECT(a); return; } std::set<std::string> said; for (int i = 0; i < 3; i++) { snd::say(a->id, a->p, "nothing"); hear_(.5f); if (auto* l = snd::caption()) said.insert(l->text); hear_(9); } EXPECT(said.size() >= 2); }
TEST("speech: every row can be said by somebody, and keys the game sends exist") { for (auto* k : {"huh", "contact", "shout", "at.barn", "by.yard", "went.north", "dale.panic", "warden.lie", "hush", "to.robot", "deputy.first", "lost.ask", "held", "teach.man", "mended.radio", "truck.shots", "hurt.lie", "idle"}) { auto* t = snd::firstWay(k); if (!t || !*t) testFail(__FILE__, __LINE__, "no words for %s", k); } EXPECT(!snd::firstWay("no such key")); for (auto* n : {"Dunphy", "the technician", "Kay", "WARDEN", "You"}) EXPECT(snd::personOf(n)); }
TEST("speech: a broken recording is a noise, never a fault") { static spoken::Mouth m; static u8 junk[600]; Rng r{5}; for (auto& b : junk) b = u8(r.below(256)); i16 out[512]; m.open(junk, sizeof junk, 24000 * 3); for (int i = 0; i < 160; i++) m.fetch(i * 512, 512, out); m.fetch(100, 512, out); m.fetch(-300, 512, out); EXPECT(out[0] == 0); }
