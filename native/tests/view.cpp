// The picture must be of one moment: eye, hands, gun, body and car. The owner saw the eye fall out of the back of the car and the arms shake, because each of them was taken at another moment; at 60 even pictures a second nobody notices. So: many rates, uneven too.
#include "test.h"
#include "../src/anim/people.h"
#include "../src/cars/cars.h"
#include "../src/forest/forest.h"
#include "../src/land/land.h"
#include "../src/mission/mission.h"
#include "../src/player/parts.h"
namespace {
struct Pace { const char* name; std::vector<f64> dt; };
const std::vector<Pace>& paces() { static const std::vector<Pace> p{{"60", {1 / 60.}}, {"30", {1 / 30.}}, {"20", {1 / 20.}}, {"uneven", {.0167, .031, .0145, .052, .0167, .0183, .024, .0401, .0131, .0166}}}; return p; }
f64 owed; Input hands;
void ready(V3 at, f32 yaw) { static bool once; if (!once) { once = true; land::load(); forest::load(); phys::load(); } C = {}; hands = {}; hands.pad.on = true; owed = 0; game::startMission(5, Hard::Fair); mission::leaveVan(); W.inVan = false; W.paused = false; at.y = land::height(at.x, at.z); player::teleport(at, yaw); player::write().third = false; }
void step1() { game::readControls(hands, 1.f / 60, 2.6f, .0022f, false); game::step(hands); }
void picture(f64 dt) { owed = std::min(owed + dt, 4. / 60); for (int n = 0; owed >= 1. / 60 - 1e-6 && n < 4; n++) { owed -= 1. / 60; step1(); } f32 part = clampf(f32(owed * 60)); phys::show(part); cars::show(part); people::show(part); player::show(part); }   // as app.cpp does it
Pose bodyRoot() { Pose r; auto s = people::sheet(player::him_()); sscanf(s.c_str(), "root %f %f %f %f %f %f %f", &r.p.x, &r.p.y, &r.p.z, &r.q.x, &r.q.y, &r.q.z, &r.q.w); return r; }
Pose carNow(Id c) { return cars::seatPose(c, 0) * inverse(Pose{cars::seats(cars::find(c)->type)[0].at, {}}); }
}
TEST("view: at 25 m/s the eye stays in the driver's head, his arms on the wheel, at every rate of pictures") {
    for (auto& pace : paces()) {
        testOption("drive") = "van,25"; ready({20, 0, -300}, 0); Id v = cars::van(); step1(); testOption("drive").clear(); EXPECT(player::me().inCar == v && !player::me().third); for (int i = 0; i < 120; i++) step1();
        f32 most = 0, wide = 0, fast = 0, hand = 0, off = 0; V3 was, handWas; Quat qWas; f32 turn = 0; bool fresh = true; size_t k = 0; for (f64 t = 0; t < 24;) { f64 dt = pace.dt[k++ % pace.dt.size()]; t += dt; picture(dt); Pose car = inverse(carNow(v)), e = car * draw::camera().at; f32 s = cars::tell(v).speed; fast = std::max(fast, s); V3 head = cars::seats(cars::Type::Van)[0].at + V3{0, .75f, 0}; wide = std::max(wide, dist(e.p, head)); auto h = cars::hands(v, 0); V3 hl = inverse(draw::camera().at) * h.l.p; off = std::max(off, dist(bodyRoot().p, cars::seatPose(v, 0).p)); if (!fresh && t > 1) { most = std::max(most, dist(e.p, was)); turn = std::max(turn, 2 * std::acos(std::min(1.f, std::abs(dot(e.q, qWas))))); hand = std::max(hand, dist(hl, handWas)); } was = e.p; qWas = e.q; handWas = hl; fresh = false; }
        printf("   at %-7s up to %.1f m/s: the eye moves at most %.1f mm in the car between two pictures and is never further than %.2f m from the seat's head; it nods %.2f degrees, the place for the hand %.0f mm; his body is at most %.1f mm off the seat\n", pace.name, fast, most * 1000, wide, turn * 180 / PI, hand * 1000, off * 1000); EXPECT(fast > 20); EXPECT(wide < .45f); EXPECT(most < .01f); EXPECT(turn < .5f * PI / 180); EXPECT(hand < .13f); EXPECT(off < .001f);
    }
}
TEST("view: running, the ground, the gun and the body move as one picture, at every rate of pictures") {
    for (bool third : {false, true}) for (auto& pace : paces()) {
        ready({20, 0, -300}, 0); auto& roads = land::roads(); size_t best = 0; for (size_t i = 0; i < roads.size(); i++) if (roads[i].line.size() > roads[best].line.size()) best = i; auto& l = roads[best].line; V3 a = l[l.size() / 2], d = flat(l[l.size() / 2 + 3] - a); a.y = land::height(a.x, a.z); player::teleport(a, std::atan2(-d.x, -d.z)); player::write().third = third; guns::give("m4", 0); guns::need(0); for (int i = 0; i < 90; i++) step1();
        hands.pad.l = {0, 1}; hands.pad.buttons = PadL3; for (int i = 0; i < 6; i++) step1(); hands.pad.buttons = 0; for (int i = 0; i < 90; i++) step1(); hands.pad.r = {.3f, 0};   // he runs and turns
        f32 gun = 0, body = 0, pull = 0; V3 gunWas, bodyWas, eyeWas; f32 vWas = 0; size_t k = 0; int n = 0; for (f64 t = 0; t < 1.6; n++) { f64 dt = pace.dt[k++ % pace.dt.size()]; t += dt; picture(dt); Pose cam = draw::camera().at; V3 g = inverse(cam) * player::W_.shown.p, b = rot(conj(axisAngle({0, 1, 0}, player::me().yaw)), bodyRoot().p - cam.p); (void)b; Pose r = bodyRoot(); V3 b2 = inverse(r) * cam.p; f32 v = f32(len(flat(cam.p - eyeWas)) / dt); if (n > 4) { gun = std::max(gun, dist(g, gunWas) / f32(std::max(dt, 1 / 60.))); body = std::max(body, dist(b2, bodyWas) / f32(std::max(dt, 1 / 60.))); pull = std::max(pull, std::abs(v - vWas)); } gunWas = g; bodyWas = b2; eyeWas = cam.p; vWas = v; }
        printf("   %s %-7s against the eye the gun moves at most %.2f m/s, the body %.2f m/s; the eye's speed changes by %.2f m/s between two pictures\n", third ? "from behind" : "own eyes   ", pace.name, gun, body, pull); hands = {}; hands.pad.on = true; EXPECT(gun < (third ? 1.6f : .6f)); EXPECT(body < 1.2f); EXPECT(pull < .2f);
    }
}
