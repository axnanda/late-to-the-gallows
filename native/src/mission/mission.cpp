// The evening: five legs, mast, shutter, drive, the count of hours, technician and truck, the way out.
#include "inside.h"
#include "../cars/cars.h"
#include "../deep/deep.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../forest/forest.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../robots/robots.h"
#include "../tales/tales.h"
namespace mission {
State S; Extra X; Rng rng; const State& now() { return S; }
static const Rules table[4] = {{2.4f, 2, 2, 2, 14, .7f, 1, true, true, true}, {1.9f, 3, 4, 3, 10, 1, 2, true, true, true}, {1.4f, 4, 5, 4, 7, 1.3f, 3, true, false, false}, {1.4f, 5, 6, 4, 7, 1.3f, 3, false, false, false}};
const Rules& rules() { return table[(int)W.hard & 3]; }
enum Code : u32 { PullFuse = 0x4d0001, CutLine, StopGen, StopNest, CutGuy, SetCharge, FireCharges, LiftShutter, WedgeShutter, FeelCase, OpenCase, ShutTin, OpenTin, RestHere, GoHome, PryDam, SearchCamp, FreeLocal, TakeKey, LiftHook, TakeThings, PickUp, SmashPole, SmashGen };
static f32 flatDist(V3 a, V3 b) { f32 x = a.x - b.x, z = a.z - b.z; return std::sqrt(x * x + z * z); }
static f32 clock24(f32 h) { return h < 12 ? h + 24 : h; }
static bool dark() { return clock24(W.hour) > 18.25f; }

// ---- WARDEN's graph: what loses power or voice there
static mind::Node* relay() { for (auto& n : mind::nodes()) if (n.kind == mind::NodeKind::Relay && flatDist(n.at, X.t[TMast].at) < 30) return &n; return nullptr; }
static void voice(bool on) { // the mast speaks, or not
    if (S.mast == on) return; S.mast = on; mind::mast(on); if (auto* n = relay()) { n->power = on; n->state = on ? mind::NodeState::Fine : mind::NodeState::Dead; for (auto& l : mind::links()) if ((l.a == n->id || l.b == n->id) && l.type == mind::LinkType::Radio) l.alive = on; }
    if (on) { S.legs &= ~u32(Mast); say("mast.back", true); } else { leg(Mast, X.t[TMast].dead ? "You felled the mast" : "The mast ran out of battery"); }
}
static void current(bool on) { if (S.power == on) return; S.power = on; for (auto& n : mind::nodes()) if ((n.kind == mind::NodeKind::Eye || n.kind == mind::NodeKind::Lamp || n.kind == mind::NodeKind::Gate) && flatDist(n.at, FARM) < 150) n.power = on; if (X.dim > 0) return; if (!on) leg(Power, "Their lights went out"); else if (S.legs & Power) { S.legs &= ~u32(Power); say("power.back"); } }
void flicker(f32 s) { if (S.grid && S.power && !S.generator && s > 0) { X.dim = std::min(s, 40.f); current(false); } }
static void report(V3 at, f32 sure) { if (auto* n = relay(); n && S.mast) mind::tell({n->id, mind::Says::Fault, at, 8, sure, W.time, {}, 0, false}); }   // something of theirs stopped: a man with a tool box comes, no hunt
void leg(u32 which, const char* how) { if (S.legs & which) return; S.legs |= which; if (which & (Power | Line | Wings)) { static const f32 grace[] = {3600, 900, 180, 60}; X.techWait = std::max(X.techWait, grace[(int)W.hard & 3]); } /* he looks for his boots first: time to use what you broke */ ev::send(::Leg{which}); mark(Mark::Leg, player::me().p, how); X.how = how; if (S.phase != Phase::Van) game::askSave("leg"); LOG("leg %u: %s", which, how); }

// ---- how things of theirs end
static void fell(u32 t, bool wreck, const char* how) {
    Target& q = X.t[t]; if (q.dead) { q.wreck |= wreck; return; } q.dead = true; q.wreck = wreck; q.hurt = 0;
    switch (t) {
        case TPole: S.grid = false; if (!X.t[TGen].dead) { X.genIn = 10; once(8, "gen.starts"); } report(q.at, .5f); mark(Mark::Leg, q.at, how); break;
        case TSplice: S.line = false; leg(Line, how); report(q.at, .4f); break;
        case TGen: S.generator = false; X.genIn = -1; report(q.at, .5f); mark(Mark::Leg, q.at, how); break;
        case TNest: leg(Wings, how); X.wingsIn = 240; report(q.at, .4f); break;
        case TMast: ev::send(Noise{W.player, q.at, 260, Noise::Metal}); voice(false); say("mast.down"); break;
        case TGuy0: case TGuy1: case TGuy2: ev::send(Noise{W.player, q.at, 30, Noise::Metal}); { u32 n = 0; for (u32 i = TGuy0; i <= TGuy2; i++) n += X.t[i].dead; if (n >= 2) fell(TMast, true, "You cut the mast's wires"); else once(9, "guy.first"); } break;
        case TShutter: S.shutter = 0; S.wedged = true; mark(Mark::Drive, q.at, how); break;
        case TDam: X.flood = 34; once(10, "dam"); mark(Mark::Leg, q.at, "You let the beaver pond go"); break;
        case TNarrows: case TBridge: mark(Mark::Leg, q.at, how); break;
    }
}
static bool roadWhole() { return !tales::roadCut() && !X.t[TNarrows].dead && !X.t[TBridge].dead && !(X.t[TDam].dead && X.flood <= 0); }
static void mend(u32 t) { Target& q = X.t[t]; q.dead = false; q.hurt = 0; if (t == TPole) S.grid = true; if (t == TSplice) { S.line = true; S.legs &= ~u32(Line); } if (t == TNest) { S.legs &= ~u32(Wings); X.wingsIn = -1; } if (t == TGen && !S.grid) X.genIn = 3; say("mended.radio"); mark(Mark::Leg, q.at, "Their technician mended it"); }
static bool mine(Id by) { return by == W.player; }
void order(std::string_view key, f32 want) { if (key != "shutter" || S.phase == Phase::Van) return; if (want > .5f && S.power && !X.t[TShutter].dead) { S.wedged = false; X.up = 25; mark(Mark::Drive, X.t[TShutter].at, "WARDEN lifted the shutter"); } else X.up = 0; }
static void blows() {
    ev::each<hack::Told>([](const hack::Told& t) { order(t.key, t.want); });
    ev::each<Blast>([](const Blast& b) {
        for (u32 i = 0; i < Tgts; i++) { auto& q = X.t[i]; if (q.dead || q.kg <= 0) continue; f32 d = i == TMast || (i >= TGuy0 && i <= TGuy2) ? flatDist(b.at, q.at) : dist(b.at, q.at); if (i == TDam) d = std::max(0.f, d - 12); if (b.kg >= q.kg * std::max(1.f, sq(d / 1.6f)) || (b.kg > q.kg * 3 && d < q.reach + b.kg)) { static const char* how[] = {"You blew the fuse pole", "You blew their outside line", "You blew the generator", "You blew the pads at the landing", "You dropped the mast", "", "", "", "You blew the shutter", "", "You shut the Narrows", "You dropped the covered bridge"}; fell(i, true, how[i]); } }
        if (!S.driveDead && dist(b.at, S.drive) < 5 && b.kg > .15f) { if (S.shock) { S.driveDead = true; S.hasDrive = false; mark(Mark::Drive, b.at, "The drive did not survive the blast"); say("drive.dead"); } else S.shock = true; }
        if (mine(b.by)) X.habit[4]++;
    });
    ev::each<Hit>([](const Hit& h) { for (u32 i = 0; i < Tgts; i++) { auto& q = X.t[i]; if (q.dead || q.joule <= 0) continue; f32 d = i == TMast ? flatDist(h.at, q.at) : dist(h.at, q.at); if (d < q.hitR && (q.hurt += h.joule) >= q.joule) { static const char* how[] = {"You shot the fuse", "You shot their outside line", "You shot the generator", "You shot the pads' generator", "You shot the mast down", "You shot a guy wire", "You shot a guy wire", "You shot a guy wire", "You shot the shutter open", "You shot the dam", "", ""}; fell(i, i != TPole, how[i]); } } });
    ev::each<Noise>([](const Noise& n) { if (n.what == Noise::Fall && n.loud >= 90 && flatDist(n.at, X.t[TMast].at) < 5 && !X.t[TMast].dead) fell(TMast, true, "A tree took the mast with it"); });
    for (u32 i : {TPole, TSplice}) if (!X.t[i].dead && forest::fellOn(X.t[i].at, 1.2f)) fell(i, true, "A tree took their line down");
    if (u32(W.time * 60) % 15 == 0) { if (!X.t[TMast].dead && fallen("mast")) fell(TMast, true, "You brought the mast down"); if (!X.t[TGen].dead && fallen("generator")) fell(TGen, true, "You broke the generator"); }
    if (!X.t[TMast].dead) for (auto& c : cars::all()) if (flatDist(c.at.p, X.t[TMast].at) < 2.9f && std::abs(cars::tell(c.id).speed) > 8) fell(TMast, true, "You drove the mast down");
    ev::each<Shot>([](const Shot& s) { if (!mine(s.by)) return; X.card = true; if (s.loud >= 500 && flatDist(s.from, FARM) > 250) X.habit[2]++; });
    ev::each<Down>([](const Down& d) { if (!mine(d.by)) return; if (W.alarm < Alarm::Loud) X.habit[3]++; mark(Mark::Down, d.at, d.dead ? "A man did not get up" : "You put a man down"); });
}

// ---- hands: what X offers
void act(const player::Offer& o) {
    if (armsAct(o)) return; u32 n = o.code >> 24; u32 c = o.code & 0xffffff; X.acts++; X.lastAct = c; V3 me = player::me().p; auto noise = [&](f32 l) { ev::send(Noise{W.player, me, l, Noise::Tool}); };
    switch (c) {
        case PullFuse: noise(6); fell(TPole, false, "You pulled the fuse on the west road"); break;
        case CutLine: noise(4); fell(TSplice, false, "You cut their outside line"); break;
        case StopGen: noise(6); fell(TGen, false, "You stopped the generator"); break;
        case SmashPole: noise(60); fell(TPole, true, "You broke the fuse box on the west road"); break;   // quick, quiet and mended again, or slow, loud and for good
        case SmashGen: noise(60); fell(TGen, true, "You broke the generator"); break;
        case StopNest: noise(6); fell(TNest, false, "You stopped the pads at the landing"); break;
        case CutGuy: noise(14); fell(TGuy0 + n, true, ""); break;
        case SetCharge: if (S.charges) { S.charges--; guns::place(o.at, {0, 0, 1}, 1.3f, loadout().has("trigger") ? -1.f : 40.f, {}, W.player); once(11, loadout().has("trigger") ? "charge.trigger" : "charge.match"); noise(5); } break;
        case FireCharges: guns::fireCharges(W.player); break;
        case LiftShutter: S.shutter = 0; S.wedged = true; noise(loadout().gun[2] == "bar" && !X.key ? 28.f : 14.f); mark(Mark::Drive, o.at, "You got the shutter up"); break;
        case WedgeShutter: S.wedged = true; noise(5); mark(Mark::Drive, o.at, "You wedged the shutter"); break;
        case FeelCase: X.felt |= 1u << n; say(n == X.rack ? "rack.warm" : "rack.cold"); break;
        case OpenCase: if (n != X.rack || S.shutter > .5f || S.driveDead) break; S.hasDrive = true; X.callIn = 20; S.drive = me; ev::send(::Took{W.player, S.driveCase}); leg(Drive, "You have the drive"); say("drive.have"); break;
        case PickUp: S.hasDrive = true; ev::send(::Took{W.player, S.driveCase}); break;
        case ShutTin: S.silent = true; noise(4); once(12, "drive.silent"); break;
        case OpenTin: S.silent = false; break;
        case RestHere: X.rest = 3; S.resting = true; mark(Mark::Saved, me, "You rested"); break;
        case GoHome: win(!(S.hasDrive && !S.mast)); break;
        case TakeKey: X.key = true; say("key"); mark(Mark::Drive, me, "You have the officer's key"); break;
        case LiftHook: breakLoose(); break;
        case TakeThings: giveBack(); break;
    }
}
static player::Offer offeredNow[8]; static u32 offeredN; bool offering(u32 code, player::Offer& o) { for (u32 i = 0; i < offeredN; i++) if ((offeredNow[i].code & 0xffffff) == code) { o = offeredNow[i]; return true; } return false; }
static void hand(const char* verb, const char* what, V3 at, f32 secs, u32 code, u32 n = 0, Id on = {}) { player::Offer o; o.verb = verb; o.what = what; o.on = on ? on : makeId(Kind::Structure, 0xff00 + (code & 0xff) + n * 32); o.at = at; o.seconds = secs / std::max(.4f, mods().work); o.code = code | n << 24; player::offer(o, act); if (offeredN < 8) offeredNow[offeredN++] = std::move(o); }   // names stay under 16 letters: no memory is asked for
void foundKey() { X.key = true; say("key"); mark(Mark::Drive, player::me().p, "You have the officer's second key"); }
static void hands() {
    offeredN = 0;
    const auto& P = player::me(); V3 p = P.p; if (P.dead || P.down || P.inCar) return; const Loadout& l = loadout(); auto by = [&](V3 at, f32 r) { return flatDist(p, at) < r && std::abs(at.y - p.y) < 3.2f; }; bool pliers = l.has("pliers") && !S.bare, bar = l.gun[2] == "bar" && !S.bare;
    if (S.phase == Phase::Held) { if (S.bare && by(X.gearAt, 1.6f)) hand("Take my things", "", X.gearAt, 1.5f, TakeThings); hand("Lift the hook", "", p, 6, LiftHook); return; }
    if (S.bare && by(X.gearAt, 1.6f)) hand("Take my things", "", X.gearAt, 1.5f, TakeThings);
    if (auto& q = X.t[TPole]; by(q.at, q.reach)) { if (!q.dead) { hand("Pull the fuse", "", q.at, pliers ? 1.5f : 3, PullFuse); } if (!q.wreck) hand("Break the box", "", q.at + V3{0, .3f, 0}, bar ? 6.f : 14.f, SmashPole); if (auto& s = X.t[TSplice]; !s.dead) hand("Cut the line", "", s.at, pliers ? 1.5f : 3, CutLine); }
    if (auto& q = X.t[TGen]; !q.dead && by(q.at, q.reach)) hand("Stop the engine", "", q.at, 3, StopGen); if (auto& q = X.t[TGen]; !q.wreck && by(q.at, q.reach)) hand("Break engine", "", q.at + V3{0, .4f, 0}, bar ? 6.f : 14.f, SmashGen);
    if (auto& q = X.t[TNest]; !q.dead && by(q.at, q.reach)) hand("Stop the pads", "", q.at, 4, StopNest);
    if (!X.t[TMast].dead) { for (u32 i = 0; i < 3; i++) if (auto& q = X.t[TGuy0 + i]; !q.dead && by(q.at, 1.7f) && (pliers || bar || S.legs & Power)) hand("Cut the wire", "", q.at, pliers ? 6.f : 14.f, CutGuy, i); if (auto& q = X.t[TMast]; S.charges && !S.bare && by(q.at, 2.6f)) hand("Set a charge", "", q.at, 3.2f, SetCharge, TMast); }
    if (!S.hasDrive && !S.driveDead && by(X.rackAt[1], 3.4f)) {
        if (S.shutter > .5f) { f32 secs = X.key ? 4.f : !S.power ? 8.f : bar ? 25.f : W.hard <= Hard::Hard ? 40.f : 55.f; /* bare hands do it too, slowly, and it is heard: nobody stands before it with nothing to try */ hand(X.key ? "Use the key" : S.power && !bar ? "Force shutter" : "Lift shutter", "", X.t[TShutter].at, secs, LiftShutter); if (S.charges && !S.bare) hand("Set a charge", "", X.t[TShutter].at, 3.2f, SetCharge, TShutter); }
        else { if (!S.wedged) hand("Wedge shutter", "", X.t[TShutter].at, 4, WedgeShutter); for (u32 i = 0; i < 3; i++) if (by(X.rackAt[i], .9f)) { if (!(X.felt >> i & 1)) hand("Feel the case", "", X.rackAt[i], 1.2f, FeelCase, i); else if (i == X.rack) hand("Open latches", "", X.rackAt[i], 12, OpenCase, i); } }
    }
    if (!S.hasDrive && S.legs & Drive && !S.driveDead && by(S.drive, 1.4f)) hand("Pick it up", "", S.drive, 1, PickUp);
    if (S.hasDrive && !S.silent && S.driveBattery > 0 && l.has("tin") && !S.bare) hand("Shut it in tin", "", p, 2, ShutTin);
    if (l.has("trigger")) for (auto& c : guns::charges()) if (c.fuse < 0 && dist(c.at, p) > 12) { hand("Fire charge", "", p, .4f, FireCharges); break; }
    if (!X.key) for (auto& m : mind::men()) if ((m.down || m.tied || !m.alive) && std::string_view(m.name ? m.name : "") == "Rusk" && by(m.p, 1.7f)) hand("Take his key", "", m.p, 1, TakeKey, 0, m.id);
    bool half = S.hasDrive || !S.mast || deep::mindOut(); if (half && S.phase == Phase::Out && unseen()) for (auto& e : exits()) if (by(e, 14)) { hand("Go home", "", p, 3, GoHome); break; }
    if (X.calm > 8 && P.still > 1.2f) { bool roof = forest::roof(p) > .45f || (place("cellar") && by(place("cellar")->at, 8)); bool alone = true, far_ = P.stance > .5f; for (auto& m : mind::men()) { alone &= !m.alive || flatDist(m.p, p) > 40; far_ &= !m.alive || flatDist(m.p, p) > 90; } if (alone && (roof || far_ /* crouched in a hollow, far from everybody */)) hand("Rest here", "", p, 1.5f, RestHere); }
}

// ---- time: the count, the engine in the shed, the battery of the mast
u32 riders() { u32 n = 0; for (auto& c : robots::chairs()) { if (!c.taken) continue; if (!c.person) { n++; continue; } auto* m = mind::man(c.person); if (!m || (m->alive && !m->down && !m->tied && dist2(flat(m->p), flat(c.at)) < 4)) n++; } return n; }
void countStart() { f32 left = S.night == 1 ? 24 + 2 / 3.f : S.night == 2 ? 22.f : 20.f; f32 n = (f32)std::max(1u, X.chairsStart), h = clock24(W.hour); f32 hours = h < 24 ? std::max(.1f, std::min(left, 24.f) - h) * n + std::max(0.f, left - 24) : std::max(.1f, left - h); S.hoursSigned = COUNT - hours; }
static void count() {
    auto& c = robots::chairs(); S.chairs = c.empty() ? rules().riders : riders(); f32 h = clock24(W.hour), sit = h >= 24 && S.night == 1 ? std::min(1u, S.chairs) : S.chairs; f32 step = W.dt * W.worldSpeed / 3600; S.hoursSigned += step * sit;
    if (sit <= 0) S.count = 99; else { f32 need = COUNT - S.hoursSigned; if (h < 24 && S.night == 1) { f32 till = (24 - h) * sit; S.count = need < till ? h + need / sit : 24 + (need - till); } else S.count = h + need / sit; }
    if (!c.empty() && S.chairs == 0 && !(S.legs & Chairs)) leg(Chairs, "Nobody sits in their chairs"); if (S.legs & Chairs && S.chairs > 0) S.legs &= ~u32(Chairs);
    if (!S.unbound && S.hoursSigned >= COUNT) { S.unbound = true; say("count.full", true); mark(Mark::Talk, FARM, "A thousand hours. It needs nobody any more"); }
    static const f32 thanks[] = {5, 10, 15}; for (u32 i = 0; i < 3; i++) if (S.hoursSigned >= COUNT - thanks[i]) once(20 + i, i == 0 ? "count.5" : i == 1 ? "count.10" : "count.15", true);
}
static void machines() {
    f32 pass = W.dt * (S.resting ? 110.f : 1.f);   // whoever rests lets the clock run: what only lasts (the mast on its battery, the shutter's quiet time) is over with it. Three seconds of rest are five and a half minutes of waiting
    if (X.genIn > 0 && (X.genIn -= W.dt) <= 0) { X.genIn = -1; if (!X.t[TGen].dead && !S.grid) S.generator = true; } if (S.grid) S.generator = false; { bool on = S.grid || S.generator || X.genIn > 0; if (X.dim > 0 && (X.dim -= W.dt) <= 0) { X.dim = 0; S.power = !on; /* so that the change is told */ } current(on && (X.dim <= 0 || S.generator)); } feeds();
    if (S.power) S.mastBattery = std::min(360.f, S.mastBattery + W.dt * 2); else if ((S.mastBattery -= pass) <= 0) S.mastBattery = 0; if (S.mastBattery < 60 && !S.power) once(13, "mast.weak"); bool up = !X.t[TMast].dead && (S.mastBattery > 0 && (S.mast || S.mastBattery > 5)); voice(up);
    if (X.flood > 0) X.flood -= W.dt; if (X.wingsIn > 0) X.wingsIn -= W.dt;
    if (S.generator && (u32(W.time * 60) % 60) == 0) ev::send(Noise{{}, X.t[TGen].at, 35, Noise::Engine});
    if (const char* v = nullptr; S.shutter > .5f && u32(W.time * 60) % 140 == 0 && player::working(v) > 0 && v && !std::strcmp(v, "Force shutter")) ev::send(Noise{W.player, X.t[TShutter].at, 17, Noise::Metal});
    // the shutter: a motor holds it up. It lets go on LOOK, without current, without mast
    bool want = W.alarm >= Alarm::Look || !S.power || !S.mast; static const f32 calmFor[] = {60, 90, 150, 180}; if (want) X.quiet = calmFor[(int)W.hard & 3]; /* three minutes behind a silo with nothing to do were the dullest of the whole evening */ else X.quiet = std::max(0.f, X.quiet - pass); if (X.up > 0) X.up -= W.dt; f32 goal = X.t[TShutter].dead || S.wedged || (X.up > 0 && S.power) ? 0.f : want || (X.quiet > 0 && S.shutter > .5f) ? 1.f : 0.f; f32 was = S.shutter; S.shutter = toward(S.shutter, goal, W.dt * (goal > S.shutter ? 2.2f : .25f)); if (was < 1 && S.shutter >= 1) { ev::send(Noise{{}, X.t[TShutter].at, 60, Noise::Metal}); once(14, "shutter"); }
}
static void nerve() { // fear: they stay in the light, in pairs
    if ((X.nerveT -= W.dt) > 0) return; X.nerveT = 1; f32 sum = 0; u32 n = 0, away = 0; for (auto& m : mind::men()) { if (m.seat >= 0 || m.inside) continue; if (!m.alive || m.down || m.tied) { away++; continue; } sum += m.nerve; n++; } if (n + away == 0) return; f32 a = n ? sum / n : 0; if (!(S.legs & Nerve) && dark() && (n == 0 || a < 30)) { leg(Nerve, "They are afraid of the wood"); say("nerve"); } else if (S.legs & Nerve && n && a > 55) S.legs &= ~u32(Nerve);
}

// ---- the technician walks to what broke; their truck
static mind::Man* technician() { for (auto& m : mind::men()) if (m.alive && !m.down && !m.tied && m.name && (std::string_view(m.name) == "Technician" || std::string_view(m.name) == "Tech" || std::string_view(m.name) == "Whitcomb" || m.job == (u8)mind::Job::Tech)) return mind::man(m.id); return nullptr; }
static void technicianStep() {
    if (X.fixing >= 0) { auto& q = X.t[X.fixing]; auto* m = technician(); if (!m || !q.dead || q.wreck) { X.fixing = -1; X.techWait = 60; return; } m->goal = q.at; if (m->doing == mind::Do::Routine || m->doing == mind::Do::Sit) { m->inside = false; m->doing = mind::Do::Mend; } if (dist2(flat(m->p), flat(q.at)) < sq(3.5f)) { if ((X.tech += W.dt) > 45) { mend((u32)X.fixing); X.fixing = -1; X.techWait = 20; } } return; }
    if ((X.techWait -= W.dt) > 0) return; X.techWait = 4; if (W.alarm >= Alarm::Hunt) return; static const u8 order[] = {TPole, TGen, TSplice, TNest}; for (u8 i : order) if (X.t[i].dead && !X.t[i].wreck) { if (X.tech < 0) { X.tech = 0; } if (!technician()) return; X.fixing = i; X.tech = 0; say("tech.goes"); return; }
}
static void truckStep() {
    if (W.alarm == Alarm::Loud && X.truckIn < 0 && !X.truckHere && S.line) { X.truckIn = roadWhole() ? 150.f : 330.f; S.truckComes = true; say("truck.shots", true); } if (X.truckIn > 0 && (X.truckIn -= W.dt) <= 0) { X.truckHere = true; auto& r = westRoad(); std::span<const V3> way = r; f32 end = 1e9f; auto cut = [&](u32 t) { for (size_t k = 0; k < r.size(); k++) if (flatDist(r[k], X.t[t].at) < 45) { end = std::min(end, (f32)k); return; } }; if (X.t[TBridge].dead) cut(TBridge); if (X.t[TNarrows].dead || tales::roadCut()) cut(TNarrows); if (X.t[TDam].dead && X.flood <= 0) for (size_t k = 0; k < r.size(); k++) if (flatDist(r[k], X.t[TDam].at) < 110) { end = std::min(end, (f32)k); break; } way = way.first(std::clamp<size_t>((size_t)std::min(end, f32(r.size())), std::min<size_t>(8, r.size()), r.size())); while (way.size() > 8 && flatDist(way.back(), FARM) < 34) way = way.first(way.size() - 1); /* not into the crowd in the yard */ V3 d = norm(r[1] - r[0]); X.truck = cars::add(cars::Type::Truck, {r[0] + V3{0, .4f, 0}, yawPitchRoll(std::atan2(-d.x, -d.z), 0)}); S.truck = X.truck; if (X.truck) cars::driveAlong(X.truck, way, 14); mark(Mark::Seen, r[0], "Their truck came up the west road"); X.truckStood = 0; X.truckAt = r[0]; }
    if (X.truck && !cars::arrived(X.truck)) if (auto* c = cars::find(X.truck)) { if (flatDist(c->at.p, X.truckAt) > 1.5f) X.truckAt = c->at.p, X.truckStood = 0; else if ((X.truckStood += W.dt) > (c->on ? 14.f : 4.f)) cars::halt(X.truck); /* shot, wedged or in the ditch: they get out where it stands, and nobody waits in there until morning */ }
}

// ---- the drive calls, and away with it
bool unseen() { char why; f64 ago = 0; if (mind::attention(W.player, why) > .25f) return false; return W.alarm < Alarm::Hunt || (mind::lost(ago) && ago > 8); }   // they may still search: what counts is that nobody has you
static void driveStep() {
    V3 p = player::me().p; if (S.hasDrive) S.drive = p; bool out = (S.legs & Drive) != 0; if (!out || S.driveDead) return; if (S.driveBattery > 0) S.driveBattery -= W.dt;
    if (S.hasDrive) { if (land::spot(p.x, p.z).water > 1.05f) { if ((X.water += W.dt) > 3) { S.driveDead = true; S.hasDrive = false; say("drive.dead"); mark(Mark::Drive, p, "Deep water killed the drive"); } } else X.water = 0; }
    if ((X.callIn -= W.dt) <= 0) { X.callIn = 20; bool heard = S.mast || !(S.legs & Wings); if (S.driveBattery > 0 && !S.silent && heard && dist2(flat(S.drive), flat(FARM)) < sq(900)) { V3 at = S.drive + V3{rng.range(-26, 26), 0, rng.range(-26, 26)}; u32 teller = 0; if (auto* n = relay()) teller = n->id; mind::tell({teller, mind::Says::Warm, at, 40, .6f, W.time, S.driveCase, 0, false}); once(15, "drive.calls", true); } }
}
static void awayStep() {
    V3 p = player::me().p; bool goals = !S.mast && (S.hasDrive || S.driveDead) || deep::mindOut() /* the mind in the rock is out: nothing is left to speak for */, some = goals || !S.mast || S.hasDrive || S.driveDead; f32 far = flatDist(p, FARM); bool exit = far > 330; for (auto& e : exits()) exit |= flatDist(p, e) < 30 && far > 200;
    if (S.phase < Phase::Out && some && (goals || far > 200) && S.phase != Phase::Van) S.phase = Phase::Out; if (S.phase == Phase::Out && !some) S.phase = Phase::Work;
    if (goals && exit && unseen()) { S.away += W.dt / 20; if (S.away >= 1) win(!S.hasDrive); } else S.away = std::max(0.f, S.away - W.dt / 6);
}
static void phases() {
    V3 p = player::me().p; f32 d = flatDist(p, FARM); if (S.phase == Phase::Down && (S.legs || d < 330 || flatDist(p, X.t[TPole].at) < 160 || flatDist(p, X.t[TNest].at) < 140)) S.phase = Phase::Work; else if (S.phase == Phase::Work && d < 75) S.phase = Phase::Yard; else if (S.phase == Phase::Yard && d > 130) S.phase = Phase::Work;
    bool warm = W.alarm >= Alarm::Hunt || player::me().grabbedBy[0]; char why; X.calm = warm || mind::attention(W.player, why) > .15f ? 0 : X.calm + W.dt;
}
static u32 legsBroken() { u32 n = 0; for (u32 b = Power; b <= Nerve; b <<= 1) n += (S.legs & b) != 0; return n; }
static u32 nextLeg() { // the nearest leg he has not broken; it changes only when another is clearly nearer
    static u32 was = NONE; static const struct { u32 leg, t; } k[] = {{Power, TPole}, {Line, TSplice}, {Wings, TNest}, {Chairs, NONE}}; V3 me = flat(player::me().p); f32 best = 1e9f; u32 r = NONE; for (auto q : k) if (!(S.legs & q.leg)) { if (q.t == TPole && X.t[TPole].dead) q.t = TGen; /* the pole is dead and their own engine runs: that is what is left of their power */ f32 d = dist(me, flat(q.t == NONE ? V3{-35, 0, 394} : X.t[q.t].at)) + (q.t == TSplice ? 1.f : 0.f); if (q.t == was) d *= .75f; if (d < best) best = d, r = q.t; } return was = r;
}
bool goal(V3& at) {
    if (S.phase == Phase::Van || S.phase >= Phase::Won) return false; if (S.hasDrive && !S.mast || deep::mindOut()) { f32 best = 1e9f; V3 me = player::me().p; for (auto& e : exits()) if (f32 d = dist2(flat(e), flat(me)); d < best) best = d, at = e; return true; } if (S.driveDead && !S.mast) return false;
    if (!S.mast) { at = X.rackAt[1]; return true; } if (S.hasDrive || legsBroken() >= 2) { at = X.t[TMast].at; return true; } u32 t = nextLeg(); at = t == NONE ? ground(-35, 394) : X.t[t].at; return true;
}
static void aim() {
    const char* t = ""; u32 n = legsBroken(); switch (S.phase) { case Phase::Van: t = "Four questions on the board, then down the hill."; break; case Phase::Won: case Phase::Lost: t = ""; break; case Phase::Held: t = "The hook on the door is loose. Listen for steps."; break;
        default: if (deep::mindOut()) t = "Nothing on this hill thinks any more. Out of the valley, on foot, like a neighbour."; else if (S.hasDrive && !S.mast) t = S.silent || S.driveBattery <= 0 ? "Out of the valley, and nobody looking." : "Out. The drive calls every twenty seconds."; else if (S.driveDead && !S.mast) t = "The drive is gone. Out of the valley."; else if (S.hasDrive) t = "You have the drive. Now the mast, or away with half."; else if (S.shutter > .5f && dist2(flat(player::me().p), flat(X.rackAt[1])) < sq(60)) t = !S.power ? "Steel before the drive, and no current to hold it. Lift it." : X.key ? "Steel before the drive. You have the key." : loadout().gun[2] == "bar" && !S.bare ? "Steel before the drive. The bar will lift it." : S.mast ? "Steel before the drive. It rises by itself when it stays quiet. Bare hands are slow and loud." : "Steel before the drive. The officer has a key. Bare hands are slow and loud.";
        else if (!S.mast) t = "It cannot speak. The drive is in the barn, in the warm rack."; else if (!S.power && S.mastBattery < 350) t = "The mast lives on its battery. Wait it out of sight, or go there."; else if (n >= 2) t = "The farm is open. Now the mast, beside the barn."; else switch (nextLeg()) {   // what lies nearest, in words that say what to do there
            case TPole: t = n ? "One more: the fuse box on the pole." : "Cut the farm off: the fuse box on the pole."; break;
            case TGen: t = n ? "One more: their generator, in the shed by the barn." : "Their generator still runs: the shed by the barn."; break;
            case TSplice: t = n ? "One more: their line out, the grey box on the pole." : "Cut their line out: the grey box on the fuse pole."; break;
            case TNest: t = n ? "One more: the drones' pads at the log landing." : "The drones' pads at the log landing."; break;
            default: t = n ? "One more: the riders in the long trailer." : "The riders in the long trailer at the farm."; } }
    if (S.aim != t) S.aim = t;
}
const char* how() {
    if (S.phase == Phase::Van || S.phase >= Phase::Won || S.hasDrive) return ""; if (S.shutter > .5f && dist2(flat(player::me().p), flat(X.rackAt[1])) < sq(60) /* only where the aim speaks of it */) return S.power && S.mast ? "It rises again when nothing has happened for a while. Under trees, away from everybody, you can rest: then it is over at once." : ""; if (!S.mast) return ""; if (!S.power && S.mastBattery < 350) return "Six minutes without current and it is silent. Under trees, away from everybody, you can rest: then they are over at once."; if (legsBroken() >= 2) return "Two of its three wires cut, a charge at its foot, or a tree across it.";
    switch (nextLeg()) { case TPole: return "Pull the fuse, or break the box: a drawn fuse they mend, a broken box they do not. Or fell a tree on the wires."; case TGen: return "It gives light as soon as the pole is dead. Stopped, they start it again. Broken, they do not."; case TSplice: return "Cut, and nobody outside hears of tonight."; case TNest: return "Stop what feeds them, and their drones stay on the ground."; default: return "Nobody left in the chairs, and the machines stand still."; }
}
static void restStep() { if (X.rest <= 0) return; X.rest -= W.dt; W.worldSpeed = 600; bool come = W.alarm >= Alarm::Look; for (auto& m : mind::men()) come |= m.alive && !m.down && flatDist(m.p, player::me().p) < 25; if (come || X.rest <= 0) { X.rest = 0; S.resting = false; W.worldSpeed = 4; X.calm = 0; if (come) say("rest.wake"); else game::askSave("rest"); } }

static u32 parkedAt = NONE;   // which way in the van stands at; NONE = the summit
static f64 loaded_ = -1; static bool loadNow; f64 loadedAt() { return loaded_; }
void start() {
    loaded_ = -1; loadNow = false;
    auto keepL = loadout(); if (keepL.name.empty() && keepL.kg() < 2) loadout() = ready()[2]; if (auto o = plat::option("load"); !o.empty() && plat::option("bot").empty()) loadout() = ready()[(size_t)std::clamp(atoi(o.c_str()), 0, (int)ready().size() - 1)]; /* --load=0..3: one of the ready sets */ if (loadout().build.height < 1) loadout().build = {}; armsStart(); S = {}; X = {}; S.aim.reserve(160); X.how.reserve(80); farmStart(); rng = Rng(W.seed * 31u + 7); W.hour = loadout().when; W.worldSpeed = 0; W.inVan = true; W.over = false; X.startHour = W.hour; fillPockets();
    placesStart(rng, false); weatherStart(W.seed); auto set = [&](Tgt i, f32 x, f32 z, f32 up, f32 reach, f32 hitR, f32 joule, f32 kg) { V3 g = ground(x, z); g.y += up; X.t[i] = {g, reach, hitR, joule, kg}; };
    set(TPole, -397, 363, 1.2f, 2.4f, .6f, 1500, .3f); set(TSplice, -396.5f, 363.4f, 1.4f, 2.4f, .4f, 1500, .3f); set(TGen, -86.5f, 367.3f, .9f, 3, 1.3f, 14000, .5f); set(TNest, 160, 250, .9f, 3.2f, 1.4f, 14000, .6f); set(TMast, -131, 403.3f, 1, 2.6f, 1.2f, 42000, .9f);
    for (u32 i = 0; i < 3; i++) { f32 a = .5f + i * TAU / 3; set(Tgt(TGuy0 + i), -131 + 8 * std::cos(a), 403.3f + 8 * std::sin(a), .5f, 1.7f, .12f, 1200, .5f); } set(TShutter, -95, 385, 1, 3, .6f, 60000, .9f); set(TDam, -338, 268, .5f, 3.4f, 3, 90000, 1); set(TNarrows, -505, 347, .5f, 5, 0, 0, 1.2f); set(TBridge, -808, 420, 1, 6, 0, 0, 1.6f);
    { auto from = [&](Tgt t, const char* n) { X.t[t].at = spotOr(n, X.t[t].at); }; from(TPole, "fuse"); from(TSplice, "splice.pole"); from(TGen, "generator"); from(TNest, "nest"); from(TNarrows, "narrows"); from(TBridge, "bridge"); }
    standStart(); for (u32 i = 0; i < 3; i++) X.rackAt[i] = standRack(i); X.t[TShutter].at = standShutter(); X.rack = hash32(W.seed, 5) % 3; S.drive = X.rackAt[X.rack]; S.driveCase = makeId(Kind::Thing, 0xfff0); X.began = W.time; X.lastPath = player::me().p; X.chairsStart = rules().riders; if (S.night == 1 && !S.count) countStart();
    nightStart(); parkedAt = NONE; loadout().way = S.legs & Power ? "landing" : "park"; /* a new night begins somewhere else, and never with the long drive */ mods(); aim();
}
void show(f32) { armsShow(); standShow(S.shutter, X.rack, S.power, S.hasDrive || S.driveDead || dist2(S.drive, X.rackAt[X.rack]) > 1); }
// The evening begins near the farm. The long way down from the summit is there for whoever chooses it on the board; nobody has to drive it, and least of all twice
void park() {
    if (S.phase != Phase::Van) return; auto& w = ways(); u32 i = 0; while (i < w.size() && w[i].key != loadout().way) i++; bool near_ = i < w.size() && w[i].near_(); u32 k = near_ ? i : NONE; if (k == parkedAt) return; parkedAt = k;
    V2 want = near_ ? w[i].van : V2{20, -315.4f}; V3 a = ground(want.x, want.y), d{0, 0, -1}; f32 bd = 400; for (auto& r : land::roads()) for (size_t j = 0; j + 3 < r.line.size(); j++) if (f32 q = dist2(flat(r.line[j]), {want.x, 0, want.y}); q < bd) { bd = q; a = r.line[j]; d = flat(r.line[j + 3] - r.line[j]); } if (dot(d, flat(FARM - a)) < 0) d = -d; d = norm(d, {0, 0, -1}); V3 r_{-d.z, 0, d.x};
    f32 yaw = std::atan2(-d.x, -d.z); a += r_ * (near_ ? 1.25f : 0.f); cars::place(cars::van(), a, yaw); V3 p = a - d * 6.4f - r_ * 2.1f; p.y = land::height(p.x, p.z); player::teleport(p, yaw - .10f); X.lastPath = p;   // behind his van, its back doors before him on the right, the road on the left
    if (near_) cars::door(cars::van(), 2, true); LOG("mission: the van waits at (%.0f, %.0f), way in: %s", a.x, a.z, loadout().way.c_str());
}
void leaveVan() { if (S.phase != Phase::Van) return; park(); W.inVan = false; W.worldSpeed = 4; W.hour = std::max(W.hour, loadout().when); S.charges = 1 + (loadout().gun[3] == "charge" ? 3 : 0); auto& c = robots::chairs(); if (!c.empty()) X.chairsStart = std::max(1u, riders()); countStart(); S.phase = Phase::Down; armsOut(); mods(); mark(Mark::Path, player::me().p, "You left the van"); game::askSave("van"); say("van.first"); }
void step() {
    if (loadNow) { loadNow = false; loaded_ = W.time; }
    if (S.phase == Phase::Van) { W.worldSpeed = 0; if (loadout().when > 1) W.hour = loadout().when; aim(); return; } if (S.phase == Phase::Won || S.phase == Phase::Lost) { nightStep(); return; }
    standStep(S.shutter); weatherStep(); placesStep(player::me().p); blows(); machines(); count(); nerve(); technicianStep(); truckStep(); driveStep(); if (S.phase != Phase::Held) { phases(); awayStep(); } restStep(); hands(); armsStep(); teach(); nightStep(); aim();
}
void save(Out& o) { o.put(S.phase); static_assert(std::is_trivially_copyable_v<Target>);
    o.put(S.legs); o.put(S.driveCase); o.put(S.hasDrive); o.put(S.hoursSigned); o.put(S.night); o.put(S.away); for (bool b : {S.grid, S.generator, S.power, S.line, S.mast, S.unbound, S.driveDead, S.silent, S.shock, S.wedged, S.truckComes, S.bare}) o.put(b); o.put(S.mastBattery); o.put(S.shutter); o.put(S.driveBattery); o.put(S.count); o.put(S.chairs); o.put(S.charges); o.put(S.answers); o.put(S.drive);
    o.put(X.t); f32 f[] = {X.genIn, X.truckIn, X.callIn, X.tech, X.techWait, X.quiet, X.wingsIn, X.flood, X.heat, X.calm, X.startHour, X.water, (f32)X.began, X.lost}; o.put(f); o.put(X.fixing); o.put(X.rack); o.put(X.felt); o.put(X.heldTimes); o.put(X.pry); o.put(X.said); o.put(X.lies0); o.put(X.chairsStart); for (bool b : {X.key, X.geared, X.card, X.truckHere, X.local, X.stash, X.heardRadio}) o.put(b); o.put(X.gearAt); o.put(X.habit); o.put(X.truck); o.put(rng); o.put(foundBits()); weatherSave(o); nightSave(o); benchSave(o);
    auto& l = loadout(); for (auto& s : l.wear) o.put(s); o.put((u32)l.kit.size()); for (auto& s : l.kit) o.put(s); for (auto& s : l.gun) o.put(s); o.put((u32)l.truck.size()); for (auto& s : l.truck) o.put(s); o.put(l.name); o.put(l.way); o.put(l.when); o.put(l.build); for (u8 n : pocketCounts()) o.put(n); armsSave(o);
}
void load(In& i) {
    loadNow = true;
    S.phase = i.get<Phase>(); S.legs = i.get<u32>(); S.driveCase = i.get<Id>(); S.hasDrive = i.get<bool>(); S.hoursSigned = i.get<f32>(); S.night = i.get<u32>(); S.away = i.get<f32>(); for (bool* b : {&S.grid, &S.generator, &S.power, &S.line, &S.mast, &S.unbound, &S.driveDead, &S.silent, &S.shock, &S.wedged, &S.truckComes, &S.bare}) *b = i.get<bool>(); S.mastBattery = i.get<f32>(); S.shutter = i.get<f32>(); S.driveBattery = i.get<f32>(); S.count = i.get<f32>(); S.chairs = i.get<u32>(); S.charges = i.get<u32>(); S.answers = i.get<u32>(); S.drive = i.get<V3>();
    for (auto& t : X.t) t = i.get<Target>(); for (f32* f : {&X.genIn, &X.truckIn, &X.callIn, &X.tech, &X.techWait, &X.quiet, &X.wingsIn, &X.flood, &X.heat, &X.calm, &X.startHour, &X.water}) *f = i.get<f32>(); X.began = i.get<f32>(); X.lost = i.get<f32>(); X.fixing = i.get<i32>(); X.rack = i.get<u32>(); X.felt = i.get<u32>(); X.heldTimes = i.get<u32>(); X.pry = i.get<u32>(); for (auto& s : X.said) s = i.get<u32>(); X.lies0 = i.get<u32>(); X.chairsStart = i.get<u32>(); for (bool* b : {&X.key, &X.geared, &X.card, &X.truckHere, &X.local, &X.stash, &X.heardRadio}) *b = i.get<bool>(); X.gearAt = i.get<V3>(); for (auto& h : X.habit) h = i.get<u32>(); X.truck = S.truck = i.get<Id>(); rng = i.get<Rng>(); foundBits(i.get<u32>()); weatherLoad(i); nightLoad(i); benchLoad(i);
    auto& l = loadout(); for (auto& s : l.wear) s = i.text(); l.kit.clear(); for (u32 n = std::min(64u, i.get<u32>()); n--;) l.kit.push_back(i.text()); for (auto& s : l.gun) s = i.text(); l.truck.clear(); for (u32 n = std::min(16u, i.get<u32>()); n--;) l.truck.push_back(i.text()); l.name = i.text(); l.way = i.text(); l.when = i.get<f32>(); l.build = i.get<player::Build>(); for (u8& n : pocketCounts()) n = i.get<u8>(); armsLoad(i); S.resting = false; X.rest = 0; aim();
    if (!S.mast) { S.mast = true; u32 keep = S.legs; S.legs |= Mast; voice(false); S.legs = keep; } if (!S.power) { S.power = true; u32 keep = S.legs; S.legs |= Power; current(false); S.legs = keep; }   // the graph is new: tell it again
}
}
