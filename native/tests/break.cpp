// What is shot, rammed or blown up: energy in, damage out. Never less for more, never without end.
#include "test.h"
#include "../src/cars/cars.h"
#include "../src/farm/farm.h"
#include "../src/fx/fx.h"
#include "../src/fx/wounds.h"
#include "../src/guns/guns.h"
#include "../src/guns/own.h"
#include "../src/land/land.h"
#include "../src/matter/frame.h"
#include "../src/matter/inner.h"
using namespace matter;
namespace {
bool have() { static bool once = [] { farm::load(); land::load(); return true; }(); (void)once; return !farm::structures().empty(); }
void fresh(u32 seed = 1) { withFarm = true; W = {}; W.seed = seed; W.rng = Rng(seed); W.player = makeId(Kind::Player, 1); W.dt = 1.f / 60; land::start(); phys::start(); farm::start(); matter::start(); fx::start(); }
void run(f32 seconds) { for (int k = 0; k < (int)(seconds * 60 + .5f); k++) { W.time += W.dt; farm::step(); matter::step(); fx::woundsStep(); phys::step(); ev::turn(); } }
u32 sheet(const char* s, u32 nth) { auto& S = farm::structures()[(size_t)farm::structure(s)]; for (u32 i = S.firstPart; i < S.firstPart + S.parts; i++) { auto& p = farm::parts()[i]; if (p.mat == phys::Mat::Sheet && !(p.flags & farm::Gone) && 4 * std::max({p.half.x * p.half.y, p.half.y * p.half.z, p.half.x * p.half.z}) > 1.5f && bondsLeft(i) >= 4 && !nth--) return i; } return NONE; }
}
TEST("break: holes grow with bore and energy and stay bounded") {
    using phys::Mat; for (Mat m : {Mat::Sheet, Mat::Metal, Mat::Wood, Mat::Brick, Mat::Concrete}) { f32 was = 0; for (f32 J = 50; J < 1e6f; J *= 1.7f) { f32 r = guns::holeOf(m, 7.8f, J); EXPECT(r >= was); EXPECT(r > .001f && r < .08f); was = r; } was = 0; for (f32 b = 4; b < 60; b += 2) { f32 r = guns::holeOf(m, b, 3000); EXPECT(r >= was); EXPECT(r < .08f); was = r; } }
}
TEST("break: a sheet loses strength by the energy, hangs on its last screws and falls") {
    if (!have()) return; fresh(); run(.1f); f32 was = 0; u32 a = sheet("server", 3); if (a == NONE) return; for (f32 J : {150.f, 1700.f, 3500.f, 17000.f}) { u32 s = sheet("server", 5); f32 h0 = part(s)->health; hitPart(s, partPose(s).p, {0, 0, -1}, J, {}, true); f32 lost = h0 - part(s)->health; printf("   %.0f J take %.4f of a sheet\n", J, lost); EXPECT(lost > was); EXPECT(lost < .1f); was = lost; }
    u32 left = bondsLeft(a), n = 0; bool less = true; u32 before = loose(); for (; n < 400 && partThere(a); n++) { V3 h = partHalf(a); V3 p = partPose(a) * V3{h.x * std::sin(n * 2.1f), h.y * std::cos(n * 1.3f), h.z * std::sin(n * 3.7f)}; hitPart(a, p, {0, 0, -1}, 1700, {}, true); u32 now = partThere(a) ? bondsLeft(a) : 0; less &= now <= left; left = now; run(.05f); } printf("   it came off after %u rounds, %u things more\n", n, loose() - before); EXPECT(less); EXPECT(n > 8 && n < 400); run(3); EXPECT(!partThere(a));
}
TEST("break: holes are kept, go along when the part comes off, and never more than there is room for") {
    if (!have()) return; fresh(); run(.1f); u32 a = sheet("server", 3); if (a == NONE) return; fx::Host h{fx::Host::Farm, a, {}}; Pose p = partPose(a); for (int i = 0; i < 12; i++) EXPECT(fx::wound(h, {fx::Into::Sheet, p * V3{partHalf(a).x > .2f ? i * .03f : 0, i * .02f, partHalf(a).z > .2f ? i * .03f : 0}, {0, 0, -1}, {0, 0, 1}, .005f, .003f, true, {}})); u32 on = fx::woundsOn(h); printf("   12 holes, %u with tears, %u rows\n", on, fx::woundRows()); EXPECT(on >= 12); breakPart(a, p.p, {0, 0, -1}, 1e7f, {}); run(.2f); EXPECT(fx::woundsOn(h) == 0); EXPECT(fx::wounds() >= on);
    u32 b = sheet("machine", 1); Pose q = partPose(b); Rng g(4); for (u32 i = 0; i < fx::MostWounds + 500; i++) fx::wound({fx::Host::Farm, b, {}}, {fx::Into::Sheet, q * (partHalf(b) * V3{g.range(-1, 1), g.range(-1, 1), g.range(-1, 1)}), {0, 0, -1}, {0, 0, 1}, .005f, .003f, true, {}}); EXPECT(fx::wounds() <= fx::MostWounds); EXPECT(fx::woundRows() <= 4096);
}
#include "../src/cars/full.h"
#include "../src/forest/forest.h"
#include "../src/player/player.h"
namespace {
struct Crash { f32 deep = 0, left = 0, gap = 0, most = 0, turned = 0; bool stands = true, ok = false; };
Crash into(f32 lo, f32 hi, f32 speed, f32 beside) {
    fresh(); forest::start(); phys::treesAgain(); cars::start(); static std::vector<forest::Tree> l, l2; l.clear(); forest::near({0, 0, 0}, 420, l); Crash r;
    for (auto& t : l) { if (t.radius < lo || t.radius > hi || !t.standing) continue; for (int a = 0; a < 8; a++) { V3 d{std::cos(a * PI / 4), 0, std::sin(a * PI / 4)}, s{-d.z, 0, d.x}; bool clear_ = true; for (f32 q = -9; q < 5 && clear_; q += 1) { V3 p = t.p + d * q; f32 h = land::height(p.x, p.z), h0 = land::height(t.p.x, t.p.z); if (std::fabs(h - h0 - 0) > .35f || land::spot(p.x, p.z).water > 0) clear_ = false; } if (!clear_) continue; l2.clear(); forest::near(t.p - d * 3, 9, l2); for (auto& o : l2) if (o.id != t.id) { V3 e = o.p - t.p; if (std::fabs(dot(e, s)) < 2.2f + o.radius && dot(e, d) > -10 && dot(e, d) < 4) clear_ = false; } if (!clear_) continue;
        V3 from = t.p - d * 4.1f + s * beside; from.y = land::height(from.x, from.z) + .05f; if (!phys::clear(from + V3{0, 1.3f, 0}, from + V3{0, 1.3f, 0} + d * 3)) continue; Id id = cars::add(cars::Type::Van, {from, lookAlong(d)}); auto* f = cars::fullOf(id); if (!f) continue; u32 i; cars::fullOf(id, &i); cars::wake(i); cars::cars_()[i].hand = 0; f->S.t = 1; f->S.v = d * speed; f->told = f->S.v; phys::setVel(f->body, f->S.v); printf("   --crash=van,%.2f,%.2f,%.0f,%.0f tree at %.2f %.2f\n", from.x, from.z, std::atan2(-d.x, -d.z) * 57.29578f, speed, t.p.x, t.p.z); r.ok = true; V3 z0 = f->S.Z;
        for (int k = 0; k < 150; k++) { W.time += W.dt; farm::step(); cars::step(); matter::step(); phys::step(); ev::turn(); if (!f->dents.empty()) r.most = std::max(r.most, f->S.toLocal(t.p).z - f->K->box.z0); if (!f->dents.empty() && r.left == 0) r.left = std::max(.001f, len(f->S.v)); } f = cars::fullOf(id); for (auto& q : f->dents) r.deep = std::max(r.deep, q.depth); r.stands = forest::tree(t.id).standing; V3 n = f->S.toLocal(t.p); r.gap = n.z - f->K->box.z0 + t.radius; r.most += t.radius; r.turned = std::acos(clampf(dot(z0, f->S.Z), -1, 1)); printf("   %.1f m/s against %.0f cm: %.2f m deep, tree %s, the trunk is %.2f m inside the old front (at most %.2f), turned %.0f deg, %.1f m/s after the blow, parts loose %u\n", speed, t.radius * 200, r.deep, r.stands ? "stands" : "falls", r.gap, r.most, r.turned * 57.3f, r.left, loose()); return r; } }
    return r;
}
}
TEST("break: a car wraps itself round a tree by its energy, thin trunks go down and it drives on slower") {
    if (!have()) return; f32 was = 0; for (f32 v = 0; v < 60; v += 3) { f32 d = cars::crush(.5f * 2100 * v * v); EXPECT(d >= was && d < .8f); was = d; } was = 0; for (f32 r = .03f; r < .6f; r += .05f) { EXPECT(cars::trunkJoule(r) > was); was = cars::trunkJoule(r); }
    f32 deep = 0; for (f32 v : {4.f, 8.f, 12.f}) { auto c = into(.24f, .40f, v, 0); if (!c.ok) return; EXPECT(c.stands); EXPECT(c.deep > deep); EXPECT(c.most > c.deep * .6f && c.most < c.deep + .25f); deep = c.deep; } auto side = into(.24f, .40f, 12, .55f); EXPECT(side.stands); auto thin = into(.05f, .085f, 12, 0); if (thin.ok) { EXPECT(!thin.stands); EXPECT(thin.left > 5 && thin.left < 12); }
}
TEST("break: a vessel runs out down to its hole and no farther") {
    if (!have()) return; f32 was = 0; for (f32 r = .002f; r < .02f; r += .002f) { f32 q = matter::leakFlow(r, .3f); EXPECT(q > was); was = q; } EXPECT(matter::leakFlow(.005f, 0) == 0); EXPECT(matter::leakFlow(.005f, -1) == 0); EXPECT(matter::leakFlow(.005f, .4f) > matter::leakFlow(.005f, .1f));
    fresh(); V3 at{-116.8f, 0, 412}; at.y = land::height(at.x, at.z) + .5f; Id can = matter::add("fuelcan", {at, {}}); auto* t = matter::find(can); EXPECT(t != nullptr); if (!t) return; run(1.5f); t = matter::find(can); if (!t) return; t->fuel = 10; t->liquid = matter::Liquid::Fuel; f32 full = matter::kinds()[t->row].litres; Pose p = t->at; f32 up = std::fabs(rot(p.q, V3{t->size.x * .5f, 0, 0}).y) + std::fabs(rot(p.q, V3{0, t->size.y * .5f, 0}).y) + std::fabs(rot(p.q, V3{0, 0, t->size.z * .5f}).y);
    EXPECT(matter::leakAt(can, p.p, rot(p.q, V3{0, 0, 1}), .006f)); f32 last = t->fuel; for (int k = 0; k < 240; k++) { run(.25f); t = matter::find(can); if (!t) return; EXPECT(t->fuel <= last + 1e-4f); last = t->fuel; } printf("   10 of %.0f litres, hole in the middle (box is %.2f m high): %.2f litres stay\n", full, 2 * up, last); EXPECT(last > full * .4f && last < full * .6f);
}
TEST("break: a shot engine loses its power, a hot one stutters") {
    if (!have()) return; fresh(); cars::start(); i32 k = -1; auto& F = cars::fulls(); for (size_t i = 0; i < F.size(); i++) if (!strcmp(F[i].K->name, "van")) k = (i32)i; EXPECT(k >= 0); if (k < 0) return; auto& f = F[(size_t)k]; auto& c = cars::cars_()[(size_t)k]; f32 was = 2; for (f32 e : {1.f, .7f, .4f, .1f, 0.f}) { c.engine = e; f.engineC = 88; cars::harmStep((u32)k, W.dt); EXPECT(f.S.power <= was); was = f.S.power; } EXPECT(was == 0); c.engine = 1; f.engineC = 130; f.S.run = true; cars::harmStep((u32)k, W.dt); EXPECT(f.S.power < .8f && f.S.power > .3f); EXPECT(f.S.misfire > .3f); EXPECT(f.hurt.tempC > 100);
}
TEST("break: cases bounce by what they fall on, roll and come to rest") {
    using phys::Mat; f32 was = 1; for (Mat m : {Mat::Sheet, Mat::Concrete, Mat::Wood, Mat::Earth}) { f32 k = guns::caseBounce(m); EXPECT(k > 0 && k < was); was = k; }
    if (!have()) return; fresh(); guns::casesStart(); const guns::Spec* s = guns::find("m4"); if (!s) return; for (V3 at : {V3{-116.8f, 0, 412}, V3{-94.6f, 0, 384.9f}, V3{-56.8f, 0, 405.4f}}) { at.y = land::height(at.x, at.z) + 1.5f; guns::eject(*s, at, {}, {}, 12); } EXPECT(guns::casesMoving() == 36); for (int k = 0; k < 60 * 16; k++) { W.time += W.dt; guns::casesStep(W.dt); phys::step(); ev::turn(); } EXPECT(guns::casesMoving() == 0); EXPECT(guns::casesLying() > 24 && guns::casesLying() <= 40);
}
TEST("break: plates fly by the energy of the blow, never for certain") { f32 was = 0; for (f32 j = 0; j < 60000; j += 500) { f32 p = matter::plateChance(j); EXPECT(p >= was && p <= .6f); was = p; } EXPECT(matter::plateChance(500) == 0); }
TEST("break: a hanging lamp swings when it is hit, its light with it, and comes to rest") {
    if (!have()) return; fresh(); i32 k = -1; auto& L = farm::lights(); for (size_t i = 0; i < L.size(); i++) if (L[i].name.starts_with("milk.bulb")) k = (i32)i; EXPECT(k >= 0); if (k < 0) return; EXPECT(farm::swinging() == 0); farm::jolt(L[(size_t)k].at + V3{.1f, 0, 0}, {2, 0, 0}, .5f); EXPECT(farm::swinging() == 1); f32 most = 0, late = 0; for (int n = 0; n < 60 * 40; n++) { farm::step(); f32 d = len(L[(size_t)k].sway); most = std::max(most, d); if (n > 60 * 10) late = std::max(late, d); EXPECT(d < 1.2f); } printf("   it swings %.2f m far, after ten seconds %.3f m\n", most, late); EXPECT(most > .05f); EXPECT(late < most * .5f); EXPECT(farm::swinging() == 0);
}
TEST("break: a post that holds dents a car like a trunk, one that breaks lets it through") {
    if (!have()) return; fresh(); forest::start(); phys::treesAgain(); cars::start(); std::vector<forest::Tree> l; u32 held = 0, broke = 0, tried = 0; std::string last; auto& P = farm::parts(); auto& S = farm::structures(); std::vector<Id> mine;
    for (u32 i = 0; i < P.size() && tried < 5; i++) { auto& p = P[i]; f32 wide = std::max(p.half.x, p.half.z), ground = land::height(p.at.x, p.at.z); if (p.half.y < 1 || wide < .05f || wide > .25f || std::fabs(rot(p.q, {0, 1, 0}).y) < .97f || std::fabs(p.at.y - p.half.y - ground) > 1.2f || S[p.structure].name == last || S[p.structure].parts > 120) continue;
        for (int a = 0; a < 8; a++) { V3 d{std::cos(a * PI / 4), 0, std::sin(a * PI / 4)}, s{-d.z, 0, d.x}, foot{p.at.x, ground, p.at.z}; bool free_ = true; for (f32 q = -8; q < 4 && free_; q += 1) { V3 w = foot + d * q; if (std::fabs(land::height(w.x, w.z) - ground) > .4f) free_ = false; } for (f32 side : {-1.f, 0.f, 1.f}) for (f32 up : {.5f, 1.2f, 1.9f}) if (free_ && !phys::clear(foot - d * 7.5f + s * side + V3{0, up, 0}, foot - d * (wide + .25f) + s * side + V3{0, up, 0})) free_ = false; l.clear(); forest::near(foot - d * 3, 7, l); if (!free_ || !l.empty()) continue;
            V3 from = foot - d * 4.3f; from.y = land::height(from.x, from.z) + .05f; Id id = cars::add(cars::Type::Van, {from, lookAlong(d)}); u32 k; auto* f = cars::fullOf(id, &k); if (!f) break; cars::wake(k); cars::cars_()[k].hand = 0; f->S.t = 1; f->S.v = d * 11; f->told = f->S.v; phys::setVel(f->body, f->S.v); f32 fast = 0, back = 0; for (int n = 0; n < 120; n++) { W.time += W.dt; farm::step(); cars::step(); matter::step(); phys::step(); ev::turn(); back = std::max(back, -dot(cars::fullOf(id)->S.v, d)); if (n == 40) fast = len(cars::fullOf(id)->S.v); }
            f = cars::fullOf(id); bool stands = !farm::gone(i); f32 deep = 0; for (auto& q : f->dents) deep = std::max(deep, q.depth); printf("   %s, %.0f cm wide, 11 m/s: post %s, %.2f m deep, %.1f m/s after .7 s, moved %.1f m, came back with %.1f m/s at most\n", S[p.structure].name.c_str(), wide * 200, stands ? "stands" : "breaks", deep, fast, len(flat(f->S.p - from)), back); EXPECT(back < 2.5f); /* it was over 4: what is left are the pieces of the post that push out of the dent */ tried++; last = S[p.structure].name; EXPECT(deep < .85f); EXPECT(fast < 11.5f); if (stands) held++; else broke++; EXPECT(!stands || deep > .1f); break; } }
    printf("   %u posts, %u held, %u broke\n", tried, held, broke); EXPECT(tried > 0);
}
TEST("break: a car does not spring back like a ball") { f32 was = 0; for (f32 v = 0; v < 50; v += 1) { f32 b = cars::rebound(v); EXPECT(b >= was && b < 1); EXPECT(v < 2 || b < v * .25f); was = b; } }
