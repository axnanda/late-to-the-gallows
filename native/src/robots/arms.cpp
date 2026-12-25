// What the machines fight with. A carbine in the hands of some Hands, a light gun under some Hunters, a smoke tube on some Dogs, the heavy gun of the Sentry; and the Dog itself, that leaps and pins. Rules the player learns: nobody fires before weapons are free; a red lamp comes first, every time; a drone must hang still to fire; a magazine has an end, and the last one sends its bearer back to the rack; a shot arm or gun is out of the fight.
#include "../mission/mission.h"
#include "unit.h"
#include "../fx/fx.h"
#include "../guns/guns.h"
#include "../land/land.h"
#include "../player/player.h"
namespace robots {
static const guns::Spec *heavy, *light;
void armsStart() {
    heavy = light = nullptr; for (const char* k : {"machine", "belt", "saw", "sentry"}) if (!heavy) heavy = guns::find(k); for (const char* k : {"guard", "carbine", "m4", "rifle"}) if (!light) light = guns::find(k);
    for (auto& g : guns::all()) if (g.automatic && g.speed > 600 && !g.launcher) { if (!heavy) heavy = &g; if (!light) light = &g; } if (!light) light = heavy; if (!heavy) heavy = light;
    const Level& L = LEVELS[(u32)W.hard & 3]; u32 nth[(u32)Type::Types] = {}; for (u32 i = 0; i < ms.size(); i++) { Type t = ms[i].type; u32 k = nth[(u32)t]++; equip(i, t == Type::Hand && k >= 2 && k < 2u + L.hands ? Carbine : t == Type::Hunter && k < L.pods ? Pod : t == Type::Dog && k < L.tubes ? Smoker : t == Type::Sentry ? Heavy : t == Type::Hornet ? Charge : Bare); }
}
void equip(u32 i, Kit k) { ms[i].kit = k; us[i].mv.gun = k == Carbine; refill(i); }
void refill(u32 i) { Unit& u = us[i]; const Arm& A = ARMS[ms[i].kit]; u.rounds = A.mag; u.spare = A.spare; u.dry = false; u.reloadT = 0; u.mv.load = 0; ms[i].reloads = false; }
bool shoots(u32 i) { u8 k = ms[i].kit; return (k == Carbine || k == Pod || k == Heavy) && !us[i].dry && !ms[i].blind; }
bool mayShoot(u32 i) { Drive d = ms[i].drive; if (ms[i].below) return ms[i].loose && mission::now().phase != mission::Phase::Held; return F.free && mission::now().phase != mission::Phase::Held /* he sits bound behind a door: nobody shoots through it */ && (d == Drive::Rider || d == Drive::Warden); }
void freedom(f32 dt) { if (mission::now().phase == mission::Phase::Held) { F.hot = 0; return; }    // weapons are free once he has fired or hurt somebody (robots.cpp, mind), or once the alarm has stood at Hunt for some seconds; and they stay free until nobody asks for him any more
    if (W.alarm >= Alarm::Hunt) F.hot += dt; else if (W.alarm <= Alarm::Ask) F.hot = std::max(0.f, F.hot - dt * .05f); bool was = F.free; F.free = lawful() ? F.free : true; if (fired() || F.hot > LEVELS[(u32)W.hard & 3].free) F.free = true; if (F.hot <= 0 && !fired()) F.free = false; if (F.free && !was) for (auto& m : ms) if (m.kit && m.kit != Charge && m.motor > 0 && dist2(m.p, player::me().p) < 70 * 70) ev::send(Noise{m.id, m.p, 16, Noise::Machine});   // bolts go home: that is heard
}
static void spent(u32 i) { Unit& u = us[i]; const Arm& A = ARMS[ms[i].kit]; if (u.spare) { u.reloadT = A.reload; ms[i].reloads = true; ev::send(Noise{ms[i].id, ms[i].p, 14, Noise::Tool}); } else u.dry = true; }
static void smoke(u32 i) {   // a can before his feet: he sees nothing, and they come through it
    Machine& m = ms[i]; Unit& u = us[i]; if (F.smokeT > 0 || u.leap || u.calm > 0) return; V3 to = u.seen - m.p; f32 d = len(flat(to)); if (d < 9 || d > ARMS[Smoker].reach) return; V3 f = body::muzzle(m.type, u.now), dir = norm(flat(to), fwd(m.yaw)); if (dot(dir, fwd(m.yaw)) < .5f) return; if (phys::ray(f, f + dir * 4 + V3{0, 3.2f, 0}, phys::World, m.id)) return;
    f32 a = 50 * PI / 180, v = std::sqrt(9.81f * d / std::sin(2 * a)) * 1.04f; guns::toss(m.id, f, dir * (v * std::cos(a)) + V3{0, v * std::sin(a), 0}, guns::SmokeCan); fx::burst({fx::Smoke, f, dir, .3f}); ev::send(Noise{m.id, m.p, 40, Noise::Tool}); u.shove -= dir * .5f; F.smokeT = ARMS[Smoker].pause * LEVELS[(u32)W.hard & 3].pause; if (--u.rounds == 0) u.dry = true;
}
static bool gunsOnHim() { for (u32 i = 0; i < ms.size(); i++) if (us[i].seenAge < 1.5f && shoots(i) && mayShoot(i) && ms[i].drive != Drive::Lost) return true; return false; }   // smoke would only blind their own
void arms(u32 i, u32& aimers, f32 dt) {
    Machine& m = ms[i]; Unit& u = us[i]; u.kick *= std::exp(-13 * dt); u.mv.kick = u.kick; u.quietT = std::min(99.f, u.quietT + dt); u.holdT = std::max(0.f, u.holdT - dt); if (m.kit == Bare || m.kit == Charge || m.does == Does::Out) { if (m.kit != Charge && !u.leap && u.holdT <= 0) m.warns = false; u.reloadT = 0; return; }
    const Arm& A = ARMS[m.kit]; const Level& L = LEVELS[(u32)W.hard & 3]; const auto& me = player::me(); bool him = m.does == Does::Hunt && mayShoot(i) && u.fall == Fall::No; if (m.type == Type::Hand) u.mv.aim = toward(u.mv.aim, him && !u.dry && u.seenAge < 4 && u.reloadT <= 0 ? 1.f : 0.f, dt * 2.8f);
    if (u.reloadT > 0) { u.reloadT -= dt; u.mv.load = clampf(1 - u.reloadT / std::max(.1f, A.reload), .001f, 1); if (u.reloadT <= 0) { u.reloadT = 0; u.mv.load = 0; u.spare--; u.rounds = A.mag; m.reloads = false; ev::send(Noise{m.id, m.p, 12, Noise::Tool}); } u.burst = 0; m.warns = false; return; }
    if (m.kit == Smoker) { if (!u.leap) m.warns = false; if (him && !u.dry && lastSeen() < 6 && u.seenAge < 8 && !me.down && !me.inCar && F.smokeT <= 0 && !gunsOnHim()) smoke(i); return; }
    // Behind something, but only just: a few rounds go where he was, so he keeps his head down while the others come round
    bool guess_ = u.seenAge > .6f && u.seenAge < 3.4f && u.quietT < 6 && W.hard >= Hard::Hard && m.kit != Pod && (m.kit == Heavy || u.spare || u.rounds > 12); bool gentle = W.hard <= Hard::Hard && (me.down || me.held); if (!him || u.dry || m.blind || resting() || gentle || me.dead || (u.seenAge > .6f && !guess_)) { u.burst = 0; if (m.below ? u.seenAge > 15 /* it has said its word: a look round a pillar does not begin it anew */ : u.quietT > 9) u.tellT = std::max(0.f, u.tellT - dt); m.warns = false; return; }
    V3 f = body::muzzle(m.type, u.now), t = u.seen + V3{0, std::max(.35f, player::signs().height * .62f), 0}; f32 d = dist(f, t), sp = len(m.v); if (d > A.reach) { m.warns = false; u.burst = 0; return; }
    f32 need = (m.kit == Heavy ? L.warn : L.tell) + slowOf(i) * .35f; if (u.tellT < need) { if (u.tellT <= 0 && u.seenAge < .6f) { ev::send(Noise{m.id, m.p, 20, Noise::Machine}); says(i, Warn); } if (u.seenAge < .6f) u.tellT += dt; m.warns = true; u.fireT = std::max(u.fireT, .1f); return; } m.warns = false;
    bool ready = m.kit == Heavy ? std::abs(wrapAngle(u.now.tY - clampf(u.lookYaw, -2.9f, 2.9f))) < .12f : m.kit == Carbine ? u.mv.aim > .92f && sp < 1.5f && std::abs(u.lookYaw) < .7f : sp < .8f && std::abs(wrapAngle(u.now.tY - clampf(u.lookYaw, -1.4f, 1.4f))) < .2f;
    bool token = aimers < std::max(1u, (u32)L.riders - 1u); aimers++; if ((u.fireT -= dt) > 0) return; if (m.kit == Pod && !u.burst && u.holdT <= 0) { u.holdT = 2.2f; m.warns = true; return; } /* it stops, hangs there, and only then fires */ if (!ready) { u.fireT = .05f; return; }
    if (u.burst && F.mercy > 0 && W.hard <= Hard::Hard) u.burst = 0;   // it stops as soon as one has hit
    if (!u.burst) { if (F.mercy > 0) { u.fireT = .1f; return; } u.burst = u8(guess_ ? 2 : A.burst); u.fireT = .02f; }
    V3 dir = norm(t - f); if (auto h = phys::ray(f + dir * .3f, t, phys::All, m.id); h && (kindOf(h.owner) == Kind::Person || kindOf(h.owner) == Kind::Robot || kindOf(h.owner) == Kind::Drone || (h.dist < 3 && h.dist < len(t - f) - 1 && kindOf(h.owner) != Kind::Player))) { u.burst = 0; u.fireT = .4f; u.postK = -9; return; }   // one of its own, or a trunk right before the muzzle: another place
    u.burst--; u.fireT = u.burst ? A.gap : (A.pause + u.rng.f() * .9f) * L.pause * (guess_ ? 1.3f : 1.f); f32 slow = slowOf(i), wild = .8f + .015f * d + slow; const guns::Spec& s = m.kit == Heavy ? *heavy : *light;
    dir = guns::aimAt(s, f, t, guess_ ? V3{} : himVel() * (m.drive == Drive::Rider ? .5f : 1.1f)); V3 a, b; frameOf(dir, a, b); f32 off = u.tellT < need + wild ? 1.5f / std::max(6.f, d) : 0, e = .010f + .006f * himFast() * .4f + (m.kit == Pod ? .008f : 0) + (guess_ ? .03f : 0) + (token ? 0 : 1.1f / std::max(8.f, d)); u.tellT += A.gap;
    dir = norm(dir + a * (off * (u.rng.chance(.5f) ? 1.f : -1.f) + u.rng.gauss() * e) + b * (u.rng.gauss() * e - off * .2f)); guns::shoot(m.id, f, dir, s); u.quietT = 0; u.kick = std::min(1.6f, u.kick + 1); if (m.kit == Pod) m.v -= dir * .30f; if (--u.rounds == 0) { u.burst = 0; spent(i); }
}
// ---- the dog: crouches (red lamp, a growl of motors), leaps where he will be, and holds him down. A step to the side in time, a trunk, a push: it lands beside him and needs a moment
void dog(u32 i, f32 dt) {
    Machine& m = ms[i]; Unit& u = us[i]; if (m.type != Type::Dog || !u.leap) return; const auto& me = player::me(); const u32 h = (u32)W.hard & 3; if (u.fall != Fall::No || m.does != Does::Hunt || m.blind || newWords) { u.leap = 0; u.hop = 0; m.warns = false; return; }
    u.leapT -= dt; u.speed = 0; u.to = m.p; if (u.leap == 1) { m.warns = true; u.mv.crouch = std::min(.45f, u.mv.crouch + dt * 3); u.faces = true; u.face = yawTo(m.p, u.seen); if (u.leapT > 0) return; V3 to = flat(himAgo(.12f) + himVel() * (.10f + .08f * f32(h)) - m.p); f32 d = len(to); if (u.seenAge > .8f || d > 6.5f) { u.leap = 0; m.warns = false; u.calm = 1; return; } constexpr f32 T = .52f; u.leapV = to * (std::min(d, 4.8f) / std::max(d, .1f) / T); u.hopV = 9.81f * T * .5f; u.hop = .001f; u.leapT = T; u.leap = 2; u.mv.crouch = 0; ev::send(Noise{m.id, m.p, 25, Noise::Machine}); return; }
    if (u.leapT > 0) return; u.leap = 0; u.hop = 0; m.warns = false; u.thud = .5f; V3 d = me.p - m.p; bool near_ = len(flat(d)) < .95f && std::abs(d.y) < 1.1f; auto& w = player::write(); bool freeHand = !w.grabbedBy[0] && !w.grabbedBy[1]; static const f32 wait[] = {5, 3.2f, 2.3f, 1.8f};
    if (!near_ || !freeHand || me.inCar || me.dead || resting()) { u.calm = wait[h]; u.stuck = 0; return; } does(i, Does::Hold); w.grabbedBy[0] = m.id; w.held = true; u.roamT = 1.2f; player::hurt(player::Zone::LegL, 105, m.p + V3{0, .5f, 0}, norm(d, fwd(m.yaw)), m.id); player::shove(norm(flat(d), fwd(m.yaw)) * 2.2f); ev::send(Noise{m.id, m.p, 20, Noise::Fall});
}
}
