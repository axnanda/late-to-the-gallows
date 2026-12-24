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
