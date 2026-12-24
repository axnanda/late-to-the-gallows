// The rack in the back of the van, guns on walls and beside the fallen: X hands them out, what he carried lies there instead, nothing gets lost, a save keeps it.
#include "test.h"
#include "../src/cars/cars.h"
#include "../src/farm/farm.h"
#include "../src/forest/forest.h"
#include "../src/core/pack.h"
#include "../src/guns/guns.h"
#include "../src/hack/hack.h"
#include "../src/land/land.h"
#include "../src/mind/mind.h"
#include "../src/mission/inside.h"
#include "../src/mission/mission.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include <cmath>
#include <cstring>
namespace {
void hill() { static bool once; if (!once) { once = true; land::load(); farm::load(); forest::load(); phys::load(); } }
void step(int n) { for (int i = 0; i < n; i++) game::step({}); }
u32 total() { mission::ArmsAt a[80]; u32 n = mission::armsLying(a, 80); for (int k = 0; k < 3; k++) n += guns::mine().slot[k].spec != NONE; return n; }
bool take(const char* verb, const char* what) { for (auto& o : player::offers()) if (o.verb == verb && o.what == what) { auto c = o; mission::act(c); return true; } return false; }
bool has(const char* key) { auto* s = guns::find(key); for (int k = 0; k < 3; k++) if (guns::mine().slot[k].spec == s->id) return true; return false; }
void stand(V3 p, V3 at) { V3 d = at - p; player::teleport(p, std::atan2(-d.x, -d.z)); player::write().pitch = -.5f; step(4); }
void toVan() { auto* v = cars::find(cars::van()); V3 p = v->at * V3{0, 0, 3.35f}; p.y = land::height(p.x, p.z); stand(p, v->at.p); }
}
TEST("arms: beside the van's closed side nobody is offered what hangs behind it") {
    hill(); game::startMission(3, Hard::Fair); auto& l = mission::loadout(); l = mission::ready()[2]; l.truck = {"burner", "pipe"}; step(5); mission::leaveVan(); step(10); auto* v = cars::find(cars::van()); EXPECT(v); if (!v) return; cars::door(cars::van(), 2, true); step(120); toVan(); step(2); bool has = false; for (auto& o : player::offers()) has |= o.verb == "Take"; EXPECT(has);
    for (f32 side : {-1.5f, 1.5f}) { V3 p = v->at * V3{side, 0, 1.7f}; p.y = land::height(p.x, p.z); stand(p, v->at * V3{0, 1.2f, 1.7f}); step(2); for (auto& o : player::offers()) EXPECT(o.verb != "Take" && o.verb != "Lay down"); }
}
TEST("arms: every heavy gun of the rack is taken out of the van, by X") {
    hill(); std::vector<std::string> heavy; for (auto& s : guns::all()) if (s.place == 4) heavy.push_back(s.key);
    for (size_t at = 0; at < heavy.size(); at += 2) {
        game::startMission(3, Hard::Fair); auto& l = mission::loadout(); l = mission::ready()[2]; l.truck = {heavy[at]}; if (at + 1 < heavy.size()) l.truck.push_back(heavy[at + 1]); step(5); mission::leaveVan(); step(10); toVan(); u32 all_ = total();
        bool shut = true; for (auto& o : player::offers()) shut &= o.verb != "Take"; EXPECT(shut); cars::door(cars::van(), 2, true); step(120); toVan();
        for (f32 aside : {0.f, -.5f, .5f}) { player::write().yaw += aside; step(2); auto& o = player::offers(); if (o.empty() || o[0].verb != "Take") for (auto& x : o) printf("  [%s %s]", x.verb.c_str(), x.what.c_str()); EXPECT(!o.empty() && o[0].verb == "Take"); player::write().yaw -= aside; step(2); }   // a tap takes, also when he looks a little past the rack; before, it laid his rifle down
        for (size_t k = at; k < std::min(at + 2, heavy.size()); k++) { auto* s = guns::find(heavy[k]); bool ok = take("Take", s->name.c_str()); if (!ok) { printf("   not offered: %s; there are", s->name.c_str()); for (auto& o : player::offers()) printf(" [%s %s]", o.verb.c_str(), o.what.c_str()); printf("\n"); } EXPECT(ok); step(90); EXPECT(has(heavy[k].c_str())); EXPECT(guns::held() && guns::held()->key == heavy[k]); EXPECT(total() == all_); EXPECT(guns::mine().slot[guns::mine().now].inMag > 0); }
        auto b = game::save(); u32 n = total(); EXPECT(game::load(b)); EXPECT(total() == n); auto c = game::save(); EXPECT(c.size() == b.size());
        step(30); bool down = take("Lay down", guns::held() ? guns::held()->name.c_str() : ""); EXPECT(down); step(60); EXPECT(total() == all_);
    }
    printf("   %zu heavy ones, all taken and one laid back each time\n", heavy.size());
}
TEST("arms: guns of the farm lean on free walls and can be taken; those of the fallen too") {
    hill(); game::startMission(5, Hard::Fair); mission::loadout() = mission::ready()[2]; step(5); mission::leaveVan(); step(5); static mission::ArmsAt a[80]; u32 n = mission::armsLying(a, 80); u32 got = 0, tried = 0; for (u32 i = 0; i < n; i++) if (!a[i].inVan) printf("   %-16s (%.1f %.1f %.1f)\n", a[i].s->name.c_str(), a[i].at.x, a[i].at.y, a[i].at.z); EXPECT(n > 20);
    for (u32 i = 0; i < n; i++) { if (a[i].inVan) continue; tried++; bool ok = false; for (int k = 0; k < 16 && !ok; k++) { V3 p = a[i].at + rot(axisAngle({0, 1, 0}, f32(k) * .785f), {0, 0, k < 8 ? 1.2f : .8f}); auto g = phys::ray(p, p - V3{0, 2, 0}, phys::World); if (!g) continue; if (phys::ray(a[i].at + V3{0, .3f, 0}, p + V3{0, .3f, 0}, phys::World)) continue; stand(g.at, a[i].at); if (guns::mine().slot[0].spec == a[i].s->id || guns::mine().slot[1].spec == a[i].s->id || guns::mine().slot[2].spec == a[i].s->id) ok = true; else ok = take("Take", a[i].s->name.c_str()); step(2); } if (!ok) printf("   cannot be taken: %s at (%.1f %.1f %.1f)\n", a[i].s->name.c_str(), a[i].at.x, a[i].at.y, a[i].at.z); got += ok; }
    printf("   %u of %u taken\n", got, tried); EXPECT(got == tried);
    const mind::Man* m = nullptr; for (auto& x : mind::men()) if (x.alive && x.armed && !x.car) { m = &x; break; } EXPECT(m); if (m) { Id who = m->id; u32 was = total(); mind::hurt(who, 0, 5000, m->p + V3{0, 1.6f, 0}, {1, 0, 0}, W.player); step(30); EXPECT(total() == was + 1); m = mind::man(who); EXPECT(!m->armed); stand(m->p + V3{.9f, .1f, .6f}, m->p); bool any = false; for (auto& o : player::offers()) any |= o.verb == "Take" || o.verb == "Take rounds"; EXPECT(any); }
}
namespace {
void press(bool down, V2 stick = {}, bool b = false) { Input in; in.pad.on = true; in.pad.buttons = (down ? PadY : 0) | (b ? PadB : 0); in.pad.r = stick; game::readControls(in, 1.f / 60, 2.6f, .0022f, false); game::step(in); }   // the real way from the pad: what one part wipes there comes back as a new press
const char* inHand() { return hack::deck().hand ? "deck" : guns::held() ? guns::held()->key.c_str() : "-"; }
void wait_(int n) { for (int i = 0; i < n; i++) press(false); }
void tapY() { for (int i = 0; i < 6; i++) press(true); press(false); wait_(110); }
bool choose(const char* name) { for (int i = 0; i < 20; i++) press(true); auto& w = guns::wheel(); if (!w.open) return false; EXPECT(guns::pace() < .6f); i32 k = -1; for (u32 i = 0; i < w.count; i++) if (!strcmp(w.item[i].name, name)) k = (i32)i; if (k < 0) { press(true, {}, true); press(false); return false; } f32 a = f32(k) * TAU / f32(w.count); f32 yaw = player::me().yaw; for (int i = 0; i < 6; i++) press(true, {std::sin(a), std::cos(a)}); EXPECT(w.pick == k); EXPECT(std::abs(player::me().yaw - yaw) < 1e-4f); for (int i = 0; i < 6; i++) press(true); press(false); wait_(110); return true; }
}
TEST("wheel: Y changes the last two, held it shows all he carries, the right stick takes any of it") {
    hill(); game::startMission(3, Hard::Fair); mission::loadout() = mission::ready()[2]; step(5); mission::leaveVan(); wait_(30); std::string a = inHand(); tapY(); std::string b = inHand(); EXPECT(a != b); tapY(); EXPECT(a == inHand()); tapY(); EXPECT(b == inHand());
    EXPECT(choose("Wrecking bar")); EXPECT(!strcmp(inHand(), "wreck")); tapY(); EXPECT(b == inHand()); tapY(); EXPECT(!strcmp(inHand(), "wreck")); EXPECT(choose("The Deck")); EXPECT(!strcmp(inHand(), "deck")); tapY(); EXPECT(!strcmp(inHand(), "wreck"));
    EXPECT(choose("Charge")); EXPECT(guns::mine().left == 5); EXPECT(!strcmp(inHand(), "wreck")); EXPECT(choose("Stone")); EXPECT(guns::mine().left == guns::Stone); EXPECT(choose("Empty hands")); EXPECT(!strcmp(inHand(), "-")); tapY(); EXPECT(!strcmp(inHand(), "wreck")); EXPECT(choose("Bolt rifle")); EXPECT(!strcmp(inHand(), "bolt"));
    for (int i = 0; i < 20; i++) press(true); EXPECT(guns::wheel().open); press(true, {}, true); EXPECT(!guns::wheel().open); f32 st = player::me().stance; for (int i = 0; i < 20; i++) press(true); EXPECT(!guns::wheel().open); press(false); wait_(40); EXPECT(!strcmp(inHand(), "bolt")); EXPECT(std::abs(player::me().stance - st) < .1f);
}
TEST("wheel: all 27 weapons can be chosen in the van, come along, have a model and work") {
    hill(); u32 fine = 0, n = 0; for (auto& s : guns::all()) { if (s.place > 4) continue; n++; game::startMission(3, Hard::Fair); auto& l = mission::loadout(); l = mission::ready()[2]; for (auto& g : l.gun) g.clear(); l.truck.clear(); mission::take(l, s.key == "belt" ? "beltgun" : s.key); step(5); mission::leaveVan(); step(5); if (s.place == 4) { cars::door(cars::van(), 2, true); step(120); toVan(); EXPECT(take("Take", s.name.c_str())); }
        V3 p = player::me().p; p.x += 30; p.z += 25; p.y = land::height(p.x, p.z); player::teleport(p, 0); player::write().pitch = -.35f; wait_(100); bool held = has(s.key.c_str()) && guns::held() && guns::held()->key == s.key; auto before = guns::mine(); u32 shots = guns::mine().shots; f32 used = 0; bool swing = false, tool = false;
        for (int i = 0; i < 150; i++) { static bool was; if (!i) was = false; C = {}; bool lie = s.kg > 20; if (lie) player::write().stance = 2; C.aim = i > 5 ? 1.f : 0.f; C.aimA.down = i > 5; bool f = i > 60 && (i / 12) % 2; C.fire = f ? 1.f : 0.f; C.fireA.down = f; C.fireA.pressed = f && !was; C.fireA.released = !f && was; if (lie) guns::mine().rested = true; was = f; game::step({}); swing |= guns::mine().doing == guns::Doing::Swing; tool |= guns::mine().tool > .3f; } C = {}; used = f32(before.slot[before.now].inMag) - f32(guns::mine().slot[before.now].inMag);
        bool model = !s.model.empty() && pack::has("model/" + s.model + ".lfm"); bool works = s.tool == guns::Tool::Swing ? swing : s.tool != guns::Tool::None ? tool : guns::mine().shots > shots || used > 0; bool ok = held && model && works; if (!ok) printf("   %s: held %d, model %d, works %d (why %u)\n", s.name.c_str(), held, model, works, guns::mine().why); fine += ok; }
    printf("   %u of %u weapons fine\n", fine, n); EXPECT(fine == n);
}
TEST("a tree across the fuse pole takes their line down") {
    hill(); bool down = false; u32 tried = 0; game::startMission(9, Hard::Hard); mission::leaveVan(); player::teleport({-380, land::height(-380, 330), 330}, 0); step(5); V3 q = mission::X.t[mission::TPole].at; EXPECT(mission::now().grid); std::vector<forest::Tree> v; forest::near(q, 24, v);
    for (auto& t : v) { f32 d = dist(flat(t.p), flat(q)); if (down || tried >= 5 || d > t.height * .75f || d < 4 || t.radius < .07f || !forest::tree(t.id).standing) continue; tried++; forest::fell(t.id, norm(flat(q - t.p)) * 1.5f, .5f); for (int i = 0; i < 60 * 12 && !down; i++) { step(1); down = mission::X.t[mission::TPole].dead; } }
    EXPECT(down); EXPECT(!mission::now().grid); printf("   %u trees felled at it, the line is %s\n", tried, down ? "down" : "up"); }
