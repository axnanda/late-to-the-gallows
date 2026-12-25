// Who lives in the halls: the bodies on the hooks of the nursery, the one that walks the gallery, the sentries at the black water, two dogs and two rifles that sleep until the core calls them.
// Rules the player learns. The bodies on the hooks do not see, they hear: creep, or cut the section's power, and they hang. Noise, a lamp in their faces, current that comes back: one wakes, then the next, never all at once.
// First an amber light in the eyes, then a red one, then it lets go. It goes where it heard something, listens there, and walks home when nothing more comes. The core: whoever touches it while the pumps run has to fight for every tray; whoever lets it go warm first has not.
// Everything is a machine of robots/ (robots::addBelow), so it is hit, falls and is drawn like all others; only its thoughts are here. Fixed numbers, plain memory, no work at all while he is not below.
#include "deep.h"
#include "../farm/farm.h"
#include "../fx/fx.h"
#include "../game/events.h"
#include "../mind/crew.h"
#include "perils.h"
#include "../tales/tales.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include "../robots/unit.h"
#include "../snd/snd.h"
#include "../ui/ui.h"
#include <algorithm>
#include <cstdio>
namespace deep {
void waysMake();
namespace {
using robots::Does; using robots::Type; using robots::ms; using robots::us;
constexpr u32 MOST = 16; constexpr V3 LIFT{-128.5f, 272.5f, 407}; constexpr f32 WORKS = 284.5f, DEEPEST = 272.5f;
enum class Kind_ : u8 { Hook, Walker /* the gallery */, Sentry, Dog, Rifle }; enum class Mode : u8 { Asleep, Stirs, Drops, Up };
struct One { u32 m = NONE; Kind_ kind = Kind_::Hook; Mode mode = Mode::Asleep; u8 at = 0, pad = 0; f32 t = 0, up = 0 /* it hangs so high */, quiet = 0, wait = 0, nod = 0; V3 home; f32 yaw = 0; };
struct State { One o[MOST]; u32 n = 0; f32 stir = 0 /* 1: the next one wakes */, gap = 0, alarm = 0 /* s they still look for him */, above = -1 /* s until those up there know */, away = 99, stageT = 0, callT = 0, look = 0 /* s the sentries look at that place */, dark = 0, waveT = 0, hint = 0; f32 knockT = 0 /* the pipes strike when this is out */, knock = 0 /* s until the blow falls */, hiss = 0 /* s until the water bites */, hissT = 0, flickT = 0; V3 knockAt; u8 sent = 0 /* called in this stage */; bool told[8] = {}, calmed = false; u8 stage = 0, liftWas = 0, wave = 0; bool power = true, knew = false, wasHot = false, felt = false, pad[2] = {}; V3 last, lookAt; };
State D;
u8 whose[128];                                                        // machine -> place in D.o, 255 = none
constexpr f32 GAP[] = {14, 9, 6, 4}; constexpr u32 AT_ONCE[] = {2, 3, 4, 4};
u32 hard() { return (u32)W.hard & 3; }
bool alive(const One& o) { return o.m < ms.size() && ms[o.m].does != Does::Out && ms[o.m].health > 0; }
void sound(const char* key, V3 at, f32 gain = 1, f32 pitch = 1) { if (!snd::has(key)) return; snd::Play q; q.at = at; q.gain = gain; q.pitch = pitch; q.wet = 1.4f; snd::play(key, q); }
const Void* room(const char* n) { for (auto& v : voids()) if (v.name == n) return &v; return nullptr; }
V3 roomAt(const char* n, V3 off, V3 other) { auto* v = room(n); return nearest(v ? V3{v->x, v->y0, v->z} + off : other, 6); }
// how it hangs: as it would stand, lifted, head on its chest. lift 0: it stands asleep
void pose(One& o, f32 up, f32 head, f32 sway) {
    const u32 i = o.m; auto& m = ms[i]; auto& u = us[i]; const auto was = u.now; u.mv.slack = true; robots::standAt_(i, o.home, o.yaw); robots::body::Ctl c = u.now; const f32 yaw = o.yaw + sway; c.pel.y += up; for (V3& h : c.hand) h.y += up; for (V3& f : c.foot) f.y += up; c.hq = yawPitchRoll(yaw, head); if (up > .03f) for (Quat& q : c.fq) q = yawPitchRoll(o.yaw, -.45f);
    u.now = c; u.was = was; m.p.y = o.home.y + up; m.eye = robots::body::eye(m.type, c).p; m.v = {}; m.motor = 0;
}
void rest(One& o, bool home) { // asleep again, on its feet, where it stands or at home
    auto& m = ms[o.m]; if (m.does == Does::Out || us[o.m].fall != robots::Fall::No) return; robots::does(o.m, Does::Rack); if (!home) { o.home = m.p; o.yaw = m.yaw; o.up = 0; } m.sleeps = true; m.loose = m.warns = m.raised = false; m.sure = 0; o.mode = Mode::Asleep; o.t = 0; o.quiet = 0; if (o.kind == Kind_::Hook) { pose(o, o.up, -.7f, 0); us[o.m].was = us[o.m].now; } else robots::standAt_(o.m, o.home, o.yaw);
}
void up(One& o) { auto& m = ms[o.m]; m.sleeps = false; o.mode = Mode::Up; o.t = 0; o.quiet = 0; if (us[o.m].fall == robots::Fall::No && m.does != Does::Out) { robots::standAt_(o.m, o.home, o.yaw); m.does = Does::Guard; us[o.m].mv.crouch = o.kind == Kind_::Hook ? .7f : .2f; } m.warns = m.raised = false; m.loose = true; o.up = 0; }
void wake(One& o) { if (!alive(o) || o.mode != Mode::Asleep) return; o.mode = Mode::Stirs; o.t = 0; ev::send(Noise{ms[o.m].id, ms[o.m].p, 12, Noise::Machine}); sound("breaker", ms[o.m].p + V3{0, 1.6f, 0}, .35f, 1.7f); }
One* nextHook(V3 p) { One* b = nullptr; f32 bd = 1e9f; for (u32 k = 0; k < D.n; k++) { auto& o = D.o[k]; if (o.kind != Kind_::Hook || o.mode != Mode::Asleep || !alive(o)) continue; const f32 d = dist2(o.home, p); if (d < bd) bd = d, b = &o; } return b; }
u32 upNow() { u32 n = 0; for (u32 k = 0; k < D.n; k++) n += D.o[k].kind == Kind_::Hook && D.o[k].mode != Mode::Asleep && alive(D.o[k]); return n; }
void doors(u32 i) { const auto& m = ms[i]; if (us[i].speed < .1f || m.type == Type::Sentry) return; const V3 on = flat(us[i].to - m.p); if (len(on) < .2f) return; const i32 d = farm::doorNear(m.p + norm(on, robots::fwd(m.yaw)) * .8f, 1.3f); if (d < 0) return; auto& q = farm::doors()[(size_t)d]; if (!q.locked && !q.slides && !q.gone && q.goal < .5f && std::abs(q.at.y - m.p.y) < 2.4f) farm::openDoor((u32)d, 1, m.id, .8f); }
V3 rnd(u32 i, f32 r) { auto& g = us[i].rng; const f32 a = g.f() * TAU; return V3{std::cos(a), 0, std::sin(a)} * (r * (.4f + .6f * g.f())); }
void toldAbove(V3 at) { // the wire up to the farm: they know, and stand round the ways out
    mind::setAlarm(std::max(W.alarm, Alarm::Look)); V3 out = at; f32 bd = 1e9f; for (auto& h : holes()) if (const f32 d = sq(h.x - at.x) + sq(h.z - at.z); d < bd) bd = d, out = {h.x, 0, h.z}; out = mind::standAt({out.x, mind::floorAt(out.x, out.z), out.z}, .3f); mind::suspectAt(out, 14, 1); mind::wardenSays("dw.below", 30);
    u32 sent = 0; for (auto& h : holes()) { if (sent >= 3) break; const V3 q = mind::standAt({h.x, mind::floorAt(h.x, h.z), h.z}, .3f); mind::Man* b = nullptr; f32 best = 130 * 130; for (auto& m : mind::crew()) if (mind::outside(m) && m.doing == mind::Do::Routine) if (const f32 d = dist2(m.p, q); d < best) best = d, b = &m; if (!b) continue; b->doing = mind::Do::Look; b->goal = q; auto& r = mind::brainOf(*b); r.lookTill = W.time + std::sqrt(best) / 1.6f + 45; r.wait = 0; sent++; }
}
void tell(One& o, V3 at) { auto& u = us[o.m]; u.heard = at; u.heardAge = 0; }
void slowly(u32 i, V3 goal, f32 v) { auto& u = us[i]; u.goal = goal; u.speed = v; u.stop = .35f; robots::travel(i, .1f); }
// ---- those that hunt: hooks, dogs, rifles
void hunter(One& o, f32 dt) {
    const u32 i = o.m; auto& m = ms[i]; auto& u = us[i]; o.quiet += dt; m.loose = true;
    if (m.does == Does::Hold) { o.quiet = 0; if ((o.nod -= dt) <= 0) { o.nod = 1.3f; if (u.t > .5f && m.type == Type::Hand) player::hurt(player::Zone::ArmL, 60, player::me().p + V3{0, 1.2f, 0}, robots::fwd(m.yaw), m.id); } return; }
    const bool heard = u.heardAge < .3f, felt = m.sure >= .8f && u.seenAge < .5f; if (heard && !felt) { u.seen = u.heard; u.seenAge = std::min(u.seenAge, .05f); } if (heard || felt) { o.quiet = 0; if (m.does != Does::Hunt) { const V3 s = u.seen; robots::does(i, Does::Hunt); u.seen = s; u.seenAge = 0; if (o.wait <= 0) { o.wait = 9; ev::send(Noise{m.id, m.p, 22, Noise::Machine}); } } } o.wait -= dt;
    if (m.does == Does::Hunt) { robots::chase(i, dt); return; }
    u.mv.act = robots::body::None; const V3 goal = u.goal;
    switch (m.does) {
        case Does::Go: slowly(i, goal, robots::specOf(m.type).run * (o.kind == Kind_::Hook ? .45f : .6f)); u.lookYaw = .7f * std::sin(u.t * 2.1f); u.lookPitch = -.1f; if (len(flat(u.goal - m.p)) < 1.4f || u.t > 25) { robots::does(i, Does::Look); u.goal = u.to = m.p; u.roamT = 1; } break;
        case Does::Look: if ((u.roamT -= dt) <= 0) { u.roamT = 2.2f + u.rng.f() * 2; u.goal = (u.spot++ & 1) ? m.p : nearest(m.p + rnd(i, 3.5f), 2); u.lookYaw = u.rng.range(-1.2f, 1.2f); u.lookPitch = u.rng.range(-.5f, .1f); } slowly(i, u.goal, .8f); if (m.type == Type::Hand && u.speed > 0 && len(flat(u.goal - m.p)) < .5f) u.mv.act = robots::body::None; if (u.t > (D.stage ? 9.f : 22.f)) { robots::does(i, Does::Home); u.goal = o.home; } break;
        default: { if (m.does != Does::Home && m.does != Does::Guard) robots::does(i, Does::Guard); if (m.does == Does::Home && u.t > 20 && len(flat(o.home - m.p)) < 3) { o.home = m.p; o.yaw = m.yaw; } /* another one stands there by now: here is as good */ const f32 d = len(flat(o.home - m.p)); if (d > .6f) slowly(i, o.home, 1.1f); else { u.goal = u.to = m.p; u.speed = 0; u.faces = true; u.face = o.yaw; } u.lookYaw = 0; u.lookPitch = d > .6f ? -.1f : -.45f; if (o.kind == Kind_::Hook && d <= .8f && o.quiet > 40 && D.stage == 0) rest(o, false); break; }
    }
}
// ---- the one behind the glass: to and fro, and now and then it stops and looks down on the water. It sees, and it has a rifle
void walker(One& o, f32 dt) {
    const u32 i = o.m; auto& m = ms[i]; auto& u = us[i]; if (m.does == Does::Hunt) { if (u.seenAge < .5f) raise(u.seen, true); robots::chase(i, dt); if (m.does != Does::Hunt) o.quiet = 0; return; }
    if (m.sure >= (D.alarm > 0 ? .5f : 1.f) && u.seenAge < .5f) { const V3 s = u.seen; robots::does(i, Does::Hunt); u.seen = s; m.loose = true; raise(s, true); return; }
    o.quiet += dt; if (u.heardAge < .3f && m.does != Does::Look) { u.goal = nearest(u.heard, 3); robots::does(i, Does::Look); u.goal = nearest(u.heard, 3); u.stay = 14; raise(u.heard, false); }
    if (m.does == Does::Go) { robots::does(i, Does::Look); u.goal = nearest(u.seen, 3); u.stay = 20; }
    if (m.does == Does::Look) { slowly(i, u.goal, D.alarm > 0 ? 3.2f : 1.9f); if (len(flat(u.goal - m.p)) < 1) u.lookYaw = 1.2f * std::sin(u.t * 1.3f); if (u.t > std::max(8.f, u.stay)) { robots::does(i, Does::Guard); m.loose = D.alarm > 0; } return; }
    static constexpr f32 X[] = {-127, -112, -97, -82, -68, -82, -97, -112}; const V3 goal = nearest({X[o.at % 8], WORKS, 414.6f}, 4); if (len(flat(goal - m.p)) > 1) { o.t = 0; slowly(i, goal, D.alarm > 0 ? 2.4f : 1.15f); u.faces = false; u.lookYaw = .5f * std::sin(u.t * .9f); u.lookPitch = -.05f; } else { o.t += dt; u.speed = 0; u.to = u.goal = m.p; u.faces = true; u.face = PI; /* the glass is on the south side */ u.lookYaw = .8f * std::sin(o.t * .7f); u.lookPitch = -.3f; if (o.t > 5 + f32(o.at % 3) * 3) { o.at = u8((o.at + 1) % 8); o.t = 0; u.faces = false; } } m.loose = D.alarm > 0;
}
// ---- at the black water: they stand. A splash, a lamp, the lift: they turn there. Who is seen is spoken to, then fired at
void sentry(One& o, f32 dt) {
    const u32 i = o.m; auto& m = ms[i]; auto& u = us[i]; if (m.does == Does::Hunt) { if (u.seenAge < .5f) raise(u.seen, true); robots::chase(i, dt); return; }
    if (m.does != Does::Guard) { robots::does(i, Does::Guard); } u.speed = 0; u.goal = u.to = m.p; if (m.sure >= (D.alarm > 0 || D.look > 0 ? .5f : 1.f) && u.seenAge < .5f) { const V3 s = u.seen; robots::does(i, Does::Hunt); u.seen = s; m.loose = true; raise(s, true); return; }
    u.faces = true; if (D.look > 0) { u.face = robots::yawTo(m.p, D.lookAt); robots::lookAt(i, D.lookAt + V3{0, .8f, 0}); m.raised = true; } else { m.raised = false; u.face = o.yaw + .55f * std::sin(f32(W.time) * .17f + f32(i)); u.lookYaw = 1.1f * std::sin(f32(W.time) * .31f + f32(i) * 2); u.lookPitch = -.08f; m.loose = D.alarm > 0; }
}
void add(Kind_ kind, Type t, V3 at, f32 yaw, f32 lift) {
    if (D.n >= MOST) return; const u32 i = robots::addBelow(t, at, yaw, true); if (i == NONE || i >= std::size(whose)) return; One& o = D.o[D.n]; o = {}; o.m = i; o.kind = kind; o.home = at; o.yaw = yaw; o.up = lift; whose[i] = (u8)D.n++; if (kind == Kind_::Hook) { pose(o, lift, -.7f, 0); us[i].was = us[i].now; }
}
void arouse(V3 p, f32 dt) { // noise, light, current: how near the next one is to waking
    auto* v = room("deep.nursery"); if (!v) return; const bool on = farm::power(farm::Feed::DeepB); if (on && !D.power) { D.stir = std::max(D.stir, 1.05f); D.gap = std::min(D.gap, 2.f); } D.power = on;
    D.dark = on ? 0 : D.dark + dt; if (!on && D.stage == 0) { D.stir = 0; if (D.dark > 6) for (u32 k = 0; k < D.n; k++) if (auto& o = D.o[k]; o.kind == Kind_::Hook && o.mode == Mode::Up && alive(o) && ms[o.m].does != Does::Hold) rest(o, false); return; }
    D.stir = std::max(0.f, D.stir - .045f * dt); D.gap -= dt; One* o = nextHook(p); if (!o || std::abs(p.y - v->y0) > 3) return; const f32 d = std::max(1.f, dist(o->home, p)); if (d > 34) return;
    const f32 wall = v->has(p, .3f) ? 1.f : .45f; auto noise = [&](f32 loud) { return clampf(loud * wall / d - 1, 0, 3); }; if (const f32 sp = len(flat(player::me().v)); sp > .15f) D.stir += noise(player::signs().loud * (player::me().stance > .5f && sp < 1.4f ? .3f : 1.f)) * .22f * dt; /* bent low and slowly he gets by, an arm away from them */
    ev::each<Noise>([&](const Noise& n) { if (n.by == W.player && n.what != Noise::Step && dist2(n.at, o->home) < 40 * 40) D.stir += clampf(n.loud * wall / std::max(1.f, dist(n.at, o->home)) - 1, 0, 3) * .3f; }); ev::each<Shot>([&](const Shot& s) { if (dist2(s.from, o->home) < 50 * 50) D.stir += s.quiet ? .5f : 1.2f; }); ev::each<Blast>([&](const Blast& b) { if (dist2(b.at, o->home) < 70 * 70) D.stir += 1.5f; });
    if (player::lamp() && d < 9) { const Pose e = player::eyes(); const V3 to = o->home + V3{0, 1.5f, 0} - e.p; if (dot(norm(to), rot(e.q, {0, 0, -1})) > .955f && phys::clear(e.p, e.p + to * .92f, W.player, ms[o->m].id)) D.stir += .17f * dt; }
    if (D.stir > .55f && D.hint <= 0 && o->mode == Mode::Asleep) { D.hint = 8; o->nod = 1.3f; ms[o->m].raised = true; sound("breaker", ms[o->m].p + V3{0, 1.6f, 0}, .2f, 2.2f); if (!D.felt) { D.felt = true; ui::note("One of the heads has moved.", 4); } } D.hint -= dt;
    if (D.stir >= 1 && D.gap <= 0 && upNow() < AT_ONCE[hard()]) { wake(*o); D.stir = .35f; D.gap = GAP[hard()]; }
}
void hall(V3 p, f32 dt) { // what the sentries at the water notice besides their own eyes
    D.look = std::max(0.f, D.look - dt); auto look = [&](V3 at, f32 s) { D.lookAt = at; D.look = std::max(D.look, s); }; const u8 l = (u8)liftAt(); if (l != D.liftWas && (l == 3 || (l == 0 && D.liftWas == 3))) look(LIFT + V3{12, 0, 17}, 14); D.liftWas = l; auto* v = room("deep.hall"); if (!v || !v->has(p, .5f, 1)) return;
    const f32 deep_ = water(p.x, p.z, p.y) - p.y, sp = len(flat(player::me().v)); if (deep_ > .15f && sp > (player::me().stance > .5f ? 1.1f : .5f)) look(p, 5); if (player::lamp()) look(p, 3); ev::each<Noise>([&](const Noise& n) { if (n.by == W.player && n.loud > 8 && (n.what == Noise::Splash || n.what != Noise::Step) && dist2(n.at, p) < 60 * 60) look(n.at, 8); });
}
// ---- the core. Three trays, three stages, and between them it is quiet for as long as he likes: the next stage begins when he pulls again.
// 1: the dogs. 2: the light goes and the hooks come down, who only hear; the water bites now and then, and it bites them too. 3: the rifles, and it knocks with its own pipes: who stands still under them is scalded, who moves is not.
// A stage is over when all it has called lie still, or when its time is out; then the tray is loose.
constexpr u8 HOOKS_COME[] = {2, 3, 4, 5}, HOOKS_AT_ONCE[] = {1, 2, 2, 3}; constexpr f32 STAGE_S[] = {0, 45, 75, 80}; constexpr V3 ISLAND{-88, 272.5f, 440};
bool comes(const One& o) { return D.stage == 1 ? o.kind == Kind_::Dog : D.stage == 2 ? o.kind == Kind_::Hook : o.kind == Kind_::Rifle; }
u32 comesMost() { const u32 h = hard(); if (D.stage == 2) return HOOKS_COME[h]; u32 n = 0; for (u32 k = 0; k < D.n; k++) n += D.o[k].kind == (D.stage == 1 ? Kind_::Dog : Kind_::Rifle); return n; }
void once_(u32 i, const char* t, f32 s) { if (D.told[i]) return; D.told[i] = true; ui::note(t, s); tales::note(t, 1, ISLAND); }
void speaks(const char* key, V3 p) { const V3 a = p + norm(flat(ISLAND - p), {0, 0, -1}) * 3.f + V3{0, 2.4f, 0}; sound("creak_metal", a, .4f, .5f); snd::say({}, a, key, 1.1f); if (const char* t = snd::text(key); t && *t) ui::note(t, 5); }
void answers(V3 p, f32 dt) { // what it does itself
    const bool here = len(flat(p - ISLAND)) < 13 && std::abs(p.y - ISLAND.y) < 4;
    if (D.stage >= 2) { // the water: it hisses for two and a half seconds, then it bites for four
        if (D.hiss > 0) { if ((D.hiss -= dt) <= 0) { poolLive(4); player::rumble(.6f, 1, .3f, .3f, .4f); } else if (const Pool* q = pool(); q && us[0].rng.chance(dt * 9)) { auto& g = us[0].rng; const V3 a{q->x + (g.f() * 2 - 1) * q->hx * .8f, q->level + .04f, q->z + (g.f() * 2 - 1) * q->hz * .8f}; fx::burst({fx::Sparks, a, {0, 1, 0}, .5f}); sound(snd::has("spark") ? "spark" : "breaker", a, .5f, 1.6f); } }
        else if (poolNow() <= 0 && (D.hissT -= dt) <= 0) { D.hissT = 17; D.hiss = 2.6f; once_(2, "The water begins to hiss. Out of it, onto something dry. It will not ask who else stands in it.", 6); } }
    if (D.stage >= 1 && here) { // the pipes over the island: a knock, dust, and a second and a half to go somewhere else
        if (D.knock > 0) { const f32 was = D.knock; D.knock -= dt; if (us[0].rng.chance(dt * 12)) fx::burst({fx::Dust, D.knockAt + V3{0, 3.2f, 0}, {0, -1, 0}, .5f}); if (was > .5f && D.knock <= .5f) fx::burst({fx::Steam, D.knockAt + V3{0, 2.6f, 0}, {0, -1, 0}, .6f});
            if (D.knock <= 0) { for (u32 k = 0; k < 3; k++) fx::burst({fx::Steam, D.knockAt + V3{0, 2.4f - .8f * f32(k), 0}, {0, -1, 0}, 1.6f}); sound("hit_metal", D.knockAt + V3{0, 2, 0}, 1.4f, .5f); ev::send(Noise{{}, D.knockAt, 34, Noise::Metal}); const f32 d = len(flat(p - D.knockAt)); if (d < 1.5f) { player::hurt(player::Zone::ArmR, 90, p + V3{0, 1.5f, 0}, {0, -1, 0}, {}); player::shove(norm(flat(p - D.knockAt), {1, 0, 0}) * 2.f); player::write().shake = 1; player::rumble(1, .6f, .5f, .5f, .4f); } else if (d < 6) player::rumble(.5f, .2f, 0, 0, .2f); } }
        else if ((D.knockT -= dt) <= 0) { D.knockT = D.stage == 1 ? 13.f : D.stage == 2 ? 11.f : 7.5f; D.knock = 1.6f; D.knockAt = p; sound("hit_metal", p + V3{0, 3.4f, 0}, 1.1f, .38f); sound("creak_metal", p + V3{0, 3, 0}, .9f, .8f); player::rumble(.35f, 0, 0, 0, .25f); once_(1, "It knocks in the pipes above you, and grit falls. Do not stand under it.", 5); } }
    if (D.stage == 3) { if ((D.flickT -= dt) <= 0) { const bool on = farm::power(farm::Feed::DeepC); farm::power(farm::Feed::DeepC, !on); D.flickT = on ? 1.1f + 1.6f * us[0].rng.f() : .12f + .3f * us[0].rng.f(); } }   // the lamps stutter: one sees them come in jerks
}
void fight(V3 p, f32 dt) {
    if (!D.stage || D.stage > 3 || D.stageT <= 0) return; answers(p, dt); const f32 ran = STAGE_S[D.stage] - D.stageT; D.stageT -= dt; u32 left = 0, up_ = 0; for (u32 k = 0; k < D.n; k++) { auto& o = D.o[k]; if (!comes(o) || !alive(o)) continue; const bool on = o.mode != Mode::Asleep; up_ += on; left += on && us[o.m].fall == robots::Fall::No; } const u32 most = comesMost();
    if (ran > 3 && D.sent < most && (D.waveT -= dt) <= 0 && up_ < (D.stage == 2 ? (u32)HOOKS_AT_ONCE[hard()] : 2u)) { D.waveT = 4.5f; bool any_ = false; for (u32 k = 0; k < D.n && !any_; k++) { auto& o = D.o[k]; if (!comes(o) || !alive(o) || o.mode != Mode::Asleep) continue; wake(o); D.sent++; any_ = true; } if (!any_) D.sent = u8(most); if (any_ && D.stage == 2 && D.sent == 1) once_(3, "Metal feet on the stair behind the gallery. They do not see you. They listen.", 5); }
    if ((D.callT -= dt) <= 0) { D.callT = D.stage == 2 ? 5.f : 3.f; const V3 at = nearest(p + rnd(0, D.stage == 2 ? 5.f : 2.f), 3); D.last = at; D.alarm = std::max(D.alarm, 30.f); D.lookAt = p; if (D.stage != 2) D.look = std::max(D.look, 4.f); for (u32 k = 0; k < D.n; k++) { auto& o = D.o[k]; if (o.mode != Mode::Up || !alive(o) || o.kind == Kind_::Sentry || ms[o.m].does == Does::Hold || us[o.m].seenAge < 2) continue; if (o.kind == Kind_::Walker) { if (D.stage == 3 && ms[o.m].does != Does::Hunt) { robots::does(o.m, Does::Look); us[o.m].goal = at; us[o.m].stay = 20; ms[o.m].loose = true; } } else if (D.stage != 2 || dist(ms[o.m].p, p) > 9) tell(o, at); /* near him the hooks have to hear for themselves */ } }
    if ((D.sent >= most && !left && ran > 12) || D.stageT <= 0) { // over: it has nobody left to send, or is tired of holding
        D.stageT = 0; D.knock = D.hiss = 0; D.alarm = std::min(D.alarm, 12.f); D.callT = 0; if (D.stage == 3) farm::power(farm::Feed::DeepC, true); sound("creak_metal", ISLAND + V3{0, 2, 0}, 1, .45f); sound("breaker", ISLAND + V3{0, 1.4f, 0}, .7f, .7f); ui::note(D.stage == 1 ? "It is quiet. Its red light has gone down, and the next tray sits loose. Load. Bind what bleeds. It waits for you to begin." : D.stage == 2 ? "Nothing walks any more. Only the water ticks. One more tray, and then the last." : "The lamps come back and stay. It has nobody left to call.", 8); }
}
}
void raise(V3 at, bool sure) {
    D.last = at; if (!sure) { D.look = std::max(D.look, 4.f); D.lookAt = at; return; } if (D.alarm <= 0) { ev::send(Noise{{}, at, 60, Noise::Horn}); sound("horn", at + V3{0, 2, 0}, .7f, .8f); if (!D.knew) { D.knew = true; if (farm::power(farm::Feed::DeepA)) D.above = 14; else ui::note("Something howls down here. The wire to the farm is dead: up there nobody hears it.", 6); } } D.alarm = 75;
}
bool hotBelow() { return D.alarm > 0; } V3 lastBelow() { return D.last; } u32 awake() { return upNow(); } u32 coreStage() { return std::min<u32>(D.stage, 3); }
f32 dread(V3 p) { f32 k = 0; for (u32 i = 0; i < D.n; i++) { auto& o = D.o[i]; if (o.kind == Kind_::Hook && o.mode != Mode::Asleep && alive(o) && std::abs(ms[o.m].p.y - p.y) < 3) k = std::max(k, clampf(1.4f - dist(ms[o.m].p, p) / 20)); } if (auto* v = room("deep.nursery"); v && std::abs(p.y - v->y0) < 2) k = std::max(k, .45f * clampf(1.6f - dist(p, {v->x, p.y, v->z}) / 16)); return clampf(k); }
Core coreState() { return D.stage == 0 ? Core::Cold : D.stage > 3 ? Core::Done : D.stageT > 0 ? Core::Wait : Core::Open; }
void coreTorn(V3 at) {
    if (D.stage > 3 || (D.stage && D.stageT > 0)) return; D.stage++; fx::burst({fx::Sparks, at, {0, .5f, 0}, 1.f + .3f * f32(D.stage)}); if (D.stage > 3) return;
    D.stageT = STAGE_S[D.stage]; D.sent = 0; D.waveT = 0; D.callT = 0; D.knockT = 8; D.hissT = 9; D.flickT = 2; D.knock = D.hiss = 0; ev::send(Noise{W.player, at, 60, Noise::Machine}); sound("horn", at + V3{0, 2, 0}, 1, .6f); raise(at, true); D.alarm = 90; if (D.stage == 2) farm::power(farm::Feed::DeepC, false); static const char* const SAYS[] = {"pipe.7", "pipe.5", "pipe.6"}; speaks(SAYS[D.stage - 1], player::me().p);
}
void dwellersPlace() {
    D = {}; std::fill(std::begin(whose), std::end(whose), u8(255)); if (!any()) return; waysMake(); static constexpr u8 HOOKS[] = {4, 6, 7, 8}, SENTRIES[] = {1, 2, 2, 3}, DOGS[] = {1, 2, 2, 2}, RIFLES[] = {1, 1, 2, 2}; const u32 h = hard(); auto* v = room("deep.nursery");
    for (u32 k = 0; k < HOOKS[h]; k++) { static constexpr u8 order[] = {5, 2, 6, 1, 4, 3, 7, 0}; char n[20]; snprintf(n, sizeof n, "deep.hook.%u", (u32)order[k]); if (auto* s = farm::spot(n)) add(Kind_::Hook, Type::Hand, s->at, s->yaw, .19f); else if (v) add(Kind_::Hook, Type::Hand, nearest({v->x - 8 + f32(k % 4) * 5.2f, v->y0, v->z + (k < 4 ? -3.6f : 3.6f)}, 4), k < 4 ? 0 : PI, 0); }   // older packs have no hooks for them: they stand between the rows
    add(Kind_::Walker, Type::Hand, nearest({-97, WORKS, 414.6f}, 4), PI, 0); static constexpr V3 post[] = {{-108, DEEPEST, 422}, {-70, DEEPEST, 424}, {-104, DEEPEST, 456}}; for (u32 k = 0; k < SENTRIES[h]; k++) { const V3 p = nearest(post[k], 8); add(Kind_::Sentry, Type::Sentry, p, robots::yawTo(p, {-88, p.y, 439}), 0); }
    for (u32 k = 0; k < DOGS[h]; k++) add(Kind_::Dog, Type::Dog, roomAt("deep.turbine", {k ? 5.f : -5.f, 0, 7}, {-125, DEEPEST, 418}), 0, 0); for (u32 k = 0; k < RIFLES[h]; k++) add(Kind_::Rifle, Type::Hand, roomAt("deep.quarryway", {k ? 9.f : 6.f, 0, 0}, {-125, DEEPEST, 447}), 0, 0);
}
void dwellersStart() { for (u32 k = 0; k < D.n; k++) { auto& o = D.o[k]; if (o.m < ms.size() && (o.kind == Kind_::Walker || o.kind == Kind_::Rifle)) robots::equip(o.m, robots::Carbine); } }   // after robots::armsStart gave out the guns
void dwell(u32 i, f32 dt) {
    if (i >= std::size(whose) || whose[i] >= D.n) return; auto& o = D.o[whose[i]]; auto& m = ms[i]; m.battery = 1; if (m.drive == robots::Drive::Loop) m.drive = robots::Drive::Warden; if (m.sleeps || m.does == Does::Out) return; doors(i); if (us[i].stuck > 4) { us[i].stuck = 0; robots::standAt_(i, nearest(m.p, 3), m.yaw); }
    switch (o.kind) { case Kind_::Walker: walker(o, dt); break; case Kind_::Sentry: sentry(o, dt); break; default: hunter(o, dt); break; }
}
void dwellersStep(bool in_) {
    if (!D.n) return; const f32 dt = W.dt; const auto& P = player::me(); const V3 p = P.p; D.alarm = std::max(0.f, D.alarm - dt); if (D.above >= 0 && (D.above -= dt) < 0) { if (farm::power(farm::Feed::DeepA)) toldAbove(D.last); } if (D.alarm <= 0 && D.knew && D.stage == 0) D.knew = false;
    const bool hot = W.alarm >= Alarm::Hunt; if (hot && !D.wasHot) { D.look = 30; D.lookAt = LIFT + V3{12, 0, 17}; D.stir += .4f; if (!in_ && farm::power(farm::Feed::DeepB) && liftAt() > 1) callLift(1, {}); /* somebody up there wants the lift */ } D.wasHot = hot;
    // nobody below: everybody sleeps, and nothing is worked out
    if (!in_) { D.away += dt; if (D.away > 40) for (u32 k = 0; k < D.n; k++) if (auto& o = D.o[k]; alive(o) && !ms[o.m].sleeps) { rest(o, true); ms[o.m].sleeps = true; } if (D.away > 40 && D.stage && D.stage <= 3) D.stage = 0; return; } D.away = 0;
    const bool low = p.y < WORKS + 4.5f; for (u32 k = 0; k < D.n; k++) { // those who keep watch are up as soon as he is on their side of the rock
        auto& o = D.o[k]; if (o.m >= ms.size()) continue; auto& m = ms[o.m]; if (m.sleeps && (us[o.m].fall != robots::Fall::No || m.does == Does::Out)) { m.sleeps = false; m.warns = m.raised = false; o.mode = Mode::Up; o.up = 0; D.stir += .4f; continue; } if (!alive(o)) continue; if (low && o.mode == Mode::Asleep && (o.kind == Kind_::Walker || o.kind == Kind_::Sentry)) { up(o); m.loose = false; continue; }
        if (o.mode == Mode::Asleep && o.nod > 0 && o.kind == Kind_::Hook) { o.nod -= dt; const f32 u_ = clampf(o.nod / 1.3f); pose(o, o.up, -.7f + .5f * std::sin(u_ * PI), .06f * std::sin(u_ * PI * 2)); if (o.nod <= 0) m.raised = false; }
        else if (o.mode == Mode::Stirs) { o.t += dt; const f32 T = o.kind == Kind_::Hook ? 2.4f : 1.4f, u_ = clampf(o.t / T); m.raised = o.t < T * .55f; m.warns = !m.raised; if (o.kind == Kind_::Hook) pose(o, o.up, mix(-.7f, .05f, smooth(.15f, .8f, u_)), .10f * std::sin(o.t * 5) * u_); if (o.t >= T) { if (o.up > .02f) { o.mode = Mode::Drops; o.t = 0; } else up(o); } }
        else if (o.mode == Mode::Drops) { o.t += dt; const f32 y = o.up - 4.9f * o.t * o.t; if (y > 0) pose(o, y, .05f, 0); else { up(o); ev::send(Noise{m.id, m.p, 24, Noise::Fall}); sound("hit_metal", m.p, .8f, .6f); fx::burst({fx::Dust, m.p, {0, 1, 0}, .5f}); tell(o, nearest(p + rnd(o.m, 5), 3)); if (upNow() == 1 && D.stage == 0) ui::note("It cannot see you. It listens.", 5); } }
    }
    if (P.dead) return; arouse(p, dt); if (low) hall(p, dt); fight(p, dt);
}
void dwellersSave(Out& o) { o.put((u32)sizeof(State)); o.put(D); }
void dwellersLoad(In& i) { const u32 n = i.get<u32>(); if (n != sizeof(State)) { i.bad = true; return; } const State s = i.get<State>(); if (i.bad || s.n > MOST) { i.bad = true; return; } D = s; std::fill(std::begin(whose), std::end(whose), u8(255)); for (u32 k = 0; k < D.n; k++) if (D.o[k].m < std::size(whose)) whose[D.o[k].m] = (u8)k; }
}
