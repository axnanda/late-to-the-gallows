// The picture must be of one moment: eye, hands, gun, body and car. The owner saw the eye fall out of the back of the car and the arms shake, because each of them was taken at another moment; at 60 even pictures a second nobody notices. So: many rates, uneven too.
#include "test.h"
#include "../src/anim/people.h"
#include "../src/cars/cars.h"
#include "../src/forest/forest.h"
#include "../src/game/pace.h"
#include "../src/land/land.h"
#include "../src/mission/mission.h"
#include "../src/player/parts.h"
#include "../src/render/res.h"
#include "../src/guns/guns.h"
namespace {
struct Pace { const char* name; std::vector<f64> dt; };
const std::vector<Pace>& paces() { static const std::vector<Pace> p{{"60", {1 / 60.}}, {"30", {1 / 30.}}, {"20", {1 / 20.}}, {"uneven", {.0167, .031, .0145, .052, .0167, .0183, .024, .0401, .0131, .0166}}}; return p; }
game::Pace steps_; Input hands; bool landed = false; int stepsIn = 0 /* of the last picture */;
void ready(V3 at, f32 yaw) { static bool once; if (!once) { once = true; land::load(); forest::load(); phys::load(); } C = {}; hands = {}; hands.pad.on = true; steps_ = {}; game::startMission(5, Hard::Fair); mission::leaveVan(); W.inVan = false; W.paused = false; at.y = land::height(at.x, at.z); player::teleport(at, yaw); player::write().third = false; }
void step1() { game::readControls(hands, 1.f / 60, 2.6f, .0022f, false); game::step(hands); landed |= player::fell() > 1; }
void picture(f64 dt) { stepsIn = steps_.steps(dt, step1); f32 part = steps_.part(); phys::show(part); cars::show(part); people::show(part); player::show(part); }   // as app.cpp does it
Pose bodyRoot() { Pose r; auto s = people::sheet(player::him_()); sscanf(s.c_str(), "root %f %f %f %f %f %f %f", &r.p.x, &r.p.y, &r.p.z, &r.q.x, &r.q.y, &r.q.z, &r.q.w); return r; }
Pose carNow(Id c) { return cars::seatPose(c, 0) * inverse(Pose{cars::seats(cars::find(c)->type)[0].at, {}}); }
}
TEST("view: at 25 m/s the eye stays in the driver's head, his arms on the wheel, at every rate of pictures") {
    for (auto& pace : paces()) {
        testOption("drive") = "van,25"; ready({20, 0, -300}, 0); Id v = cars::van(); step1(); testOption("drive").clear(); EXPECT(player::me().inCar == v && !player::me().third); for (int i = 0; i < 120; i++) step1();
        f32 most = 0, wide = 0, fast = 0, hand = 0, off = 0, low = 0; V3 was, handWas, sunkWas; Quat qWas; f32 turn = 0; bool fresh = true; size_t k = 0; for (f64 t = 0; t < 24;) { f64 dt = pace.dt[k++ % pace.dt.size()]; t += dt; picture(dt); Pose car = inverse(carNow(v)), e = car * draw::camera().at; f32 s = cars::tell(v).speed; fast = std::max(fast, s); V3 head = cars::seats(cars::Type::Van)[0].at + V3{0, .75f, 0}; wide = std::max(wide, dist(e.p, head)); auto h = cars::hands(v, 0); V3 hl = inverse(draw::camera().at) * h.l.p; V3 sunk = (inverse(cars::seatPose(v, 0)) * bodyRoot()).p; if (!fresh && t > 1) off = std::max(off, dist(sunk, sunkWas)); sunkWas = sunk; low = std::max(low, len(sunk)); if (!fresh && t > 1) { most = std::max(most, dist(e.p, was)); turn = std::max(turn, 2 * std::acos(std::min(1.f, std::abs(dot(e.q, qWas))))); hand = std::max(hand, dist(hl, handWas) / f32(std::max({dt, 1 / 60., stepsIn / 60.}) /* the hold of the hand moves in whole steps, and an uneven picture can have two in a short time */)); } was = e.p; qWas = e.q; handWas = hl; fresh = false; }
        printf("   at %-7s up to %.1f m/s: the eye moves at most %.1f mm in the car between two pictures and is never further than %.2f m from the seat's head; it nods %.2f degrees, the place for the hand goes at most %.2f m/s; his body sits %.2f m deep in the seat and moves %.1f mm in it\n", pace.name, fast, most * 1000, wide, turn * 180 / PI, hand, low, off * 1000); EXPECT(fast > 20); EXPECT(wide < .45f); EXPECT(most < .01f); EXPECT(turn < 1.f * PI / 180); /* the eye holds the horizon, so it turns against the car on purpose: the test "camera:" measures it against the world */ EXPECT(hand < 3.6f); /* a hand that takes a new hold; a jump would be faster at 60 than at 20 */ EXPECT(off < .004f); EXPECT(low < .3f);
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
// The camera in numbers, at 60 and at 30 pictures a second: how late it is, whether it turns evenly, how much a step moves it and whether steps repeat like a wave, how long it swings after a landing, how still it stands, and what it takes over from a car on its springs.
TEST("camera: at once, even, steady, and alive") {
    ready({20, 0, -300}, 0);   // the land must lie there before anybody asks for its roads
    auto put = [&](f32 yawOf) { auto& roads = land::roads(); size_t best = 0; for (size_t i = 0; i < roads.size(); i++) if (roads[i].line.size() > roads[best].line.size()) best = i; auto& l = roads[best].line; V3 a = l[l.size() / 2], d = flat(l[l.size() / 2 + 3] - a); ready(a, std::atan2(-d.x, -d.z) + yawOf); guns::give("m4", 0); guns::need(0); for (int i = 0; i < 120; i++) step1(); };
    auto yaw = [] { V3 f = rot(draw::camera().at.q, {0, 0, -1}); return std::atan2(-f.x, -f.z); }; auto pitch = [] { return std::asin(clampf(rot(draw::camera().at.q, {0, 0, -1}).y, -1, 1)); };
    for (f64 dt : {1 / 60., 1 / 30.}) {
        put(0); for (int i = 0; i < 8; i++) picture(dt); f32 y0 = yaw(); hands.pad.r = {.8f, 0}; int late = 0; while (late < 10 && std::abs(wrapAngle(yaw() - y0)) < 1e-4f) { picture(dt); late++; } for (f64 t = 0; t < .3; t += dt) picture(dt); f32 lo = 1e9f, hi = 0, was = yaw(); for (f64 t = 0; t < .5; t += dt) { picture(dt); f32 k = std::abs(wrapAngle(yaw() - was)) / f32(dt); was = yaw(); lo = std::min(lo, k); hi = std::max(hi, k); } hands.pad.r = {};
        for (f64 t = 0; t < 1.5; t += dt) picture(dt); f32 stillY[2] = {1e9f, -1e9f}, stillP[2] = {1e9f, -1e9f}; for (f64 t = 0; t < 6; t += dt) { picture(dt); f32 h = draw::camera().at.p.y, p = pitch(); stillY[0] = std::min(stillY[0], h); stillY[1] = std::max(stillY[1], h); stillP[0] = std::min(stillP[0], p); stillP[1] = std::max(stillP[1], p); }
        put(0); hands.pad.l = {0, 1}; for (f64 t = 0; t < 1; t += dt) picture(dt); std::vector<f32> bob; std::vector<f32> tilt; for (f64 t = 0; t < 6; t += dt) { picture(dt); bob.push_back(draw::camera().at.p.y - land::height(draw::camera().at.p.x, draw::camera().at.p.z)); tilt.push_back(pitch() - player::me().pitch); } hands.pad.l = {};
        f32 mean = 0; for (f32 b : bob) mean += b / f32(bob.size()); f32 var = 0; for (f32 b : bob) var += sq(b - mean); f32 like = -1; for (size_t lag = size_t(.25 / dt); lag < size_t(1.3 / dt); lag++) { f32 c = 0, v0 = 0, v1 = 0; for (size_t i = lag; i < bob.size(); i++) { c += (bob[i] - mean) * (bob[i - lag] - mean); v0 += sq(bob[i] - mean); v1 += sq(bob[i - lag] - mean); } like = std::max(like, c / std::sqrt(v0 * v1 + 1e-12f)); } auto span_ = [](const std::vector<f32>& v) { return *std::max_element(v.begin(), v.end()) - *std::min_element(v.begin(), v.end()); };
        put(0); player::L.land = 0; { auto p = player::me().p; for (int i = 0; i < 30; i++) picture(dt); (void)p; } f32 rest0 = draw::camera().at.p.y; hands.pad.buttons = PadA; picture(dt); hands.pad.buttons = 0; landed = false; f64 t = 0, down = -1, calm = 0; f32 dip = 0; for (; t < 3; t += dt) { picture(dt); if (down < 0 && landed) down = t; f32 o = draw::camera().at.p.y - rest0; if (down >= 0) { dip = std::min(dip, o); if (std::abs(o) > .008f) calm = t; } }
        printf("   %2.0f a second: turns in picture %d, %.0f to %.0f degrees a second under a still thumb; standing it moves %.1f mm and %.2f degrees; a walk lifts it %.0f mm and nods %.2f degrees, two steps are alike to %.2f; after a hop it dips %.0f mm and is still %.2f s after the ground\n", 1 / dt, late, lo * 180 / PI, hi * 180 / PI, (stillY[1] - stillY[0]) * 1000, (stillP[1] - stillP[0]) * 180 / PI, span_(bob) * 1000, span_(tilt) * 180 / PI, like, dip * 1000, calm - down);
        EXPECT(late == 1); EXPECT(hi - lo < .06f); EXPECT(stillY[1] - stillY[0] < .012f); EXPECT(like < .93f); EXPECT(calm - down < .5f); EXPECT(down > 0);
    }
    for (f64 dt : {1 / 60., 1 / 30.}) { // a car that shakes: the picture nods less than the car does
        testOption("drive") = "van,14"; ready({20, 0, -300}, 0); Id v = cars::van(); step1(); testOption("drive").clear(); for (int i = 0; i < 240; i++) step1(); f32 car = 0, eye = 0, cw = 0, ew = 0, cr = 0, er = 0; bool first = true; int n = 0; for (f64 t = 0; t < 12; t += dt, n++) { picture(dt); f32 c = std::asin(clampf(rot(carNow(v).q, {0, 0, -1}).y, -1, 1)), e = pitch(); if (!first) { f32 a = (c - cw) / f32(dt), b = (e - ew) / f32(dt); car += a * a; eye += b * b; cr = std::max(cr, std::abs(a)); er = std::max(er, std::abs(b)); } cw = c; ew = e; first = false; }
        printf("   in the van at 14 m/s, %2.0f a second: the car nods at %.1f degrees a second (at most %.0f), the picture at %.1f (at most %.0f)\n", 1 / dt, std::sqrt(car / f32(n)) * 180 / PI, cr * 180 / PI, std::sqrt(eye / f32(n)) * 180 / PI, er * 180 / PI); EXPECT(eye < car * .45f);
    }
}
TEST("view: who aims an iron sight has the post in the middle of the picture and the breech below it") {
    const V3 rear{0, .0555f, -.309f}, front{0, .0555f, -.77f}; for (const char* n : {"gun/bolt", "gun/pistol"}) { Pose l = player::ironLine(n, {rear, {}}, front); V3 way = rot(l.q, {0, 0, -1}); EXPECT(dot(norm(front - l.p), way) > .99999f); if (std::string_view(n) == "gun/bolt") { f32 over = l.p.y + way.y * ((-.10f - l.p.z) / way.z) - .0525f; /* its breech is .0525 m high at -.10 */ EXPECT(over > .007f && over < .02f); } else EXPECT(l.p.y == rear.y); }
}
