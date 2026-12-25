// The driver's place, seen from inside: how the head moves, what the hands do while he drives, leaning out of the window. Getting in and out by the door: ride.cpp.
// Hands on a rim: each has a place it likes (a little below ten and two), goes round with the rim as far as an arm likes to go, then lets go and takes a new hold across the other one: hand over hand. When the wheel runs back the rim slides through half open fingers. On a long straight one hand has better things to do.
#include "full.h"
#include "../anim/people.h"
#include "../hack/hack.h"
#include "../mission/mission.h"
#include "../player/player.h"
namespace cars {
using std::abs; using std::min; using std::max;
static f32 easy(f32 t) { t = clampf(t); return t * t * (3 - 2 * t); } static constexpr f32 HOME[2] = {2.47f, .67f}, LOCK = 3.75f /* radians the rim turns at full lock: more than this no thumb could follow with the eyes */;
// the turn of the rim: lively round the middle, as a real one is, and with the weight of a wheel, never faster than arms are
static void rimStep(Full& f, f32 dt) {
    auto& S = f.S; const Spec& K = *f.K; if (K.bars) { f.rim = S.steer; return; } const f32 x = clampf(S.steer / max(.1f, K.steer.lock), -1, 1), goal = LOCK * x / (.36f + .64f * abs(x)), w = 19; for (int n = 0; n < 2; n++) { const f32 h = dt * .5f; f.rimV = clampf(f.rimV + (w * w * (goal - f.rim) - 2 * w * f.rimV) * h, -15, 15); f.rim += f.rimV * h; }
    f32 rough = 0; for (u32 k = 0; k < S.wheels; k++) rough = max(rough, S.k[k].hit); f.rimV += (rough > .05f ? std::sin(S.t * 97) * rough * 7 : 0) * clampf(abs(S.speed) / 6);   // a stone kicks into the hands
}
static void gripStep(Full& f, f32 dt) {
    const f32 A = f.rim, V = f.rimV; const bool back = A * V < 0 && abs(V) > 1.6f; for (int h = 0; h < 2; h++) {
        auto& g = f.grip[h]; auto& o = f.grip[1 - h]; const bool here = f.head[0].hand[h].at == At::Rim, otherHere = f.head[0].hand[1 - h].at == At::Rim; f32 a = g.g + A; const f32 lo = h ? -.95f : 1.05f, hi = h ? 2.10f : 4.10f;
        if (!here) { g.t = 1; g.g = HOME[h] - A; g.k = 1; g.lift = 0; g.off = 0; continue; }
        if (g.t < 1) { g.t = min(1.f, g.t + dt / .27f); const f32 u = easy(g.t); g.g = mix(g.from, g.to, u) - A; g.lift = std::sin(PI * u) * g.high; g.k = 1 - std::sin(PI * u) * .95f; continue; }   // on its way: from, to are places in the car, not on the rim
        g.lift = ease(g.lift, 0, 20, dt); if (back && otherHere) { const f32 to = HOME[h]; a = ease(a, to, 6.5f * clampf(abs(V) / 7, .35f, 1.2f), dt); g.g = a - A; g.k = ease(g.k, .42f, 14, dt); g.off = 0; continue; }   // it spins back through his fingers
        if ((a > hi || a < lo) && o.t >= 1) { const bool left = a > hi; g.t = 0; g.from = a; g.to = left ? (h ? -.50f : 1.62f) : (h ? PI - 1.62f : PI + .50f); g.high = left == (h == 0) ? .085f : .050f; g.off = 0; continue; }   // the arm is wound up. The one that comes from below goes over the other, across the top
        if (!otherHere && abs(a - HOME[h]) > 1.0f) { a = ease(a, HOME[h], 5, dt); g.g = a - A; g.k = ease(g.k, .55f, 14, dt); continue; }   // one hand alone lets it slip and feeds it on
        g.off = abs(V) < .5f && abs(a - HOME[h]) > .22f ? g.off + dt : 0; if (g.off > .45f && o.k > .9f) { const f32 st = 1.7f * dt; a = abs(a - HOME[h]) < .03f ? HOME[h] : toward(a, HOME[h], st); g.g = a - A; g.k = ease(g.k, .72f, 10, dt); if (a == HOME[h]) g.off = 0; continue; }   // shuffles home, one hand after the other
        g.k = ease(g.k, 1, 12, dt); }
}
// what is before the car: arms stiffen before it hits
static void braceStep(u32 i, f32 dt) {
    Full& f = fulls()[i]; auto& S = f.S; const f32 V = abs(S.speed); if ((f.braceT -= dt) <= 0) { f.braceT = .1f; f.look = false; if (V > 7) { V3 d = norm(S.v), a = S.pose() * V3{0, max(.75f, f.K->box.clear + .4f), S.speed > 0 ? f.K->box.z0 - .15f : f.K->box.z1 + .15f}; auto h = phys::ray(a, a + d * (V * .62f), phys::World | phys::Moving, cars_()[i].id); f.look = h && dot(h.normal, d) < -.45f; } } f.brace = ease(f.brace, f.look ? 1.f : 0.f, f.look ? 16.f : 3.f, dt);
    const f32 g = std::hypot(S.g.x, S.g.z); if (g > 2.4f && f.sinceCrash < .4f) f.thrown = max(f.thrown, clampf(g * .11f, .25f, .60f)); else f.thrown = max(0.f, f.thrown - dt);
}
static At driverHand(u32 i, int h, f32 dt) {
    Full& f = fulls()[i]; Car& c = cars_()[i]; auto& S = f.S; const Spec& K = *f.K; const bool me = c.seat[0] == W.player; if (f.thrown > .12f) return K.bars ? At::Bar : h ? At::Dash : At::Rim; if (K.bars) return At::Bar;
    if (h == 1) { if (f.shiftHand > 0) return At::Lever; if (f.brakeHand > 0) return At::Brake; if (f.wiperHand > 0 && !stalkL(f.type)) return At::Wipers; if (me && S.speed < -.35f && abs(player::me().yaw) > 1.75f && abs(S.steer) < .3f && !player::me().third) return At::SeatBack; }
    else { if (f.horn > 0) return At::Horn; if (f.lampHand > 0) return At::Lamps; if (f.wiperHand > 0 && stalkL(f.type)) return At::Wipers; }
    if (f.brace < .4f && f.idleFor > 0 && f.idleHand == h) return f.idleAt; (void)dt; return At::Rim;
}
void cabStep(u32 i, f32 dt) {
    Full& f = fulls()[i]; Car& c = cars_()[i]; auto& S = f.S; const Spec& K = *f.K; if (f.asleep && !c.seat[0] && !c.seat[1] && !c.seat[2] && !c.seat[3] && f.left.door < 0) return; if (!C.hands.down) for (auto& h : f.head) h.leaving = false; rideStep(i, dt);
    for (u32 s = 0; s < K.seatCount; s++) if (c.seat[s]) { auto& h = f.head[s]; for (int n = 0; n < 2; n++) { f32 t = dt / 2, ax = clampf(S.g.x, -3, 3), ay = clampf(S.g.y - 1, -2.5f, 4), az = clampf(S.g.z, -9, 6); h.v.x += (-h.x.x * 95 - h.v.x * 13 - ax * 4.2f) * t; h.v.y += (-h.x.y * 210 - h.v.y * 17 - ay * 5.6f) * t; h.v.z += (-h.x.z * 85 - h.v.z * 13 - az * 3.8f) * t; h.x += h.v * t; h.x = {clampf(h.x.x, -.12f, .12f), clampf(h.x.y, -.07f, .05f), clampf(h.x.z, -.24f, .10f)}; h.rv += (-h.roll * 60 - h.rv * 11 - ax * 2.6f) * t; h.roll = clampf(h.roll + h.rv * t, -.16f, .16f); }
            f32 pitch = std::asin(clampf(-S.Z.y, -1, 1)); h.slowPitch = ease(h.slowPitch, pitch, 2.4f, dt); }
    rimStep(f, dt); braceStep(i, dt); const f32 V = abs(S.speed), x = abs(S.steer) / max(.1f, K.steer.lock);
    // a gear: first the hand, then the lever, then back
    if (S.shifted && K.drive.kind == Drive::Manual) f.shiftHand = .55f; if (K.drive.kind == Drive::Auto && c.seat[0] && (S.gear < 0) != (f.gearShown < 0)) f.shiftHand = .55f, f.gearShown = S.gear; if (f.shiftHand > 0) { auto& q = f.head[0].hand[1]; if (!c.seat[0] || (q.at == At::Lever && q.t >= .9f) || K.bars || f.head[0].ride.on) { f.shiftHand = max(0.f, f.shiftHand - dt * 1.7f); if (f.shiftHand < .36f) f.gearShown = S.gear; } } else if (K.drive.kind == Drive::Manual) f.gearShown = S.gear;
    if (c.lights != f.lightsWas) { f.lightsWas = c.lights; if (c.seat[0]) f.lampHand = .55f; } if (f.wipers != f.wipersWas) { f.wipersWas = f.wipers; if (c.seat[0]) f.wiperHand = .55f; } if (c.seat[0] && f.asked && ((abs(S.speed) > .8f && f.hand > .5f) || abs(c.hand - f.handWas) > .4f)) f.brakeHand = .5f; f.handWas = c.hand; f.brakeHand = max(0.f, f.brakeHand - dt); f.lampHand = max(0.f, f.lampHand - dt); f.wiperHand = max(0.f, f.wiperHand - dt);
    // the long straight: after some seconds one hand goes to the thigh, the lever or the sill, or lies low on the rim; the first bend brings it back
    const bool easy_ = V > 3.5f && V < 24 && x < .10f && S.brk < .35f && S.bump < .55f && f.brace < .2f && f.sinceCrash > 2; f.straight = easy_ ? f.straight + dt : 0; if (c.seat[0] == W.player && (S.brk > .45f || S.bump > .8f || f.brace > .2f || f.sinceCrash < 1 || V > 22 || x > .25f)) player::handBack(); if (f.idleFor > 0) { f.idleFor -= dt; if (!easy_) f.idleFor = 0; if (f.idleFor <= 0) f.idleT = W.rng.range(4, 11); } else if (f.straight > 3.5f && (f.idleT -= dt) <= 0) { const u32 k = W.rng.below(9); if (k == 8 && V < 17 && c.seat[0] == W.player && W.alarm == Alarm::Calm && !player::gunOut()) player::handAct("swig", {}) /* something to drink on the way */; f.idleHand = k < 6; f.idleAt = k == 8 ? At::Rim : k < 3 ? At::Thigh : k == 3 ? At::Radio : k < 6 ? (f.type == Type::Pickup ? At::Lever : At::Thigh) : K.open ? At::Thigh : At::Sill; f.idleFor = f.idleAt == At::Radio ? 1.3f : W.rng.range(4, 10); }
    if ((f.tapT -= dt) <= 0) { f.tapT = W.rng.range(7, 19); f.tap = V < 1.5f || f.straight > 3 ? 1.9f : 0; } f.tap = max(0.f, f.tap - dt);
    if (!K.trailer) for (u32 s = 0; s < K.seatCount; s++) if (c.seat[s] || f.left.door < 0) for (int h = 0; h < 2; h++) { if (!c.seat[s]) { f.head[s].hand[h].set = false; continue; } auto& q = f.head[s].hand[h]; const Ride& r = f.head[s].ride; if (c.seat[s] == W.player && ((player::gunOut() && (h == 1 || r.on)) || player::handAway(h))) { q.now = inverse(S.pose()) * people::palm(player::him_(), h); q.set = true; q.t = 1; q.k = 1; q.at = At::Held; continue; }   /* the hand holds the gun: from there it goes on */
                At a = r.on ? rideHand(r, h) : s == 0 ? driverHand(i, h, dt) : f.thrown > .1f || f.brace > .5f ? At::Dash : S.bump > .6f && h == (K.seats[s].at.x > 0 ? 1 : 0) && !K.open ? At::Roof : K.bars ? At::Fender : At::Lap; if (static const bool tells = !plat::option("palms").empty(); tells && c.seat[s] == W.player && a != q.at) LOG("hand %d: from %d to %d at %.2f", h, (int)q.at, (int)a, W.time);
                handStep(f, (i32)s, h, a, dt, f.thrown > .1f ? .12f : 0.f); }
    if (c.seat[0]) gripStep(f, dt);
    if (f.wipers && f.hurt.battery > .1f && (S.run || c.seat[0])) f.wiper = std::fmod(f.wiper + dt * (f.wipers > 1 ? 1.15f : .72f), 1.f); else if (f.wiper > 0) { f.wiper += dt * .72f; if (f.wiper >= 1) f.wiper = 0; }
}
static Pose drawn(const Full& f) { return f.body && !f.asleep ? phys::shown(f.body) : f.now; }
constexpr f32 REST = -.104f;   // a driver looks at the road before him, not at the horizon: dials, rim and hands are in the picture without looking down. He sits up as one does on a dirt road: the road begins a few metres before the bonnet, and the windscreen, not the dashboard, fills the picture
Eye eye(Id id, i32 seat, f32 yaw, f32 pitch, f32 lean, const Pose* where) {
    Full* p = fullOf(id); if (!p) return {}; Full& f = *p; const Spec& K = *f.K; seat = std::clamp(seat, 0, max(0, (i32)K.seatCount - 1)); auto& h = f.head[seat]; const Ride& r = h.ride; const f32 in = seated(r), on = 1 - in; pitch += in * REST * (K.bars ? 2.35f : K.open ? 1.3f : 1.f) * max(0.f, std::cos(yaw)); Pose car = where ? *where : drawn(f); const V3 E = r.on ? rideEye(r) : seatEye(f, seat);
    f32 side = E.x < -.1f ? -1.f : E.x > .1f ? 1.f : 0.f, cp = std::cos(pitch), sy = std::sin(yaw), cy = std::cos(yaw); V3 sits{h.x.x - sy * cp * .095f, -.07f + h.x.y + .07f * cp + std::sin(pitch) * .095f, .095f + h.x.z - cy * cp * .095f}, n = rot(axisAngle({0, 1, 0}, yaw), V3{0, .09f * (cp - 1), -.10f * max(0.f, -std::sin(pitch))}); V3 e = E + sits * in + n * on;   // the eyes sit in front of the neck: turning the head moves them. On his feet the same neck as in player::eyes()
    if (!r.on) { bool window = K.open || (side < 0 ? f.hurt.glassGone >> 1 & 1 : f.hurt.glassGone >> 2 & 1) || lean != 0; f32 out = abs(lean), reach = K.open ? .30f : (side < 0) == (lean > 0) && window ? .50f : .18f; e.x -= lean * reach; e.y += out * (K.open ? -.05f : .03f); e.z -= out * .06f; if (!K.open) e.x = clampf(e.x, -K.box.x - .22f, K.box.x + .22f); }
    if (!K.open && !K.bars) { const f32 b = easy((abs(yaw) - 1.55f) / .9f) * in * (1 - min(1.f, abs(lean))); e += V3{-side * .19f, .045f, -.09f} * b; }   // to look back he leans to the middle, past his own backrest
    V3 X = rot(car.q, {1, 0, 0}), Y = rot(car.q, {0, 1, 0}), Z = rot(car.q, {0, 0, 1}); f32 cyaw = std::atan2(Z.x, Z.z), cpitch = std::asin(clampf(-Z.y, -1, 1)), croll = std::atan2(X.y, Y.y); Eye q; q.busy = r.on; q.in = in; if (Y.y < .3f) { q.at = {car * e, car.q * yawPitchRoll(yaw, pitch)}; return q; }
    q.at.p = car * e; q.at.q = yawPitchRoll(cyaw, in * (h.slowPitch + (cpitch - h.slowPitch) * .74f - h.v.z * .012f), in * (croll * .72f + h.roll * .5f + lean * .16f)) * yawPitchRoll(yaw, pitch, r.on ? r.roll : 0); return q;
}
Pose seatPose(Id id, i32 seat, f32) { Full* p = fullOf(id); if (!p) return {}; const Spec& K = *p->K; seat = std::clamp(seat, 0, 3); return drawn(*p) * Pose{K.seats[seat].at, {}}; }
}
