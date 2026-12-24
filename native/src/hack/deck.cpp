// The Deck: a flat aerial like a table-tennis bat in the right hand, a small screen on the left wrist. It points like a gun. LT listen, RT hold, X catch (long: wedge), LB next tape, RB play (long, at a machine: sit in it), R3 next link, both bumpers: dark.
#include "in.h"
#include "../forest/forest.h"
#include "../guns/guns.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../render/res.h"
#include "../robots/robots.h"
#include "../ui/ui.h"
#include <cstdio>
namespace hack {
using mind::NodeKind; using mind::Says;
static void blank(Reel& r) { r.kind = Tape::None; r.life = 0; r.plays = 0; r.label.clear(); }   // keeps the letters' memory
Deck d; static Controls k; static Wrist wr; static bool wantHold, played; static f32 outside, wantLock; static u32 locked = NONE, skip; static f32 loudFor; static f32 loudAs; static f32 actAge; static u32 alsoNode = NONE; static f32 alsoIn;
struct Ride { f32 sus = 0, yaw = 0, pitch = 0; V3 home; bool chair = false, asked = false; V3 eye, was; f32 left = 0; }; static Ride ride;
const Wrist& wr_() { return wr; } const Deck& deck() { return d; } const Wrist& wrist() { return wr; }
template <class S> static bool bareOf(const S& s) { if constexpr (requires { s.bare; }) return s.bare; else return false; } bool bare() { return bareOf(mission::now()); }   // he was held: his things lie on the bench
bool has() { if (bare()) return false; auto& l = mission::loadout(); if (l.kit.empty() && mission::items().empty()) return true; for (auto& s : l.kit) if (s == "deck") return true; return false; }
void act(const char* s) { snprintf(wr.act, sizeof wr.act, "%s", s); actAge = 0; if (!d.hand && W.time > .5) ui::note(wr.act, 3); }   // a coat, pliers or the recorder show what they did, also without a Deck
void dark(bool on) { if (d.dark == on) return; d.dark = on; if (on) { d.up = false; for (auto& p : t.plays) p.left = 0; if (d.seat) stand(); d.power = 0; loudFor = 0; } cue(Cue::Dark, player::me().p, NONE, on ? 1.f : 0.f); act(on ? "Everything off" : "On"); }

// ---- before all others: which buttons are the Deck's. Y belongs to guns/wheel.cpp: it asks for the Deck here
void raise(bool on) { if (on == d.hand || (on && !has() && !waspsHere())) return; d.hand = on; if (on) act("Deck"); }
void input() {
    k = C; bool have = has() || waspsHere(); if (!have && !d.wedged) { d.hand = false; if (!d.seat) return; }
    if (d.seat || flying()) { bool pl = C.padLast; Act menu = C.menu, map = C.map, ask_ = C.ask, dk = C.dark; C = {}; C.padLast = pl; C.menu = menu; C.map = map; C.ask = ask_; C.dark = dk; return; }
    if (player::me().inCar || player::me().down || player::me().dead) { d.hand = false; return; }
    if (!d.hand) return; if (waspsHere()) C.leftUse = {}; C.aim = C.fire = 0; C.aimA = C.fireA = {}; if (d.up || k.aim > .3f) { C.hands = {}; C.left = {}; C.leftUse = {}; C.strike = {}; C.run = {}; f32 l = len(C.move), most = d.wedged ? 1.f : .42f; if (l > most) C.move = C.move * (most / l); }
}

// ---- pointing
static f32 reachOf(u32 l, V3 from) { u32 f = far_(link(l)); f32 far0 = 120, leaf = 60; if (f == g.mast) far0 = 420, leaf = 300; else if (auto* m = robots::find(node(f).body); m && m->type == robots::Type::Bird) far0 = 420, leaf = 300; return through(from, pointAt(l), far0, leaf); }
static void point() {
    d.near_.clear(); Pose e = d.wedged ? d.wedge : player::eyes(); V3 dir = d.wedged ? rot(d.wedge.q, {0, 0, -1}) : player::aimDir(); auto& ls = mind::links(); u32 n = (u32)ls.size(), best = NONE, first = NONE, nc = 0; f32 bestA = 9; static f32 ang[MaxLinks]; static u16 cand[MaxLinks];
    for (u32 i = 0; i < n && i < MaxLinks; i++) { ang[i] = 9; if (!canPoint(i)) { ex(i).reach = 0; continue; } V3 to = pointAt(i) - e.p; f32 m = len(to); if (m > 430 || m < .3f) continue; f32 a = std::acos(clampf(dot(to, dir) / m, -1, 1)); if (a > .36f) continue; ang[i] = a; cand[nc++] = (u16)i; if (first == NONE || a < ang[first]) first = i; }
    // Whether radio gets there costs a ray, so four a step, and all in view take turns (in the direction of the farm there are dozens); what he points at is asked in every step.
    if (nc) { u32 at = (u32)(W.time * 60 + .5) * 4 % nc; for (u32 j = 0; j < 4 && j < nc; j++) { u32 i = cand[(at + j) % nc]; if (i != first) ex(i).reach = reachOf(i, e.p); } ex(first).reach = reachOf(first, e.p); }
    for (u32 j = 0; j < nc; j++) if (ex(cand[j]).reach > .02f) d.near_.push_back(cand[j]);
    std::sort(d.near_.begin(), d.near_.end(), [&](u32 a, u32 b) { return ang[a] != ang[b] ? ang[a] < ang[b] : a < b; }); if (d.near_.size() > 16) d.near_.resize(16);
    if (k.strike.pressed && d.near_.size() > 1) { u32 at = 0; while (at < d.near_.size() && d.near_[at] != d.link) at++; u32 nx = d.near_[(at + 1) % d.near_.size()]; if (ang[nx] < .21f) { d.link = nx; d.lock = .5f; d.listen = 0; skip = nx; } }
    for (u32 i : d.near_) { f32 a = ang[i]; if (i == d.link) a -= .05f; if (i == skip) a -= .06f; if (link(i).beads.size() && !ex(i).bait) a -= .012f; if (a < bestA) bestA = a, best = i; }
    f32 hold = d.link != NONE && d.link < n ? ang[d.link] : 9; bool ok = d.link != NONE && canPoint(d.link) && ex(d.link).reach > .01f && hold < (d.lock >= 1 ? .15f : .13f) && !(best != NONE && best != d.link && best != skip && d.lock >= 1 && !d.holding && ang[best] < .06f && hold > .09f);
    if (d.wedged && d.link != NONE && canPoint(d.link)) ok = true;
    if (ok) { outside = 0; f32 need = link(d.link).beads.size() ? .5f : hardly(.7f, .9f, 1.f); bool was = d.lock >= 1; d.lock = std::min(1.f, d.lock + W.dt / need); if (!was && d.lock >= 1) cue(Cue::Lock, pointAt(d.link), d.link, ex(d.link).reach); if (d.lock < 1 && best != NONE && best != d.link && ang[best] < .12f && best != skip && ang[best] + .03f < hold) d.link = best, d.lock = 0, d.listen = 0; }
    else if (d.link != NONE) { outside += W.dt; if (outside > (hold < .15f ? .25f : .6f) || d.lock < 1) { if (d.lock >= 1) cue(Cue::Lose, e.p, d.link); d.link = NONE; d.lock = 0; d.listen = 0; skip = NONE; } }
    if (d.link == NONE && best != NONE && ang[best] < .125f) d.link = best, d.lock = 0, d.listen = 0, outside = 0;
}
// ---- HOLD: you cannot delete, only be late
static f32 limit(u32 l) { auto& x = node(far_(link(l))); f32 s = hardly(1.4f, 1, .7f); switch (x.kind) { case NodeKind::Man: return 6 * s; case NodeKind::Eye: return 8 * s; case NodeKind::Seat: return 4 * s; case NodeKind::Body: { auto* m = robots::find(x.body); if (m && m->type == robots::Type::Hunter) return 5 * s; return (m && m->drive == robots::Drive::Rider ? 4 : 12) * s; } default: return 12 * s; } }
static f32 held; static u32 heldLink = NONE; static bool any;
static void letGo(bool over) {
    if (heldLink == NONE) return; u32 l = heldLink; auto& k_ = link(l); u32 f = far_(k_); bool sent = false; for (auto& b : k_.beads) if (b.held) { b.held = false; b.c.time = W.time; if (over) b.t = std::max(b.t, .99f); sent = true; } heldLink = NONE; d.holding = false; d.patience = 0;
    if (!over) { cue(Cue::Let, node(f).at, l); if (sent) act("Gone. It arrives as if new"); return; } cue(Cue::Over, node(f).at, l);
    auto& x = node(f); if (x.kind == NodeKind::Man) { ev::send(Said{x.body, x.at, "shout", 45}); act("He shouts it"); } else if (auto* m = robots::find(x.body)) { if (m->type == robots::Type::Hunter) { robots::order(m->id, {160, land::height(160, 250), 250}, 4); act("It flies home"); } else if (m->drive == robots::Drive::Rider) act("\"Lost my picture.\""); else ask(f, l, x.at); } else ask(f, l, x.at);
}
static void hold() {
    bool want = k.fireA.down && d.up; u32 l = d.link; if (want && l != NONE && d.lock < 1 && d.lock > .35f && link(l).beads.size()) d.lock = 1, cue(Cue::Lock, pointAt(l), l);
    if (heldLink != NONE && (!want || l != heldLink)) { letGo(false); return; } if (!want || l == NONE || d.lock < 1 || (heldLink == NONE && !k.fireA.pressed && k.fireA.held > 3)) return; auto& e = ex(l); auto& q = link(l); if (q.type == mind::LinkType::Thread || e.burnt > W.time) { if (k.fireA.pressed) cue(Cue::Nothing, node(far_(q)).at, l), act(q.type == mind::LinkType::Thread ? "Glass. Nothing to hold" : "Only crackle"); return; }
    if (heldLink == NONE) { heldLink = l; held = 0; any = false; d.holding = true; cue(Cue::Hold, node(far_(q)).at, l); if (e.bait) { t.told++; prove(far_(q), l, node(far_(q)).at); fixNow(d.wedged ? d.wedge.p : player::me().p); letGo(false); return; } }
    u32 f = far_(q); bool toIt = false; for (auto& b : q.beads) { if (!b.held && b.t < .97f) { b.held = true; if (!any) { any = true; act("It waits in your hand"); } } toIt |= b.held; }
    bool talks = node(f).kind == NodeKind::Man || node(f).kind == NodeKind::Gate || node(f).kind == NodeKind::Lamp; if (!talks || toIt) held += W.dt; f32 lim = limit(l); d.patience = clampf(1 - held / lim); d.power = std::max(d.power, link(l).type == mind::LinkType::Cable ? 3.f : 4.f);
    if (any && !alive(f)) { q.beads.clear(); heldLink = NONE; d.holding = false; d.patience = 0; cue(Cue::Never, node(f).at, l); act("It never leaves"); return; } if (held > lim) { letGo(true); wantHold = false; }
}
// ---- CATCH: the last 8 s
bool catchTape(u32 l) {
    if (l >= mind::links().size()) return false; auto& q = link(l); auto& e = ex(l); u32 f = far_(q); auto& x = node(f); Reel r{}; r.from = f; r.of = x.kind; r.life = 1; r.made = (f32)W.time; r.lux = W.sunLux + W.skyLux; auto fresh = [&](const Past& p) { return W.time - p.t < 9 && p.t > 0; }; char b[96] = "";
    if (e.burnt > W.time || q.type == mind::LinkType::Thread) { cue(Cue::Nothing, x.at, l); act("Only crackle"); return false; }
    if (x.kind == NodeKind::Man || x.kind == NodeKind::Seat) { if (fresh(e.said)) { r.claim = e.said.c; r.kind = r.claim.says == Says::Clear ? Tape::Clear : Tape::Voice; } }
    else if (f == g.mast) {}                                         // nothing to catch: it only listens
    else if (fresh(e.order) && (x.kind != NodeKind::Eye)) { r.kind = Tape::Order; r.claim = e.order.c; } else if (fresh(e.help)) { r.kind = Tape::Help; r.claim = e.help.c; }
    else if (x.kind == NodeKind::Eye || x.kind == NodeKind::Body) { r.kind = fresh(e.saw) ? Tape::SceneWithYou : Tape::Scene; r.claim = fresh(e.saw) ? e.saw.c : mind::Claim{f, Says::Clear, x.at, 5, 1, W.time, {}, 0, false}; }
    if (r.kind == Tape::None) { cue(Cue::Nothing, x.at, l); act("Nobody has spoken here"); return false; }
    if (r.kind == Tape::Scene || r.kind == Tape::SceneWithYou) snprintf(b, sizeof b, r.kind == Tape::Scene ? "%s, nothing there" : "%s, and you in it", nameOfNode(f)); else sentence(r.claim, f, b, sizeof b); 
    u32 at = d.now; if (at >= d.slots || d.reel[at].kind != Tape::None) for (u32 i = 0; i < d.slots; i++) if (d.reel[i].kind == Tape::None) { at = i; break; } if (at >= d.slots) at = 0; r.label.swap(d.reel[at].label); d.reel[at] = std::move(r); d.reel[at].label.assign(b); d.now = at; cue(Cue::Catch, x.at, l); act("Caught"); return true;
}
// ---- PLAY
void stopPlay(u32 l) { for (auto& p : t.plays) if (p.link == l) p.left = 0; }
static void endOf(Playing& p) { u32 f = far_(link(p.link)); if (auto* v = deviceOf(f)) v->fed = 0;  d.playing = 0; d.fed = NONE; cue(Cue::Stop, node(f).at, p.link); }
// Words caught about him name the place where he was then, and often he still sits there: played back, they led everybody to him. And an order caught at the mast names the mast. So a tape whose place lies near him or under the hearer's feet is cut to another name: away from him, at a walk's distance from who hears it.
static V3 cutPlace(V3 at, V3 hearer) {
    V3 me = d.wedged ? d.wedge.p : player::me().p; if (dist2(flat(at), flat(me)) > 50 * 50 && dist2(flat(at), flat(hearer)) > 18 * 18) return at; V3 away = norm(flat(hearer - me), {1, 0, 0}); f32 best = -1e9f; V3 to = at;
    for (u32 i = 0; i < places(); i++) { V3 p = place(i); f32 h = dist(flat(p), flat(hearer)), m = dist(flat(p), flat(me)); if (h < 24 || h > 150 || m < 50) continue; f32 s = dot(norm(flat(p - hearer)), away) * 40 + std::min(m, 120.f) * .4f - std::abs(h - 55) * .5f; if (s > best) best = s, to = p; } to.y = land::height(to.x, to.z); return to;
}
bool feed(const Reel& r, u32 l, f32 power, bool own) {
    if (l >= mind::links().size()) return false; auto& q = link(l); auto& e = ex(l); u32 f = far_(q); auto& x = node(f); auto no = [&](const char* s) { cue(Cue::Nothing, x.at, l); act(s); return false; };
    if (!q.alive || r.kind == Tape::None) return no("No tape"); if (q.type == mind::LinkType::Thread) return no("Glass. Nothing gets in"); if (e.burnt > W.time) return no("Only crackle"); if (e.bait) { prove(f, l, x.at); fixNow(d.wedged ? d.wedge.p : player::me().p); return true; }
    bool eye = x.kind == NodeKind::Eye || x.kind == NodeKind::Body; auto put = [&](mind::Claim c) { c.lie = true; c.time = W.time; if (q.beads.size() < 8) q.beads.push_back({c, 0, c.says == Says::Order ? .8f : x.kind == NodeKind::Man ? 1.2f : .9f}); }; auto running = [&](f32 left, bool blind) { if (t.plays.size() >= 8) return false; Playing p; p.r.kind = r.kind; p.r.claim = r.claim; p.r.from = r.from; p.link = l; p.left = left; p.power = power; p.own = own; p.from = pointAt(l); if (blind) { if (auto* v = deviceOf(f)) v->fed = left, v->sure = 0; else if (robots::find(x.body)) p.robot = 1; } t.plays.push_back(p); d.playing = left; d.fed = l; return true; };
    for (auto& p : t.plays) if (p.link == l && p.left > 0) return no("It already sees a tape");
    switch (r.kind) {
    case Tape::Noise: if (!running(20, true)) return false; act("Noise. It knows that is a trick"); break;
    case Tape::Scene: case Tape::SceneWithYou: {
        if (!eye) return no("It has no eyes"); if (r.from != f && r.kind == Tape::SceneWithYou) { V3 there = cutPlace(r.claim.at, x.at); put({f, Says::Person, there, 3, .9f, W.time, W.player, 0, true}); char b[64]; snprintf(b, sizeof b, "%s sees you at %s", nameOfNode(f), whereIs(there)); act(b); loudFor = 2; break; }
        f32 now = W.sunLux + W.skyLux, change = std::abs(std::log2((now + 1) / (r.lux + 1))), left = (r.from == f ? 40 - f32(W.time - r.made) / 30 : 20.f) * (change > .8f ? .5f : 1) * (ex(l).reach > .4f || own ? 1 : .5f) * r.life; if (left < 2) return no("The tape is too old"); if (!running(left, true)) return false; char b[64]; snprintf(b, sizeof b, "%s sees the past", nameOfNode(f)); act(b); break; }
    case Tape::Order: { if (x.kind != r.of) return no("That order is for something else"); mind::Claim c = r.claim; c.about = x.body; c.teller = q.a == f ? q.b : q.a; if (kindOf(x.body) == Kind::Device) c.at = x.at; else if (c.order != 4) c.at = cutPlace(c.at, x.at); put(c); loudFor = 2; char b[96]; sentence(c, f, b, sizeof b); act(b); break; }
    case Tape::Help: if (x.kind != NodeKind::Body) return no("Only a machine can ask for that"); put({f, Says::Help, x.at, 4, .8f, W.time, x.body, 0, true}); loudFor = 2; act("It raises a hand that is not raised"); break;
    case Tape::Clear: case Tape::Voice: { if (x.kind != NodeKind::Man && x.kind != NodeKind::Relay && x.kind != NodeKind::Body && x.kind != NodeKind::Seat) return no("It has no voice"); if (e.voiceUsed) { ask(f, l, r.claim.at); act("\"He said that before.\""); loudFor = 1; break; } e.voiceUsed = true; mind::Claim c = r.claim; c.teller = f; V3 best; if (r.kind == Tape::Clear && mind::guess(best) > .05f) c.at = best; if (r.kind == Tape::Voice) c.at = cutPlace(c.at, x.at); put(c); loudFor = 2; char b[96]; sentence(c, f, b, sizeof b); act(b); break; }
    default: return false; }
    if (r.kind != Tape::Noise) t.told++; loudAs = power; e.usedBy++; cue(Cue::Play, x.at, l); return true;
}
void say(const Reel& r, u32 l) { bool cable = l < mind::links().size() && link(l).type == mind::LinkType::Cable; if (feed(r, l, cable ? 3.f : 9.f, cable)) { d.battery = std::max(0.f, d.battery - .002f); } }
static void play() {
    if (k.left.released && k.left.held < .5f) { for (u32 i = 0; i <= d.slots; i++) { d.now = (d.now + 1) % (d.slots + 1); if (d.now == d.slots || d.reel[d.now].kind != Tape::None) break; } }                    // the last place on the ring is Noise
    u32 l = d.link; bool can = l != NONE && d.lock >= 1; if (k.leftUse.down && k.leftUse.held > .8f && !played && can) { auto& x = node(far_(link(l))); auto* m = robots::find(x.body); if (m && ex(l).burnt < W.time && link(l).type != mind::LinkType::Thread && dist(m->p, player::me().p) < 60) { played = true; sit(m->id, 45, false); return; } }
    if (k.leftUse.released) { bool was = played; played = false; if (was || k.leftUse.held > .8f || !can) return; for (auto& p : t.plays) if (p.link == l && p.left > 0) { p.left = 0; act("Stopped in time"); return; }
        bool cable = link(l).type == mind::LinkType::Cable; if (d.now >= d.slots) { Reel n{}; n.kind = Tape::Noise; n.life = 1; n.from = NONE; feed(n, l, 10, cable); return; } auto& r = d.reel[d.now]; if (!feed(r, l, cable ? 3.f : 9.f, cable && ex(l).box < g.dev.size())) return; r.plays++; if (r.kind == Tape::Scene || (r.kind == Tape::SceneWithYou && far_(link(l)) == r.from)) r.life = std::max(.25f, r.life - .25f); else if (r.plays >= (r.kind == Tape::Help || r.kind == Tape::SceneWithYou ? 2 : r.kind == Tape::Order ? 3 : 4)) blank(r); }
}
static void playsStep() {
    for (size_t i = 0; i < t.plays.size(); i++) { auto& p = t.plays[i]; f32 was = p.left; p.age += W.dt; bool aimed = p.own || (d.up && d.link == p.link && d.lock > .5f) || (d.wedged && d.link == p.link); if (!aimed) p.left = std::min(p.left, .6f); p.left -= W.dt; u32 f = far_(link(p.link)); if (!p.own) d.power = std::max(d.power, p.power); if (d.fed == p.link) d.playing = std::max(0.f, p.left); if (auto* v = deviceOf(f)) v->fed = std::max(v->fed, p.left > 0 ? .1f : 0); else if (p.robot) if (auto* m = robots::find(node(f).body)) m->sure = 0;   // it sees the past: whatever stands there now, it is never sure
        if (p.r.kind == Tape::Noise) { if (p.age >= 4 && p.robot < 2) { if (robots::find(node(f).body)) robots::jam(node(f).body, 20); p.robot = 2; prove(f, p.link, node(f).at); p.left = 0; } }
        else if (p.age > 8 && p.age - W.dt <= 8) { V3 e, dir; f32 r, c; if (auto* v = deviceOf(f)) { f32 kept = v->fed; v->fed = 0; for (auto& m : mind::men()) if (m.alive && !m.down && covers(f, m.p)) { ask(f, p.link, m.p); break; } v->fed = kept; } (void)e; (void)dir; (void)r; (void)c; }
        if (p.left <= 0) { bool ran = was > 0 && was < .1f && p.age > 6 && aimed && p.r.kind != Tape::Noise; u32 l = p.link; if (p.r.kind == Tape::Noise && p.robot < 2) prove(f, l, node(f).at); endOf(t.plays[i]); if (ran) ask(f, l, node(f).at); t.plays.erase(t.plays.begin() + (ptrdiff_t)i); i--; } }
}
// ---- the seat: you see with its eye, walk with its legs. Running, straying and wrong answers show a stranger's hand
void sit(Id m, f32 s, bool chair) { auto* r = robots::find(m); if (!r || d.seat || r->drive == robots::Drive::Off) return; robots::ride(m, W.player); d.seat = m; d.seatLeft = s; ride = {}; ride.chair = chair; ride.home = r->p; V3 f = rot(r->q, {0, 0, -1}); ride.yaw = std::atan2(-f.x, -f.z); ride.eye = ride.was = r->p; cue(Cue::SitDown, r->p); act("You are in it"); }
void stand() { if (!d.seat) return; robots::ride(d.seat, {}); cue(Cue::StandUp, player::me().p); d.seat = {}; d.seatLeft = 0; act("Back in your own skin"); }
static void rideStep() {
    if (!d.seat) return; auto* m = robots::find(d.seat); if (!m || m->health <= 0 || m->drive == robots::Drive::Off) { stand(); act("The picture is gone"); return; } d.seatLeft -= W.dt; ride.yaw = wrapAngle(ride.yaw - k.look.x); ride.pitch = clampf(ride.pitch - k.look.y, -1, 1); robots::steer(d.seat, k.move, {ride.yaw, ride.pitch}, k.hands.down); static const f32 up[] = {1.6f, .55f, 1.1f, 1.9f, 0, 0, 0}; ride.was = ride.eye; ride.eye = m->p + V3{0, up[(int)m->type % 7], 0};
    if (!ride.chair) d.power = std::max(d.power, 9.f); f32 far0 = dist(m->p, player::me().p), v = len(flat(m->v)); ride.sus += W.dt * ((v > 2.5f ? .05f : 0) + (dist(m->p, ride.home) > 45 ? .02f : 0) + (W.alarm >= Alarm::Look ? .015f : 0) + .004f); if (ride.sus > .6f && !ride.asked) { ride.asked = true; cue(Cue::Asked, m->p); ev::send(Said{m->id, m->p, "notyou", 25}); act("\"Who's in that one?\""); }
    if (k.leftUse.released && d.now < d.slots) { auto& r = d.reel[d.now]; if (r.kind == Tape::Clear && ride.asked) { ride.asked = false; ride.sus = .1f; blank(r); t.told++; act("\"It was leaves.\""); cue(Cue::Play, m->p); } else if (r.kind == Tape::Voice) { mind::Claim c = r.claim; c.lie = true; c.teller = m->node; t.told++; mind::tell(c); blank(r); cue(Cue::Play, m->p); } } if (k.left.released) d.now = (d.now + 1) % (d.slots + 1);
    if (ride.sus >= 1) { prove(m->node, linkOf(m->node), m->p); stand(); return; } if (d.seatLeft <= 0 || k.crouch.pressed || far0 > (ride.chair ? 160.f : 75.f)) stand();
}
void show(f32 part) { waspShow(part); if (!d.seat) return; draw::Camera c; c.at = {mix(ride.was, ride.eye, part), yawPitchRoll(ride.yaw, ride.pitch)}; c.fovY = 1.2f; c.near_ = .25f; draw::camera(c); }

// the aerial itself, in the right hand: low beside the body, up in front of the eye while it listens
static void inHands() { static bool was; if (W.time < .05) was = false; bool on = d.hand && !d.wedged && has(); if (!on) { if (was) player::holdItem(0, {}, {}); was = false; return; } was = true; f32 r = smooth(0, 1, d.raise); player::holdItem(res::model("kit/deck"), {{mix(.21f, .11f, r), mix(-.27f, -.145f, r), mix(-.38f, -.46f, r)}, {}}, {{-.2f, .03f, .02f}, {}}); }
// every cue also trembles in the hands
static void tremble() { if (d.holding) plat::rumble({0, 0, 0, .12f + .5f * sq(1 - d.patience)}); }

// ---- what the wrist says
void wristStep() {
    actAge += W.dt; if (actAge > 6) wr.act[0] = 0; wr.warn = std::max({d.clicks * .5f, d.holding ? 1 - d.patience : 0.f}); if (waspLine(wr.what, sizeof wr.what)) { snprintf(wr.name, sizeof wr.name, "Wasp"); wr.also[0] = 0; wr.quality = 1; return; } if (d.link == NONE) { wr.name[0] = wr.what[0] = wr.also[0] = 0; wr.quality = 0; alsoNode = NONE; return; }
    auto& l = link(d.link); auto& e = ex(d.link); u32 f = far_(l); auto& x = node(f); wr.quality = e.reach * std::max(.2f, l.quality); snprintf(wr.name, sizeof wr.name, "%s", nameOfNode(f)); wr.what[0] = 0;
    if (d.lock >= 1) { d.listen += W.dt; if (d.listen > 1) e.heard = W.time; const Past* p = nullptr; f64 t0 = W.time - 12; for (auto* q : {&e.said, &e.order, &e.help}) if (q->t > t0) t0 = q->t, p = q; if (e.burnt > W.time) snprintf(wr.what, sizeof wr.what, "crackle"); else if (l.type == mind::LinkType::Thread) snprintf(wr.what, sizeof wr.what, "glass thread"); else if (f == g.mast) { V3 at; f32 s = mind::guess(at); if (d.listen > 5) { g.mindRead = true; g.reading = 60; } if (d.listen > 5 && s > .05f) snprintf(wr.what, sizeof wr.what, "It thinks: %s", whereIs(at)); else snprintf(wr.what, sizeof wr.what, d.listen > 5 ? "It has no idea of you" : "Listening..."); } else if (p) sentence(p->c, f, wr.what, sizeof wr.what); else if (auto* m = robots::find(x.body)) { const char* w = m->drive == robots::Drive::Rider ? "breath: somebody rides it" : m->drive == robots::Drive::Warden ? "WARDEN steers it" : m->drive == robots::Drive::Lost ? "lost" : "a loop, even as a clock"; snprintf(wr.what, sizeof wr.what, "%s, battery %d %%", w, int(m->battery * 100)); } else if (x.kind == NodeKind::Eye) snprintf(wr.what, sizeof wr.what, "sees %s", whereIs(x.at)); else snprintf(wr.what, sizeof wr.what, "silent"); } else d.listen = 0;
    alsoIn -= W.dt; if (d.listen > 1.2f && alsoIn <= 0) { alsoIn = .5f; V3 at = x.at, eye, dir; f32 r, c; if (x.kind == NodeKind::Eye && viewOf(f, eye, dir, r, c)) { V3 h = flat(dir); at = eye + norm(h) * 9; at.y = land::height(at.x, at.z); } alsoNode = witness(f, at); if (alsoNode != NONE) snprintf(wr.also, sizeof wr.also, "Also seen by: %s", nameOfNode(alsoNode)); else wr.also[0] = 0; } if (d.listen < 1) wr.also[0] = 0;
}
// ---- the step
static std::vector<u8> pending;
void start() { pending.clear(); d = {}; g = {}; t = {}; ride = {}; wr = {}; locked = NONE; skip = NONE; heldLink = NONE; held = 0; played = wantHold = false; outside = loudFor = loudAs = 0; actAge = 9; alsoIn = 0; waspStart(); clockStart(); sentStart(); d.near_.reserve(32); for (auto& r : d.reel) r.label.reserve(112); radioStart(); }
struct Kept { u32 kind, from, of, plays; mind::Claim c; f32 life, made, lux; }; void save(Out& o) {
    if (!pending.empty()) { o.b.insert(o.b.end(), pending.begin(), pending.end()); return; }   // loaded and not one step taken yet: what was read goes out again as it came
    o.put(g.built); if (!g.built) return; for (auto& r : d.reel) { o.put(Kept{(u32)r.kind, r.from, (u32)r.of, r.plays, r.claim, r.life, r.made, r.lux}); o.put(r.label); } o.put(d.battery); o.put(d.slots); o.put(d.now); o.put(d.clips); o.put(d.wedged); o.put(d.wedge); o.put(d.dark); o.put(d.hand); o.put(t.lies); o.put(t.told); o.put(t.mistakes); o.put(t.twice); o.put(t.words); o.put(t.nextBait); o.put(t.baitDev != NONE); o.put(t.threads);
    o.put(g.nextGate); o.put(g.gateShut); o.put(g.mindRead); o.put(g.reading); o.put(g.night); o.put((u32)g.dev.size()); for (auto& v : g.dev) { o.put(v.power); o.put(v.dead); o.put(v.clip); o.put(v.armed); o.put(v.on); o.put(v.want); o.put(v.covered); o.put(v.turn); o.put(v.at); bool cutOff = v.link != NONE && !link(v.link).alive; o.put(cutOff); }
    u32 n = (u32)g.x.size(); o.put(n); for (auto& e : g.x) o.put(e); radioSave(o); waspSave(o); clockSave(o);
}
// the graph itself comes back with mind (loaded after us): so we keep the bytes and lay them over the graph in the first step
void load(In& i) { pending.assign(i.b.begin() + (ptrdiff_t)i.at, i.b.end()); }
static void unpack() {
    if (pending.empty()) return; std::vector<u8> bytes; bytes.swap(pending); In i{bytes}; if (!i.get<bool>()) return; build(); for (auto& r : d.reel) { Kept c = i.get<Kept>(); r.kind = (Tape)c.kind; r.from = c.from; r.of = (NodeKind)c.of; r.plays = (u8)c.plays; r.claim = c.c; r.life = c.life; r.made = c.made; r.lux = c.lux; r.label = i.text(); } d.battery = i.get<f32>(); d.slots = i.get<u32>(); d.now = i.get<u32>(); d.clips = i.get<u32>(); d.wedged = i.get<bool>(); d.wedge = i.get<Pose>(); d.dark = i.get<bool>(); d.hand = i.get<bool>(); t.lies = i.get<u32>(); t.told = i.get<u32>(); t.mistakes = i.get<u32>(); for (auto& w : t.twice) w = i.get<f64>(); t.words = i.get<f64>(); f64 nb = i.get<f64>(); if (i.get<bool>()) { makeBait(); t.nextBait = nb; } t.threads = i.get<u32>();
    g.nextGate = i.get<f64>(); g.gateShut = i.get<f64>(); g.mindRead = i.get<bool>(); g.reading = i.get<f32>(); g.night = i.get<bool>(); u32 n = i.get<u32>(); for (u32 a = 0; a < n && a < g.dev.size() && !i.bad; a++) { auto& v = g.dev[a]; v.power = i.get<bool>(); v.dead = i.get<bool>(); v.clip = i.get<bool>(); v.armed = i.get<bool>(); v.on = i.get<f32>(); v.want = i.get<f32>(); v.covered = i.get<f32>(); v.turn = i.get<f32>(); v.at = i.get<V3>(); if (i.get<bool>() && v.link != NONE) link(v.link).alive = false; if (v.dead && v.node != NONE) node(v.node).state = mind::NodeState::Dead; }
    n = i.get<u32>(); for (u32 a = 0; a < n && a < MaxLinks && !i.bad; a++) { Extra e = i.get<Extra>(); if (!ex(a).mine) ex(a) = e; else { auto w = ex(a).w; u32 box = ex(a).box; ex(a) = e; ex(a).w = w; ex(a).box = box; } } if (!i.bad) radioLoad(i), waspLoad(i), clockLoad(i); if (i.bad) WARN("hack: the save is short");
}
static void clips() { for (auto& v : g.dev) if (v.clip && v.armed) for (auto& l : mind::links()) if (ex(l.id).box < g.dev.size() && &g.dev[ex(l.id).box] == &v) for (auto& b : l.beads) if (!b.c.lie && b.c.says == Says::Person && !b.held) { b.held = true; b.t = std::min(b.t, .5f); v.armed = false; v.sure = 6 * hardly(1.4f, 1, .7f); act("The clip holds a sighting"); cue(Cue::Hold, v.at, l.id); }
    for (auto& v : g.dev) if (v.clip && v.kind == Dev::Box && v.sure > 0) { v.sure -= W.dt; if (v.sure <= 0) for (auto& l : mind::links()) if (l.id != heldLink && ex(l.id).box < g.dev.size() && &g.dev[ex(l.id).box] == &v) for (auto& b : l.beads) if (b.held) b.held = false, b.c.time = W.time, cue(Cue::Let, v.at, l.id); } }
void step() {
    unpack(); graphStep(); d.slots = 3; for (auto& s : mission::loadout().wear) if (s == "powerpack") d.slots = 5; d.power = 0; if (k.dark.pressed) dark(!d.dark); bool up = !d.seat && !flying() && has() && d.hand && !d.dark && d.battery > 0 && k.aim > .3f; bool was = d.up; d.up = up; if (up != was) cue(up ? Cue::Raise : Cue::Lower, player::me().p); d.raise = toward(d.raise, up ? 1.f : 0.f, W.dt / .35f);
    if (d.wedged && dist(player::me().p, d.wedge.p) > 30) d.up = false;
    if (d.up && d.raise > .6f) { point(); hold(); play(); if (k.hands.released && k.hands.held < .55f && d.link != NONE && d.lock >= 1) catchTape(d.link); if (k.hands.down && k.hands.held >= .7f && !d.wedged && k.hands.held - W.dt < .7f) { d.wedged = true; d.wedge = player::eyes(); d.wedge.p += rot(d.wedge.q, {0, -.1f, -.4f}); cue(Cue::Wedge, d.wedge.p); act("Wedged. Work it from 30 m of cord"); } }
    else { if (heldLink != NONE) letGo(false); if (!d.wedged) { d.link = NONE; d.lock = 0; d.listen = 0; d.near_.clear(); } }
    if (d.hand && !d.up && !d.seat && !flying() && k.leftUse.released && k.leftUse.held < .5f) waspUp(); waspStep(k); clockStep(); playsStep(); rideStep(); clips(); if (loudFor > 0) { loudFor -= W.dt; d.power = std::max(d.power, loudAs); if (loudFor <= 0) loudAs = 0; }
    f32 b = d.battery; d.battery = clampf(d.battery - W.dt * (d.power > 0 ? 1 / 720.f : 0) - (d.up ? W.dt / 5400 : 0)); if (b > 0 && d.battery <= 0) { cue(Cue::Flat, player::me().p); act("Battery flat"); for (auto& p : t.plays) if (!p.own) p.left = 0; if (d.seat) stand(); }
    truthStep(); radioStep(); wristStep(); linesStep(); inHands(); tremble(); moveBeads();
}
}
