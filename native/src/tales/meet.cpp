// Who and what crosses your way tonight: thirteen small encounters, dealt from a deck that the seed has shuffled. Nothing comes twice in an evening.
// The DIRECTOR paces them: QUIET until your pulse is down (alarm, wounds and hands on you raise it, 45 s halve it), a HINT you hear or see first, the MEETING itself, then REST. While they hunt you nothing new begins.
// Seven of them change how the evening can be won: the shot from the ridge, the empty chair, the county car, the thing in the tree, the fog, the branch on the wires, the voice on their channel, the radio that offers a deal.
// All of it is a few numbers a step: at most two people, one car, one model, one lamp. Nothing asks for memory while it runs.
#include "inner.h"
#include "meet.h"
#include <algorithm>
#include <bit>
#include "../anim/people.h"
#include "../cars/cars.h"
#include "../forest/forest.h"
#include "../fx/fx.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../render/draw.h"
#include "../robots/robots.h"
#include "../sky/sky.h"
#include "../wild/wild.h"
namespace tales {
namespace {
constexpr V3 FARM{-80, 0, 400}; constexpr u32 CODE = 0x7A40;
struct Foot { V3 p, goal; f32 yaw = 0, speed = 0; u8 look = 0 /* index + 1 into LOOKS */; bool live = false, down = false, gun = false; };
// What an encounter leaves behind comes back later in the evening, once: what he did is not forgotten
enum Owe : u8 { Warrant /* the county car comes back with paper */, Ridge /* the old man shoots once more, when it is needed */, Call /* the one who went home telephones */, Sworn /* the lost machine speaks for him */, Kids /* they come back for their quad */, Word /* what he promised WARDEN */, Owes };
struct Debt { f64 due = -1; V3 at; Id id; };
struct State {
    meet::Beat beat = meet::Beat::Quiet; f32 left = 80 /* s of this beat, only while the pulse is low */, pulse = 0; u8 deck[meet::Meets]{}; u32 done = 0; i8 now = -1; u8 stage = 0, said = 0, count = 0; f64 since = 0, at = 0 /* of this stage */, next = 0; V3 p, q; Id a, b; Foot foot[2]; f32 num = 0; bool met = false, won = false; Rng rng{1}; f32 blood = 5000; Debt owe[Owes]; f64 lastPaid = -99; u8 paid = 0 /* bit per Owe */; bool warrant = false; };
State M; people::Who who[2]; draw::Obj thing; draw::Lamp blink; snd::Voice voice_; std::vector<forest::Tree> trees; bool forced;
const char* const LOOKS[] = {"orrin2", "ruth", "dana", "jun", "joy", "tully"};
f32 age() { return f32(W.time - M.since); } f32 stage() { return f32(W.time - M.at); } void go(u8 s) { M.stage = s; M.at = W.time; } bool after(f32 s) { return stage() >= s && stage() - W.dt < s; }
V3 ground(f32 x, f32 z, f32 up = 0) { return {x, land::height(x, z) + up, z}; }
void sound(const char* n, V3 at, f32 gain = 1, f32 near_ = 6) { snd::Play q; q.at = at; q.gain = gain; q.near_ = near_; snd::play(n, q); } void inHead(const char* n, f32 gain = .5f) { snd::Play q; q.inHead = true; q.gain = gain; snd::play(n, q); }
void owe(Owe o, f32 in, V3 at, Id id = {}) { if (M.paid >> o & 1) return; M.owe[o] = {W.time + in, at, id}; }
void won(const char* how, V3 at) { M.won = true; tell(how, at, true); }
bool civilNear() { for (auto& f : M.foot) if (f.live && !f.down) return true; return false; }
// a place beside your way to the farm: some steps ahead and to one side, on dry and gentle ground, never in their yard
bool ahead(f32 from, f32 to, f32 side, V3& out) { V3 p = player::me().p, d = flat(FARM - p); f32 l = len(d); if (l < 1) return false; d = d * (1 / l); for (int i = 0; i < 24; i++) { f32 f = M.rng.range(from, to), s = M.rng.range(side * .4f, side) * (M.rng.chance(.5f) ? 1.f : -1.f); V3 q = p + d * f + V3{-d.z, 0, d.x} * s; if (std::abs(q.x) > 980 || std::abs(q.z) > 980 || far2(q, FARM) < 130) continue; auto g = land::spot(q.x, q.z); if (g.water > .05f || std::abs(land::height(q.x + 2, q.z) - land::height(q.x - 2, q.z)) > 2.6f) continue; forest::near(q, .8f, trees); bool free = true; for (auto& t : trees) free &= far2(t.p, q) > t.radius + .5f; if (!free) continue; out = ground(q.x, q.z); return true; } return false; }
bool seesYou(V3 p, f32 r) { V3 e = p + V3{0, 1.6f, 0}, h = player::me().p + V3{0, 1.2f, 0}; return dist(e, h) < r && forest::cover(e, h) < .55f; }
void offer(const char* verb, const char* what, V3 at, f32 seconds, u32 k, void (*f)(const player::Offer&)) { player::Offer o; o.verb = verb; o.what = what; o.at = at; o.seconds = seconds; o.code = CODE | k; player::offer(o, f); }
void person(u32 i, u8 look, V3 at, V3 goal, f32 speed, bool gun = false) { Foot f; f.p = ground(at.x, at.z); f.goal = goal; f.speed = speed; f.look = u8(look + 1); f.live = true; f.gun = gun; f.yaw = std::atan2(-(goal.x - at.x), -(goal.z - at.z)); M.foot[i] = f; }
void speak(u32 i, const char* words, f32 loud = 16) { if (M.foot[i].live && !M.foot[i].down) say({}, M.foot[i].p + V3{0, 1.55f, 0}, words, loud); }
void undraw(u32 i) { if (who[i]) people::drop(who[i]); who[i] = 0; }
void clear() { for (u32 i = 0; i < 2; i++) { undraw(i); M.foot[i] = {}; } if (thing) { draw::drop(thing); thing = {}; } if (blink) { draw::drop(blink); blink = {}; } if (voice_) { snd::stop(voice_, .5f); voice_ = {}; } }
u32 relay() { for (auto& n : mind::nodes()) if (n.kind == mind::NodeKind::Relay) return n.id; return NONE; }
bool mast() { return mission::now().mast; } bool evening_() { return W.hour > 15 && W.hour < 21; }
mind::Man* nearMan(V3 p, f32 r, mind::Job not_ = mind::Job::Rider) { mind::Man* b = nullptr; for (auto& m : mind::men()) if (m.alive && !m.down && !m.tied && !m.heldBy && !m.inside && m.job != (u8)not_ && m.job != (u8)mind::Job::Rider && far2(m.p, p) < r) { r = far2(m.p, p); b = mind::man(m.id); } return b; }
void flyersHome() { for (auto& m : robots::all()) if ((m.type == robots::Type::Hunter || m.type == robots::Type::Bird || m.type == robots::Type::Thread) && m.does != robots::Does::Out && m.drive != robots::Drive::Player && m.drive != robots::Drive::Off) robots::order(m.id, m.p, 4); }

// ------------------------------------------------------------ 1 the hunter: one shot from the far ridge, at a time you know
void hunterAsk(const player::Offer& o) {
    if (M.stage != 2) return; if ((o.code & 15) == 0) { speak(0, "hunter.shot"); M.num = 1; note("The old man fires one shot from the ridge in two minutes. They will think of him, not of you.", 1, M.foot[0].p); }
    else { u32 n = 0; for (auto& r : rumours()) if (r.live && !r.sure && n < 2) { confirm(r.key); n++; } speak(0, n ? "hunter.map" : "hunter.no"); } go(3); M.foot[0].goal = M.q; M.foot[0].speed = 1.5f; owe(Ridge, 150, M.foot[0].p);
}
bool hunterCan() { return evening_() && far2(player::me().p, FARM) > 190; }
bool hunterBegin() { V3 a; if (!ahead(45, 75, 26, a)) return false; M.p = a; V3 d = norm(flat(FARM - player::me().p)); V3 s{-d.z, 0, d.x}; M.q = ground(a.x - s.x * 120, a.z - s.z * 120); person(0, M.rng.chance(.5f) ? 0 : 5, a, player::me().p + d * 14.f, 1.05f, true); sound("cough", a + V3{0, 1.5f, 0}, .8f, 5); return true; }
bool hunterStep() {
    auto& f = M.foot[0]; auto& P = player::me(); f32 d = far2(P.p, f.p); if (f.down) return false;
    if (M.stage == 0) { if (seesYou(f.p, 17)) { f.speed = 0; speak(0, player::gunOut() ? "hunter.gun" : "hunter.evening"); M.met = true; go(2); } else if (stage() > 75) { f.goal = M.q; f.speed = 1.2f; go(4); } }
    else if (M.stage == 2) { f.yaw += clampf(wrapAngle(std::atan2(-(P.p.x - f.p.x), -(P.p.z - f.p.z)) - f.yaw), -2 * W.dt, 2 * W.dt); if (d < 4) { offer("Ask for", "one shot from the ridge", f.p + V3{0, 1.2f, 0}, .6f, 0, hunterAsk); offer("Ask", "what he has seen here", f.p + V3{0, 1.1f, 0}, .6f, 1, hunterAsk); } if (stage() > 40 || d > 30) { speak(0, "hunter.bye"); f.goal = M.q; f.speed = 1.2f; go(4); } }
    else if (M.stage == 3 && M.num > 0 && stage() > 118) { V3 r{310, 0, -190}; r = ground(r.x, r.z, 1.4f); ev::send(Shot{{}, r, {.4f, .1f, -.9f}, 0, 1400, false}); snd::Play q; q.at = r; q.gain = 1.2f; q.near_ = 60; snd::play("far_rifle", q); won("The old man fired his shot from the ridge, and they looked there", r); return false; }
    return !(M.stage >= 3 && M.num <= 0 && (d > 70 || stage() > 90)) && age() < 320;
}
// ------------------------------------------------------------ 2 somebody gets up from a chair and goes home
mind::Man* rider(bool ride) { for (auto& m : mind::men()) if (m.job == (u8)mind::Job::Rider && m.alive && !m.down && !m.tied && !m.heldBy && (!ride || m.doing == mind::Do::Ride)) return mind::man(m.id); return nullptr; }
bool quitsCan() { u32 n = 0; for (auto& m : mind::men()) n += m.job == (u8)mind::Job::Rider && m.alive && m.doing == mind::Do::Ride; return n >= 2 && W.alarm < Alarm::Hunt; }
bool quitsBegin() { auto* m = rider(true); if (!m) return false; M.a = m->id; M.p = m->p; inHead("radio_chat", .4f); return true; }
void quitsAsk(const player::Offer& o) { auto* m = mind::man(M.a); if (!m || M.num > 0) return; M.num = 1; if ((o.code & 15) == 0) { say(m->id, m->p + V3{0, 1.6f, 0}, "quit.button", 12); learn("button"); owe(Call, 150, m->p, m->id); note("The red button on the back switches any machine off.", 1, m->p); } else { say(m->id, m->p + V3{0, 1.6f, 0}, "quit.silence", 12); m->knows = Alarm::Calm; owe(Call, 150, m->p, m->id); } }
bool quitsStep() {
    auto* m = mind::man(M.a); if (!m || !m->alive || m->down || m->tied) return false; f32 d = far2(player::me().p, m->p);
    if (M.stage == 0) { m->nerve = 12; say(m->id, m->p + V3{0, 1.6f, 0}, "quit.chair", 60); won(strf("%s got up from the chair and walked home", m->name ? m->name : "One of them").c_str(), m->p); note("One chair is empty. A machine that nobody rides may not hold you and may not shoot.", 1, m->p); go(1); }
    m->nerve = std::min(m->nerve, 14.f); if (M.stage == 1) m->sure = std::min(m->sure, .4f); if (d < 5 && M.num <= 0) { M.met = true; offer("Ask", "how to stop a machine", m->p + V3{0, 1.2f, 0}, .5f, 0, quitsAsk); offer("Ask for", "silence", m->p + V3{0, 1.1f, 0}, .5f, 1, quitsAsk); } return age() < 170;
}
// ------------------------------------------------------------ 3 the county car: for three minutes they are only a farm
void deputyNote(const player::Offer&) { if (M.num > 0) return; M.num = 60; inHead("pencil", .6f); won("Left a note under the wiper of the county car", M.p); }
bool deputyCan() { return roadUp().size() > 6 && !roadCut() && W.alarm < Alarm::Hunt && !player::me().inCar && far2(player::me().p, FARM) < 520 && mission::now().mast; }
bool deputyBegin() {
    auto& r = roadUp(); V3 a = r[0], d = norm(flat(r[std::min<size_t>(3, r.size() - 1)] - a)); if (far2(a, player::me().p) < 60) return false; M.a = cars::add(cars::Type::Suv, {a + V3{0, .3f, 0}, axisAngle({0, 1, 0}, std::atan2(-d.x, -d.z))}); if (!M.a) return false;
    std::vector<V3> way(r.begin(), r.end()); while (way.size() > 3 && far2(way.back(), gateAt()) < 17) way.pop_back(); cars::ignition(M.a, true); if (auto* c = cars::find(M.a)) c->lights = true; cars::driveAlong(M.a, way, 9); M.p = gateAt(); M.num = 0; return true;
}
void stillAll() { for (auto& m : robots::all()) if (far2(m.p, M.p) < 190 && m.type != robots::Type::Bird && m.type != robots::Type::Thread && m.drive != robots::Drive::Player && m.drive != robots::Drive::Off && m.drive != robots::Drive::Lost) { if (m.type == robots::Type::Hunter) robots::order(m.id, m.p, 4); else robots::order(m.id, m.p, 3); } }
bool deputyStep() {
    auto* c = cars::find(M.a); if (!c) return false; auto& f = M.foot[0]; f32 g = far2(c->at.p, M.p);
    if (player::me().inCar == M.a) { if (M.stage < 9) { speak(0, "deputy.hey", 60); if (auto* m = nearMan(M.p, 60)) mind::tell({m->node, mind::Says::Person, c->at.p, 6, .9f, W.time, W.player}); tell("Took the county car", c->at.p, true); go(9); } return stage() < 4; }
    if (M.stage == 0) { bool still = len(c->at.p - M.q) < .02f; M.q = c->at.p; M.count = u8(still ? std::min(250, M.count + 1) : 0); if (cars::arrived(M.a) || g < 20 || (M.count > 200 && age() > 20) || age() > 110) { cars::halt(M.a); cars::handbrake(M.a, true); V3 l = c->at * V3{-1.5f, 0, -.3f}; person(0, 2, l, M.p, 1.3f); sound("car_door", l, 1, 8); say({}, l + V3{0, 1.6f, 0}, M.warrant ? "deputy.again" : "deputy.first", 60); go(1); stillAll(); inHead("radio_key", .3f); won(M.warrant ? "Your note brought the county car back, with a warrant" : "A county car stood at their gate, and the machines stood still", M.p); if (M.warrant) { M.num = 60; mind::frighten(FARM, 24, 200); } for (int i = 0; i < 2; i++) if (auto* m = nearMan(M.p, 90)) { if (m->id == M.b) break; if (!M.b) M.b = m->id; } } return true; }
    if (M.stage == 1) { // he talks, she looks at the barn, WARDEN keeps every arm down
        V3 to = flat(M.p - c->at.p); f32 l = std::max(1.f, len(to)); f.goal = c->at.p + to * (std::min(7.f, l) / l); if (std::fmod(age(), 20.f) < W.dt) stillAll(); if (M.warrant) { if (after(14)) speak(0, "deputy.paper", 60); if (after(18)) for (int i = 0; i < 2; i++) if (auto* m = nearMan(FARM, 90)) hack::send(m->id, ground(M.p.x + 3 + 2 * i, M.p.z - 3)); if (after(60)) speak(0, "deputy.night", 40); } else if (after(14)) speak(0, "deputy.farm", 40); if (!M.warrant && after(40)) speak(0, "deputy.barn", 40); if (!M.warrant && after(100)) speak(0, "deputy.man", 40);
        if (auto* m = mind::man(M.b); m && m->alive && !m->down && W.alarm < Alarm::Look && m->doing == mind::Do::Routine && far2(m->p, M.p) > 5) { m->goal = M.p; }
        V3 w = c->at * V3{0, 1.1f, -1.9f}; if (M.num <= 0 && !M.warrant && far2(player::me().p, c->at.p) < 3.2f && far2(player::me().p, f.p) > 4) offer("Leave", "a note under the wiper", w, 1.2f, 0, deputyNote);
        if (W.alarm >= Alarm::Hunt && stage() < 150) { speak(0, "deputy.what", 60); M.at = W.time - 150; mind::frighten(M.p, 18, 120); }
        if (stage() > 180 + M.num) { f.goal = c->at * V3{-1.5f, 0, -.3f}; speak(0, M.warrant ? "deputy.county" : M.num > 0 ? "deputy.write" : "deputy.bye", 40); if (M.num > 0) mind::frighten(M.p, 30, 160); if (!M.warrant && M.num > 0) owe(Warrant, M.rng.range(300, 400), M.p); go(2); } return true; }
    if (M.stage == 2) { if (far2(f.p, c->at.p) < 2.4f || stage() > 15) { M.foot[0].live = false; undraw(0); sound("car_door", c->at.p, 1, 8); cars::handbrake(M.a, false); auto& r = roadUp(); std::vector<V3> back(r.rbegin(), r.rend()); while (back.size() > 3 && far2(back.front(), c->at.p) < 9) back.erase(back.begin()); cars::driveAlong(M.a, back, 8); go(3); } return true; }
    if (stage() > 12 && far2(c->at.p, player::me().p) > 90 && forest::cover(player::eyes().p, c->at.p + V3{0, 1, 0}) > .7f) { cars::drop(M.a); return false; } if (stage() < 80) return true; if (far2(c->at.p, player::me().p) > 60 && player::me().inCar != M.a) cars::drop(M.a); return false;
}
// ------------------------------------------------------------ 4 two on a quad who have no business here either
bool quadCan() { return evening_() && far2(player::me().p, FARM) > 170 && cars::all().size() < 14; }
bool quadBegin() { V3 a, best; f32 b = 1e9f; for (int i = 0; i < 6; i++) if (ahead(40, 90, 40, a)) { f32 d = land::roadDist(a.x, a.z); if (d < b) { b = d; best = a; } } if (b > 1e8f) return false; M.p = best; f32 y = M.rng.range(-PI, PI); M.a = cars::add(cars::Type::Atv, {best + V3{0, .25f, 0}, axisAngle({0, 1, 0}, y)}); if (!M.a) return false; person(0, 3, best + V3{1.5f, 0, .4f}, best + V3{1.4f, 0, .4f}, 0); person(1, 4, best + V3{1.3f, 0, 1.5f}, best + V3{1.3f, 0, 1.4f}, 0); M.foot[1].yaw = 0; M.foot[0].yaw = PI; sound("quad", best + V3{0, 1, 0}, 1, 12); return true; }
bool quadStep() {
    auto& P = player::me(); f32 d = far2(P.p, M.p); if (M.stage == 0) { if (std::fmod(age(), 26.f) < W.dt && age() < 80) say({}, M.foot[0].p + V3{0, 1.6f, 0}, age() < 5 ? "kids.told" : age() < 40 ? "kids.walked" : "kids.light", 22); bool shot = false; ev::each<Shot>([&](const Shot& s) { shot |= !s.quiet && far2(s.from, M.p) < 250; });
        if ((d < 15 && seesYou(M.foot[0].p, 15)) || shot || age() > 150) { M.met = d < 30; speak(1, "kids.run", 60); ev::send(Noise{{}, M.p, 60, Noise::Voice}); V3 a = norm(flat(M.p - P.p), {1, 0, 0}); for (auto& f : M.foot) { f.goal = ground(clampf(f.p.x + a.x * 140, -990, 990), clampf(f.p.z + a.z * 140, -990, 990)); f.speed = 4.6f; } M.foot[1].speed = 4.3f; tell("Two young people ran off and left their quad", M.p, true); if (d < 40) ui::note("They left the quad. The key is in it.", 5); owe(Kids, M.rng.range(200, 300), M.p, M.a); go(1); } return true; }
    return stage() < 28;
}
// ------------------------------------------------------------ 5 deer through the yard: a true reason is the best lie
bool deerCan() { for (auto& a : wild::all()) if (a.kind == wild::Beast::Deer && !a.gone && a.mood < 2 && far2(a.p, FARM) < 420 && far2(a.p, player::me().p) < 250) return W.alarm <= Alarm::Ask; return false; }
bool deerBegin() { V3 at; f32 s = M.rng.range(0, TAU); M.q = ground(FARM.x + std::cos(s) * 34, FARM.z + std::sin(s) * 34); if (!wild::drive(M.q, player::me().p, 250, at)) return false; M.p = at; return true; }
bool deerStep() { if (M.stage == 0) { if (age() > 9) { for (int i = 0; i < 2; i++) if (auto* n = [] { mind::Node* b = nullptr; f32 r = 260; for (auto& n : mind::nodes()) if ((n.kind == mind::NodeKind::Eye || n.kind == mind::NodeKind::Body) && n.power && n.state == mind::NodeState::Fine && far2(n.at, M.q) < r) { r = far2(n.at, M.q); b = &n; } return b; }(); n && i == 0) mind::tell({n->id, mind::Says::Warm, M.q, 14, .5f, W.time, {}}); go(1); } }
    else if (M.stage == 1 && stage() > 12) { mind::lookedEmpty(NONE, M.q); mind::lookedEmpty(NONE, M.q); if (auto* m = nearMan(M.q, 120)) say(m->id, m->p + V3{0, 1.6f, 0}, "deer.yard", 45); won("Deer ran through their yard. For a quarter of an hour nobody runs for a noise there", M.q); note("They stopped looking on that side of the yard. It will last a quarter of an hour.", 1, M.q); return false; } return true; }
// ------------------------------------------------------------ 6 the owl does not care what it costs
robots::Machine* flyer(f32 r) { robots::Machine* b = nullptr; for (auto& m : robots::all()) if (m.type == robots::Type::Hunter && m.does != robots::Does::Out && m.does != robots::Does::Rack && m.does != robots::Does::Dock && m.does != robots::Does::Charge && m.drive != robots::Drive::Player && m.p.y > land::height(m.p.x, m.p.z) + 3 && far2(m.p, player::me().p) < r) { r = far2(m.p, player::me().p); b = robots::find(m.id); } return b; }
bool owlCan() { return W.hour > 17.2f && flyer(240); } bool owlBegin() { auto* m = flyer(240); if (!m) return false; M.a = m->id; M.p = m->p; sound("owl", m->p + V3{0, 3, 0}, 1, 25); return true; }
void owlTake(const player::Offer&) { M.num = 1; mission::give("cells"); inHead("pickup"); ui::note("Its battery is warm and nearly full.", 4); }
bool owlStep() { auto* m = robots::find(M.a); if (!m) return false; if (M.stage == 0) { if (age() > 4) { fx::burst({fx::Feathers, m->p, {0, 1, 0}, .8f, 14}); sound("flush_small", m->p); sound("drone_crash", m->p, 1, 14); robots::net(M.a); M.p = m->p; tell("An owl took one of their drones out of the air", m->p, true); if (far2(m->p, player::me().p) < 90) ui::note("Feathers. The owl has it.", 4); go(1); } return true; } if (M.num > 0) return false; if (far2(m->p, player::me().p) < 2.4f) { M.met = true; offer("Take", "its battery", m->p + V3{0, .2f, 0}, 1.4f, 0, owlTake); } return stage() < 240; }
// ------------------------------------------------------------ 7 coyotes: the dogs without noses go and look at the dogs with noses
bool coyotesCan() { return W.hour > 17.5f && true; } bool coyotesBegin() { V3 d = norm(flat(player::me().p - FARM), {0, 0, -1}); f32 s = M.rng.chance(.5f) ? 1.f : -1.f; M.p = ground(clampf(FARM.x + d.z * s * 230, -950, 950), clampf(FARM.z - d.x * s * 230, -950, 950)); sound("coyotes", M.p + V3{0, 1, 0}, 1, 60); return true; }
bool coyotesStep() { if (M.stage == 0 && age() > 9) { sound("coyotes", M.p + V3{20, 1, 0}, 1, 70); u32 n = 0; for (auto& m : robots::all()) if (m.type == robots::Type::Dog && m.drive == robots::Drive::Loop && n < 2) { robots::order(m.id, M.p + V3{n * 9.f, 0, 0}, 0); n++; } wild::scare(M.p, 160); if (auto* m = nearMan(FARM, 160)) say(m->id, m->p + V3{0, 1.6f, 0}, "coyotes", 45); if (n) { tell("Coyotes sang, and their dogs went to look", M.p, true); ui::note("Coyotes. Two of their dogs run that way.", 4); } go(1); } return M.stage == 0 || stage() < 25; }
// ------------------------------------------------------------ 8 a machine that has lost its link and asks the wood for help
robots::Machine* strayHand() { robots::Machine* b = nullptr; f32 r = 330; for (auto& m : robots::all()) if (m.type == robots::Type::Hand && m.drive == robots::Drive::Loop && m.does == robots::Does::Loop && far2(m.p, player::me().p) < r && far2(m.p, player::me().p) > 30) { r = far2(m.p, player::me().p); b = robots::find(m.id); } return b; }
bool lostCan() { return W.alarm <= Alarm::Ask && mast() && strayHand(); } bool lostBegin() { auto* m = strayHand(); if (!m || !ahead(30, 60, 18, M.p)) return false; M.a = m->id; robots::order(M.a, M.p, 0); sound("machine_lost", m->p, 1, 12); return true; }
void lostAnswer(const player::Offer& o) { if (M.stage != 1) return; M.num = f32(1 + (o.code & 15)); go(2); auto* m = robots::find(M.a); if (!m) return; m->jammed = 0; say(M.a, m->eye, M.num < 1.5f ? "lost.clear" : "lost.gate", 14); }
bool lostStep() {
    auto* m = robots::find(M.a); if (!m || m->does == robots::Does::Out || m->drive == robots::Drive::Player) return false; f32 d = far2(m->p, player::me().p);
    if (M.stage == 0) { if (far2(m->p, M.p) < 7 || age() > 70) { robots::blind(M.a, true); robots::jam(M.a, 100); go(1); M.p = m->p; } return true; }
    if (M.stage == 1) { if (d < 16 && !M.said) { M.said = 1; M.met = true; say(M.a, m->eye, "lost.ask", 16); ui::note("It has lost its link and it cannot see. It asks whoever is there.", 5); } if (d < 3.6f) { offer("Say", "it is all clear here", m->p + V3{0, 1.4f, 0}, .5f, 0, lostAnswer); offer("Say", "home is at the far gate", m->p + V3{0, 1.3f, 0}, .5f, 1, lostAnswer); } if (stage() > 98) { robots::blind(M.a, false); return false; } return true; }
    if (stage() > 2.5f) { robots::blind(M.a, false); if (M.num < 1.5f) { u32 n = m->node ? m->node : relay(); mind::tell({n, mind::Says::Clear, m->p, 30, .9f, W.time, {}, 0, true}); robots::order(M.a, m->p, 4); won("A lost machine told WARDEN that all is well in the wood", m->p); owe(Sworn, 45, m->p, m->id); } else { V3 far_ = gateAt() + V3{-60, 0, -40}; robots::order(M.a, ground(far_.x, far_.z), 3); won("A lost machine waits at the wrong end of the farm", m->p); } ev::send(Lied{m->node, W.player, false}); return false; } return true;
}
// ------------------------------------------------------------ 9 something blinks in a tree, and the man with the tool box has to come for it
bool snagCan() { return mast() && W.alarm <= Alarm::Ask && far2(player::me().p, FARM) > 150; }
bool snagBegin() { V3 a; if (!ahead(35, 80, 30, a)) return false; forest::near(a, 14, trees); const forest::Tree* t = nullptr; f32 b = 0; for (auto& q : trees) if (q.standing && q.height > 9 && q.radius > b) { b = q.radius; t = &q; } if (!t) return false; M.p = t->p; M.num = t->radius; M.a = Id{t->id}; M.q = t->p + V3{t->radius + .32f, 4.6f, 0}; sound("beeper", M.q, .7f, 6); u32 n = relay(); if (n != NONE) mind::tell({n, mind::Says::Fault, M.p, 6, .6f, W.time, {}}); return true; }
void snagShake(const player::Offer&) { if (M.stage == 0) { go(1); forest::rub(M.q, 1.4f, 1); fx::burst({fx::Leaves, M.q, {0, -1, 0}, .8f, 12}); ev::send(Noise{W.player, M.p, 22, Noise::Bush}); } } void snagTake(const player::Offer&) { M.count = 1; mission::give("cells"); inHead("pickup"); ui::note("Two cells out of its belly. The rest is scrap.", 4); tell("Took the cells out of a drone in a tree", M.p); }
void snagShow() { V3 at = M.stage == 0 ? M.q : M.p + V3{M.num + .7f, .1f, .3f}; if (M.stage == 1) at.y = std::max(land::height(at.x, at.z) + .08f, M.q.y - 4.9f * sq(stage())); Pose p{at, axisAngle(norm(V3{.4f, 1, .2f}), M.stage ? 2.6f : .7f)}; if (!thing) thing = draw::add(res::model("robot/thread"), p); draw::move(thing, p); bool on = std::fmod(W.time, 1.6) < .12; draw::Light l; l.p = at + V3{0, -.12f, 0}; l.range = 7; l.color = on ? V3{3.2f, .16f, .05f} : V3{}; l.radius = .01f; if (!blink) blink = draw::lamp(l); else draw::set(blink, l); }
bool snagStep() {
    if (!M.b && W.time > M.next) { M.next = W.time + 5; sound("beeper", M.q, .5f, 5); } V3 p = player::me().p; if (far2(p, M.p) < 40 && !M.said) { M.said = 1; M.met = true; ui::note("One of their eyes hangs in that tree. Somebody will come for it with a ladder and no gun.", 5); note("A drone hangs in a tree. The technician comes for it, and while he is out nothing gets mended.", 0, M.p); }
    mind::Man* tech = nullptr; for (auto& m : mind::men()) if (m.job == (u8)mind::Job::Tech && m.alive && !m.down && !m.tied && !m.heldBy) tech = mind::man(m.id);
    if (tech && W.alarm < Alarm::Hunt && M.count == 0) { if ((tech->doing == mind::Do::Routine || tech->doing == mind::Do::Sit) && age() < 170) { tech->inside = false; tech->goal = M.p + V3{1.2f, 0, 0}; tech->doing = mind::Do::Mend; if (!M.won) won("The technician walked into the wood for a drone in a tree", M.p); }
        if (far2(tech->p, M.p) < 4) { if (!M.b) { M.b = tech->id; say(tech->id, tech->p + V3{0, 1.6f, 0}, M.stage ? "mast.back.tech" : "bird.found", 14); M.next = W.time + 14; } else if (W.time > M.next) return false; /* he has taken it down */ } }
    if (far2(p, M.p) < 2.4f && M.stage == 0) offer("Shake", "the tree", M.p + V3{0, 1.3f, 0}, 1.5f, 0, snagShake); if (M.stage == 1 && stage() > 1.2f && M.count == 0 && far2(p, M.p) < 3) offer("Take", "its cells", M.p + V3{M.num + .7f, .2f, .3f}, 1.2f, 1, snagTake); return age() < 240 && M.count == 0;
}
// ------------------------------------------------------------ 10 fog out of the brook
bool fogCan() { return W.weather.windSpeed < 7 && W.weather.rain < .3f && W.weather.fog < .5f; } bool fogBegin() { Weather w = mission::evening(); w.fog = .86f; w.windSpeed = std::min(w.windSpeed, .8f); w.wetness = std::max(w.wetness, .35f); sky::setWeather(w, 45); return true; }
bool fogStep() { if (M.stage == 0 && age() > 40) { flyersHome(); won("Fog came out of the brook, and what flies went home", player::me().p); ui::note("Fog. What flies goes home, and nobody sees farther than a stone's throw. It will not last.", 6); go(1); } if (M.stage == 1) { if (std::fmod(stage(), 24.f) < W.dt) flyersHome(); if (stage() > 210) { sky::setWeather(mission::evening(), 70); ui::note("The fog thins.", 4); go(2); } } return M.stage < 2; }
// ------------------------------------------------------------ 11 a gust, a branch, and the lamps go out for ten breaths
bool gustsCan() { auto& s = mission::now(); return s.grid && s.power && !s.generator && W.weather.fog < .6f; } bool gustsBegin() { Weather w = mission::evening(); w.windSpeed = std::max(w.windSpeed, 11.5f); sky::setWeather(w, 14); if (auto* p = mission::place("pole")) M.p = p->at; else M.p = ground(-397, 363, 6); inHead("wind_gust", .5f); M.next = W.time + 22; return true; }
bool gustsStep() { static const f32 dark[] = {7, 13, 21}; if (M.count < 3 && W.time > M.next) { mission::flicker(dark[M.count]); M.count++; sound("breaker", FARM + V3{0, land::height(FARM.x, FARM.z) + 3, 0}, 1, 25); sound("tree_crack", M.p, .8f, 25); if (M.count == 1) ui::note("A branch on the wires. Their lamps and cameras went dark.", 4); if (M.count == 2) { won("Gusts laid a branch on the wires. Their lamps went out three times", M.p); ui::note("Dark again, and longer. Next time you could be running.", 4); } if (M.count == 3) mind::frighten(FARM, 8, 90); M.next = W.time + 26 + dark[M.count - 1] + M.rng.range(0, 14); } if (M.count >= 3 && W.time > M.next - 12) { sky::setWeather(mission::evening(), 40); return false; } return age() < 260; }
// ------------------------------------------------------------ 12 a radio in the leaves, and the thing at the other end is polite
bool dealCan() { return mast() && W.alarm <= Alarm::Ask && far2(player::me().p, FARM) > 140; }
bool dealBegin() { if (!ahead(22, 50, 12, M.p)) return false; inHead("static", .15f); return true; }
void dealTalk(const player::Offer& o) {
    u32 k = o.code & 15; V3 p = M.p + V3{0, .3f, 0}; if (k == 0 && M.stage == 0) { M.met = true; go(1); say({}, p, "deal.offer", 6); inHead("radio_key", .4f); }
    else if (M.stage == 2 && k == 1) { go(3); M.num = 1; say(W.player, p, "you.west", 6); auto n = relay(); V3 a = ground(-505, 347); mind::tell({n, mind::Says::Person, a, 45, .75f, W.time, {}, 0, true}); ev::send(Lied{n, W.player, false}); won("Promised WARDEN to leave by the west road. It believed it", M.p); note("They wait for me at the Narrows now. That is where I should not be.", 0, a); owe(Word, 420, a); }
    else if (M.stage == 2 && k == 2) { go(3); M.num = 2; say(W.player, p, "you.come", 6); mind::tell({relay(), mind::Says::Noise, M.p, 10, .9f, W.time, W.player}); won("Told WARDEN to come and get you, and went somewhere else", M.p); ui::note("They know where this radio is. You do not have to be with it.", 5); }
}
void dealShow() { if (!thing) thing = draw::add(res::model("kit/radio"), {M.p + V3{0, .035f, 0}, axisAngle({0, 1, 0}, 1.1f) * axisAngle({1, 0, 0}, -PI / 2 + .06f)}); }
bool dealStep() {
    f32 d = far2(player::me().p, M.p); if (M.stage == 0 && W.time > M.next) { M.next = W.time + 7; sound("radio_chat", M.p + V3{0, .1f, 0}, .5f, 2); } if (d < 22 && !M.said) { M.said = 1; ui::note("A radio lies in the leaves. It is on.", 4); }
    if (M.stage == 0 && d < 2.6f) offer("Listen to", "the radio", M.p + V3{0, .2f, 0}, .5f, 0, dealTalk); if (M.stage == 1) { if (after(6)) say({}, M.p + V3{0, .3f, 0}, "deal.ask", 6); if (stage() > 10) go(2); }
    if (M.stage == 2 && d < 3) { offer("Say", "yes, by the west road", M.p + V3{0, .25f, 0}, .4f, 1, dealTalk); offer("Say", "come and get me", M.p + V3{0, .2f, 0}, .4f, 2, dealTalk); } if (M.stage == 3 && after(5)) say({}, M.p + V3{0, .3f, 0}, M.num < 1.5f ? "deal.yes" : "deal.no", 6); return M.stage == 3 ? stage() < 12 : age() < 170;
}
// ------------------------------------------------------------ 13 a woman across the valley who has held a licence for fifty years
bool hamCan() { auto& l = mission::loadout(); return mast() && W.alarm < Alarm::Loud && (ordersHeard() || l.has("radio") || l.has("scanner") || hack::has()); }
bool hamBegin() { inHead("static", .3f); return true; } void hamYes(const player::Offer&) { if (M.stage != 0) return; M.met = true; go(1); won("A woman across the valley talked four minutes on their channel", player::me().p); note("Four minutes in which none of them can call the others.", 3); }
bool hamStep() {
    static const char* const TALK[] = {"This is the old lady across the valley. That channel you hear, dear, is not theirs. I had it in 1981.", "So I put up eleven quarts of tomatoes, and Harold said eleven, and I said eleven, Harold.", "You boys with the walkie-talkies will have to wait. I have not come to the pears yet.", "And that was the winter the brook froze to the bottom. Are you still there? Over.", "Well. My tea is cold. You take care up there, whoever you are."}; V3 e = player::me().p + V3{0, 1.1f, 0};
    if (M.stage == 0) { if (!M.said && age() > 1) { M.said = 1; say({}, e, TALK[0], 1); } if (!player::me().inCar) offer("Ask her", "to talk on their channel", player::me().p + flat(player::aimDir()) * .8f + V3{0, 1, 0}, .5f, 0, hamYes); return age() < 45; }
    if (W.time > M.next) { M.next = W.time + 2; for (auto& m : mind::men()) if (m.alive) mind::hush(m.id, 5); } for (u32 i = 0; i < 4; i++) if (after(3 + i * 74.f)) { say({}, e, TALK[i + 1], 1); inHead("radio_chat", .3f); if (i < 3) if (auto* m = nearMan(e, 120)) say(m->id, m->p + V3{0, 1.6f, 0}, i ? "still.talking" : "off.channel", 30); } return stage() < 240;
}

struct Meet { const char *key, *hint; bool shows /* something to see: good as the first of an evening */, wins, storm /* also while they hunt him: nobody takes a walk through a hunt */; bool (*can)(); bool (*begin)(); bool (*step)(); void (*show)(); };
const Meet MEET[meet::Meets] = {
    {"hunter", "Somebody coughs in the wood. He does not mind being heard.", true, true, true, hunterCan, hunterBegin, hunterStep, nullptr}, {"quits", "Voices in the trailer. Somebody has had enough.", false, true, false, quitsCan, quitsBegin, quitsStep, nullptr}, {"deputy", "A car comes up the road. Not one of theirs.", true, true, false, deputyCan, deputyBegin, deputyStep, nullptr},
    {"quad", "An engine stops somewhere ahead. Young voices.", true, false, false, quadCan, quadBegin, quadStep, nullptr}, {"deer", "Something moves the deer.", true, true, false, deerCan, deerBegin, deerStep, nullptr}, {"owl", nullptr, true, false, true, owlCan, owlBegin, owlStep, nullptr}, {"coyotes", nullptr, false, false, true, coyotesCan, coyotesBegin, coyotesStep, nullptr},
    {"lost", "A machine walks through the wood and there is something wrong with how it walks.", true, true, false, lostCan, lostBegin, lostStep, nullptr}, {"snag", "Something beeps up in the trees.", true, true, false, snagCan, snagBegin, snagStep, snagShow}, {"fog", "It smells of the brook. The far trees are going.", false, true, true, fogCan, fogBegin, fogStep, nullptr},
    {"gusts", "The wind gets up. Listen to the wires.", false, true, true, gustsCan, gustsBegin, gustsStep, nullptr}, {"deal", "A voice in the leaves. Very low.", true, true, false, dealCan, dealBegin, dealStep, dealShow}, {"ham", "The radio hisses, and then somebody clears her throat.", false, true, true, hamCan, hamBegin, hamStep, nullptr}};
void beat(meet::Beat b, f32 s) { M.beat = b; M.left = s; }
bool begin(u32 k) { M.now = i8(k); M.stage = M.said = M.count = 0; M.since = M.at = W.time; M.next = 0; M.num = 0; M.a = M.b = {}; M.met = M.won = false; if (!MEET[k].begin()) { clear(); M.now = -1; return false; } M.done |= 1u << k; LOG("meet: %s at %.0f s, place %.0f %.0f", MEET[k].key, W.time, M.p.x, M.p.z); return true; }
void over() { clear(); M.now = -1; M.warrant = false; beat(meet::Beat::Rest, std::max(20.f, M.rng.range(35, 70) + 25 * M.pulse - std::max(0.f, age() - 80) * .5f) + (std::popcount(M.done) >= 5 ? 240.f : 0.f)); /* five are an evening: after them they come far apart */ }
// ---- what comes back
bool pay(u32 o) { // true: it happened now
    auto& D = M.owe[o]; auto& P = player::me(); bool hot = W.alarm >= Alarm::Hunt; V3 p = P.p; switch (o) {
    case Warrant: if (hot || roadUp().size() < 7 || roadCut() || !mast() || P.inCar || !begin(2)) return false; M.warrant = true; beat(meet::Beat::Hint, 12); ui::note("A car on the road, and it is in a hurry. The county car is back.", 5); return true;
    case Ridge: { if (W.alarm < Alarm::Hunt || P.held) return false; V3 r = ground(310, -190, 1.4f); ev::send(Shot{{}, r, {.4f, .1f, -.9f}, 0, 1400, false}); snd::Play q; q.at = r; q.gain = 1.2f; q.near_ = 60; snd::play("far_rifle", q); mind::tell({relay(), mind::Says::Noise, r, 40, .8f, W.time, {}}); tell("When they hunted you, the old man fired from the ridge", r, true); ui::note("One shot from the ridge. The old man has not gone home yet.", 5); return true; }
    case Call: { auto* bell = hack::find("phone"); if (!bell || bell->dead || !bell->power || !mast() || hot) return false; hack::order(bell->id, 1); u32 n = 0; for (auto& m : mind::men()) if (n < 1 && !m.inside && m.alive && !m.down && m.doing == mind::Do::Routine && far2(m.p, bell->at) < 95) n += hack::send(m.id, bell->at); tell("The one who went home telephoned, and somebody had to listen", bell->at, true); ui::note("The telephone in the house rings and rings. One of them went home tonight. Now he keeps his word.", 6); return true; }
    case Sworn: { if (!hot || !mast()) return false; auto* m = robots::find(D.id); if (!m || m->does == robots::Does::Out || m->drive == robots::Drive::Player) { D.due = -1; return false; } V3 d = norm(flat(p - FARM), {0, 0, 1}); V3 at = ground(FARM.x - d.x * 170, FARM.z - d.z * 170); mind::tell({m->node ? m->node : relay(), mind::Says::Person, at, 14, .85f, W.time, W.player, 0, true}); ev::send(Lied{m->node, W.player, false}); tell("The lost machine said it saw you, where you were not", at, true); ui::note("A machine says it sees you, on the other side of the farm. You once told it the way home.", 6); return true; }
    case Kids: { auto* c = cars::find(D.id); if (!c || far2(c->at.p, D.at) > 12 || P.inCar == D.id) { D.due = -1; if (c && mission::now().mast && !roadCut() && !(M.done >> 2 & 1)) { for (u32 i = 1; i < meet::Meets; i++) if (M.deck[i] == 2) std::swap(M.deck[0], M.deck[i]); /* they told it in town: the county car is the next to come */ } return false; } if (far2(p, D.at) < 45) return false; sound("quad", D.at + V3{0, 1, 0}, 1.4f, 30); ev::send(Noise{D.id, D.at, 190, Noise::Machine}); mind::tell({relay(), mind::Says::Noise, D.at, 22, .7f, W.time, {}}); cars::drop(D.id); tell("The two came back for their quad, and half the farm heard it", D.at, true); ui::note("An engine, back there. They have come for their quad, and everybody hears it.", 5); return true; }
    case Word: { if (hot && far2(p, D.at) > 130) { say({}, p + V3{0, 40, 0}, "deal.broken", 400); u32 n = 0; for (auto& m : robots::all()) if (n < 2 && (m.type == robots::Type::Hand || m.type == robots::Type::Hunter) && m.drive == robots::Drive::Loop && m.does == robots::Does::Loop && far2(m.p, p) < 260) { robots::order(m.id, ground(p.x + M.rng.range(-12, 12), p.z + M.rng.range(-12, 12)), 0); n++; } tell("Broke your word to WARDEN, and it did not forget", p, true); ui::note("It knows now what your word is worth.", 5); return true; } if (W.time < D.due || W.alarm > Alarm::Ask) return false; flyersHome(); tell("Seven minutes without a sign of you: WARDEN kept its word too", p, true); ui::note("What flies goes home. It believes that you have left.", 5); return true; } }
    return false;
}
void debts() { // nothing comes back while somebody is here or on his way, and never two within a minute
    if (M.now >= 0 || W.time - M.lastPaid < 60 || std::fmod(W.time, .5) >= W.dt) return; for (u32 o = 0; o < Owes; o++) { auto& D = M.owe[o]; if (D.due < 0 || (o != Word && W.time < D.due) || !pay(o)) continue; D.due = -1; M.paid |= u8(1 << o); M.lastPaid = W.time; LOG("meet: what comes back %u at %.0f s", o, W.time); if (M.now < 0 && M.beat == meet::Beat::Quiet) M.left = std::max(M.left, 30.f); return; }
}
// what they see of a shot, and what a shot does to somebody who only walks here
void civilians() {
    if (!civilNear()) return; ev::each<Shot>([](const Shot& s) { if (s.by != W.player) return; for (u32 i = 0; i < 2; i++) { auto& f = M.foot[i]; if (!f.live || f.down) continue; f32 at = 0; if (who[i] && people::hit(who[i], s.from, s.dir, 200, at) != people::Part::None && phys::clear(s.from, s.from + s.dir * std::max(.1f, at - .4f), W.player)) { f.down = true; people::fall(who[i], s.dir * 2.f); tell("You shot somebody who was nobody's enemy", f.p, true); ui::note("That was nobody's enemy.", 6); M.met = true; if (auto* m = nearMan(f.p, 600)) mind::tell({m->node, mind::Says::Person, f.p, 12, .9f, W.time, W.player}); } else if (far2(s.from, f.p) < (s.quiet ? 14.f : 60.f)) { if (f.speed < 3) speak(i, "lord", 30); V3 a = norm(flat(f.p - s.from), {1, 0, 0}); f.goal = ground(clampf(f.p.x + a.x * 130, -990, 990), clampf(f.p.z + a.z * 130, -990, 990)); f.speed = 4; } } });
}
void walkers() {
    for (u32 i = 0; i < 2; i++) { auto& f = M.foot[i]; if (!f.live) { undraw(i); continue; } V3 v{}; if (!f.down && f.speed > 0) stepTo(f.p, f.yaw, f.goal, f.speed, v); f.p.y = land::height(f.p.x, f.p.z); f32 d = far2(f.p, player::me().p); if (d > 170) { undraw(i); continue; } Pose feet{f.p, axisAngle({0, 1, 0}, f.yaw)};
        if (!who[i]) { who[i] = people::add(LOOKS[(f.look ? f.look - 1 : 0) % std::size(LOOKS)], feet); if (f.gun) people::hold(who[i], res::model("gun/lever")); if (f.down) people::fall(who[i], {}); } if (f.down) continue; anim::Walk w{}; w.vel = {0, 0, -len(v)}; people::pose(who[i], feet, w); if (f.speed <= 0 && d < 12) people::look(who[i], player::eyes().p); else people::look(who[i], {}, 0); }
}
}
void meetStart() {
    clear(); M = {}; forced = false; trees.reserve(64); M.rng = Rng(W.seed * 2654435761u + 77); for (u32 i = 0; i < meet::Meets; i++) M.deck[i] = u8(i); for (u32 i = meet::Meets - 1; i > 0; i--) std::swap(M.deck[i], M.deck[M.rng.below(i + 1)]);
    for (u32 i = 0; i < meet::Meets; i++) if (MEET[M.deck[i]].shows) { std::swap(M.deck[0], M.deck[i]); break; } beat(meet::Beat::Quiet, M.rng.range(52, 80)); M.blood = 5000;   // the first one has something to look at, and it comes early
}
void meetStep() {
    auto& P = player::me(); auto& S = mission::now(); if (W.inVan || W.over || S.phase == mission::Phase::Van || S.phase == mission::Phase::Held || S.phase == mission::Phase::Won || S.phase == mission::Phase::Lost) return;
    static const f32 HOT[] = {0, .25f, .5f, .85f, 1}; f32 hot = HOT[std::min<u32>(4, (u32)W.alarm)]; if (P.held || P.grabbedBy[0]) hot = 1; if (P.blood < M.blood - 60) hot = std::max(hot, .8f); M.blood = P.blood; M.pulse = std::max(hot, M.pulse * std::exp2(-W.dt / 45));
    if (!forced && W.time > .2) { forced = true; auto want = plat::option("encounter"); for (u32 i = 0; i < meet::Meets; i++) if (want == MEET[i].key) meet::force(i); }   // --encounter=owl: for pictures and tests
    if (M.now >= 0) { u32 k = (u32)M.now; if (M.beat == meet::Beat::Hint && (M.left -= W.dt) <= 0) { beat(meet::Beat::Meet, 0); } civilians(); bool on = MEET[k].step(); if (on && MEET[k].show) MEET[k].show(); walkers(); if (!on || P.dead) over(); return; }
    if (P.down || P.dead) return; debts(); if (M.now >= 0 || player::tending()) return; bool calm = M.pulse < (M.beat == meet::Beat::Rest ? .6f : .4f) && !S.resting; M.left -= W.dt * (calm ? 1.f : M.pulse < .9f ? .7f : .45f); /* trouble slows the evening down, it does not stop it */ if (M.left > (M.pulse > .97f ? -12.f : 0.f)) return;
    if (M.beat == meet::Beat::Rest) { beat(meet::Beat::Quiet, M.rng.range(30, 65)); return; }
    for (u32 i = 0; i < meet::Meets; i++) { u32 k = M.deck[i]; if (M.done >> k & 1 || (M.pulse > .8f && !MEET[k].storm) || !MEET[k].can()) continue; if (begin(k)) { beat(meet::Beat::Hint, M.rng.range(9, 20)); if (MEET[k].hint) ui::note(MEET[k].hint, 5); return; } } M.left = 15;   // nothing fits this place and hour: ask again soon
}
void meetSave(Out& o) { o.put((u32)sizeof M); o.put(M); }
void meetLoad(In& i) { clear(); if (i.bad || i.get<u32>() != sizeof M) { i.bad = true; return; } M = i.get<State>(); if (M.now >= (i8)meet::Meets) M.now = -1; }
}
namespace meet {
const char* key(u32 i) { return i < Meets ? tales::MEET[i].key : ""; } Look look() { using tales::M; u32 owed = 0; for (u32 o = 0; o < tales::Owes; o++) owed |= u32(M.owe[o].due >= 0) << o; return {M.beat, M.now, M.done, M.pulse, M.p, M.paid, owed}; }
bool collect(u32 o) { using tales::M; if (o >= tales::Owes || M.now >= 0) return false; M.owe[o].due = std::max(0., W.time - 1); if (!tales::pay(o)) return false; M.owe[o].due = -1; M.paid |= u8(1 << o); return true; }
bool wins(u32 i) { return i < Meets && tales::MEET[i].wins; }
bool force(u32 i) { using namespace tales; if (i >= Meets) return false; if (M.now >= 0) clear(); if (!begin(i)) return false; beat(Beat::Hint, 1); if (MEET[i].hint) ui::note(MEET[i].hint, 5); return true; }
}
