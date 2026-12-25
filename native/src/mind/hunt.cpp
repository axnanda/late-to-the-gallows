// The hunt: one plan for all of them. WARDEN knows where he was seen last, how far he can have come since, what he broke and what he will want next; from this it makes ONE plan and gives each man and each machine a part of it:
//   Fight   he is in somebody's eyes      some fire from cover, some go round while they do, one lies on his way out, the long rifle looks for a high place, machines go in first
//   Ring    lost a moment ago             posts all round the place as far as he can have run; nobody in the middle but machines
//   Line    the ring stands               from one side they walk through it in a line, towards the posts that stay: he is found or driven into the guns. Then the next place, never the same one twice
//   Raised  nothing for a long while      two and a machine go on looking, everybody else stands where he will want to go: goal, his car, ways out. It does not end: nobody forgets him tonight
// Nothing here looks at the player: only seenWhere(), heardLast(), the map of belief, and what fell silent. Without the mast there is no common plan, only voices. Every plan is a sentence on the horns, and a line in the log with its reason.
#include "crew.h"
#include "../farm/farm.h"
#include "../cars/cars.h"
#include "../forest/forest.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../phys/phys.h"
#include "../robots/specs.h"
namespace mind {
namespace {
enum class Op : u8 { None, Fight, Ring, Line, Raised }; const char* const OPS[] = {"none", "fight", "ring", "line", "raised"}; const char* const DUTY[] = {"-", "base", "flank", "cork", "rifle", "ring", "line", "guard", "back"};
enum Goal : u8 { NoGoal, ToMast, ToDrive, ToPower, ToCar, ToOut, Goals }; const char* const GOALS[] = {"nothing known", "the mast", "the drive", "the generator", "his car", "the way out"};
constexpr V3 FARM{-80, YARD, 400};
struct Told { Id id; V3 at; f64 t = -99; u8 what = 0; };
struct HuntState {
    Op op = Op::None; Goal goal = NoGoal; bool walks = false /* the line has begun to move */, party = false, screen = false /* he is far off and comes to them: they lie before the farm and wait */; u8 sweeps = 0, asked = 0; f64 opAt = -99, pause = 0, silentAt = -99, wheelsAt = -99, divertAt = -99, saidMachines = -999, goalAt = -999; V3 mid, dir{0, 0, -1}; f32 r = 30, front = 0; u8 slots = 0;
    V3 was[24]; f64 wasAt[24]; u32 wasN = 0;                             // areas that have been walked through
    V3 gun, gunFor; f32 gunScore = -1; u32 gunTry = 0; bool hasGun = false;
    Id car; V3 carAt; f64 carSeen = -999; bool carKnown = false;           // the car he came in, once one of them has seen it
    Told told[24]; u32 tick = 0; u8 side = 0;
    struct Was { V3 at; f64 t = -999; } signs[12]; u32 signN = 0;         // where something pointed, and when somebody was sent there
    struct Walk { u8 at = 0; f64 in = -1; } walk[24]; Alarm heard = Alarm::Calm; // where each is on his beat, and since when he stands there; what they last called to each other without the mast
    f64 first = -1, shot = -1, ringAt = -1, lostAt = -1; u32 lost = 0, found = 0, plans = 0; f64 logAt = 0, farAt = 0;   // how well they do, for the log
} P;
f32 bearing(V3 from, V3 to) { return std::atan2(to.x - from.x, -(to.z - from.z)); } V3 way8(f32 a) { return {std::sin(a), 0, -std::cos(a)}; }
const char* side8(V3 d) { static const char* const k[8] = {"line.north", "line.northeast", "line.east", "line.southeast", "line.south", "line.southwest", "line.west", "line.northwest"}; return k[u32(std::lround(bearing({}, d) / (PI / 4)) + 8) % 8]; }
u32 H() { return (u32)W.hard & 3; }
bool reaches(const Man& m) { Link* l = m.node < nodes().size() ? linkOf(m.node) : nullptr; return l && l->alive && l->quality > .1f; }   // an order gets to him
bool can(const Man& m) { // may the plan use him now?
    auto& b = brainOf(m); if (!fit(m) || b.gone || m.inside || m.carries || sworn(b) || b.drives || m.job == (u8)Job::Rider || m.job == (u8)Job::Officer || m.job == (u8)Job::Tech) return false;
    switch (m.doing) { case Do::Carry: case Do::Flee: case Do::GiveUp: case Do::Held: case Do::Down: case Do::Sit: case Do::Mend: case Do::Ride: return false; case Do::Errand: return !(b.task == Task::Wake || b.task == Task::Bind) && W.alarm >= Alarm::Hunt; case Do::Call: return drawn() || W.time - b.calledAt > 2.5; case Do::Retreat: return W.time - b.dSince > 9; case Do::Look: return !(W.alarm >= Alarm::Look && W.time < b.lookTill); default: return !m.phone; }
}
void part(Man& m, Duty d, Do doing, V3 at, V3 face, const char* key = nullptr) { // gives him his part; the same part again only moves the place
    auto& b = brainOf(m); if (b.duty == d && m.doing == doing) { if (dist2(flat(b.dAt), flat(at)) > 9) { b.dAt = at; b.inPlace = false; if (d != Duty::Base && d != Duty::Flank) b.cover = NONE; } b.dFace = face; return; }
    b.duty = d; b.dAt = at; b.dFace = face; b.dSince = W.time; b.inPlace = false; b.blindT = 0; b.cover = NONE; b.hasHole = false; b.looked = 0; b.posted = false; b.mate = -1; m.doing = doing; b.roleAt = W.time; b.atSpot = false; b.spot = m.p; b.wayTo = {1e9f, 0, 0}; m.phone = false; if (key) say(m.id, m.p, key, 12, 30);
}
void newPlan(Op op, const char* why, V3 mid, f32 r) { // one line for each plan: what, where, why
    P.op = op; P.opAt = W.time; P.mid = mid; P.r = r; P.plans++; P.walks = false; u32 n = 0; for (auto& m : crew()) n += can(m); LOG("plan %u: %s at %.0f,%.0f within %.0f m, because %s; %u men, not seen for %.0f s, he wants %s", P.plans, OPS[(u32)op], mid.x, mid.z, r, why, n, std::min(9999., W.time - seenLast()), GOALS[P.goal]);
}
V3 goalAt(Goal g) { switch (g) { case ToMast: return {-131, YARD, 403}; case ToDrive: return {-95, YARD, 385}; case ToPower: return {-86.5f, YARD, 367}; case ToCar: return P.carAt; case ToOut: { V3 b{-505, 0, 347}; f32 bd = 1e9f; for (auto& e : mission::exits()) if (f32 d = dist2(flat(e), flat(seenWhere())); d < bd) bd = d, b = e; return b; } default: return FARM; } }
void wants() { // what is he after? The nearest thing that still works, weighed with the way he went when he was seen last
    using namespace mission; auto& s = now(); V3 here = seenLast() > 0 ? seenWhere() : FARM, went{}; f64 t = 0; for (auto& m : crew()) if (m.seenAt > t) t = m.seenAt, went = flat(brainOf(m).sawV); went = len(went) > .8f ? norm(went) : V3{}; bool out = s.hasDrive || (s.legs & Drive); f32 best = -1e9f; Goal g = NoGoal;
    for (u8 k = ToMast; k < Goals; k++) { bool on = k == ToMast ? !(s.legs & Mast) : k == ToDrive ? !out : k == ToPower ? !(s.legs & Power) : k == ToCar ? P.carKnown && out : out; if (!on) continue; V3 to = flat(goalAt((Goal)k) - here); f32 d = len(to), v = (out && k >= ToCar ? 2.f : k == ToMast ? 1.2f : k == ToDrive ? 1.f : .5f) - d * .004f + dot(went, norm(to, {})) * .7f + (P.goal == k ? (W.time - P.goalAt < 25 ? 1.1f : .45f) /* no new theory with every step he takes */ : 0); if (v > best) best = v, g = (Goal)k; }
    if (g != P.goal) { P.goal = g; P.goalAt = W.time; if (known()) LOG("plan: he wants %s (%.0f m from where he was seen, %x broken)", GOALS[g], dist(flat(goalAt(g)), flat(here)), s.legs); }
}
// a high place with a line to where he is: two are tried each time, the best is kept
void highPlace(V3 T) {
    if (dist(flat(T), flat(P.gunFor)) > 22) { P.gunFor = T; P.gunScore = -1; P.gunTry = 0; P.hasGun = false; } if (P.gunTry > 40) return;
    for (u32 q = 0; q < 2; q++) { u32 i = P.gunTry++; f32 a = f32(i % 14) * (TAU / 14) + f32(i / 14) * .2f, r = i < 14 ? 70.f : i < 28 ? 105.f : 48.f; V3 p = standAt(T + way8(a) * r, .4f); p.y = floorAt(p.x, p.z); if (!close(flat(p), flat(T + way8(a) * r), 8)) continue; V3 e = p + V3{0, 1.3f, 0}, t = T + V3{0, 1.2f, 0}; f32 c = forest::cover(e, t); if (c > .45f || !phys::clear(e, t)) continue; f32 s = 1 - c + clampf((p.y - T.y) * .08f, -.5f, 1.2f) + (r > 60 ? .2f : 0); if (s > P.gunScore) { P.gunScore = s; P.gun = p; P.hasGun = true; } }
}
Man* rifleman() { Man* b = nullptr; for (auto& m : crew()) if (m.arm == Arm::Marksman && m.armed && can(m) && reaches(m) && (!b || dist2(m.p, P.gun) < dist2(b->p, P.gun))) b = &m; return b; }
Man* nearest(V3 at, f32 most, bool (*ok)(const Man&)) { Man* b = nullptr; f32 bd = most; for (auto& m : crew()) if (can(m) && reaches(m) && ok(m)) if (f32 d = dist(flat(m.p), flat(at)); d < bd) bd = d, b = &m; return b; }
u32 holds(Duty d) { u32 n = 0; for (auto& m : crew()) n += can(m) && brainOf(m).duty == d; return n; }
bool without(const Man& m) { return brainOf(m).duty == Duty::None; }

// ---- machines: first into the danger, because nobody has to go home and tell its mother
bool usable(const robots::Machine& r) { using robots::Does; return !r.below && r.drive != robots::Drive::Off && r.drive != robots::Drive::Lost && r.drive != robots::Drive::Player && r.type != robots::Type::Bird && r.does != Does::Out && r.does != Does::Down && r.does != Does::Rack && r.does != Does::Charge && r.does != Does::Dock && r.does != Does::Hold && r.does != Does::Sit && r.does != Does::Home; }
void command(Id id, V3 at, u8 what, f64 again = 7) { Told* o = &P.told[0]; for (auto& t : P.told) if (t.id == id) { o = &t; break; } else if (t.t < o->t) o = &t; if (o->id == id && o->what == what && W.time - o->t < again && dist(flat(o->at), flat(at)) < 7) return; *o = {id, at, W.time, what}; orderTo(id, at, what); }
enum : u8 { SWEEP = 5, ATTACK, TRACK, SHIELD };
void machines(V3 T, u8 what, u32 hands, u32 dogs, u32 flyers, u32 walls) { // the nearest of each kind
    Id used[16]; u32 n = 0; u32 left[4] = {hands, dogs, flyers, walls}; for (u32 k = 0; k < 4; k++) while (left[k]-- > 0 && n < 16) { const robots::Machine* b = nullptr; f32 bd = k == 3 ? 130.f : 300.f; for (auto& r : robots::all()) { u32 kind = r.type == robots::Type::Hand ? 0 : r.type == robots::Type::Dog ? 1 : r.type == robots::Type::Hunter ? 2 : r.type == robots::Type::Mule || r.type == robots::Type::Sentry ? 3 : 9; if (kind != k || !usable(r)) continue; bool has = false; for (u32 q = 0; q < n; q++) has |= used[q] == r.id; if (f32 d = dist(flat(r.p), flat(T)); !has && d < bd) bd = d, b = &r; } if (!b) break; used[n++] = b->id;
        if (k == 3) { V3 back = norm(flat(FARM - T), {0, 0, 1}), q = T + back * 18.f + V3{-back.z, 0, back.x} * (b->type == robots::Type::Sentry ? 5.f : -5.f); /* two walls stand beside each other, not in one another */ command(b->id, standAt(q, .7f), SHIELD); } else command(b->id, T, k == 1 && what != ATTACK ? (u8)TRACK : what); }
    if (n >= 2 && what == ATTACK && W.time - P.saidMachines > 90) { P.saidMachines = W.time; wardenSays("plan.machines", 60); }
}

// he is lost: each machine gets a slice of the ground of its own, outwards as fast as a man can walk, the first where he went. Not all of them to the one place where he was and is no more
void comb(u32 hands, u32 dogs, u32 flyers) {
    f32 out = clampf(9 + 1.3f * f32(W.time - std::max(seenLast(), P.opAt - 9)), 10, P.screen ? 120.f : P.r * .85f), a0 = bearing({}, P.dir); Id used[16]; u32 n = 0; const u32 left[3] = {hands, dogs, flyers};
    for (u32 k = 0; k < 3; k++) for (u32 i = 0; i < left[k] && n < 16; i++) {
        f32 turn = f32((i + 1) / 2) * (i & 1 ? 1.f : -1.f) * TAU / f32(std::max(2u, left[k])) + (k == 2 ? .6f : 0); V3 at = k == 1 && !i ? P.mid /* the first dog begins where his scent is */ : P.mid + way8(a0 + turn) * (out * (k == 2 ? 1.1f : i & 1 ? .7f : 1.f)); if (k != 2) at = standAt(at, .5f);
        const robots::Machine* b = nullptr; f32 bd = 300; const auto type = k == 0 ? robots::Type::Hand : k == 1 ? robots::Type::Dog : robots::Type::Hunter; for (auto& r : robots::all()) { if (r.type != type || !usable(r)) continue; bool has = false; for (u32 q = 0; q < n; q++) has |= used[q] == r.id; if (f32 d = dist(flat(r.p), flat(at)); !has && d < bd) bd = d, b = &r; } if (!b) break; used[n++] = b->id; command(b->id, at, k == 1 ? (u8)TRACK : (u8)ATTACK, 14); }
}

// He is far from the farm, and what he wants is here: nobody runs three hundred metres through the open at a man with a rifle. They lie down across his way, thirty steps apart, and let him come
bool farOff(V3 T) { return P.goal != NoGoal && P.goal < ToCar && dist(flat(T), flat(goalAt(P.goal))) > 165; }
V3 screenAt(V3 T, u32 i) { V3 g = goalAt(P.goal), to = flat(T - g), u = norm(to, {0, 0, -1}), side{-u.z, 0, u.x}; f32 out = clampf(len(to) - 110, 48, 92), k = f32((i + 1) / 2) * (i & 1 ? 1.f : -1.f); V3 q = standAt(g + u * (out - 4 * std::abs(k)) + side * (k * 24.f), .4f); q.y = floorAt(q.x, q.z); return q; }

// ---- he is in somebody's eyes
void take(V3 T) { // no weapon seen, nobody hurt: two take his arm, two stand on his way out, one comes round
    Man* c[40]; u32 n = 0; for (auto& m : crew()) if (can(m) && m.knows >= Alarm::Hunt && dist(m.p, T) < 260 && !(W.time < brainOf(m).spentTill)) c[n++] = &m; std::sort(c, c + n, [&](Man* a, Man* b) { f32 x = dist2(a->p, T), y = dist2(b->p, T); return x < y || (x == y && a < b); });
    for (u32 i = 0; i < n; i++) { auto& m = *c[i]; auto& b = brainOf(m); if (W.time - b.roleAt < 6 && m.doing >= Do::Hold && m.doing <= Do::Take) continue; b.duty = Duty::None; if (i < 2) setRole(m, b, Do::Take, i == 0 ? "take" : nullptr); else if (i < 4) setRole(m, b, Do::Cork, i == 2 ? "cork" : nullptr); else setRole(m, b, Do::Go, i == 4 ? "go" : nullptr); }
}
void fight(V3 T) {
    if (P.op != Op::Fight) { if (P.lostAt > 0) { P.found++; LOG("hunt: found again after %.0f s (lost %u, found %u)", W.time - P.lostAt, P.lost, P.found); P.lostAt = -1; } newPlan(Op::Fight, W.time - seenLast() < 9 ? "somebody sees him" : "he fired", T, 40); if (P.first < 0) P.first = firstMet() > 0 ? firstMet() : W.time; for (auto& m : crew()) if (brainOf(m).duty != Duty::Rifle) brainOf(m).duty = Duty::None; }
    P.mid = T; if (!drawn() || liesThere()) return take(T); /* he lies there and does not shoot: nobody fires, so somebody has to go and take him */ highPlace(T); u32 n = 0; for (auto& m : crew()) n += can(m) && reaches(m) && dist(m.p, T) < 320; if (!n) return;
    bool awayOff = farOff(T); if (awayOff) { // each keeps his place in the row, and rises only when he is close
        auto lies = [&](Man& m) { auto& b = brainOf(m); f32 d = dist(m.p, T); return can(m) && reaches(m) && b.duty != Duty::Rifle && (d > 150 || (b.duty == Duty::Guard && b.slot >= 0 && d > 70)); }; u32 has = 0; bool any = false; for (auto& m : crew()) if (lies(m) && brainOf(m).duty == Duty::Guard && brainOf(m).slot >= 0) has |= 1u << (u32(brainOf(m).slot) & 31);
        for (auto& m : crew()) if (lies(m)) { auto& b = brainOf(m); bool fresh = b.duty != Duty::Guard || b.slot < 0; u32 k = fresh ? 0 : (u32)b.slot; if (fresh) { while (k < 31 && (has >> k & 1)) k++; has |= 1u << k; any = true; } part(m, Duty::Guard, Do::Post, screenAt(T, k), T, fresh && k == 0 ? "cork" : nullptr); b.slot = (i8)k; n -= std::min(n, 1u); } if (any) wardenSays("plan.screen", 60); if (!n) return; }
    if (u32 up = standing(); up < 3 && W.time - seenLast() < 20) { for (auto& m : crew()) if (can(m)) { auto& b = brainOf(m); b.duty = Duty::None; setRole(m, b, Do::Retreat, "back"); } return; }
    if (Man* r = P.hasGun && n >= 3 ? rifleman() : nullptr) { if (brainOf(*r).duty != Duty::Rifle) wardenSays("plan.gun", 60); part(*r, Duty::Rifle, Do::Post, P.gun, T, "rifle"); n--; }
    u32 base = n >= 6 ? 3 : n >= 3 ? 2 : 1, flank = n >= 5 ? 2 : n >= 2 ? 1 : 0, cork = n >= 7 ? 2 : n >= 4 ? 1 : 0; V3 mean{}; u32 k = 0; for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::Base) mean += m.p, k++; V3 from = k ? mean * (1.f / f32(k)) : FARM; V3 off = norm(flat(T - from), norm(flat(T - FARM), {0, 0, -1}));   // away from those who hold him: that is where he will go
    for (auto& m : crew()) if (can(m) && brainOf(m).duty > Duty::Rifle && !(awayOff && brainOf(m).duty == Duty::Guard && brainOf(m).slot >= 0)) brainOf(m).duty = Duty::None;   // what was the ring or the line
    for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::None && !reaches(m) && m.knows >= Alarm::Hunt) part(m, Duty::Base, Do::Hold, T, T);   // nobody can tell him anything: he does what he sees
    for (u32 i = holds(Duty::Base); i < base; i++) { Man* m = nearest(T, awayOff ? 150.f : 320.f, without); if (!m) break; part(*m, Duty::Base, Do::Hold, T, T, i == 0 ? "hold" : nullptr); }
    for (u32 i = holds(Duty::Flank); i < flank; i++) { Man* m = nearest(T, awayOff ? 150.f : 320.f, without); if (!m) break; brainOf(*m).slot = (i8)(P.side++ & 1); if (i == 0) wardenSays("plan.flank", 45); part(*m, Duty::Flank, Do::Go, T, T, i == 0 ? "go" : nullptr); }
    for (u32 i = 0; i < cork; i++) { V3 at = standAt(T + norm(off + V3{-off.z, 0, off.x} * (i ? -.7f : .25f)) * 42.f, .4f), look = T; if (houseExit(T, from, i, at, look)) { /* he is under a roof: each takes a way out of it */ } Man* has = nullptr; for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::Cork && brainOf(m).slot == (i8)i) has = &m; if (!has) { has = nearest(at, awayOff ? 150.f : 340.f, without); if (!has) break; brainOf(*has).slot = (i8)i; } if (brainOf(*has).duty != Duty::Cork || dist(flat(brainOf(*has).dAt), flat(at)) > (len2(look - T) > .01f ? 6.f : 24.f)) part(*has, Duty::Cork, Do::Cork, at, look, i ? nullptr : "cork"); else brainOf(*has).dFace = look; }
    for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::None && reaches(m)) { if (P.goal != NoGoal && P.goal < ToOut && holds(Duty::Guard) < 1) { V3 at = standAt(goalAt(P.goal) + V3{4, 0, 3}, .4f); part(m, Duty::Guard, Do::Post, at, T); } else if (!awayOff || dist(m.p, T) < 150) part(m, Duty::Base, Do::Hold, T, T); }
    for (auto& m : crew()) { auto& b = brainOf(m); if (can(m) && b.duty >= Duty::Base && b.duty <= Duty::Flank) b.dAt = T; }
    if (P.ringAt < 0) { f32 a[40]; u32 c = 0; for (auto& m : crew()) if (fit(m) && !m.inside && dist(m.p, T) < 90) a[c++] = bearing(T, m.p); if (c >= 3) { std::sort(a, a + c); f32 gap = a[0] + TAU - a[c - 1]; for (u32 i = 1; i < c; i++) gap = std::max(gap, a[i] - a[i - 1]); if (gap < PI * 1.05f) { P.ringAt = W.time; LOG("hunt: he is surrounded %.0f s after he was first seen (%u men, widest gap %.0f degrees)", P.ringAt - P.first, c, gap * 180 / PI); } } }
}

