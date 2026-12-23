// What WARDEN does about what you did. It thinks aloud: every change of plan is a sentence on the horns, and every plan empties some place to fill another.
//   what is broken      -> where he will go next: two people and a machine wait there         the side you come from, the second time -> somebody stands there
//   an area gone cold    -> everybody stands still and listens; then it lets go and calls them back when they have pressed you for too long
//   long silence         -> one of them has to walk out and look, somewhere: not because it knows, but because it knows nothing
#include "crew.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../tales/gear.h"
namespace mind {
namespace {
enum Aim : u8 { NoAim, AtMast, AtDrive, AtPower, AtExits };
struct PlanState { u32 legs = 0; Aim aim = NoAim; f64 aimAt = -9999; Alarm was = Alarm::Calm; f64 sayPlace = 0, quiet = 0 /* since when nothing happened */, walkAt = 0, recallAt = -999, pairsTill = 0; u8 side[4] = {}; i8 watch = -1; f64 watchTill = 0; f32 press = 0; V3 last; u32 tick = 0, whispers = 0; bool searched = false; f64 officerBack = 0; u8 tricks[gear::Kinds] = {}; } S;
constexpr V3 FARM{-80, YARD, 400};
u32 sideOf(V3 p) { f32 a = std::atan2(p.x - FARM.x, FARM.z - p.z); return a > -.785f && a < .785f ? 0u : a >= .785f && a < 2.356f ? 1u : a <= -.785f && a > -2.356f ? 3u : 2u; }   // north east south west
Man* freeMan(V3 at, f32 most, bool posts) { Man* best = nullptr; f32 bd = most; for (auto& m : crew()) { auto& b = brainOf(m); if (!outside(m) || m.doing != Do::Routine || b.posted || b.mate >= 0 || m.phone || m.job == (u8)Job::Officer || m.job == (u8)Job::Tech || (!posts && m.job == (u8)Job::Gate)) continue; f32 d = dist(flat(m.p), flat(at)); if (d < bd) { bd = d; best = &m; } } return best; }
void sendMachine(V3 at, u32 what) { Id best; f32 bd = 260; for (auto& r : robots::all()) if (r.drive == robots::Drive::Loop && (r.does == robots::Does::Loop || r.does == robots::Does::Guard) && (r.type == robots::Type::Hand || r.type == robots::Type::Dog)) { f32 d = dist(flat(r.p), flat(at)); if (d < bd) { bd = d; best = r.id; } } if (best) orderTo(best, at, what); }

void nextLeg(u32 broke) { // the nearest thing that still works is what he will want next
    using namespace mission; if (!mast()) return; V3 here = broke & Power ? V3{-86, YARD, 367} : broke & Drive ? now().drive : player::me().p; Aim a = NoAim; if (now().hasDrive || broke & Drive) a = AtExits; else { f32 bd = 1e9f; auto offer = [&](Aim k, V3 p, bool works, f32 worth) { f32 d = dist(flat(p), flat(here)) * worth; if (works && d < bd) { bd = d; a = k; } }; offer(AtMast, {-131, YARD, 403}, !(S.legs & Mast), .8f); offer(AtDrive, {-95, YARD, 385}, true, 1); offer(AtPower, {-86.5f, YARD, 367}, !(S.legs & Power), 1.6f); }
    if (a == S.aim && W.time - S.aimAt < 400) return; S.aim = a; S.aimAt = W.time; static const char* const k[] = {"", "plan.mast", "plan.drive", "plan.power", "plan.exits"}; wardenSays(k[a], 1); V3 at; if (planPost(0, at)) sendMachine(at + V3{4, 0, 3}, 3);
}
void pairs() { // after a search the men of the outer posts walk with those who go rounds: two see more than one, and their posts are empty
    if (W.time > S.pairsTill || W.alarm >= Alarm::Look) { for (auto& m : crew()) brainOf(m).mate = -1; return; }
    auto& M = crew(); for (size_t i = 0; i < M.size(); i++) { auto& m = M[i]; auto& b = brainOf(m); if (b.mate >= 0) { if ((size_t)b.mate >= M.size() || !outside(M[(size_t)b.mate])) b.mate = -1; continue; } if (!outside(m) || b.route || b.posted || m.doing != Do::Routine || (m.job != (u8)Job::Watch && m.job != (u8)Job::Wall && m.job != (u8)Job::Truck)) continue; i32 lead = -1; f32 bd = 190; for (size_t q = 0; q < M.size(); q++) { if (q == i || !outside(M[q]) || !brainOf(M[q]).route) continue; bool has = false; for (auto& o : M) has |= brainOf(o).mate == (i32)q; f32 d = dist(M[q].p, m.p); if (!has && d < bd) { bd = d; lead = (i32)q; } } b.mate = lead; }
}
void pressure(f32 dt) { // the only place that knows how near they are to you, and it may only call them off: a hunt that lasts too long without a sight of you ends
    u32 n = 0; V3 p = player::me().p; for (auto& m : crew()) n += outside(m) && close(m.p, p, 26); for (auto& r : robots::all()) n += (r.drive == robots::Drive::Warden || r.drive == robots::Drive::Rider) && r.type != robots::Type::Bird && close(r.p, p, 22);
    if (W.alarm < Alarm::Look) n = 0; /* who only walks by does not press anybody */ S.press = std::max(0.f, S.press + (n >= 2 ? dt : n ? .4f * dt : -.8f * dt)); static const f32 most[] = {28, 45, 65, 75}; f64 un = W.time - seenLast();
    if (W.alarm == Alarm::Look && S.press > most[(int)W.hard & 3] && un > 22 && mast()) { S.press = 0; S.recallAt = W.time; searchDone({}); forget_(); }
}
void walkOut() { // silence for minutes: somebody has to go and look. The place is drawn from a hat
    if (W.alarm > Alarm::Ask || !mast() || W.inVan || W.time < S.walkAt || W.time - S.quiet < 100) return; if (!close(flat(player::me().p), flat(FARM), 380)) { S.walkAt = W.time + 40; return; }
    static const V2 at[] = {{60, 440}, {-30, 262}, {74, 464}, {-120, 338}, {20, 330}, {-160, 440}, {-196, 372}, {-10, 500}}; S.walkAt = W.time + dice().range(150, 260) * (W.hard == Hard::Fair ? 1.5f : 1); auto q = at[dice().below((u32)std::size(at))]; V3 p = standAt({q.x, YARD, q.y}, .4f); if (Man* m = freeMan(p, 260, false)) if (m->nerve > 30 && give(*m, Task::Walk, p)) { wardenSays("walk.out", 5); later(brainOf(*m), "going.walk", 3); } }
}

void planStart() { S = {}; S.walkAt = 200 + dice().range(0, 90); } void planSave(Out& o) { o.put((u32)sizeof S); o.put(S); } void planLoad(In& i) { if (i.bad || i.get<u32>() != sizeof S) { i.bad = true; return; } S = i.get<PlanState>(); }
void standDown() { // they have him, so they think it is over: nobody stands guard for him, nobody searches, and the officer goes over to the house to telephone
    sheathe(); S.aim = NoAim; S.watch = -1; S.press = 0; S.quiet = W.time; S.pairsTill = 0; S.walkAt = W.time + 240; searchDone({}); for (auto& m : crew()) { auto& b = brainOf(m); b.posted = false; b.mate = -1; b.team = -1; if (m.job == (u8)Job::Officer && fit(m)) { V3 q = spotAt("kitchen", m.p); m.p = {q.x, floorAt(q.x, q.z), q.z}; m.v = {}; m.inside = true; m.doing = Do::Sit; S.officerBack = W.time + (W.hard == Hard::Fair ? 260 : W.hard == Hard::Hard ? 170 : 110); } } for (auto& l : links()) l.beads.clear(); /* what was still on the air about him is no news any more */ forget_();
}
void officer() { // back to his desk after a while; and whenever he has stood there for a moment in peace he sits down to his book again
    for (auto& m : crew()) if (m.job == (u8)Job::Officer && fit(m)) { auto& b = brainOf(m); if (S.officerBack > 0 && W.time > S.officerBack) { S.officerBack = 0; if (m.doing == Do::Sit) { m.inside = false; m.doing = Do::Routine; } } else if (S.officerBack <= 0 && m.doing == Do::Routine && !m.inside && W.alarm <= Alarm::Ask && close(flat(m.p), flat(b.post), 1.4f)) { m.inside = true; m.doing = Do::Sit; m.yaw = b.postYaw; } }
}
void contact(V3 at) {
    if (dist(flat(at), flat(FARM)) < 28) return; u32 s = sideOf(at); if (S.side[s] < 250) S.side[s]++; if (S.side[s] < 2 || S.watch == (i8)s || !mast()) return; static const char* const k[] = {"side.north", "side.east", "side.south", "side.west"}; S.watch = (i8)s; S.watchTill = W.time + 900; wardenSays(k[s], 1);
}
static void tricks() { // the first time that one of his small tools has been seen through it says so on the air: he hears which trick is used up
    struct T { u8 kind; u8 often; const char* key; }; static const T all[] = {{gear::Whistle, 1, "trick.whistle"}, {gear::Twoeyes, 1, "trick.eyes"}, {gear::Ghosttag, 2, "trick.ghost"}, {gear::Pen, 1, "trick.pen"}, {gear::Mistnet, 1, "trick.net"}, {gear::Warmcoat, 1, "trick.coat"}, {gear::Timer, 1, "trick.timer"}};
    if (!mast()) return; for (auto& t : all) if (!S.tricks[t.kind] && gear::seenThrough(t.kind) >= t.often) { S.tricks[t.kind] = 1; wardenSays(t.key, 4); return; }
}
bool postTired() { /* nobody stands beside a mast for ever: after long quiet they go round again, on Real and above only after ten minutes */ static const f32 most[] = {150, 280, 600, 600}; return W.time - S.quiet > most[(int)W.hard & 3]; }
bool planPost(u32 have, V3& at) {
    static const V3 two[5][3] = {{}, {{-127, YARD, 400}, {-136, YARD, 409}, {-124, YARD, 410}}, {{-88, YARD, 394}, {-104, YARD, 377}, {-95, YARD, 396}}, {{-83, YARD, 364}, {-92, YARD, 371}, {-80, YARD, 372}}, {{-54, YARD, 365}, {-70, YARD, 443}, {-150, YARD, 395}}};
    if (S.aim != NoAim && W.time - S.aimAt < 480) { at = standAt(two[S.aim][have % 3], .3f); return true; }
    if (S.watch >= 0 && W.time < S.watchTill && have == 0) { static const V3 out[4] = {{-80, YARD, 338}, {-14, YARD, 402}, {-72, YARD, 452}, {-146, YARD, 398}}; at = standAt(out[S.watch & 3], .3f); return true; } return false;
}
void planStep() {
    S.tick++; ev::each<Leg>([](const Leg& e) { S.legs |= e.leg; nextLeg(e.leg); }); if (W.alarm != S.was) {
        if (W.alarm >= Alarm::Hunt && S.was < Alarm::Hunt) { S.sayPlace = W.time + 2.8; contact(seenWhere()); } if (W.alarm == Alarm::Look) { S.searched = true; if (S.was >= Alarm::Hunt) hidLike(seenWhere()); } if (W.alarm <= Alarm::Ask && S.was >= Alarm::Look) { S.pairsTill = W.time + 300; searchDone({}); } if (W.alarm > Alarm::Ask) S.quiet = W.time; S.was = W.alarm; }
    if (S.sayPlace > 0 && W.time > S.sayPlace) { S.sayPlace = 0; if (W.alarm >= Alarm::Hunt && W.time - seenLast() < 5) wardenSays(byPlace(seenWhere()), 4); }
    if (S.tick % 30 != 7) return; pressure(.5f); officer(); tricks(); if (S.pairsTill < W.time && W.alarm <= Alarm::Ask && gear::seenThrough(gear::Whisper) > S.whispers) { S.whispers = gear::seenThrough(gear::Whisper); S.pairsTill = W.time + 420; wardenSays("pairs.voice", 5); } /* a voice that was nobody: from now on they check each other */ pairs(); walkOut(); if (W.alarm == Alarm::Look && W.alarmAge > 34 && W.alarmAge < 62) { u32 n = 0; for (auto& m : crew()) n += m.doing == Do::Search && fit(m); if (n >= 2) listenNow(); }
}
}
