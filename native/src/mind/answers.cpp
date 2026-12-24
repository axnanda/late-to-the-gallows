// What they do about his small tools. A trick works; then somebody sees through it, WARDEN says so on the air, and from then on it has an answer. Every answer costs them something, and whoever has heard the sentence can use that:
//   whistle  a man walks with the dog: his post is empty            two eyes   nobody runs, one goes to look at them             ghost tag  for four minutes it takes no bearing on you at all
//   pen      first somebody comes and wipes the lens, later one stands beside it and looks along the light                        net        their small drones stay eight metres higher, and see less
//   coat     they look on the other side of the farm                timer      they look where he must have come from, not where it rings   apples  whatever is warm near them is a deer
//   echo     after a flash nobody stays where he stood              ears       they say what he shall hear, and a man waits there           noise   two walk into the middle of the silence
//   suit     the machines stand and listen: warmth counts for less  foil       a hole in the warmth is reported too                         pedal   the engines of all standing cars go off
//   trigger  it talks without a pause, and is half deaf itself      phone      nobody goes any more, and it asks its mast who rings         wire    lamps low, feet high, slowly
#include "crew.h"
#include "../cars/cars.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../tales/gear.h"
namespace mind {
namespace {
constexpr V3 FARM{-80, YARD, 400};
struct Watch { Id man, lens; V3 from; f64 till = 0; bool there = false; };
struct Answers { u8 known[gear::Kinds]{}; f64 high = -1, deaf = -1, talk = -1, keen = -1, cold = -1, low = -1, deer = -1; V3 apples; Watch watch; f64 waitTill = -1, sayAt = 0, noiseAt = 0, noiseSent = 0, coldAt = 0; V3 noise, bait; Id waits; u8 rang = 0; u32 tick = 0; char last[24]{}; } A;
void did(const char* what) { snprintf(A.last, sizeof A.last, "%s", what); LOG("answer: %s", what); }
bool knows(u32 k) { return A.known[k] != 0 && mast(); }
Man* spare(V3 at, f32 most, Id not_ = {}) { Man* best = nullptr; f32 bd = most; for (auto& m : crew()) { auto& b = brainOf(m); if (!outside(m) || m.id == not_ || (m.doing != Do::Routine && m.doing != Do::Post) || b.posted || b.drives || m.phone || b.trip > 0 || m.job == (u8)Job::Officer || m.job == (u8)Job::Tech) continue; f32 d = dist(flat(m.p), flat(at)); if (d < bd) { bd = d; best = &m; } } return best; }
Man* go(V3 at, f32 most, const char* says, Id not_ = {}) { V3 q = standAt(at, .4f); Man* m = spare(q, most, not_); if (!m || !hack::send(m->id, q)) return nullptr; if (says) later(brainOf(*m), says, .8f + .6f * dice().f()); return m; }
void flyer(V3 at) { Id best; f32 bd = 320; for (auto& r : robots::all()) if (r.type == robots::Type::Hunter && r.drive == robots::Drive::Loop && r.does != robots::Does::Rack && r.does != robots::Does::Charge && r.does != robots::Does::Dock && r.does != robots::Does::Out) { f32 d = dist(flat(r.p), flat(at)); if (d < bd) bd = d, best = r.id; } if (best) orderTo(best, at, 0); }
V3 onLand(V3 p) { p.y = land::height(p.x, p.z); return p; }

void learn() { // one sentence for each trick, the first time; then the answer holds for the evening, or for some minutes
    struct T { u8 kind, often; const char* key; f32 lasts; f64 Answers::*till; };
    static const T all[] = {{gear::Whistle, 1, "trick.whistle", 0, nullptr}, {gear::Twoeyes, 1, "trick.eyes", 0, nullptr}, {gear::Ghosttag, 2, "trick.ghost", 240, &Answers::deaf}, {gear::Pen, 1, "trick.pen", 0, nullptr}, {gear::Mistnet, 1, "trick.net", 720, &Answers::high}, {gear::Warmcoat, 1, "trick.coat", 0, nullptr}, {gear::Timer, 1, "trick.timer", 0, nullptr}, {gear::Mirror, 1, "trick.mirror", 0, nullptr}, {gear::Strips, 1, "trick.strips", 0, nullptr}, {gear::Apples, 1, "trick.apples", 600, &Answers::deer}, {gear::Echo, 1, "trick.echo", 0, nullptr}, {gear::Wirephone, 1, "trick.ears", 0, nullptr}, {gear::Earstone, 1, "trick.ears", 0, nullptr}, {gear::Groundear, 1, "trick.ground", 0, nullptr}, {gear::Coolsuit, 1, "trick.suit", 420, &Answers::keen}, {gear::Foil, 1, "trick.foil", 0, nullptr}, {gear::Pedal, 1, "trick.pedal", 0, nullptr}, {gear::Trigger, 1, "trick.trigger", 200, &Answers::talk}, {gear::Phone, 1, "trick.phone", 0, nullptr}, {gear::Pliers, 1, "trick.wire", 420, &Answers::low}, {gear::Noisebox, 1, "trick.noise", 0, nullptr}};
    if (!mast() || W.time < A.sayAt) return; for (auto& t : all) if (!A.known[t.kind] && gear::seenThrough(t.kind) >= t.often) {
        A.known[t.kind] = 1; A.sayAt = W.time + 9; wardenSays(t.key, 4); if (t.till) A.*t.till = W.time + t.lasts; did(t.key + 6);
        if (t.kind == gear::Pedal) { u32 n = 0; for (auto& c : cars::all()) if (c.id != cars::van() && c.id != player::me().inCar && !c.seat[0] && len(phys::vel(c.body)) < .5f && c.on) cars::ignition(c.id, false), n++; go({-60, YARD, 372}, 200, "ans.keys"); } return; }
}
void used(const gear::Used& u) {
    if (W.alarm >= Alarm::Hunt) return; switch (u.kind) {
    case gear::Whistle: if (knows(u.kind) && go(u.at, 170, "ans.dogwalk")) did("dogwalk"); break;
    case gear::Pen: { // the lens says that it is blind; the first time he thinks of dirt
        auto* v = hack::find(u.on); if (!v) break; if (knows(u.kind)) { if (A.watch.man && A.watch.lens == u.on && A.watch.there) break; if (Man* m = go(v->at, 220, "ans.lens")) { A.watch = {m->id, u.on, u.at, W.time + 95, false}; did("lens"); } } else if (Man* m = spare(v->at, 150)) if (give(*m, Task::Uncover, standAt(v->at, .4f), u.on)) { later(brainOf(*m), "ans.wipe", 1.2f); did("wipe"); } break; }
    case gear::Warmcoat: if (knows(u.kind)) { V3 o = FARM * 2.f - u.at, d = flat(o - FARM); if (len(d) > 110) d = norm(d) * 110.f; if (len(d) < 40) d = norm(d, {1, 0, 0}) * 40.f; V3 q = onLand(FARM + d); wardenSays("ans.coat", 5); go(q, 200, nullptr); flyer(q); did("coat"); } break;
    case gear::Strips: if (knows(u.kind)) { wardenSays("ans.strips", 5); flyer(u.at); did("strips"); } break;
    case gear::Apples: A.apples = u.at; break;
    case gear::Echo: if (knows(u.kind)) { u32 n = 0; for (auto& m : crew()) if (n < 3 && outside(m) && m.doing == Do::Routine && close(m.p, u.at, 75)) { f32 a = dice().f() * TAU; if (hack::send(m.id, standAt(m.p + V3{std::cos(a) * 11, 0, std::sin(a) * 11}, .4f))) { if (!n) say(m.id, m.p, "ans.shift", 20); n++; } } if (n) did("shift"); } break;
    case gear::Wirephone: case gear::Earstone: if ((A.known[gear::Wirephone] || A.known[gear::Earstone]) && mast() && !A.waits) { // they say something for his ears. Who listens knows from WARDEN's own sentence that it is not true, and that one man less stands at his post
        A.bait = {-95, YARD, 385}; if (Man* m = go(A.bait, 260, "ans.bait")) { say(m->id, u.at + V3{0, 1.5f, 0}, "ans.bait", 1, 14); A.waits = m->id; A.waitTill = W.time + 100; did("bait"); } } break;
    case gear::Noisebox: A.noise = u.at; A.noiseAt = W.time; break;
    default: break; }
}
void clocks() { // a clock that rings is a place where he was: they go out behind it, away from the farm
    u8 n = 0; V3 at; for (auto& q : gear::puts()) if (q.live && q.kind == gear::Timer && q.rang && q.count != 1) n++, at = q.at; if (n > A.rang && knows(gear::Timer) && W.alarm < Alarm::Hunt) { V3 q = onLand(at + norm(flat(at - FARM), {0, 0, -1}) * 42.f); wardenSays("ans.timer", 5); go(q, 170, nullptr); flyer(q); did("timer"); } A.rang = n;
}
void lens() { // he stands beside the lens; another flash, and he looks right into the hand that holds it
    auto& w = A.watch; if (!w.man) return; auto* m = man(w.man); auto* v = hack::find(w.lens); if (!m || !v || !fit(*m) || W.time > w.till || W.alarm >= Alarm::Hunt) { w = {}; return; } if (!w.there) { if (dist(flat(m->p), flat(v->at)) < 5) w.there = true; } if (w.there && m->doing == Do::Routine) { m->doing = Do::Look; m->goal = m->p; brainOf(*m).lookTill = w.till; } if (w.there) { turnTo(*m, yawTo(m->p, w.from), 2.5f); m->head = 0; }
    ev::each<gear::Used>([&](const gear::Used& u) { if (!w.there || u.kind != gear::Pen || !close(flat(u.at), flat(m->p), 140)) return; say(m->id, m->p, "ans.green", 8); if (Node* n = nodeOf(m->id)) tell({n->id, Says::Person, onLand(u.at), 7, .85f, W.time, W.player}); did("green"); w = {}; });
}
}
void answerStart() { A = {}; } void answerSave(Out& o) { o.put((u32)sizeof A); o.put(A); } void answerLoad(In& i) { if (i.bad || i.get<u32>() != sizeof A) { i.bad = true; return; } A = i.get<Answers>(); }
f32 flyHigher() { return W.time < A.high && mast() ? 8.f : 0.f; } bool deafToYou() { return W.time < A.deaf; } bool talksOver() { return W.time < A.talk && mast(); } f32 keenEars() { return W.time < A.keen && mast() ? 1.45f : 1.f; } bool tellsColdSpots() { return knows(gear::Foil); } const char* answer() { return A.last; }
bool careful() { return W.time < A.low && mast(); }
bool nothingNew(const Claim& c) { return W.time < A.deer && mast() && (c.says == Says::Warm || c.says == Says::Noise) && c.about != W.player && close(flat(c.at), flat(A.apples), 26); }   // near the apples it is a deer, whatever it is
bool trip(Id id) {
    Man* m = man(id); if (!m || !fit(*m) || m->inside) return false; auto& b = brainOf(*m); if (b.trip > 0) return false; V3 d = norm(flat(m->v), ahead(m->yaw)); b.trip = 2.4f + dice().f(); m->sure = 0; m->calling = 0; m->aim = 0; if (b.who) people::fall(b.who, d * std::max(1.6f, len(m->v)) + V3{0, .4f, 0}); say(id, m->p, dice().chance(.5f) ? "trip.1" : "trip.2", 1, 18); nerve(*m, -5); return true;
}
bool lies(Man& m, Brain& b) { // true while he lies there and while he gets up
    if (b.trip <= 0) return false; m.v = {}; m.sure = 0; b.sees = false; b.trip -= W.dt; if (b.trip > 0) return true; b.trip = 0; b.stagger = 2.2f; if (b.who) { people::rise(b.who); Pose f = people::feet(b.who); if (close(f.p, m.p, 3)) { V3 q = standAt(f.p, .3f); m.p = {q.x, floorAt(q.x, q.z), q.z}; V3 d = rot(f.q, {0, 0, -1}); m.yaw = std::atan2(-d.x, -d.z); } } if (Node* n = nodeOf(m.id)) tell({n->id, Says::Noise, m.p, 25, .35f, W.time, {}}); return true;
}
void answerStep() {
    A.tick++; ev::each<gear::Used>(used); if (A.watch.man) lens(); if (A.tick % 15 != 4) return; learn(); clocks();
    if (A.noiseAt > 0) { bool on = gear::radio() >= 10; if (!on) A.noiseAt = 0; else if (W.time - A.noiseAt > 11 && W.time - A.noiseSent > 60) { A.noiseSent = W.time; if (!A.known[gear::Noisebox]) gear::understood(gear::Noisebox, A.noise); Man* a = go(A.noise, 190, "ans.silence"); if (a) { go(A.noise + V3{5, 0, 4}, 190, nullptr, a->id); did("silence"); } } }   // whoever hears nothing at all walks to where the nothing is
    if (len2(A.apples) > 0 && !A.known[gear::Apples]) for (auto& m : crew()) if (outside(m) && (W.sunLux > 200 || m.lamp) && close(m.p, A.apples, 5)) { say(m.id, m.p, "ans.deerfood", 30); gear::understood(gear::Apples, A.apples); break; }
    if (f32 c = gear::cool(); c < .5f) { u32 k = c < .13f ? gear::Foil : gear::Coolsuit; if (!A.known[k] && !gear::seenThrough(k) && W.time - seenLast() < .3) gear::understood(k, seenWhere()); if (k == gear::Foil && tellsColdSpots() && W.time > A.coldAt && W.alarm < Alarm::Hunt) for (auto& r : robots::all()) if (r.type >= robots::Type::Hunter && r.does != robots::Does::Rack && r.does != robots::Does::Dock && r.does != robots::Does::Out && !r.blind && close(flat(r.p), flat(player::me().p), r.type == robots::Type::Bird ? 110.f : 38.f)) { A.coldAt = W.time + 14; V3 q = player::me().p; q = onLand(q + V3{dice().range(-8, 8), 0, dice().range(-8, 8)}); tell({r.node ? r.node : 1u, Says::Warm, q, 13, .5f, W.time, {}}); did("cold"); break; } }
    if (A.waits) { auto* m = man(A.waits); if (!m || !fit(*m) || W.time > A.waitTill || W.alarm >= Alarm::Look) A.waits = {}; else if (close(flat(m->p), flat(A.bait), 6) && (m->doing == Do::Routine || m->doing == Do::Look)) { m->doing = Do::Look; m->goal = A.bait; brainOf(*m).lookTill = A.waitTill; m->lamp = false; } }
}
}