// ---- lost: posts round the place, then through it
f32 couldBe() { f64 un = W.time - std::max(seenLast(), P.lostAt > 0 ? P.lostAt - 9 : -99.); return clampf(16 + 1.5f * f32(un + 9), 34, 95); }   // a man in a wood, plus the time they need to get there
V3 cutOff() { V3 t = flat(goalAt(P.goal) - P.mid); f64 best = 0; V3 went{}; for (auto& m : crew()) if (m.seenAt > best) best = m.seenAt, went = flat(brainOf(m).sawV); return norm(norm(t, {}) * .6f + (len(went) > .8f ? norm(went) : V3{}) , norm(t, {0, 0, -1})); }   // where he is likely to break out
void ring(const char* why, V3 mid) {
    u32 close_ = 0; for (auto& m : crew()) close_ += can(m) && dist(flat(m.p), flat(mid)) < 130; P.screen = farOff(mid) && close_ < 4; newPlan(Op::Ring, P.screen ? "he is far off and comes this way: they lie before the farm and wait for him" : why, mid, couldBe()); P.dir = cutOff(); P.sweeps = 0; P.party = false; for (auto& m : crew()) if (can(m) && brainOf(m).duty != Duty::Rifle) brainOf(m).duty = Duty::None; wardenSays(P.screen ? "plan.screen" : "plan.ring", 20);
    if (P.screen) for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::None && dist(flat(m.p), flat(mid)) < 110) { // whoever is already there does not run home: he looks behind every trunk
        auto& b = brainOf(m); m.doing = Do::Routine; setRole(m, b, Do::Search, "shout.look"); b.duty = Duty::Guard; b.slot = -1; b.team = -1; b.atSpot = false; b.hasHole = false; b.looked = 0; f32 d = 6; b.spot = standAt(mid + V3{dice().range(-d, d), 0, dice().range(-d, d)}, .4f); }
}
void ringPosts(u32 keep) { // keep: how many posts; the first on the side where he will break out, the next opposite, then the gaps
    f32 a0 = bearing({}, P.dir); u32 n = std::max(1u, keep); bool taken[16] = {}; for (auto& m : crew()) { auto& b = brainOf(m); if (can(m) && b.duty == Duty::Ring && b.slot >= 0 && b.slot < 16 && (u32)b.slot < n && !taken[b.slot]) taken[b.slot] = true; else if (b.duty == Duty::Ring) b.duty = Duty::None; }
    for (u32 i = 0; i < n && i < 16; i++) { f32 turn = P.op == Op::Line ? (n == 1 ? 0 : (f32(i) / f32(n - 1) - .5f) * 1.9f) : f32((i + 1) / 2) * (i & 1 ? 1.f : -1.f) * TAU / f32(n); V3 at = P.screen ? screenAt(seenWhere(), i) : P.mid + way8(a0 + turn) * P.r; at = standAt(at, .4f); at.y = floorAt(at.x, at.z); if (taken[i]) { for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::Ring && brainOf(m).slot == (i8)i) part(m, Duty::Ring, Do::Post, at, P.mid); continue; } Man* m = nearest(at, 420, without); if (!m) return; brainOf(*m).slot = (i8)i; part(*m, Duty::Ring, Do::Post, at, P.mid, i == 0 ? "cork" : nullptr); }
}
bool could(V3 at) { if (W.time - P.wheelsAt < 60) return true; /* he has an engine under him: he can be anywhere on the road */ // can he be there by now? A man runs five metres a second for half a minute, then he walks; whoever sat in a car when he was seen goes further
    f64 un = W.time - seenLast(); if (seenLast() <= 0 || un > 300) return true; f32 v = 0; f64 t = 0; for (auto& m : crew()) if (m.seenAt > t) t = m.seenAt, v = len(flat(brainOf(m).sawV)); if (v > 7) return true; return dist(flat(at), flat(seenWhere())) < 24 + 5.2f * std::min(f32(un), 30.f) + 2.4f * std::max(0.f, f32(un) - 30);
}
bool walked(V3 at) { for (u32 i = 0; i < std::min(P.wasN, 24u); i++) if (W.time - P.wasAt[i] < 600 && close(flat(P.was[i]), flat(at), 26)) return true; return false; }
bool nextPlace(V3& at, f32& r) { // where the map says he is, and nobody has walked yet
    u32 n; const Peak* p = peaks(n); f32 best = 0; for (u32 i = 0; i < n; i++) { if (!could(p[i].at)) continue; f32 v = p[i].k * (walked(p[i].at) ? .25f : 1) / (1 + dist(flat(p[i].at), flat(P.mid)) * .008f) * (P.goal != NoGoal && dist(flat(p[i].at), flat(goalAt(P.goal))) < 60 ? 1.4f : 1.f); if (v > best) best = v, at = p[i].at; } r = P.party ? 26.f : 34.f; return best > 0;
}
u32 stays(u32 n) { return n >= 7 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0; }   // of so many so many stand where he would come out, the others walk
void line(const char* why, V3 mid, f32 r, V3 dir, u32 men) { // through the area, towards the guns
    newPlan(Op::Line, why, mid, r); P.dir = norm(flat(dir), {0, 0, -1}); P.front = -r - 5; P.slots = 0; for (auto& m : crew()) if (brainOf(m).duty == Duty::Line || (brainOf(m).duty == Duty::Guard && (m.doing == Do::Routine || m.doing == Do::Search))) { if (m.doing == Do::Search) m.doing = Do::Routine; brainOf(m).duty = Duty::None; } V3 start = mid - P.dir * (r + 5); if (known() && !P.party) { u32 n = 0; for (auto& m : crew()) { n += can(m) && reaches(m); if (brainOf(m).duty == Duty::Ring) brainOf(m).duty = Duty::None; } ringPosts(stays(n)); /* the nearest to each new post stays: nobody changes places with another one */ }
    for (u32 i = 0; i < men; i++) { Man* m = nearest(start, 420, [](const Man& q) { auto d = brainOf(q).duty; return d == Duty::None || (d == Duty::Guard && P.party); }); if (!m) break; brainOf(*m).slot = (i8)P.slots++; part(*m, Duty::Line, Do::Sweep, start, mid, i == 0 ? "line" : nullptr); }
    V3 side{-P.dir.z, 0, P.dir.x}; for (bool sorted = false; !sorted;) { sorted = true; for (auto& a : crew()) for (auto& b : crew()) { auto &x = brainOf(a), &y = brainOf(b); if (x.duty == Duty::Line && y.duty == Duty::Line && x.slot < y.slot && dot(a.p, side) > dot(b.p, side) + .01f) { std::swap(x.slot, y.slot); sorted = false; } } }   // nobody crosses another one's way
    if (!P.party) { wardenSays(side8(P.dir * -1.f), 25);}
}
V3 lane(f32 i, f32 n, f32 front) { V3 side{-P.dir.z, 0, P.dir.x}; f32 gap = W.sunLux > 300 ? 12.f : 9.f; return P.mid + P.dir * front + side * ((i - (n - 1) * .5f) * gap); }
void walkLine() { // twice a second: the line waits for the last one
    u32 n = 0, there = 0; f32 last = 1e9f; for (auto& m : crew()) { auto& b = brainOf(m); if (!can(m) || b.duty != Duty::Line) continue; n++; f32 on = dot(flat(m.p - P.mid), P.dir); last = std::min(last, on); there += on > P.front - 6 && close(flat(m.p), flat(lane(b.slot, P.slots, P.front)), 9); }
    if (!n) { if (W.time - P.opAt > 25) P.front = P.r + 9; return; } /* nobody is left to walk: the plan stands a while, it does not jump from place to place */ if (!P.walks && (there * 10 >= n * 7 || W.time - P.opAt > 32)) P.walks = true; if (P.walks && P.front > 0) listenNow(); /* in the middle of it they all stand and hold their breath */ if (P.walks && !listening() && (last > P.front - 9 || W.time - P.opAt > 150)) P.front += (P.party ? .45f : .55f);
    for (auto& m : crew()) { auto& b = brainOf(m); if (can(m) && b.duty == Duty::Line) { V3 q = lane(b.slot, P.slots, P.front); b.dAt = q; b.dFace = q + P.dir * 12.f; } }
    if (P.tick % 120 == 13) { u32 k = 0, most = P.party ? 1u : 2u + H(); for (auto& r : robots::all()) if (k < most && usable(r) && r.type == robots::Type::Hand && dist(flat(r.p), flat(P.mid)) < 200) { V3 q = lane(f32(k) + .5f, f32(P.slots), P.front + 8); q = standAt(q, .4f); command(r.id, q, SWEEP, 3); k++; } }   // machines a few steps ahead of the men
}
void seek() { // Look: he was seen and is lost, or two things agree
    f64 since = W.time - P.opAt; V3 at; f32 r; bool chased = known() && W.time - seenLast() < 600;
    if (P.op == Op::Fight || P.op == Op::None || P.op == Op::Raised) {
        bool was = P.op == Op::Fight; if (was) { P.lost++; P.lostAt = W.time; } P.sweeps = 0; P.party = false; if (was && chased) { V3 sh; f64 h = heardLast(sh); return ring("nobody sees him any more", h > seenLast() ? sh : seenWhere()); }
        if (!nextPlace(at, r)) return; for (auto& m : crew()) brainOf(m).duty = Duty::None; V3 d = known() ? cutOff() : flat(at - FARM); line(known() ? "a new sign of him" : "two agree that something is there", at, r, d, known() ? 4 : 3); return;
    }
    if (P.op == Op::Ring) { u32 n = 0, in = 0; for (auto& m : crew()) if (can(m) && reaches(m)) n++; ringPosts(std::min(n, 7u)); for (auto& m : crew()) in += can(m) && brainOf(m).duty == Duty::Ring && brainOf(m).inPlace; if (P.tick % 120 == 13) comb(3 + H(), 2, 1 + H());
        f32 way_ = 0; for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::Ring && !brainOf(m).inPlace) way_ = std::max(way_, dist(flat(m.p), flat(brainOf(m).dAt))); if ((!in && since < 75 && way_ > 40) || (P.screen && since < 80)) return; /* they are still on their way: a line without posts drives him nowhere */
        if (in * 10 >= holds(Duty::Ring) * 7 || since > (in >= 2 ? 34 : 50)) { u32 stay = n >= 7 ? 3 : n >= 5 ? 2 : 1; LOG("hunt: %u of %u posts stand after %.0f s", in, holds(Duty::Ring), since); if (P.ringAt < 0 && in >= 3) P.ringAt = W.time; if (W.time - seenLast() < 60) P.r = std::min(P.r + 6, 95.f); if (P.screen) { V3 at; f32 r; if (!nextPlace(at, r)) at = P.mid, r = P.r; line("he has not come: half of them go out to meet him, the others stay down", at, r, at - goalAt(P.goal), std::max(2u, n / 2)); } else line("the ring stands: drive him towards the posts", P.mid, P.r, P.dir, n > stay ? n - stay : 1); wardenSays("plan.push", 60); } return; }
    if (P.op == Op::Line) { walkLine(); u32 n = 0; for (auto& m : crew()) n += can(m) && reaches(m); if (known()) ringPosts(stays(n)); if (P.tick % 240 == 13) machines(P.mid + P.dir * P.front, TRACK, 0, 1 + (H() > 1), 1, 0);
        if (P.front < P.r + 4 && since < 240) return; P.was[P.wasN % 24] = P.mid; P.wasAt[P.wasN++ % 24] = W.time; P.sweeps++; static const u8 most[] = {3, 4, 6, 8}; static const f32 least[] = {170, 230, 320, 400};
        if (!known() || (P.sweeps >= most[H()] && W.time - seenLast() > least[H()]) || W.time - seenLast() > least[H()] * 1.6f || !nextPlace(at, r)) { LOG("hunt: %u areas walked, %.0f s without a sight", P.sweeps, std::min(9999., W.time - seenLast())); setAlarm(Alarm::Ask); return; }
        wardenSays(placeName(at), 3); line("the last one was empty, this is the likeliest place left", at, r, at - P.mid, n > 3 ? n - stays(n) : n); }
}
// ---- nothing for minutes: not the beginning, but a farm that knows
void raised() {
    if (!known() || mission::now().phase == mission::Phase::Held /* he sits in their room: nobody goes out to look for him */) { if (P.op != Op::None) { P.op = Op::None; for (auto& m : crew()) { auto& b = brainOf(m); if (b.duty != Duty::None) { b.duty = Duty::None; if (m.doing == Do::Post || m.doing == Do::Sweep) m.doing = Do::Routine; } } } return; }
    if (W.time - seenLast() < 25 && P.op != Op::Raised && W.time - P.opAt > 25) return;   // a call is on its way: this is the beginning, not the end
    if (P.op != Op::Raised && !(P.op == Op::Line && P.party)) { newPlan(Op::Raised, "nobody has seen him for long: posts doubled, ways out watched, two go on looking", goalAt(P.goal), 30); P.party = true; P.pause = W.time + 25; wardenSays("plan.raised", 30); for (auto& m : crew()) { auto& b = brainOf(m); b.duty = Duty::None; if (can(m)) m.doing = Do::Routine; if (b.route) { b.at = u8(dice().below(b.route->n)); b.wait = 0; b.back = !b.back; } } }
    if (P.op == Op::Line) { walkLine(); if (P.front >= P.r + 4 || W.time - P.opAt > 260) { P.was[P.wasN % 24] = P.mid; P.wasAt[P.wasN++ % 24] = W.time; P.sweeps++; P.op = Op::Raised; static const f32 rest[] = {70, 40, 22, 14}; P.pause = W.time + rest[H()]; for (auto& m : crew()) if (brainOf(m).duty == Duty::Line) brainOf(m).duty = Duty::None; } }
    u32 n = 0; for (auto& m : crew()) n += can(m) && reaches(m); if (!n) return;
    // posts: where he wants to go, his car, the side he came from, the second goal. After a long quiet one stands where two stood
    struct At { V3 p, face; }; At a[8]; u32 k = 0; static const f64 most[] = {240, 420, 1e9, 1e9}; bool two = W.time - std::max(seenLast(), P.goalAt) < most[H()]; auto add = [&](V3 p, V3 f) { if (k < 8) { p = standAt(p, .4f); p.y = floorAt(p.x, p.z); a[k++] = {p, f}; } };
    V3 g = goalAt(P.goal), o = norm(flat(g - FARM), {0, 0, -1}); if (P.goal == ToDrive) { add({-82.5f, YARD, 392}, {-62, YARD, 405}); if (two) add({-86, YARD, 372}, {-80, YARD, 345}); if (H() >= 2) add({-109, YARD, 379}, {-135, YARD, 372}); } else if (P.goal != NoGoal && P.goal != ToOut) { add(g + o * 7.f + V3{o.z, 0, -o.x} * 4.f, g + o * 40.f); if (two) add(g - V3{o.z, 0, -o.x} * 8.f, g - V3{o.z, 0, -o.x} * 40.f); } if (P.carKnown) add(P.carAt + V3{5, 0, 5}, P.carAt); if (P.goal == ToOut) { add({-54, YARD, 365}, {-20, YARD, 340}); add({-150, YARD, 395}, {-200, YARD, 395}); } else { V3 s = seenWhere(), u = norm(flat(s - FARM), {0, 0, -1}); add(FARM + u * 48.f, FARM + u * 90.f); }
    u32 party = P.op == Op::Line || n >= 3 ? 2 : 0, posts_ = std::min(k, n > party + 1 ? n - party - 1 : n > party ? 1u : 0u);
    bool taken[8] = {}; for (auto& m : crew()) { auto& b = brainOf(m); if (b.duty != Duty::Guard || m.job == (u8)Job::Officer) continue; if (!can(m) || b.slot < 0 || (u32)b.slot >= posts_ || taken[b.slot]) { b.duty = Duty::None; if (m.doing == Do::Post) m.doing = Do::Routine; } else taken[b.slot] = true; }
    for (u32 i = 0; i < posts_; i++) { if (taken[i]) { for (auto& m : crew()) if (can(m) && brainOf(m).duty == Duty::Guard && brainOf(m).slot == (i8)i) part(m, Duty::Guard, Do::Post, a[i].p, a[i].face); continue; } Man* m = nearest(a[i].p, 420, [](const Man& q) { return without(q) && (q.doing == Do::Routine || q.doing == Do::Post || q.doing == Do::Sweep); }); if (!m) break; brainOf(*m).slot = (i8)i; part(*m, Duty::Guard, Do::Post, a[i].p, a[i].face); }
    for (auto& m : crew()) if (brainOf(m).duty == Duty::None && (m.doing == Do::Post || m.doing == Do::Sweep)) m.doing = Do::Routine;
    if (P.op == Op::Raised && party && W.time > P.pause) { V3 at; f32 r; if (nextPlace(at, r) && dist(flat(at), flat(FARM)) < 330) { line("two go on looking for him", at, r, at - FARM, party); if (P.slots) say({}, at, placeName(at), 60, 1); machines(at, TRACK, 0, 1, 1, 0); } else P.pause = W.time + 30; }
}
// ---- who does not answer is where he has been
void silence() {
    static const f32 alert[] = {22, 14, 9, 7}, quiet[] = {90, 60, 40, 30}; f32 wait = W.alarm >= Alarm::Look ? alert[H()] : quiet[H()]; if (!known() && W.alarm < Alarm::Look) return;
    for (auto& m : crew()) { auto& b = brainOf(m); if (b.gone || b.missed || m.job == (u8)Job::Rider || (!m.down && !m.tied && !m.heldBy) || b.bodyT > 0 || (m.inside && m.job != (u8)Job::Officer)) continue; if (W.time - b.downAt < wait) continue; b.missed = true; wardenSays("plan.silent", 8); V3 at = len2(b.wellAt) > 1 ? b.wellAt : b.post; /* where he was seen or heard last, not where he lies now */ LOG("plan: %s does not answer since %.0f s, look at %.0f,%.0f first", m.name, W.time - b.downAt, at.x, at.z); suspectAt(at, 18, 2.2f); sign(at, true, "a man who does not answer"); return; }
}
void sees() { // his car, if one of them stands near it and has it before his eyes. From then on it is watched
    if (P.tick % 60 != 13 || crew().empty()) return; auto* v = cars::find(cars::van()); if (v && !v->seat[0]) { u32 i = (P.tick / 60) % (u32)crew().size(); auto& m = crew()[i]; bool him = P.carKnown && close(flat(P.carAt), flat(v->at.p), 12); if (!him && fit(m) && !m.inside && !brainOf(m).gone && known() && close(m.p, v->at.p, 45) && phys::clear(m.p + V3{0, 1.6f, 0}, v->at.p + V3{0, 1.2f, 0}, m.id, v->id)) { P.carKnown = true; P.car = v->id; P.carAt = v->at.p; P.carSeen = W.time; say(m.id, m.p, "hiscar", 60, 30); wardenSays("plan.car", 60); LOG("plan: %s has found his car at %.0f,%.0f", m.name, P.carAt.x, P.carAt.z); } }
}
// ---- beats: whoever has nothing better to do that night goes to and fro between two or three places and stands at each for a while. Always the same ones, on one side of the farm and never through the barn: it can be watched, counted and used
struct Stop { V3 at; f32 fx, fz; f32 hold; const char* says; }; struct Beat { u8 n; Stop s[4]; };
constexpr Beat ROUND = {4, {{{-96.7f, YARD, 384.1f}, -101.8f, 384.7f, 9, nullptr}, {{-94.5f, YARD, 386.9f}, -96, 394, 16, "drive.ok"}, {{-84.2f, YARD, 394}, -62, 410, 24, nullptr}, {{-86.5f, YARD, 373.5f}, -80, 345, 18, nullptr}}};   // the officer, with the drive in his care: a look at the cabinets, his desk, then once round outside
constexpr Beat BEATS[] = {
    {2, {{{-74, YARD, 401}, -92, 396, 16, nullptr}, {{-63, YARD, 388}, -40, 372, 14, nullptr}}}, {2, {{{-66, YARD, 356}, -56, 330, 15, nullptr}, {{-89, YARD, 352}, -92, 326, 15, nullptr}}}, {2, {{{-127, YARD, 398}, -160, 392, 16, nullptr}, {{-119, YARD, 420}, -140, 440, 14, nullptr}}},
    {1, {{{-52, YARD, 368}, -30, 345, 60, nullptr}}}, {2, {{{-96, YARD, 428}, -110, 455, 15, nullptr}, {{-70, YARD, 436}, -60, 460, 15, nullptr}}}, {2, {{{-55, YARD, 394}, -40, 420, 20, nullptr}, {{-66, YARD, 420}, -50, 440, 14, nullptr}}},
    /* only where the new houses stand */ {2, {{{-112, YARD, 351}, -104, 372, 15, nullptr}, {{-124, YARD, 341}, -150, 330, 14, nullptr}}}, {2, {{{-10, YARD, 380}, 8, 350, 16, nullptr}, {{-24, YARD, 416}, -5, 440, 16, nullptr}}}, {2, {{{-150, YARD, 389}, -170, 410, 18, nullptr}, {{-148, YARD, 374}, -165, 360, 14, nullptr}}}, {2, {{{-84, YARD, 330}, -90, 300, 15, nullptr}, {{-59, YARD, 328}, -40, 310, 15, nullptr}}}};
