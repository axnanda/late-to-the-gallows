// What happens when it goes wrong and when it goes right: the tack room, out, forty seconds ago, the next night; saves, the story of the evening, the sentences of the van's radio.
#include "inside.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../deep/deep.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../mind/mind.h"
#include "../snd/snd.h"
#include "../ui/ui.h"
namespace mission {
// ---- the story: every mark has an hour and a place
static std::vector<Mark> st; static Card cd; const std::vector<Mark>& story() { return st; } const Card& card() { return cd; }
void mark(Mark::What w, V3 at, const char* t) { if (st.capacity() < 2048) st.reserve(2048); if (st.size() < 2048) st.push_back({at, W.hour, w, t}); }

// ---- sentences. SOUND may record them; until then they are read. Who speaks: the van's radio hears WARDEN, so it teaches before anybody is in danger.
struct Sentence { const char *key, *who, *text; };
static const Sentence lines[] = {
    {"van.first", "WARDEN", "Good evening. Three in the chairs, one mast, one farm. We are close to a thousand hours."}, {"teach.count", "WARDEN", "At one thousand signed hours I will not need to ask anybody. Thank you for sitting."},
    {"teach.claims", "Brandt", "Brandt here. Something moved up at the old tow. Probably a deer."}, {"teach.answer", "WARDEN", "One voice. Logged. If a second one agrees I will send somebody."}, {"teach.warm", "WARDEN", "The bird sees warmth. Under the hemlocks it sees hemlocks."}, {"teach.power", "Technician", "If that fuse goes, the shed takes over in ten seconds. If the shed goes, the mast has six minutes."}, {"teach.man", "Dunphy", "My feet are frozen. I stamp them and I hear nothing for three seconds. Best three seconds of the hour."}, {"teach.drive", "Rusk", "The case stays in the warm rack. The other two are for show."},
    {"gen.starts", "", "The west line is dead. In ten seconds their generator takes over."}, {"power.back", "WARDEN", "Power is back. Thank you."}, {"mast.weak", "WARDEN", "I have one minute of battery. Would somebody please look at the shed."}, {"mast.down", "", "The mast is down. Nobody shares what he sees."}, {"mast.back", "WARDEN", "I can hear you all again."}, {"guy.first", "", "One wire. It leans now. One more and it goes."},
    {"mended.radio", "Technician", "Fixed. Whoever did that had hands, not teeth."}, {"tech.goes", "Technician", "I am going out to look at it. Leave the porch light on."}, {"shutter", "", "Steel comes down over the drive."}, {"rack.warm", "", "Warm, and it hums. This one."}, {"rack.cold", "", "Cold. For show."}, {"drive.have", "", "Six kilos. It will call for its mast every twenty seconds."}, {"drive.calls", "WARDEN", "I can hear my drive. It is not where it should be."}, {"drive.silent", "", "A lid of tin, and it calls nobody."}, {"drive.dead", "", "The drive is dead. So is half of tonight."},
    {"charge.match", "", "Forty seconds. There is no calling it back."}, {"charge.trigger", "", "It waits for you."}, {"key", "", "The shutter key."}, {"dam", "", "The pond is going. For three minutes the brook covers every sound."},
    {"nerve", "Amsden", "I am not going back out there. Something is wrong with those woods."}, {"truck.shots", "WARDEN", "Shots. Four people are on their way up the west road."}, {"count.15", "WARDEN", "Nine hundred and eighty-five hours. Thank you."}, {"count.10", "WARDEN", "Nine hundred and ninety hours. Thank you."}, {"count.5", "WARDEN", "Nine hundred and ninety-five hours. We are nearly there."}, {"count.full", "WARDEN", "One thousand. Thank you all. You may go home now. I will do the rest."},
    {"rest.wake", "", "Somebody is close."}, {"held", "WARDEN", "Hold still, please. It is over."}, {"held.room", "", "The tack room. The door is on a hook. Your things are on the bench."}, {"held.back", "", "Everything is there. They never unloaded it."}, {"held.again", "WARDEN", "Twice. The sheriff has a long way up here. There is no third time."}, {"held.twice", "WARDEN", "Sit down. The sheriff has been called."}, {"next.count", "WARDEN", "Good evening. After last night we have moved the hour forward."}};
const char* text(std::string_view k) { for (auto& l : lines) if (k == l.key) return l.text; return ""; }
void say(const char* key, bool horns) { // the narrator is one short line; a voice is heard where it comes from
    const Sentence* l = nullptr; for (auto& x : lines) if (!strcmp(x.key, key)) l = &x; if (!l) return; if (!l->who[0]) { ui::note(l->text, 5); return; }
    ev::send(Said{{}, horns ? FARM + V3{0, 8, 0} : player::me().p + V3{0, 1.2f, 0}, l->key, horns ? 400.f : 6.f}); if (!snd::text(key)[0]) { static char t[256]; snprintf(t, sizeof t, "%s: %s", l->who, l->text); ui::note(t, 5); }
}
void once(u32 n, const char* key, bool horns) { if (X.said[n >> 5] >> (n & 31) & 1) return; X.said[n >> 5] |= 1u << (n & 31); say(key, horns); }

// ---- the first way down teaches: a sentence on the van's radio when the thing it speaks of is near, once, and never a page of text
void teach() {
    if (S.phase == Phase::Held || S.night > 1 || W.alarm >= Alarm::Hunt) return; static u32 beat; if (++beat % 30) return; V3 p = player::me().p; f64 t = W.time - X.began; auto near = [&](f32 x, f32 z, f32 r) { return sq(p.x - x) + sq(p.z - z) < r * r; };
    // one sentence, then half a minute of nothing: the radio is no lecture. On an evening that was loaded again what he has heard stays heard
    static f64 last; static u32 seed, heard; if (last > W.time) last = 0; if (seed != W.seed) seed = W.seed, heard = 0; if (loadedAt() >= 0) heard |= 1u << 0 | 1u << 4; /* the sentences of the beginning, also after the console was off in between */ bool quiet_ = W.time - last > 30; auto tell = [&](u32 n, const char* key) { u32 bit = 1u << (n - 40); if ((X.said[1] >> (n & 31) & 1) || !quiet_) return; if (heard & bit) { X.said[1] |= 1u << (n & 31); return; } heard |= bit; last = W.time; quiet_ = false; once(n, key); };
    if (t < 34) return; if (near(-80, 400, 150)) tell(46, "teach.drive"); if (near(-80, 400, 260)) tell(45, "teach.man"); if (t > 150 || near(-397, 363, 200)) tell(44, "teach.power"); tell(40, "teach.count"); if (t > 55 && near(-5, -200, 260)) tell(41, "teach.claims"); if (X.said[1] >> 9 & 1 && t > 64) tell(42, "teach.answer"); if (t > 110 && W.alarm < Alarm::Look) tell(43, "teach.warm");
}

// ---- saves: three that roll, one in memory from a quiet moment
static std::vector<Slot> sl; static u32 rolling; struct Snap { std::vector<u8> b; f64 t = -1; }; static Snap snap[2]; static f64 snapAt; static bool wantSnap; static struct { u32 slot = NONE, seed = 0, tried = 0; f64 t = -1; bool calm = false; } lastLeg;   // the newest save on disk of this evening
static std::string fileOf(u32 i) { return "slot" + std::to_string(i) + ".bin"; }
static void readSlots() { static bool once_; if (once_) return; once_ = true; std::vector<u8> b; if (!readFile(plat::info().write + "slots.bin", b)) return; In i{b}; if (i.get<u32>() != 1) return; rolling = i.get<u32>() % 3; for (u32 n = std::min(3u, i.get<u32>()); n--;) { Slot s; s.file = i.text(); s.why = i.text(); s.hour = i.get<f32>(); s.night = i.get<u32>(); s.legs = i.get<u32>(); s.when = i.get<f64>(); if (!i.bad) sl.push_back(s); } }
const std::vector<Slot>& slots() { readSlots(); return sl; }
void keep(std::vector<u8> b, const char* why) { // from game.cpp at the end of a step. Files are written on a worker
    if (!rules().saveAll && (W.hard == Hard::LiveFree || strcmp(why, "leg"))) { wantSnap = false; return; }   // Real keeps only the legs, Live Free only what the console suspends
    if (!strcmp(why, "quiet")) { wantSnap = false; Snap& s = snap[0].t <= snap[1].t ? snap[0] : snap[1]; s.b = std::move(b); s.t = W.time; return; } readSlots(); Slot s; s.file = fileOf(rolling); s.why = why; s.hour = W.hour; s.night = S.night; s.legs = S.legs; for (auto& x : sl) s.when = std::max(s.when, x.when); s.when += 1; bool there = false; for (auto& x : sl) if (x.file == s.file) { x = s; there = true; } if (!there) sl.push_back(s); lastLeg = {rolling, W.seed, 0, W.time, W.alarm < Alarm::Hunt && !player::me().grabbedBy[0] && !player::me().down}; rolling = (rolling + 1) % 3; mark(Mark::Saved, player::me().p, why);
    Out o; o.put(u32(1)); o.put(rolling); o.put((u32)sl.size()); for (auto& x : sl) { o.put(x.file); o.put(x.why); o.put(x.hour); o.put(x.night); o.put(x.legs); o.put(x.when); } jobs::later([b = std::move(b), head = std::move(o.b), path = plat::info().write, f = s.file] { if (writeFile(path + f, b)) writeFile(path + "slots.bin", head); });
}
bool loadSlot(u32 i) { if (i >= slots().size()) return false; std::vector<u8> b; if (!readFile(plat::info().write + sl[i].file, b)) return false; return game::load(b); }
static const Snap* quietMoment() { const Snap* best = nullptr; for (auto& s : snap) if (s.t >= 0 && !s.b.empty() && s.t <= W.time - 40 && (!best || s.t > best->t)) best = &s; if (!best) for (auto& s : snap) if (s.t >= 0 && !s.b.empty() && s.t < W.time - 5 && (!best || s.t < best->t)) best = &s; return best; }
bool canGoBack() { return quietMoment() != nullptr || (!slots().empty() && rules().saveAll); }

static void strip();
// ---- held: the first time a room with a door on a hook, nearer to the drive than before
void held() {
    X.grab = 0; X.heldTimes++; u32 most = W.hard <= Hard::Hard ? 2 : 1; /* an evening is an hour long: on Hard, too, they have to catch him three times */ if (X.heldTimes > most) { say("held.twice", true); lose("held"); return; } auto& P = player::write(); say(X.heldTimes > 1 ? "held.again" : "held"); S.phase = Phase::Held; S.hasDrive = false; if (S.legs & Drive && !S.driveDead) { S.legs &= ~u32(Drive); S.drive = X.rackAt[X.rack]; S.silent = false; } W.hour += 25 / 60.f; S.hoursSigned += 25 / 60.f * S.chairs;
    mark(Mark::Held, P.p, "They held you: twenty-five minutes behind a door on a hook"); V3 room = spotOr("tackroom", ground(-94.8f, 378.7f) + V3{0, .35f, 0}); P.held = P.down = false; for (auto& w : P.wounds) w.bleeds = 0, w.care = std::max<u8>(w.care, 2); /* they bind what bleeds */ player::nursed(); P.grabbedBy[0] = P.grabbedBy[1] = {}; P.v = {}; player::teleport(room, 2.3f); X.gearAt = room + V3{.6f, .9f, .6f}; X.geared = false; strip(); u32 k = 0; for (auto& c : mind::men()) if (auto* m = mind::man(c.id); m && m->alive && !m->down) { m->knows = Alarm::Calm; m->sure = 0; m->seenAt = -99; if (m->doing != mind::Do::Sit && m->doing != mind::Do::Ride) { m->doing = mind::Do::Routine; static const V2 posts[] = {{-128, 424}, {-60, 372}, {-52, 424}, {-104, 440}, {-40, 398}}; if (V2 q = posts[k++ % 5]; !m->inside) m->p = mind::standAt(ground(q.x, q.y), .4f), m->v = {}; } } if (W.alarm > Alarm::Ask) { W.alarm = Alarm::Ask; W.alarmAge = 0; } mind::standDown(); /* twenty-five minutes later they are back at their posts */ if (X.heldTimes > 1) X.said[0] &= ~(1u << 30); once(30, "held.room");
}
void breakLoose() { if (S.phase != Phase::Held) return; S.phase = Phase::Yard; ev::send(Noise{W.player, player::me().p, 5, Noise::Wood}); mark(Mark::Held, player::me().p, "You lifted the hook"); }
static guns::Rig bench; static_assert(std::is_trivially_copyable_v<guns::Rig>);   // what lies there: the rig as it was, magazines and all
static void strip() { auto& r = guns::mine(); bench = r; guns::Rig e; e.now = 3; e.raise = 0; r = e; for (auto& s : r.slot) s = {}; S.bare = true; }
void giveBack() { if (!S.bare) return; S.bare = false; X.geared = true; guns::mine() = bench; say("held.back"); }
void benchSave(Out& o) { o.put(S.bare); if (S.bare) o.put(bench); } void benchLoad(In& i) { if (i.get<bool>()) bench = i.get<guns::Rig>(); }
// ---- the end of it
static const char* minutes() { static char t[64]; snprintf(t, sizeof t, "%.0f minutes on the hill.", (W.time - X.began) / 60); return t; }
static void fillCard() {
    cd.minutes = f32((W.time - X.began) / 60); cd.did.clear(); cd.seen = cd.down = cd.killed = cd.shots = 0; cd.lies = hack::lies(); for (auto& m : st) { if (m.what == Mark::Seen) cd.seen++; if (m.what == Mark::Down) { cd.down++; cd.killed += strstr(m.text.c, "not get up") != nullptr; } } for (auto& m : st) if ((m.what == Mark::Leg || m.what == Mark::Drive || m.what == Mark::Held || m.what == Mark::Talk) && cd.did.size() < 12) { char t[24]; i32 k = i32(m.hour * 60 + .5f) % 1440; snprintf(t, sizeof t, "%02d:%02d  ", k / 60, k % 60); cd.did.push_back(std::string(t) + m.text.c); }
    if (cd.killed == 0 && cd.did.size() < 12) cd.did.push_back(cd.down ? "Everybody will wake up again." : "Nobody was touched."); if (cd.lies && cd.did.size() < 12) cd.did.push_back("WARDEN believed " + std::to_string(cd.lies) + (cd.lies == 1 ? " lie." : " lies.")); if (hack::has() == false && cd.did.size() < 12) cd.did.push_back("You sent nothing.");
}
void win(bool half) { if (S.phase == Phase::Won || S.phase == Phase::Lost) return; const bool deep_ = deep::mindOut(); if (deep_) half = false; S.phase = Phase::Won; W.over = true; W.worldSpeed = 0; X.overIn = 2.5f; cd = {}; cd.half = half; fillCard(); cd.head = half ? "Half" : "Live free"; cd.line = std::string(half ? S.driveDead ? "The mast is silent. The drive is nobody's. " : S.hasDrive ? "You have the drive. The mast still speaks. " : "The mast is silent. The drive is still theirs. " : "The mast is silent and the drive is gone. ") + minutes(); if (deep_) { cd.head = "Nobody home"; cd.line = std::string("The mind under the hill is out. In the valley the phones stop ringing at night, and people begin to look up again. ") + minutes(); } mark(Mark::Path, player::me().p, "Away"); LOG("mission: won%s, %s", half ? " half" : "", minutes()); }
void lose(const char* how) { if (S.phase == Phase::Won || S.phase == Phase::Lost) return; S.phase = Phase::Lost; W.over = true; W.worldSpeed = 0; X.overIn = 1.1f /* the next try is what he wants now */; X.how = how; cd = {}; fillCard(); cd.head = std::string_view(how) == "dead" ? "You did not come home" : "They kept you"; std::string of = std::string_view(how) == "dead" ? player::diedOf() : "", last = mind::toldLast(); while (!last.empty() && last.back() == '.') last.pop_back(); cd.line = of + (of.empty() ? "" : " ") + (last.empty() && !of.empty() ? "" : "Last noticed: " + (last.empty() ? "nobody can say" : last) + ". ") + minutes(); LOG("mission: lost (%s), %s", how, cd.line.c_str()); }

// ---- "Last quiet moment" and "Next night"
struct Carry { bool pending = false; u32 night = 1, legs = 0, answers = 0, found = 0, seed = 1; }; static Carry carry;
void restart(bool nextNight) {
    if (!nextNight) { auto* q = quietMoment(); if (lastLeg.slot != NONE && lastLeg.seed == W.seed && lastLeg.calm && lastLeg.tried < 2 && lastLeg.t < W.time - 5 && lastLeg.t > (q ? q->t : -1.)) { // what was broken last stays broken, if that is later than the last quiet moment and nobody was after him then
            for (u32 i = 0; i < sl.size(); i++) if (sl[i].file == fileOf(lastLeg.slot)) { auto keepIt = lastLeg; Snap before; if (q) before = *q; if (loadSlot(i)) { lastLeg = keepIt; lastLeg.tried++; snap[0] = std::move(before); ui::close(); return; } break; } }
        if (auto* s = quietMoment()) { std::vector<u8> b = s->b; f64 t = s->t; if (game::load(b)) { snap[0].b = std::move(b); snap[0].t = t; /* loading forgets them all: this one stays, for the next time */ ui::close(); return; } } if (!sl.empty()) { u32 best = 0; for (u32 i = 0; i < sl.size(); i++) if (sl[i].when > sl[best].when) best = i; if (loadSlot(best)) { ui::close(); return; } } armsChosen(true); game::startMission(W.seed, W.hard); return; }
    carry = {true, S.night + 1, 0, 0, foundBits(), W.seed}; static const u32 order[] = {Power, Line, Wings, Chairs}; for (u32 b : order) if (S.legs & b) { carry.legs = b; break; }   // one leg you broke stays broken
    X.habit[0] = hack::lies(); X.habit[1] = u32(X.heat / 60); static const u32 least[5] = {2, 1, 2, 2, 2}; for (int k = 0; k < 2; k++) { i32 best = -1; f32 most = .99f; for (u32 i = 0; i < 5; i++) if (f32 v = f32(X.habit[i]) / least[i]; v > most && !(carry.answers >> i & 1)) { most = v; best = (i32)i; } if (best >= 0) carry.answers |= 1u << best; } if (!S.line) carry.answers = 0;   // cut off, or never seen: it learned nothing
    for (auto& s : snap) s = {}; lastLeg = {}; armsChosen(true); game::startMission(W.seed + 1, W.hard);
}
static const char* answerText[5] = {"A link that beats exactly every five seconds, and two men beside it", "The big bird flies at sixty metres", "Burlap screens round the yard", "Men walk in pairs", "The gate is chained"};
void nightStart() {
    st.clear(); st.reserve(2048); cd = {}; X.lies0 = hack::lies(); snapAt = W.time + 30; wantSnap = false; if (!carry.pending) { for (auto& s : snap) s = {}; lastLeg = {}; return; }
    carry.pending = false; S.night = carry.night; S.answers = carry.answers; foundBits(foundBits() | carry.found); countStart(); if (carry.legs & Power) { X.t[TPole].dead = X.t[TPole].wreck = X.t[TGen].dead = X.t[TGen].wreck = true; S.grid = S.generator = S.power = false; S.legs |= Power; S.mastBattery = 360; } if (carry.legs & Line) { X.t[TSplice].dead = X.t[TSplice].wreck = true; S.line = false; S.legs |= Line; } if (carry.legs & Wings) { X.t[TNest].dead = X.t[TNest].wreck = true; S.legs |= Wings; }
    for (u32 i = 0; i < 5; i++) if (S.answers >> i & 1) mark(Mark::Talk, FARM, answerText[i]);
}
void nightStep() {
    if (S.phase == Phase::Won || S.phase == Phase::Lost) { if (X.overIn > 0 && (X.overIn -= W.dt) <= 0) ui::open(ui::Screen::End); return; } const auto& P = player::me();
    if (P.dead) { if ((X.grab += W.dt) > 1.4f) lose("dead"); return; }
    if (S.phase == Phase::Held && dist2(P.p, X.gearAt) < sq(3.4f)) { for (auto& c : mind::men()) if (auto* m = mind::man(c.id)) { m->sure = 0; if (m->knows > Alarm::Ask) m->knows = Alarm::Ask; } if (W.alarm > Alarm::Ask) { W.alarm = Alarm::Ask; W.alarmAge = 0; } }   // who sits where they put him is no news to anybody
    if (S.phase != Phase::Held) { i32 hands = (P.grabbedBy[0] ? 1 : 0) + (P.grabbedBy[1] ? 1 : 0); bool close = false; if (hands == 1 || P.down) for (auto& m : mind::men()) close |= m.alive && !m.down && !m.tied && m.id != P.grabbedBy[0] && dist2(m.p, P.p) < sq(2.2f); if (hands == 2 || (hands == 1 && close) || (P.down && close)) X.grab += W.dt; else X.grab = std::max(0.f, X.grab - W.dt); static const f32 patience[] = {2.6f, 1.6f, 1, 1}; if (X.grab > (hands == 2 ? 1.5f : 3.f) * patience[(int)W.hard & 3]) { held(); return; } }
    // a trace of your way, and who noticed you
    if ((X.pathIn -= W.dt) <= 0) { X.pathIn = 3; if (dist2(P.p, X.lastPath) > 16) { X.lastPath = P.p; mark(Mark::Path, P.p, ""); } if (P.mud > .3f) X.heat += 3; } bool hunted = W.alarm >= Alarm::Hunt; if (hunted && !X.wasOut) mark(Mark::Seen, P.p, mind::told()[0] ? mind::told() : "Seen"); X.wasOut = hunted;
    if (W.time > snapAt && X.calm > 6 && !S.resting && S.phase != Phase::Held) { snapAt = W.time + 40; wantSnap = true; game::askSave("quiet"); }
}
void nightSave(Out& o) { o.put((u32)st.size()); for (auto& m : st) { o.put(m.at); o.put(m.hour); o.put(m.what); if (m.what != Mark::Path) o.put(std::string(m.text.c)); } }
void nightLoad(In& i) { st.clear(); u32 n = std::min(2048u, i.get<u32>()); while (n-- && !i.bad) { Mark m; m.at = i.get<V3>(); m.hour = i.get<f32>(); m.what = i.get<Mark::What>(); if (m.what != Mark::Path) m.text = i.text(); st.push_back(std::move(m)); } snapAt = W.time + 40; }
}