TEST("a whole evening saved in one piece: walls broken, a heavy gun taken, and it goes on") {
    hill(); game::startMission(5, Hard::Fair); auto& l = mission::loadout(); l = mission::ready()[2]; mission::leaveVan(); W.inVan = false; cars::door(cars::van(), 2, true); step(120); toVan(); std::string gun; for (auto& o : player::offers()) if (o.verb == "Take") { gun = o.what; auto c = o; mission::act(c); break; } EXPECT(!gun.empty()); step(60);
    for (V3 q : {V3{-101.7f, 300.2f, 384.6f}, V3{-88.3f, 300.2f, 391.4f}}) { ev::send(Blast{W.player, q, 1.3f, .5f}); step(90); } u32 parts = 0; for (u32 k = 0; k < farm::parts().size(); k++) parts += farm::gone(k); EXPECT(parts > 0);
    auto held = guns::held(); u32 lie = total(); f64 time = W.time; V3 at = player::me().p; auto b = game::save(); game::startMission(6, Hard::Fair); step(30); EXPECT(game::load(b)); u32 again = 0; for (u32 k = 0; k < farm::parts().size(); k++) again += farm::gone(k);
    EXPECT(W.time == time); EXPECT(dist(player::me().p, at) < .01f); EXPECT(again == parts); EXPECT(total() == lie); EXPECT(guns::held() == held); step(600); EXPECT(!player::me().dead); printf("   %u bytes, %u boards gone, %s taken\n", (u32)b.size(), parts, gun.c_str());
    b[b.size() / 2] ^= 1; EXPECT(!game::load(b)); }