void beat(Man& m, Brain& b, const Beat& q, u32 no, f32 k) { // k: how long he stands, by level
    auto& w = P.walk[no % 24]; w.at = u8(w.at % q.n); const Stop& s = q.s[w.at]; bool there = b.duty == Duty::Guard && m.doing == Do::Post && b.inPlace && dist(flat(m.p), flat(s.at)) < 3.2f; if (!there) w.in = -1; else if (w.in < 0) w.in = W.time;
    if (there && W.time - w.in > s.hold * k) { if (s.says) say(m.id, m.p, s.says, 45, 24); w.at = u8((w.at + 1) % q.n); w.in = -1; } const Stop& t = q.s[w.at]; V3 at = standAt(t.at, .4f); at.y = floorAt(at.x, at.z); part(m, Duty::Guard, Do::Post, at, {t.fx, at.y, t.fz});
}
bool atEase(const Man& m) { return m.doing == Do::Look && W.time < brainOf(m).lookTill; }   // he has gone to see what that was: nobody calls him back
void theirBeats() { // nobody leads them: they know by themselves what has to be watched
    static const f32 stand[] = {1.25f, 1, .8f, .7f}; bool has[24] = {}; const u32 N = farm::structure("hangar") >= 0 ? (u32)std::size(BEATS) : 6u; for (auto& m : crew()) { auto& b = brainOf(m); if (!can(m) || m.knows >= Alarm::Hunt || b.duty != Duty::Guard) continue; if (b.slot < 0 || b.slot >= 24 || has[b.slot]) b.slot = -1; else has[b.slot] = true; }
    for (auto& m : crew()) { auto& b = brainOf(m); if (!can(m) || m.knows >= Alarm::Hunt || atEase(m)) continue; if (b.duty != Duty::Guard || b.slot < 0) { u32 k = 0; f32 bd = 1e9f; for (u32 i = 0; i < 2 * N; i++) if (!has[i]) { f32 d = dist(flat(BEATS[i % N].s[i / N % BEATS[i % N].n].at), flat(m.p)) + (i >= N ? 400.f : 0.f); if (d < bd) bd = d, k = i; } b.slot = (i8)k; has[k] = true; P.walk[k] = {u8(k / N), -1}; } beat(m, b, BEATS[(u32)b.slot % N], (u32)b.slot, stand[H()]); }
}
void hisRound(Man& m, Brain& b) { // the officer after something has happened: he does not sit down to his book again. Twenty seconds inside, then once round outside, and the barn is empty that long
    static const f32 stand[] = {1.2f, 1, .75f, .6f}; if (atEase(m)) return; if (b.duty != Duty::Guard || m.doing != Do::Post) { m.inside = false; b.slot = -1; P.walk[23] = {0, -1}; } beat(m, b, ROUND, 23, stand[H()]);
}
void officer() { // he reads his papers no longer when they shoot outside: he stands up, takes his pistol, and watches the door of the place where the drive is
    for (auto& m : crew()) if (m.job == (u8)Job::Officer && fit(m) && !brainOf(m).gone && !m.carries) { auto& b = brainOf(m); bool near_ = W.alarm >= Alarm::Hunt && m.knows >= Alarm::Look && dist(m.p, seenWhere()) < 130, free = m.doing == Do::Sit || m.doing == Do::Routine || m.doing == Do::Post; if (!free || m.phone || mission::now().phase == mission::Phase::Held) continue;
        if (near_) { // he comes out with his pistol and stands in the big door: from there he sees the yard, hears his men, and nobody gets past him
            V3 at = standAt({-86.6f, YARD, 392.6f}, .4f), him = seenWhere(); at.y = floorAt(at.x, at.z); m.inside = false; b.slot = -2; if (b.duty != Duty::Guard || m.doing != Do::Post || dist(flat(b.dAt), flat(at)) > 3) LOG("plan: %s comes to the barn door", m.name); part(m, Duty::Guard, Do::Post, at, him, b.officerSaid ? nullptr : "officer.up"); b.officerSaid = true; }
        else if (known() && W.alarm < Alarm::Hunt) { b.officerSaid = false; hisRound(m, b); }
        else if (b.duty == Duty::Guard && m.doing == Do::Post && W.alarm <= Alarm::Ask) { b.duty = Duty::None; m.doing = Do::Routine; b.officerSaid = false; } }
}
void voices() { // no mast, no plan: each does what he saw himself, or what somebody shouted to him
    if (P.op != Op::None) { P.op = Op::None; for (auto& m : crew()) brainOf(m).duty = Duty::None; } if (P.first < 0) P.first = firstMet(); if (P.lostAt < 0 && P.first > 0 && W.time - seenLast() > 9) { P.lost++; P.lostAt = W.time; }
    u32 near_ = 0; for (auto& m : crew()) { auto& b = brainOf(m); if (!can(m) || m.knows < Alarm::Hunt) continue; f64 un = W.time - m.seenAt; if (un < 9) { if (!drawn()) { setRole(m, b, near_ < 2 ? Do::Take : Do::Go, near_ ? nullptr : "take"); near_++; continue; } if (m.doing < Do::Hold || m.doing > Do::Cork || b.duty == Duty::None) { b.slot = (i8)(near_ & 1); part(m, near_ % 3 == 2 ? Duty::Flank : Duty::Base, near_ % 3 == 2 ? Do::Go : Do::Hold, m.seen, m.seen, near_ ? nullptr : "hold"); } else b.dAt = m.seen; near_++; }
        else if (un < 100 + 40 * H()) { if (m.doing != Do::Search || b.atSpot) { b.duty = Duty::None; m.doing = Do::Routine; setRole(m, b, Do::Search, "shout.look"); b.team = -1; b.atSpot = false; b.hasHole = false; b.looked = 0; f32 r = std::min(40.f, 8 + f32(un) * .5f); b.spot = standAt(m.seen + V3{dice().range(-r, r), 0, dice().range(-r, r)}, .4f); } }
        else m.knows = Alarm::Ask; }
    if (W.alarm != P.heard) { // no mast tells them that a search begins or ends: one of them calls it across the yard, and whoever lies in the leaves hears it too
        Man* a = nullptr; f32 bd = 1e9f; if (P.heard >= Alarm::Look && W.alarm <= Alarm::Ask) for (auto& m : crew()) if (can(m) && !m.inside) if (f32 d = dist(m.p, seenWhere()); d < bd) bd = d, a = &m; if (a) say(a->id, a->p, "search.end", 20, 70); P.heard = W.alarm; }
    if (known()) theirBeats();   // everybody saw that it is gone: without being told they go to what is left to guard, and look at each other
}
}
static void table() { // --plans=1: where each man is and what his part is, every ten seconds, with or without the mast
    static const bool tells = plat::option("plans") == "1"; if (tells && W.alarm >= Alarm::Ask && W.time > P.logAt) { P.logAt = W.time + 10; char t[1400]; int k = snprintf(t, sizeof t, "men (%s, %s, lost %u found %u):", OPS[(u32)P.op], drawn() ? "free" : "hold", P.lost, P.found); for (auto& m : crew()) if (m.job != (u8)Job::Rider && !gone(m) && k < 1250) { auto& b = brainOf(m); k += snprintf(t + k, sizeof t - (size_t)k, " %s %s %u%s %.0fm/%.1f(%.0f,%.0f)", m.name, m.down ? "DOWN" : m.inside ? "in" : DUTY[(u32)b.duty], (u32)m.doing, b.inPlace ? "+" : "", dist(m.p, body().feet) /* only for whoever reads the log */, len(m.v), m.p.x, m.p.z); } LOG("%s", t); }
}
void wheels() { P.wheelsAt = W.time; } void huntStart() { P = {}; for (auto& t : P.wasAt) t = -999; } void huntSave(Out& o) { o.put((u32)sizeof P); o.put(P); } void huntLoad(In& i) { if (i.bad || i.get<u32>() != sizeof P) { i.bad = true; return; } P = i.get<HuntState>(); }
void huntShot(const Man& m) { if (P.shot < 0) { P.shot = W.time; LOG("hunt: first round, by %s from %.0f m, %.1f s after he was first seen", m.name, dist(m.p, seenWhere()), P.first > 0 ? W.time - P.first : 0.); } }
void sign(V3 at, bool now, const char* why) { // while they search something points elsewhere: the two nearest and a machine go there at once, the others go on
    if (!now && W.alarm == Alarm::Look && mast()) { if (!could(at)) { if (W.time > P.farAt) { P.farAt = W.time + 10; LOG("plan: %s at %.0f,%.0f is not him: he was seen %.0f m from there %.0f s ago", why, at.x, at.z, dist(flat(at), flat(seenWhere())), W.time - seenLast()); } return; } for (auto& q : P.signs) if (W.time - q.t < 75 && close(flat(q.at), flat(at), 14)) return; /* somebody has just been sent there */ }
    if (W.alarm < Alarm::Look || W.alarm >= Alarm::Hunt || (!now && W.time - P.divertAt < 14) || !mast()) return; if ((P.op == Op::Line || P.op == Op::Ring) && !now && close(flat(at), flat(P.mid), P.r + 6) && P.op == Op::Ring) return; P.divertAt = W.time; P.signs[P.signN++ % 12] = {at, W.time}; u32 n = 0; for (u32 i = 0; i < 2; i++) { Man* m = nearest(at, 230, [](const Man& q) { return brainOf(q).duty != Duty::Rifle && q.doing != Do::Look; }); if (!m) break; auto& b = brainOf(*m); b.duty = Duty::None; m->doing = Do::Look; m->goal = standAt(at, .4f); b.lookTill = W.time + 26; b.wait = 0; n++; if (!i) say(m->id, m->p, "going", 10, 25); } machines(at, SWEEP, 1, 1, 1, 0); LOG("plan: a sign at %.0f,%.0f (%s), %u men and a machine look there", at.x, at.z, why, n);
}
void huntStep() {
    ev::each<Flash>([](const Flash& f) { if (kindOf(f.by) == Kind::Person && f.strength > .9f && mast()) LOG("hunt: a flash went off %.0f m from where they think he is", dist(f.at, P.mid)); });
    P.tick++; ev::each<Took>([](const Took& e) { if (e.by == W.player && kindOf(e.what) == Kind::Car && known()) LOG("plan: he has taken one of our cars"); }); if (P.tick % 30 != 13 || crew().empty()) return; V3 sh; f64 heard = heardLast(sh), un = W.time - seenLast(), newest = std::min(un, W.time - heard); for (auto& m : crew()) if (auto& b = brainOf(m); b.duty != Duty::None && (m.doing < Do::Hold || m.inside || !fit(m))) b.duty = Duty::None;   // whoever left his part has none, and somebody else gets it
    sees(); wants(); table(); officer(); if (!mast()) return voices(); silence();
    if (W.alarm >= Alarm::Hunt && newest < 9) { V3 T = un <= W.time - heard + 2 ? seenWhere() : sh; fight(T); if (drawn() && P.tick % 120 == 13) machines(T, ATTACK, 2 + H(), 2, 1 + H(), 1); } else if (W.alarm >= Alarm::Look) seek(); else raised();
}
u32 searching(V3& at, f32& r) { // for his map: only what is said aloud
    if (W.alarm >= Alarm::Hunt) { V3 sh; f64 h = heardLast(sh); at = h > seenLast() + 4 ? sh : seenWhere(); r = 14; return h > 0 || seenLast() > 0 ? 3 : 0; } if (W.alarm == Alarm::Look || (mast() && P.op == Op::Line)) { if (mast() && (P.op == Op::Ring || P.op == Op::Line)) at = P.mid, r = P.r; else { if (seenLast() <= 0) return 0; at = seenWhere(); r = clampf(16 + .5f * f32(W.time - seenLast()), 20, 60); } return 2; } V3 q; if (W.alarm == Alarm::Ask && mast() && looking(q) >= 0) { at = q; r = 14; return 1; } return 0;
}
const char* planNow() { return OPS[(u32)P.op]; }
}
