// The hornet: a small drone with one charge that flies into him. A few of them hang in a rack at the farm. When he has been located, and the mast carries the order, one goes up: it wakes for a second (a whine), flies to where WARDEN thinks he is, searches there low between the trunks, and when it has him it stops, hangs in the air, blinks red ever faster and screams higher and higher; then it comes. All of that can be heard and seen in time.
// What helps against it: shoot it, net it, a trunk or a wall or a shut door between you and it (it goes off there), a step to the side at the last moment (it turns wide), leaves and brush (they slow it), and the link: without the mast, or jammed, it flies on to the old place, finds nothing and comes down dead.
#include "unit.h"
#include "../forest/forest.h"
#include "../fx/fx.h"
#include "../guns/guns.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../player/player.h"
namespace robots {
enum Phase : u8 { Nest, Wake, Rise, Seek, Scream, Dive, Turn /* it missed: away and round */, Fade /* nothing left in it: it sinks */, Gone };
static const Stinger& sting() { return STING[(u32)W.hard & 3]; }
static V3 rack() { V3 p = yard(-23.5f, -8.5f); return onGround(p); } f32 nestYaw() { return std::atan2(.69f, .72f); }
V3 nest(u32 k) { f32 y = nestYaw(); return rack() + right(y) * ((f32(k % 4) - 1.5f) * .46f) + fwd(y) * (k / 4 ? .16f : -.16f) + V3{0, k / 4 ? .74f : 1.16f, 0}; }
static void phase(Unit& u, u8 p) { u.stage = p; u.pt = 0; u.blinkT = 0; }
static V3 heart() { return player::signs().at + V3{0, std::max(.35f, player::signs().height * .55f), 0}; }
static void boom(u32 i) {   // it goes off where it is; nothing of it is left
    Machine& m = ms[i]; Unit& u = us[i]; if (u.stage == Gone) return; V3 p = m.p; u.stage = Gone; u.blast_ = true; u.hp[0] = 0; m.health = 0; m.battery = 0; m.warns = false; m.motor = 0; if (m.does != Does::Out) out(i, false); u.fall = Fall::No; m.v = {}; F.blasts++; guns::explode(p, sting().kg, .02f, m.id);
}
void hornetDown(u32 i, bool shot) { Unit& u = us[i]; ms[i].warns = false; if (u.stage == Gone) return; bool hot = u.stage == Scream || u.stage == Dive; if (shot && hot && u.rng.chance(.5f)) boom(i); else u.stage = Fade; }     // hit while it screams, it may go off up there
bool launch(u32 i, V3 at_) {
    Machine& m = ms[i]; Unit& u = us[i]; if (m.type != Type::Hornet || u.stage != Nest || m.does != Does::Rack || m.health <= 0 || u.link < .2f) return false; phase(u, Wake); u.air = 0; u.tries = 0; u.goal = at_; u.aim = at_; u.ordered = false; m.drive = Drive::Warden; m.sure = 0; F.launched++; F.hornetT = sting().gap; ev::send(Said{m.id, m.p, "hornet.up", 400}); return true;
}
void hornets(f32 dt) {
    F.hornetT -= dt; const auto& me = player::me(); if (!F.free || W.alarm < Alarm::Hunt || F.hornetT > 0 || lastSeen() > 8 || !mastUp() || (W.inVan && mission::now().phase == mission::Phase::Van) || me.dead || me.down || me.held || resting() || dist2(flat(F.last), flat(rack())) > sq(480.f) || (mission::now().legs & mission::Power)) return; if (W.hard == Hard::Fair && F.hot < 14) return;
    u32 up = 0, next = NONE; for (u32 i = 0; i < ms.size(); i++) if (ms[i].type == Type::Hornet) { if (us[i].stage == Nest) { if (next == NONE && ms[i].does == Does::Rack && ms[i].health > 0 && ms[i].jammed <= 0) next = i; } else up += us[i].stage < Fade; } if (next != NONE && up < LEVELS[(u32)W.hard & 3].air) launch(next, F.last);
}
void hornetThink(u32 i, f32 dt) {   // a few times a second: where to search
    Machine& m = ms[i]; Unit& u = us[i]; if (u.stage < Rise || u.stage >= Fade) return; bool linked = m.drive != Drive::Lost; V3 him = heart(); m.does = u.stage == Scream || u.stage == Dive ? Does::Hunt : Does::Go;
    if (u.stage == Seek) { f32 age = lastSeen(); if (linked && age < 2) u.aim = F.last; else if (linked && u.roamT <= 0) u.aim = whereNow(i); if ((u.roamT -= dt) <= 0) { u.roamT = 1.6f; f32 a = u.rng.f() * TAU, r = std::min(16.f, 3 + u.pt * .7f); u.goal = u.aim + V3{std::cos(a), 0, std::sin(a)} * (len(flat(u.aim - m.p)) > 30 ? 0.f : r); }
        f32 d = len(flat(u.goal - m.p)); bool near_ = len(flat(u.aim - m.p)) < 45; if (near_) { travel(i, dt); u.floorY = u.way ? 1.7f : 3.4f; } else { u.to = u.goal; u.floorY = 13; } u.speed = near_ ? 6.5f : specOf(m.type).run * .8f; if (d < 3) u.roamT = 0; u.lookPitch = near_ ? -.18f : -.5f; if (u.seenAge < 1.5f && m.sure > .25f) lookAt(i, u.seen + V3{0, 1, 0}); else u.lookYaw = .8f * std::sin(u.air * 1.6f); }
    else { u.lookYaw = 0; if (u.stage == Scream) lookAt(i, u.seen + V3{0, 1, 0}); } (void)him;
}
void hornetFly(Machine& m, Unit& u, const Spec& S, f32 dt) {   // on any thread: only itself
    body::Move& mv = u.mv; f32 g = land::height(m.p.x, m.p.z); if (u.stage == Gone) { m.v = {}; return; } if (u.stage == Nest || u.stage == Wake) { m.v = {}; m.motor = toward(m.motor, u.stage == Wake ? .6f : 0.f, dt * .7f); return; }
    const Stinger& B = STING[(u32)W.hard & 3]; V3 wish{}; f32 acc = S.accel, face = m.yaw; f32 leaves = forest::bush(m.p), brush = std::max(m.p.y - g < 1.6f ? leaves : leaves * .3f, m.p.y - g > 4 ? forest::roof(m.p) * .45f : 0.f);
    switch (u.stage) {
        case Rise: wish = {0, 3.4f, 0}; break;
        case Seek: { V3 to = flat(u.to - m.p); f32 d = len(to); V3 dir = d > .1f ? to / d : fwd(m.yaw); f32 v = std::min(u.speed, .6f + d * 1.2f), top = -1e9f; for (u32 k = 0; k < u.trunks; k++) top = std::max(top, u.trunk[k].w); f32 y = std::max(g, land::height(m.p.x + m.v.x * .8f, m.p.z + m.v.z * .8f)) + u.floorY; if (u.floorY > 8) { y = std::max(y, top + 1.6f); if (y > m.p.y + 3) v = std::min(v, 5.f); }
            // what stands in the way: it tries to both sides, then upwards
            if (V3 a = m.p; phys::sweep(a, a + dir * std::max(1.6f, v * .55f), .24f, phys::World | phys::Moving, m.id)) { static const f32 FAN[] = {.45f, -.45f, .9f, -.9f, 1.5f, -1.5f}; bool way = false; u32 first = u32(u.pt * 2) & 1; for (u32 k = 0; k < 6 && !way; k++) { V3 q = rot(axisAngle({0, 1, 0}, FAN[k ^ first]), dir); if (!phys::sweep(a, a + q * 1.9f, .24f, phys::World | phys::Moving, m.id)) { dir = q; way = true; } } if (!way) { v = 0; y = m.p.y + 3; } v = std::min(v, 5.f); }
            wish = dir * v; wish.y = clampf((y - m.p.y) * 2, -4, 4); face = v > .5f ? std::atan2(-dir.x, -dir.z) : m.yaw; break; }
        case Scream: { V3 off = m.p - u.aim; f32 d = len(flat(off)), y = std::max(u.aim.y + 2.6f, g + 1.6f); V3 dir = d > .1f ? flat(off) / d : V3{1, 0, 0}; wish = dir * clampf(13 - d, -3, 3); wish.y = clampf((y - m.p.y) * 1.5f, -2, 2); wish += V3{body::noise(mv.time * 2.1f, mv.seed), body::noise(mv.time * 2.6f, mv.seed + 1), body::noise(mv.time * 1.9f, mv.seed + 2)} * .5f; face = std::atan2(off.x, off.z); break; }
        case Dive: { V3 to = u.aim - m.p; f32 d = len(to); wish = (d > .05f ? to / d : m.v) * (B.speed * (1 - .5f * brush)); acc = B.turn; face = std::atan2(-m.v.x, -m.v.z); break; }
        case Turn: wish = norm(flat(m.v), fwd(m.yaw)) * 6 + V3{0, 4.5f, 0}; break;
        default: wish = {0, -1.6f, 0}; acc = 6; break;
    }
    if (u.stage != Dive) wish = wish * (1 - .5f * brush); V3 a = (wish - m.v) * 4; if (u.stage == Dive) { /* gathers speed quickly, turns slowly: that is the way past it */ V3 f = norm(m.v, norm(wish, {0, 0, -1})); f32 along = clampf((len(wish) - dot(m.v, f)) * 5, -8, 15); V3 side = wish - f * dot(wish, f); if (len(m.v) < 3) a = norm(a, f) * std::min(len(a), 15.f); else a = f * along + (len(side) > acc / 4 ? side * (acc / len(side)) : side * 4); } else if (f32 l = len(a); l > acc) a = a * (acc / l);
    a += wind(m.p) * (u.stage == Dive ? .1f : .25f); m.v += a * dt; V3 from = m.p, to = m.p + m.v * dt; auto h = phys::sweep(from, to + norm(m.v, {}) * .04f, .13f, phys::All & ~phys::Small, m.id); f32 low = land::height(to.x, to.z) + .08f;
    if (h || to.y < low) { V3 n = h ? h.normal : V3{0, 1, 0}; if (u.stage == Dive && u.pt > .12f) { m.p = h ? h.at + n * .14f : V3{to.x, low, to.z}; u.blocked = true; } else { m.v = (m.v - n * (1.5f * std::min(0.f, dot(m.v, n)))) * .6f; to = from + m.v * dt; to.y = std::max(to.y, low); if (!phys::sweep(from, to, .1f, phys::World | phys::Moving, m.id)) m.p = to; else m.p.y = std::max(from.y + dt, low); if (u.stage == Fade && !h) u.blocked = true; } } else m.p = to;
    mv.turn = clampf(wrapAngle(face - m.yaw) * 5, -S.turn * 1.6f, S.turn * 1.6f); m.yaw = wrapAngle(m.yaw + mv.turn * dt); V3 up = norm(a + V3{0, 9.81f, 0}); Quat want = u.stage == Dive ? yawPitchRoll(m.yaw, std::atan2(m.v.y, len(flat(m.v))) - .45f, clampf(-mv.turn * .25f, -.7f, .7f)) : norm(fromTo({0, 1, 0}, up) * axisAngle({0, 1, 0}, m.yaw)); m.q = nlerp(m.q, want, 1 - std::exp(-10 * dt));
    f32 tone = u.stage == Dive ? 1.5f : u.stage == Scream ? 1 + .35f * clampf(u.pt / B.warn) : u.stage == Fade ? .3f : .85f + .02f * len(m.v); m.motor += (tone - m.motor) * (1 - std::exp(-6 * dt));
}
void hornetAfter(u32 i) {   // every step, on the main thread: what follows
    Machine& m = ms[i]; Unit& u = us[i]; f32 dt = W.dt; if (u.stage == Nest || u.stage == Gone || m.does == Does::Out) { m.warns = false; return; } const Stinger& B = sting(); u.pt += dt; u.air += dt; if (newWords && u.stage == Seek) u.pt -= dt; bool linked = m.drive != Drive::Lost && !m.blind; const auto& me = player::me(); V3 him = heart(); f32 d = dist(m.p, him); bool sees = linked && u.seenAge < .35f; if (sees && m.sure > .6f) saw(i, u.seen, himVel());
    auto blink = [&](f32 every, f32 loud) { if ((u.blinkT -= dt) <= 0) { u.blinkT = every; ev::send(Noise{m.id, m.p, loud, Noise::Machine}); } }; m.warns = u.stage == Scream || u.stage == Dive || u.stage == Wake; m.battery = clampf(1 - u.air / 95);
    switch (u.stage) {
        case Wake: blink(.5f, 30); if (u.pt > 1.2f) phase(u, Rise); break;
        case Rise: blink(.8f, 40); if (u.pt > 1.3f) { phase(u, Seek); u.roamT = 0; } break;
        case Seek: blink(1, 45); if (linked && m.sure >= 1 && u.seenAge < .3f && d < 30 && !me.dead && phys::clear(m.p, him, m.id, W.player)) { u.aim = u.seen + V3{0, 1, 0}; phase(u, Scream); tell(i, mind::Says::Person, u.seen, 2, .9f, W.player); break; } if (u.air > 80 || (!linked && u.pt > 14) || me.dead) phase(u, Fade); if (!linked && u.pt > 1 && len(flat(u.to - m.p)) < 2 && u.speed > 3) u.speed = 2; break;
        case Scream: { f32 need = B.warn * (u.tries ? .55f : 1.f); blink(mix(.34f, .07f, clampf(u.pt / need)), 70); if (sees) u.aim = u.seen + V3{0, 1, 0}; if (u.seenAge > 1.5f || !linked) { phase(u, linked ? Seek : Fade); u.roamT = 0; u.goal = u.aim; m.sure = std::min(m.sure, .6f); break; } bool gentle = W.hard <= Hard::Hard && (me.down || me.held); if (u.pt > need && !gentle && !resting() && sees && phys::clear(m.p, him, m.id, W.player)) { phase(u, Dive); u.tries++; u.closest = 1e9f; u.blocked = false; } else if (u.pt > 9) { phase(u, Seek); m.sure = 0; } break; }
        case Dive: { blink(.06f, 80); if (linked && d > 3.0f && u.seenAge < .4f) { V3 old = himAgo(B.late); f32 t = std::min(1.2f, d / std::max(5.f, len(m.v))); u.aim = old + himVel() * (t * .55f) + V3{0, std::max(.35f, player::signs().height * .5f), 0}; } u.closest = std::min(u.closest, d); V3 way = him - m.p; if (u.blocked || d < 1.15f || (u.closest < 2.4f && d > u.closest + .5f && dot(way, m.v) < 0)) { boom(i); break; } if (u.pt > .5f && (d > u.closest + 1.6f || u.pt > 4)) { if (u.tries < B.tries && linked) phase(u, Turn); else u.aim = m.p + flat(m.v) * .5f + V3{0, -4, 0}; if (u.pt > 5) boom(i); } break; }
        case Turn: if (u.pt > .9f) { phase(u, sees ? Scream : Seek); u.roamT = 0; } break;
        case Fade: if (u.pt > 8 || (u.blocked && u.pt > .3f)) { m.warns = false; m.motor = 0; out(i, true); u.what = 9; } break;     // a dud: it lies there and does nothing more
        default: break;
    }
}
}
