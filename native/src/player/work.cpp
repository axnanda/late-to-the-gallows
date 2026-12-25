// What the hands do: the offered acts (up to four), the work they take, tearing loose, taking a man from behind, dragging, the red button, the rider's chair, ladders, doors, mud, the blow.
#include "acts.h"
#include "../anim/people.h"
#include "../cars/cars.h"
#if __has_include("../farm/farm.h")
#include "../farm/farm.h"
#define LF_DOORS 1
#endif
#include "../fx/fx.h"
#include "../hack/hack.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../robots/robots.h"
namespace player {
struct Item { Offer o; void (*act)(const Offer&); f32 rank; bool own; }; static Item in[2][48]; static u32 n[2], gather; static std::vector<Offer> shown; static std::vector<void (*)(const Offer&)> acts; static i32 pick = -1; static Offer job; static void (*jobAct)(const Offer&); static f32 jobT; static f32 fresh, tear, strikeT; bool crouchUsed; static V3 jobFrom; Id carried; f32 workSlow = 1; bool workStill = false; static Id riding; static f32 takeT; static Id taking; static bool wasHeld; static f32 pickT;
const std::vector<Offer>& offers() { return shown; } i32 chosen() { return pick; } Id carrying() { return carried; } void carry(Id w) { carried = w; if (w) L.want = std::min(L.want, 1.f); }
Pose carryAt() { f32 y = bodyYaw(); return {L.p - ahead(y) * .85f + V3{0, 0, 0}, axisAngle({0, 1, 0}, y)}; }   // dragged by the coat: he walks backward from him, the head at his hands
f32 working(const char*& what) { if (tending()) { what = B.tend < 2 && B.hole[B.tendOn].care == 0 ? "Press" : "Dress"; return clampf(B.tend / (B.hole[B.tendOn].care == 0 ? 2.f : 7.f), .01f, 1); } if (jobAct) { what = job.verb.c_str(); return clampf(jobT / std::max(.05f, job.seconds), .01f, 1); } if (S.held) { what = "Tear loose"; return clampf(tear, .01f, 1); } what = ""; return 0; }
static void put(const Offer& o, void (*a)(const Offer&), bool own) { u32& k = n[gather]; if (k >= 48) return; Item& i = in[gather][k++]; i.o.verb = o.verb; i.o.what = o.what; i.o.on = o.on; i.o.at = o.at; i.o.seconds = o.seconds; i.o.code = o.code; i.act = a; i.own = own; }
void offer(const Offer& o, void (*a)(const Offer&)) { put(o, a, false); }
static Offer mine_; static void own(const char* verb, const char* what, Id on, V3 at, f32 secs, void (*a)(const Offer&), u32 code = 0) { mine_.verb = verb; mine_.what = what; mine_.on = on; mine_.at = at; mine_.seconds = secs; mine_.code = code; put(mine_, a, true); }

// ---- acts of his own
static void letGoOf(const Offer&) { carried = {}; } static void takeMan(const Offer& o) { taking = o.on; takeT = 0; mind::grab(o.on, W.player); ev::send(Noise{W.player, o.at, 5, Noise::Tool}); } static void drag(const Offer& o) { carry(o.on); } static void button(const Offer& o) { robots::switchOff(o.on); ev::send(Noise{W.player, o.at, 4, Noise::Metal}); }
static void sit(const Offer& o) { for (auto& c : robots::chairs()) if (c.id == o.on && c.rides) { riding = c.rides; robots::ride(c.rides, W.player); L.want = 1; } } static void mud(const Offer& o) { smear(o.code ? 1.f : .5f); soak(.12f); ev::send(Noise{W.player, L.p, 4, Noise::Tool}); if (!o.code) line = "Face and arms."; else line = "Mud from head to foot."; }
static void drink(const Offer&) { if (B.bloodPts < 94) B.bloodPts = std::min(94.f, B.bloodPts + 5); S.breath = 1; warm(-.05f); ev::send(Noise{W.player, L.p, 4, Noise::Splash}); line = "Cold. Good."; }
#ifdef LF_DOORS
static void door(const Offer& o) { auto& d = farm::doors()[o.code]; bool slow = L.want > .5f; if (d.locked) { if (d.name == "silohatch") line = "Locked, and the brass is polished by hands. Whoever mends their machines also mends the pump down there: his bench."; else if (d.name == "coldhatch") line = "Locked. Warm air comes up round the edge. In a place like this somebody hides a spare key for the day he is shut in."; } farm::openDoor(o.code, d.goal > .5f ? 0.f : 1.f, W.player, slow ? .4f : L.run ? 2.2f : 1.f); }
static void ladder(const Offer& o) { auto& c = farm::climbs()[o.code >> 1]; bool down = o.code & 1; V3 out = -ahead(c.yaw); if (down) { L.p = c.b + out * .55f - V3{0, 1.1f, 0}; world->place(L.p); } holdOn(c.a, c.yaw, c.a.y, c.b.y, c.b + ahead(c.yaw) * .7f, false, .1f); S.yaw = c.yaw; }
#endif
static void ownOffers() {
    V3 e = eyes().p, f = rot(eyes().q, {0, 0, -1}); if (S.inCar || riding || L.mode == Mode::Over || L.mode == Mode::Swim || L.mode == Mode::Climb) return; if (carried) { own("Lay down", "", carried, e + f, 0, letGoOf); return; }
    for (auto& m : mind::men()) { if (!m.alive && !m.down) { if (dist(m.p, L.p) < 1.7f) own("Drag", m.name ? m.name : "", m.id, m.p + V3{0, .3f, 0}, .7f, drag); continue; } if (m.car || dist2(m.p, L.p) > 2.7f * 2.7f) continue; V3 d = flat(L.p - m.p); f32 l = len(d); if (m.down) { if (l < 1.7f) own("Drag", m.name ? m.name : "", m.id, m.p + V3{0, .3f, 0}, .7f, drag); } else if (l < 1.6f && dot(norm(d), ahead(m.yaw)) < -.25f && dot(norm(-d), flat(f)) > .5f) own("Take him", "", m.id, m.p + V3{0, 1.3f, 0}, 0, takeMan); }
    for (auto& m : robots::all()) if (m.type == robots::Type::Hand && m.drive != robots::Drive::Off && dist2(m.p, L.p) < 1.6f * 1.6f) { V3 d = norm(flat(L.p - m.p)); if (dot(d, rot(m.q, {0, 0, -1})) < -.3f) own("Red button", "", m.id, m.p + V3{0, 1.2f, 0}, .5f, button); }
#ifdef LF_DOORS
    if (world == &real) { if (i32 i = farm::doorNear(L.p, 1.7f); i >= 0) { auto& d = farm::doors()[(size_t)i]; V3 at = d.at; at.y = std::max(L.p.y + 1, d.at.y); if (!d.gone && !d.wedged && d.name != "deeplift" /* it has buttons: src/deep/game.cpp */) own(d.locked ? "Try" : d.goal > .5f ? "Shut" : "Open", d.slides ? "the gate" : "the door", makeId(Kind::Structure, (u32)i, 0x400), at, 0, door, (u32)i); }
        auto& cl = farm::climbs(); for (u32 i = 0; i < cl.size(); i++) { if (dist2(flat(cl[i].a), flat(L.p)) < 1.3f * 1.3f && std::abs(cl[i].a.y - L.p.y) < 1.2f) own("Climb", "the ladder", makeId(Kind::Structure, i, 0x500), cl[i].a + V3{0, 1.4f, 0}, 0, ladder, i * 2); else if (dist2(cl[i].b, L.p) < 1.5f * 1.5f) own("Climb down", "the ladder", makeId(Kind::Structure, i, 0x500), cl[i].b, .5f, ladder, i * 2 + 1); } }
#endif
    for (auto& c : robots::chairs()) if (!c.taken && !c.person && dist2(c.at, L.p) < 1.4f * 1.4f) own("Sit down", "in his chair", c.id, c.at + V3{0, .8f, 0}, 1.2f, sit);
    if (L.depth > .04f && L.depth < .8f && L.speed < .5f && S.pitch < -.5f && (B.bloodPts < 94 || S.breath < .8f)) own("Drink", "", makeId(Kind::Structure, 1, 0x600), L.p + ahead(S.yaw) * .4f, 2.2f, drink);
    if (S.mud < .9f && L.speed < .5f && L.depth < .4f && S.pitch < -.35f && (L.spot.kind == land::Mud || (L.spot.wet > .75f && L.spot.soft > .4f) || L.depth > .03f)) own("Mud", S.mud < .45f ? "face and arms" : "all over", {}, L.p + ahead(S.yaw) * .5f, 2 * (S.mud < .45f ? 1.f : 1.2f), mud, S.mud < .45f ? 0 : 1);
}
static std::string didVerb; static V3 didAt; static f64 didT = -9;
bool workNow(Doing_& d) { if (jobAct) { d = {job.verb, job.at, clampf(jobT / std::max(.05f, job.seconds), .001f, 1), job.seconds}; return true; } const f32 k = f32(W.time - didT) / .5f; if (k >= 0 && k < 1) { d = {didVerb, didAt, k, .5f}; return true; } return false; }
// the hands that belong to it. What takes no time of the game is done while the hand is on its way
static std::string_view jobHands; static bool jobOne;
static void handsFor(const Offer& o) {
    bool one = false; const std::string_view v = o.verb, w = o.what; 
#ifdef LF_DOORS
    if (kindOf(o.on) == Kind::Structure && o.code < farm::doors().size() && o.on == makeId(Kind::Structure, o.code, 0x400)) { bodyDoor(o.code, v, o.at); return; }
#endif
    if (w == "the door" || w == "the gate") { actBegin(v == "Try" ? "rattle" : v == "Shut" ? "pull" : "push", o.at, v == "Try" ? .95f : L.run ? .5f : .72f, .10f); return; }
    auto a = bodyFor(v, w, o.seconds, one); if (a == "-") return; if (a.empty()) a = actFor(v, o.seconds, one); if (a.empty()) return; if (a == "reachin" || a == "search") actBegin("take", o.at, .85f, .08f); else if (a != "choke" && a != "grablow") actBegin(a, o.at, a == "button" ? .6f : 0.f, .05f);
}
static void begin(size_t i) { if (i >= shown.size()) return; const Offer& o = shown[i]; jobHands = {}; if (o.seconds > 0) { jobHands = bodyFor(o.verb, o.what, o.seconds, jobOne); if (jobHands == "-") jobHands = {}; else if (jobHands.empty()) jobHands = actFor(o.verb, o.seconds, jobOne); } else handsFor(o); if (o.seconds <= 0) { didVerb = o.verb; didAt = o.at; didT = W.time; if (acts[i]) acts[i](o); return; } job.verb = o.verb; job.what = o.what; job.on = o.on; job.at = o.at; job.seconds = o.seconds; job.code = o.code; jobAct = acts[i]; jobT = 0; jobFrom = L.p; }
static void shoveIt() { actBegin("shove"); V3 a = eyes().p - V3{0, .25f, 0}, d = rot(eyes().q, {0, 0, -1}); auto h = phys::sweep(a, a + d * 1.2f, .18f, phys::All, W.player); spend(.04f); if (!h) return; f32 p = 150 * T.strong; if (kindOf(h.owner) == Kind::Robot || kindOf(h.owner) == Kind::Drone) robots::push(h.owner, d * p); else if (kindOf(h.owner) == Kind::Person) mind::hurt(h.owner, -1, 12, h.at, d, W.player); else if (h.body) phys::push(h.body, d * p, h.at); rumble(.35f, .1f, 0, 0, .1f); }
static void grabbed(f32 dt) {   // tapping X tears loose: every tap counts, both hands on him make it harder, and being tired too
    int by = 0; for (auto& g : S.grabbedBy) { if (g) { bool there = kindOf(g) == Kind::Robot ? robots::find(g) != nullptr : kindOf(g) == Kind::Person ? mind::man(g) != nullptr : true; if (!there) g = {}; else by++; } }
    if (fresh > 0) { fresh -= dt; if (by) { for (auto& g : S.grabbedBy) g = {}; by = 0; } } S.held = by > 0; if (!by) { tear = std::max(0.f, tear - dt); wasHeld = false; return; } if (!wasHeld) { wasHeld = true; rumble(.6f, .4f, 0, 0, .2f); jobAct = nullptr; if (carried) carried = {}; headKick(0, .5f, .6f, -.4f, 0, 0); }
    tear = std::max(0.f, tear - dt * .22f); if (C.hands.pressed) { f32 one = .17f * std::sqrt(T.strong) * (.55f + .45f * S.breath) * (by > 1 ? .55f : 1) * (B.one ? .7f : 1) * (S.mud > .5f ? 1.2f : 1); tear += one; spend(.02f); rumble(.4f, .2f, 0, 0, .07f); headKick(rng.range(-.4f, .4f), rng.range(-.8f, .8f), rng.range(-.6f, .6f), 0, 0, 0); }
    if (tear >= 1) { V3 d = ahead(S.yaw); for (auto& g : S.grabbedBy) { if (kindOf(g) == Kind::Robot) robots::push(g, d * 190); else if (kindOf(g) == Kind::Person) mind::hurt(g, -1, 15, eyes().p + d * .5f, d, W.player); g = {}; } S.held = false; tear = 0; fresh = 2; actBegin("tearoff"); L.stun = 0; L.tired = false; S.breath = std::max(S.breath, .35f); ev::send(Noise{W.player, L.p, 16, Noise::Voice}); }
}
void workStart() { didT = -9; didVerb.reserve(24); for (auto& b : in) for (auto& i : b) { i.o.verb.reserve(24); i.o.what.reserve(32); } n[0] = n[1] = gather = 0; shown.clear(); shown.reserve(8); acts.clear(); acts.reserve(8); job.verb.reserve(24); job.what.reserve(32); mine_.verb.reserve(24); mine_.what.reserve(32); pick = -1; jobAct = nullptr; carried = riding = taking = {}; fresh = tear = strikeT = pickT = 0; workSlow = 1; workStill = wasHeld = false; }
bool isFresh() { return fresh > 0; }
bool handsSpent = false;
void workStep(f32 dt) {
    if (handsSpent) { if (!C.hands.down) handsSpent = false; eat(C.hands); C.hands.held = 0; }
    grabbed(dt); workSlow = 1; workStill = false; C.reload.pressed = C.reload.pressed && !S.held;
    if (riding) { auto* m = robots::find(riding); if (!m || m->drive != robots::Drive::Player || C.crouch.pressed || S.held || S.down) { if (m) robots::ride(riding, {}); riding = {}; eat(C.crouch); crouchUsed = true; } else { robots::steer(riding, C.move, C.look, C.hands.pressed); C.move = C.look = {}; for (Act* a : {&C.hands, &C.crouch, &C.climb, &C.strike, &C.body, &C.aimA, &C.fireA}) eat(*a); C.aim = C.fire = 0; C.aimA.down = C.fireA.down = false; workStill = true; return; } }
    // the offers of the last step: nearest to the middle of the view first, four at most
    ownOffers(); u32 k = n[gather]; Item* it = in[gather]; gather ^= 1; n[gather] = 0; V3 e = eyes().p, f = rot(eyes().q, {0, 0, -1}); if (Vw.k > .5f) f = norm(Vw.mark - e, f); for (u32 i = 0; i < k; i++) { V3 d = it[i].o.at - e; f32 l = len(d); it[i].rank = l * .5f + (1 - dot(d, f) / std::max(.05f, l)) * 1.6f + (it[i].own ? .15f : 0); if (l > 4) it[i].rank += 50; for (u32 j = 0; it[i].own && j < k; j++) if (!it[j].own && it[j].o.on == it[i].o.on && it[j].o.verb == it[i].o.verb) it[i].rank = 99; }
    { f32 take = 40; for (u32 i = 0; i < k; i++) if (it[i].o.verb == "Take") take = std::min(take, it[i].rank); for (u32 i = 0; i < k; i++) if (take < 40 && (it[i].o.verb == "Lay down" || it[i].o.verb == "Shut")) it[i].rank = std::max(it[i].rank, take + .001f); }   // at the open van a tap takes something out; before, it shut the doors when he stood square behind them, and laid his own rifle down when he looked a little past the rack
    // while the list is open it does not change under the thumb
    bool frozen = pick >= 0; if (!frozen) { u32 m = 0; bool used[48]{}; if (shown.size() < 4) shown.resize(4), acts.resize(4); for (; m < 4 && !S.down && !S.held && !S.dead; m++) { u32 b = NONE; for (u32 i = 0; i < k; i++) if (!used[i] && it[i].rank < 40 && (b == NONE || it[i].rank < it[b].rank)) b = i; if (b == NONE) break; used[b] = true; Offer& o = shown[m]; const Offer& q = it[b].o; o.verb = q.verb; o.what = q.what; o.on = q.on; o.at = q.at; o.seconds = q.seconds; o.code = q.code; acts[m] = it[b].act; } while (shown.size() > m) shown.pop_back(); acts.resize(m); }
    if (S.dead) { jobAct = nullptr; return; }
    // a man in his arms: a second and a half until he is quiet
    if (taking) { takeT += dt; workStill = true; actKeep("choke"); auto* m = mind::man(taking); if (!m) taking = {}; else if (takeT > 2.6f || m->down) { if (!m->down) mind::hurt(taking, 0, 40, m->p + V3{0, 1.5f, 0}, ahead(S.yaw), W.player); carry(taking); taking = {}; actBegin("lower"); } else { V3 g = m->p - ahead(m->yaw) * .42f; V3 to = g - L.p; L.p += flat(to) * std::min(1.f, dt * 9); world->place(L.p); S.yaw = wrapAngle(S.yaw + wrapAngle(m->yaw - S.yaw) * std::min(1.f, dt * 7)); spend(dt * .12f); } }
    // X: a tap does the first; held, the list opens and the stick or the cross picks
    bool deckBusy = hack::deck().hand && hack::deck().up; if (!S.held && !S.down && !S.inCar && !deckBusy && !taking) {
        bool aimed = S.aiming > .4f; if (C.hands.held > .32f && C.hands.down && shown.size() > 1 && pick < 0 && !jobAct && !aimed) pick = 0; if (pick >= 0) { i32 c = (i32)shown.size(); if (C.nextR.pressed) pick = (pick + 1) % c; if (C.nextL.pressed) pick = (pick + c - 1) % c; eat(C.nextL); eat(C.nextR); pickT -= dt; if (std::abs(C.look.y) > .008f && pickT <= 0) { pick = (pick + (C.look.y > 0 ? 1 : c - 1)) % c; pickT = .22f; } C.look = {}; if (C.hands.released) { begin((size_t)pick); pick = -1; } else if (C.crouch.pressed) { pick = -1; eat(C.crouch); crouchUsed = true; } }
        else if (C.hands.released && C.hands.held < .5f && !jobAct) { if (!shown.empty() && !aimed) begin(0); else C.reload.pressed = true; }
    } else pick = -1;
    if (jobAct) { jobT += dt * workRate() * (S.shake > .8f ? .7f : 1); if (!jobHands.empty()) actKeep(jobHands, job.at, clampf(jobT / std::max(.05f, job.seconds)) * .80f); workStill = L.speed > .2f || jobT > .15f; if (S.held || S.down || L.stun > 0 || len(C.move) > .6f || C.crouch.pressed || C.climb.pressed || dist(L.p, jobFrom) > .8f) { jobAct = nullptr; if (C.crouch.pressed) { eat(C.crouch); crouchUsed = true; } workStill = false; } else if (jobT >= job.seconds) { auto a = jobAct; jobAct = nullptr; if (jobHands == "reachin") actBegin("stow", job.at); a(job); } }
    if (carried) { workSlow = .55f; if (S.held || S.down || C.run.pressed) carried = {}; }
    // the blow itself is dealt by guns/ (it knows what is in the hands); here the body goes with it
    if (strikeT > 0) strikeT -= dt; else if (C.strike.pressed && S.aiming < .3f && !S.held && !S.down && !S.inCar && !jobAct && !carried && S.breath > .06f) { strikeT = .55f; spend(.06f); W_.sp[2].v -= 2.6f; W_.sp[4].v += who.left ? -2.f : 2.f; W_.sp[3].v += .8f; headKick(0, .25f, -.2f, 0, 0, -.3f); }
    if (!gunOut() && C.fireA.pressed && !S.inCar && !carried && strikeT <= 0 && !hack::deck().hand && !matter::inHand(false)) { shoveIt(); strikeT = .38f; }
}
}
