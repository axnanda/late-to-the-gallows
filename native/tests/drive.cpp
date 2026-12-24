// The car in the hands of a player: stick and triggers as a person uses them, on the real hill road and on flat ground, dry, wet and frozen. The limits here are the feel of it: planted, slides only when asked to.
#include "test.h"
#include "../src/cars/cars.h"
#include "../src/cars/dyn.h"
#include "../src/cars/full.h"
#include "../src/core/pack.h"
#include "../src/farm/farm.h"
#include "../src/forest/forest.h"
#include "../src/game/game.h"
#include "../src/land/land.h"
#include "../src/mission/mission.h"
#include "../src/player/player.h"
#include <cstdio>
#include <cstdlib>
using namespace cars; using namespace cars::dyn;
namespace {
land::Kind kindNow = land::Gravel; f32 flat0(f32, f32) { return 0; } u8 flatKind(f32, f32) { return (u8)kindNow; } u8 halfKind(f32 x, f32) { return u8(x < 0 ? land::Gravel : land::Leaves); }
struct Plain { Land was = world; explicit Plain(land::Kind k) { kindNow = k; world = {flat0, flatKind}; } ~Plain() { world = was; } };
struct Air { const char* name; f32 wet, frost; }; const Air airs[] = {{"dry", .05f, 0}, {"damp", .38f, 0}, {"wet", .8f, 0}, {"frost", .1f, .8f}};
const char* nameOf(Type t) { return spec(t).name; }
bool hill(std::vector<V3>& road) { static bool have = [] { if (pack::has("data/land.height") && land::roads().empty()) land::load(); return !land::roads().empty(); }(); if (!have) return false; land::start(); phys::start(); /* no ruts, wrecks and fallen trunks of earlier tests: each drive has the same road */ f32 best = 1e18f; const V3 top{20, 0, -315}; for (auto& r : land::roads()) if (r.line.size() > 3) { f32 d = std::min(dist2(flat(r.line[0]), top), dist2(flat(r.line.back()), top)); if (d < best) { best = d; road = r.line; } } if (dist2(flat(road[0]), top) > dist2(flat(road.back()), top)) std::reverse(road.begin(), road.end()); return true; }
void tick(State& S, const Air& a) { look(S, {}, a.wet); step(S, H, a.wet, a.frost); step(S, H, a.wet, a.frost); }
State rolling(Type t, f32 v) { State S; init(S, spec(t)); put(S, {}); S.on = S.run = true; S.in.hand = 0; for (int i = 0; i < 90; i++) { S.in.brake = 1; tick(S, airs[0]); } S.in = {}; S.in.hand = 0; if (v > 0) { S.v = -S.Z * v; for (auto& w : S.k) w.om = v / w.r; S.speed = v; for (int i = 0; i < 40; i++) { S.in.throttle = .2f; tick(S, airs[0]); } } return S; }
f32 beta(const State& S) { return std::hypot(S.sideR, S.speed) < 3 ? 0.f : std::abs(std::atan2(S.sideR, S.speed)) * 57.3f; }   // how far the back axle runs beside its way, degrees: 0 when it only rolls, however sharp the bend
struct Trip { f32 slide = 0, off = 0, over8 = 0, T = 0, top = 0, wild = 0, lean = 1; bool there = false; };
Trip trip(Type t, const Air& a, f32 speed, bool up = false, f32 hasty = 2.4f, f32 brave = .40f, bool silent = false) {
    std::vector<V3> P; Trip r; if (!hill(P)) return r; if (up) std::reverse(P.begin(), P.end()); V3 d = norm(P[3] - P[0]); State S; init(S, spec(t)); f32 y = land::height(P[0].x, P[0].z), p = std::atan2(land::height(P[0].x + d.x * 1.6f, P[0].z + d.z * 1.6f) - land::height(P[0].x - d.x * 1.6f, P[0].z - d.z * 1.6f), 3.2f); put(S, {{P[0].x, y + .02f, P[0].z}, yawPitchRoll(std::atan2(-d.x, -d.z), p)}); S.on = S.run = true; if (silent) { S.run = false; S.v = -S.Z * 3; for (auto& w : S.k) w.om = 3 / w.r; S.speed = 3; }
    Route R; route(R, S, P, speed); Person m; m.hasty = hasty; m.brave = brave; u32 n = 0, bad = 0; while (!R.over && r.T < 400) { person(m, R, S, 1 / 60.f); S.in.throttle = m.gas; S.in.brake = m.brake; S.in.steer = m.stick; S.in.hand = 0; S.in.analog = true; tick(S, a); r.T += 1 / 60.f; n++; f32 b = beta(S); r.slide = std::max(r.slide, b); bad += b > 8; if (testOption("trace") == "1" && n % 6 == 0) printf("%5.1f s %4.0f m: %4.1f m/s stick %5.2f steer %5.2f gas %.0f brake %.0f off %4.2f slide %5.1f yaw %5.2f use %.2f abs %.1f mu %.2f ground %u lean %5.2f roll %5.2f kinds %d%d%d%d\n", r.T, m.here, S.speed, m.stick, S.steer, m.gas, m.brake, m.off, b, S.yawRate, S.bendUse, S.absOn, S.mu, S.ground, S.X.y, dot(S.w, S.Z), S.k[0].kind, S.k[1].kind, S.k[2].kind, S.k[3].kind); r.off = std::max(r.off, m.off); r.top = std::max(r.top, S.speed); r.wild = std::max(r.wild, std::abs(S.yawRate)); r.lean = std::min(r.lean, S.Y.y); if (m.off > 25 || S.Y.y < .3f) break; } r.over8 = 100.f * bad / std::max(1u, n); r.there = R.over; return r;
}
}
TEST("drive: a player takes the hill road") {
    std::vector<V3> P; if (!hill(P)) { printf("   no land here: skipped\n"); return; }
    for (Type t : {Type::Van, Type::Pickup}) for (auto& a : airs) for (f32 v : {14.f, 20.f}) { Trip r = trip(t, a, v); printf("   %-7s %-5s %2.0f m/s: %s %3.0f s, top %.1f, slides at most %5.1f deg, %4.1f %% of the time over 8, off the middle %5.2f m, yaw %.2f\n", nameOf(t), a.name, v, r.there ? "arrives" : "LOST   ", r.T, r.top, r.slide, r.over8, r.off, r.wild); EXPECT(r.there); EXPECT(r.slide < 18); EXPECT(r.over8 < 3); EXPECT(r.off < 3.2f); EXPECT(r.lean > .9f); }
}
TEST("drive: every kind of hands") { // the lazy one turns the wheel twice as far as he sees himself off: with 1.8 he swings to 4.4 m beside the middle and lives only if no stone of the verge (from 3.4 m on) stands in his way; with 1.7 he leaves the road by his own swinging
    std::vector<V3> P; if (!hill(P)) { printf("   no land here: skipped\n"); return; } struct Who { const char* name; Type t; f32 speed, hasty, brave; bool up; f32 slide, off; };
    for (auto& w : {Who{"lazy", Type::Van, 18, 2, .30f, false, 14, 4.5f}, Who{"hectic", Type::Van, 20, 4, .40f, false, 20, 3.5f}, Who{"reckless", Type::Van, 25, 3, .50f, false, 26, 6}, Who{"uphill", Type::Van, 20, 2.4f, .40f, true, 18, 4.2f}, Who{"hectic", Type::Pickup, 20, 4, .40f, false, 20, 3.5f}, Who{"reckless", Type::Pickup, 25, 3, .50f, false, 26, 6}, Who{"usual", Type::Suv, 22, 2.4f, .45f, false, 18, 3.5f}, Who{"usual", Type::Atv, 16, 2.4f, .40f, false, 26, 3.5f}, Who{"usual", Type::Atv, 16, 2.4f, .40f, true, 26, 3.5f}})
        for (int a : {0, 1, 2}) { Trip r = trip(w.t, airs[a], w.speed, w.up, w.hasty, w.brave); printf("   %-7s %-9s %-5s: %s %3.0f s, top %.1f, slides at most %5.1f deg, %4.1f %% over 8, off the middle %5.2f m, upright %.2f\n", nameOf(w.t), w.name, airs[a].name, r.there ? "arrives" : "LOST   ", r.T, r.top, r.slide, r.over8, r.off, r.lean); EXPECT(r.there); EXPECT(r.slide < w.slide); EXPECT(r.off < w.off); EXPECT(r.lean > (w.t == Type::Atv ? .75f : .85f)); }
}
TEST("drive: the silent way down, engine off") {
    std::vector<V3> P; if (!hill(P)) { printf("   no land here: skipped\n"); return; }
    for (int a : {0, 2}) { Trip r = trip(Type::Van, airs[a], 14, false, 2.4f, .40f, true); printf("   van, engine off, %-4s: %s %3.0f s, top %.1f, slides at most %5.1f deg, off the middle %5.2f m\n", airs[a].name, r.there ? "arrives" : "stands ", r.T, r.top, r.slide, r.off); EXPECT(r.slide < 18); EXPECT(r.off < 3.5f); EXPECT(r.top > 8); }
}
TEST("drive: gas, stick and brake used like switches") {
    for (Type t : {Type::Van, Type::Pickup}) for (land::Kind k : {land::Gravel, land::Leaves, land::Grass}) for (auto& a : airs) { Plain g(k); printf("   %-7s %-7s %-5s", nameOf(t), k == land::Gravel ? "road" : k == land::Leaves ? "leaves" : "grass", a.name);
            { State S = rolling(t, 0); f32 b = 0, v = 0, yaw = 0, sp = 0, from = 0; for (int i = 0; i < 240; i++) { S.in.throttle = 1; S.in.steer = i > 30 && i < 150 ? 1.f : 0.f; tick(S, a); if (i == 60) from = S.speed; b = std::max(b, beta(S)); v = S.speed; yaw = std::max(yaw, std::abs(S.yawRate)); sp += S.spin / 240; } printf(" | start, full lock: %4.0f deg, %4.1f m/s, spin %.2f", b, v, sp); EXPECT(b < 14); EXPECT(from > 1.5f); EXPECT(v > 4); }
            for (f32 v0 : {12.f, 20.f}) { State S = rolling(t, v0); f32 b = 0, r = 0, ay = 0, back = 0, t63 = 0; for (int i = 0; i < 300; i++) { S.in.throttle = .4f; S.in.steer = i < 60 ? 1.f : i < 120 ? -1.f : 0.f; tick(S, a); b = std::max(b, beta(S)); r = std::max(r, std::abs(S.yawRate)); ay = std::max(ay, std::abs(S.g.x)); if (i < 60 && !t63 && std::abs(S.yawRate) > .25f) t63 = i / 60.f; if (i > 120 && (beta(S) > 2 || std::abs(S.yawRate) > .06f)) back = (i - 120) / 60.f; } printf(" | flick %2.0f: %4.0f deg, %.2f g, yaw %.2f after %.2f, calm after %.1f s", v0, b, ay, r, t63, back); EXPECT(b < 9); EXPECT(back < .7f); EXPECT(r > .35f); EXPECT(t63 < .2f); }
            { State S = rolling(t, 16.7f); V3 p = S.p; S.in = {}; S.in.hand = 0; S.in.brake = 1; f32 v0 = S.speed; for (int i = 0; i < 900 && S.speed > .2f; i++) tick(S, a); printf(" | %2.0f km/h to 0: %4.1f m", v0 * 3.6f, len(flat(S.p - p))); EXPECT(len(flat(S.p - p)) < 20); }
            { State S = rolling(t, 16.7f); f32 b = 0; for (int i = 0; i < 200 && S.speed > 1; i++) { S.in.steer = 1; S.in.throttle = 0; S.in.brake = i > 30; tick(S, a); b = std::max(b, beta(S)); } printf(" | brake in bend %3.0f deg", b); EXPECT(b < 17); }
            { State S = rolling(t, 14); f32 b = 0, back = 0, most = 0; for (int i = 0; i < 420; i++) { S.in.throttle = i < 75 ? 0.f : .5f; S.in.steer = i < 60 ? 1.f : 0.f; S.in.hand = i >= 15 && i < 60; tick(S, a); b = std::max(b, beta(S)); if (i > 60 && (beta(S) > 4 || std::abs(S.yawRate) > .1f)) back = (i - 60) / 60.f; if (i == 419) most = S.speed; } printf(" | handbrake turn %3.0f deg, caught %.1f s after, %4.1f m/s", b, back, most); EXPECT(b > 25 && b < 90); EXPECT(back < 2.3f); }
            { State S = rolling(t, 18); world.kind = halfKind; f32 b = 0; S.in = {}; S.in.hand = 0; S.in.brake = 1; f32 x0 = S.p.x; for (int i = 0; i < 400 && S.speed > .3f; i++) { tick(S, a); b = std::max(b, beta(S)); } printf(" | brake half on leaves: turns %4.1f deg, %4.2f m aside\n", std::abs(std::atan2(S.Z.x, S.Z.z)) * 57.3f, std::abs(S.p.x - x0)); EXPECT(std::abs(std::atan2(S.Z.x, S.Z.z)) * 57.3f < 4); world.kind = flatKind; } }
}
// The whole world with its physics: the gate at the foot of the road. A car that had driven for a minute and a half without a scratch used to stand still at it as if before an invisible wall; one that broke it flew on at twice the speed
TEST("drive: the farm gate gives way, after a long drive too, and pushes nobody") {
    std::vector<V3> P; if (!hill(P) || !pack::has("data/forest-place.bin")) { printf("   no world here: skipped\n"); return; } static bool once; if (!once) { once = true; forest::load(); phys::load(); if (farm::parts().empty()) farm::load(); }
    if (farm::parts().empty()) { printf("   no farm here: skipped\n"); return; }
    for (f32 side : {-1.f, -.5f, 0.f, .5f, 1.f}) for (f32 since : {9.f, 200.f, 0.f}) { const bool free_ = since == 0; /* once the men may lift the boom as they like: then it goes up and down again, and does not flap */ C = {}; game::startMission(5, Hard::Fair); mission::leaveVan(); W.inVan = false; W.paused = false; player::teleport({20, land::height(20, -300), -300}, 0); Input in{}; for (int i = 0; i < 30; i++) game::step(in);
        u32 k = 0; Full* f = fullOf(cars::van(), &k); const V3 gate{-46.1f, 0, 368.2f}, d = norm(V3{-14.2f, 0, 12.3f}); V3 a = gate - d * 14 + V3{-d.z, 0, d.x} * side; auto& S = f->S; dyn::put(S, {{a.x, land::height(a.x, a.z) + .05f, a.z}, yawPitchRoll(std::atan2(-d.x, -d.z), 0)}); phys::setPose(f->body, S.pose()); f->asleep = false; S.v = -S.Z * 18; for (auto& w : S.k) w.om = 18 / w.r; S.speed = 18; S.hand = 0; cars_()[k].hand = 0; phys::setVel(f->body, S.v, {}); f->told = S.v; f->spun = {}; f->sinceCrash = since;
        const i32 boom = farm::door("boom"); EXPECT(boom >= 0); if (boom < 0) return; farm::openDoor((u32)boom, 0, {}); farm::lockDoor((u32)boom, !free_); u32 flips = 0; f32 was = farm::doors()[(size_t)boom].goal;
        f32 most = 0, least = 99, far = 0; bool hit = false; for (int i = 0; i < 90; i++) { if (f32 g = farm::doors()[(size_t)boom].goal; g != was) flips++, was = g; control(cars::van(), .3f, 0, 0, 0); game::step(in); hit |= f->sinceCrash < 1; most = std::max(most, len(S.v)); far = dot(flat(S.p) - gate, d); if (far < 3) { least = std::min(least, len(S.v)); } }
        if (free_) { printf("   the men and the boom: it changed its way %u times in a second and a half\n", flips); EXPECT(flips <= 2); EXPECT(far > 3); EXPECT(most < 20); farm::lockDoor((u32)boom, false); continue; }
        printf("   the gate at 18 m/s, %4.1f m aside, %3.0f s after the last blow: counted %d, never under %.1f m/s at it, never over %.1f, %.1f m beyond\n", side, since, hit, least, most, far); EXPECT(hit); EXPECT(far > 3); EXPECT(most < 20); farm::lockDoor((u32)boom, false); }
}
// TRACE="van,2,18,1.8,.30" lf_tests "trace drive"     a line ten times a second: vehicle, 0 dry .. 3 frost, m/s, hasty, brave
TEST("trace drive") { const char* e = getenv("TRACE"); if (!e) return; char n[16]; int a; f32 v, h, b; if (sscanf(e, "%15[a-z],%d,%f,%f,%f", n, &a, &v, &h, &b) != 5) return; testOption("trace") = "1"; for (int k = 0; k < (int)Type::Types; k++) if (std::string(spec(Type(k)).name) == n) trip(Type(k), airs[a & 3], v, false, h, b); }
