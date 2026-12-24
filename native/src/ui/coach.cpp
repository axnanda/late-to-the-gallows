// Two things for somebody who has never held this game: one short line with one button, at the moment it is of use and only until he has done it; and the list of the ways an evening can be won, which stays from evening to evening.
#include "kit.h"
#include "../cars/cars.h"
#include "../forest/forest.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../robots/robots.h"
namespace ui {
namespace {
struct Look { f32 man = 1e9f, machine = 1e9f; bool bleeds = false, electric = false, runs = false; f64 lost = 1e9; f32 walked = 0, stops = 0; V3 was; f64 at = -1; } K;   // twice a second: what is round him
enum Id_ : u8 { Tear, Run, Hide, Bind, Walk, Turn, Map, Crouch, Lie, Stone, Deck_, Engine, Drive, GetOut, From, Climb, Steel, Change, Rack, Saw, Lessons };
// The number of a lesson is its bit in the settings and never changes; this is the order in which they matter
constexpr u8 FIRST[] = {Tear, Run, Hide, Bind, Walk, Turn, Rack, Saw, Map, Crouch, Lie, Stone, Deck_, Engine, Drive, GetOut, From, Climb, Steel, Change};
struct Lesson { Btn b; const char* text; f32 secs; u8 times; };
constexpr Lesson L[Lessons] = {
    {Btn::X, "Press again and again: tear loose", 9, 9}, {Btn::L3, "Click the left stick: run. Through trees, not over the field", 7, 3}, {Btn::B, "Nobody sees you now. Hold: lie flat, and wait", 8, 3}, {Btn::DDown, "Hold: look at yourself. Then bind what bleeds", 8, 4},
    {Btn::LS, "Walk", 6, 2}, {Btn::RS, "Look round", 6, 2}, {Btn::View, "The map. Silence the mast, take the drive, get out", 8, 2}, {Btn::B, "Crouch: you are heard half as far", 7, 2}, {Btn::B, "Hold: lie flat. Still, in leaves, you are hard to see", 7, 2}, {Btn::RB, "Hold and let go: throw a stone. They look where it falls", 8, 2},
    {Btn::Y, "Hold: the wheel, and in it the Deck. Then LT points it at a machine, and you hear what it tells", 9, 2}, {Btn::X, "Tap: the engine. Without it she rolls down the hill in silence", 8, 3}, {Btn::RT, "Go. LT brakes and backs, A is the handbrake", 7, 2}, {Btn::X, "Hold: get out", 6, 2}, {Btn::DDown, "Tap: see yourself from behind", 6, 1}, {Btn::A, "Over it. The hands need a moment, and it is heard", 6, 3}, {Btn::X, "Steel. A bar lifts it, or their key, or bare hands once their power is cut", 9, 4}, {Btn::Y, "Tap: your last two weapons. Hold: everything you carry, choose with the right stick", 10, 3},
    {Btn::X, "At the open doors of your van: take a heavy gun or the saw. What you carry goes in its place", 9, 2}, {Btn::RT, "Hold it at a trunk: the tree falls the way you look. On wires, on a road, on a machine", 9, 3}};
static_assert(std::size(FIRST) == Lessons);
i32 now_ = -1; f64 since_ = 0, quiet = 3, wants = 0; i32 wish = -1; f32 alpha = 0; u8 shown[Lessons]{}; i32 last = 0;
void learnt(u32 i) { if (set().taught >> i & 1) return; set().taught |= 1u << i; keep(); if (now_ == (i32)i) { sound("ui.ok", .18f); quiet = clock_ + 5; } }
void round_() {
    if (clock_ < K.at) return; K.at = clock_ + .5; auto& me = player::me(); K.man = K.machine = 1e9f; for (auto& m : mind::men()) if (m.alive && !m.down && !m.tied) K.man = std::min(K.man, dist(m.p, me.p)); for (auto& m : robots::all()) if (m.drive != robots::Drive::Off) K.machine = std::min(K.machine, dist(m.p, me.p));
    K.runs = false; if (auto* c = me.inCar ? cars::find(me.inCar) : nullptr) K.runs = c->on; if (K.runs) learnt(Engine); K.bleeds = false; for (auto& w : me.wounds) K.bleeds |= w.bleeds > 0 && w.care < 2; mind::lost(K.lost); K.electric = !hack::deck().near_.empty() || K.machine < 60; f32 d = dist(me.p, K.was); K.stops = C.move.y > .5f && d < .15f ? K.stops + .5f : 0; if (d < 20) K.walked += d; K.was = me.p;
}
bool nearVan() { auto* v = cars::find(cars::van()); return v && dist(v->at.p, player::me().p) < 11; }
bool of_use(i32 i) {
    auto& me = player::me(); bool chased = W.alarm >= Alarm::Hunt && K.lost < 6, foot = !me.inCar && !me.held && !me.down; f64 t = W.time;
    switch (i) {
    case Tear: return me.grabbedBy[0] || me.grabbedBy[1] || (me.held && mission::now().phase != mission::Phase::Held);
    case Run: return foot && chased && !me.running;
    case Hide: return foot && W.alarm >= Alarm::Look && K.lost > 6 && K.lost < 60 && me.stance < 1.5f && K.walked > 60;
    case Bind: return K.bleeds && !me.held && (!chased || me.blood < 4400 /* he bleeds out while they are after him: now or never */);
    case Walk: return foot && t > 2 && t < 150 /* not after a load */ && K.walked < 2;
    case Turn: return foot && t > 3 && t < 150 && K.walked >= 2;
    case Map: return foot && t > 16;
    case Crouch: return foot && !chased && me.stance < .5f && std::min(K.man, K.machine) < 90;
    case Lie: return foot && !chased && me.stance > .5f && me.stance < 1.5f && std::min(K.man, K.machine * 1.5f) < 60;
    case Stone: return foot && !chased && W.alarm <= Alarm::Ask && K.man < 32 && K.man > 9 && guns::mine().pouch[guns::Stone] > 0;
    case Deck_: return foot && !chased && t > 60 && hack::has() && !hack::deck().hand && K.electric;
    case Engine: return me.inCar && me.seat == 0 && !K.runs;
    case Drive: return me.inCar && me.seat == 0 && K.runs;
    case GetOut: return (bool)me.inCar;
    case From: return foot && t > 100 && W.alarm == Alarm::Calm && K.walked > 80;
    case Climb: return foot && !chased && K.stops > 1 && player::canClimb();
    case Steel: return foot && !chased && mission::now().shutter > .5f && !mission::now().hasDrive && !mission::now().driveDead && dist(mission::now().drive, me.p) < 3.6f;
    case Rack: return foot && !chased && t > 5 && !mission::loadout().truck.empty() && nearVan();
    case Saw: if (auto* s = guns::held()) return foot && s->tool == guns::Tool::Saw; return false;
    case Change: return foot && !chased && t > 24 && K.walked > 12;
    } return false;
}
void watch_() { // done is done, whether somebody told him or not
    auto& me = player::me(); static f32 turned = 0; turned += len(C.look); if (K.walked > 4) learnt(Walk); if (guns::wheel().open && guns::wheel().since < W.time - .4) learnt(Change); if (turned > 2) learnt(Turn); if (me.running && !me.inCar) learnt(Run); if (me.stance > .8f && me.stance < 1.2f) learnt(Crouch); if (me.stance > 1.8f) { learnt(Lie); if (W.alarm >= Alarm::Look) learnt(Hide); } if (hack::deck().hand && hack::deck().up) learnt(Deck_); static V3 satAt; static bool drove = false; if (!me.inCar) drove = false; else if (!drove) { drove = true; satAt = me.p; } else if (dist(satAt, me.p) > 15) learnt(Drive); if (me.third) learnt(From); if (player::climbsNow()) learnt(Climb); if (mission::now().wedged) learnt(Steel); if (auto* s = guns::held()) { if (s->place == 4) learnt(Rack); if (s->tool == guns::Tool::Saw && C.fire > .5f) { static f32 saws; if ((saws += N.dt) > 3) learnt(Saw), saws = 0; } }
    static bool sat = false, held = false; if (sat && !me.inCar) learnt(GetOut); sat = (bool)me.inCar; bool h = me.grabbedBy[0] || me.grabbedBy[1]; if (held && !h && !me.held) learnt(Tear); held = h; static f32 power = 0; auto& r = guns::mine(); if (power > .3f && r.power <= .02f && r.left == guns::Stone) learnt(Stone); power = r.power; static bool bled = false; bool cared = false; for (auto& w : me.wounds) cared |= w.care >= 1; if (bled && !K.bleeds && cared) learnt(Bind); bled = K.bleeds; if (W.alarm < Alarm::Look && now_ == Hide) quiet = clock_ + 4;
}
}
void coachMap() { learnt(Map); }
V2 taught{W_, H_}; // left end and top of the lesson in this picture
f32 lessonTop = H_; // the same top, not forgotten when the notes have asked for it
void coach(f32 dt) {
    lessonTop = H_;
    if (W.time < 1) { K = {}; now_ = -1; std::fill(shown, shown + Lessons, u8(0)); quiet = clock_ + 2; } round_(); watch_(); if (!set().hints) { now_ = -1; alpha = 0; return; }
    auto left = [&](i32 i) { return !(set().taught >> i & 1) && shown[i] < L[i].times; };
    bool gives = now_ != -1 && now_ > Bind && (others(TextKind::Lesson) || player::me().aiming > .5f); if (gives) since_ += dt; /* one line at a time: it comes back when the other one has gone */
    if (now_ >= 0 && ((set().taught >> now_ & 1) || !of_use(now_) || clock_ - since_ > L[now_].secs)) { last = now_; now_ = -1; quiet = std::max(quiet, clock_ + (last <= Hide ? 1.5 : 7.)); }
    if (now_ < 0 || now_ > Bind) { i32 best = -1; for (i32 i : FIRST) if (best < 0 && (i <= Bind || (clock_ > quiet && !others(TextKind::Lesson) && player::me().aiming < .5f)) && i != now_ && left(i) && of_use(i)) best = i; if (best >= 0 && (now_ < 0 || best <= Bind)) { if (best != wish) wish = best, wants = clock_; if (clock_ - wants > (best <= Bind ? .25 : 1.2)) { now_ = last = best; since_ = clock_; shown[best]++; wish = -1; } } else wish = -1; }
    if (now_ >= 0 && !gives) shows(TextKind::Lesson); alpha = std::clamp(alpha + (now_ >= 0 && !gives ? dt * 5 : -dt * 4), 0.f, 1.f); if (alpha <= 0) return; auto& l = L[now_ >= 0 ? now_ : last]; f32 z = 31 * set().textSize; V2 m = measure(l.text, z); f32 w = z * 1.75f + m.x, x = W_ / 2 - w / 2, y0 = std::min(H_ - 262 - set().hudSafe * 40, spoken.y - m.y - 22); static f32 y = y0; y = alpha < .1f ? y0 : ease(y, y0, 16, dt); rect({x - 22, y - 10, w + 44, m.y + 20}, {.03f, .032f, .03f, .5f * alpha}, 8); hint({x, y}, l.b, l.text, z, alpha); taught = {x - 22, y - 10}; lessonTop = y - 10;
}
// ---- the ways an evening can be won. Which of them tonight was, is read from the card and the legs; what was once done stays in the settings
namespace {
struct Way_ { const char *name, *what; };
constexpr Way_ WAYS[] = {{"Quiet hands", "unseen, and nobody touched."}, {"The dark farm", "with their power cut."}, {"The liar", "with three lies, none of them found out."}, {"Something in the woods", "by making them too afraid to go out."}, {"Empty chairs", "with nobody left in the chairs."}, {"One long shot", "with six shots or fewer, never held."}, {"The front door", "loud, all the way."}, {"Before supper", "in less than fifteen minutes."}};
constexpr u32 WAYN = (u32)std::size(WAYS);
}
u32 waysTonight() {
    auto& m = mission::now(); auto& c = mission::card(); if (m.phase != mission::Phase::Won) return 0; u32 lies = std::max(c.lies, hack::lies()), b = 0; bool held = false; for (auto& s : mission::story()) held |= s.what == mission::Mark::Held; f32 mins = c.minutes > 0 ? c.minutes : f32(W.time / 60);
    if (!c.seen && !c.down && !c.killed && !c.shots) b |= 1; if (m.legs & mission::Power) b |= 2; if (lies >= 3 && !hack::proven()) b |= 4; if ((m.legs & mission::Nerve) && !c.killed) b |= 8; if (m.legs & mission::Chairs) b |= 16; if (c.shots > 0 && c.shots <= 6 && !held) b |= 32; if (c.shots >= 20) b |= 64; if (mins < 15) b |= 128; return b;
}
void waysCard(f32 x, f32 y) { // on the last page, under the map: what was tried, and one thing to try next
    static f64 kept = -1; u32 tonight = waysTonight(); auto& s = set(); if (tonight && kept != W.time) { kept = W.time; s.waysNew = tonight & ~s.waysDone; s.waysDone |= tonight; s.won++; f32 mins = f32(W.time / 60); if (s.fastest <= 0 || mins < s.fastest) s.fastest = mins; keep(); }
    char t[96]; u32 n = 0, next = WAYN; for (u32 i = 0; i < WAYN; i++) { if (s.waysDone >> i & 1) n++; else if (next == WAYN) next = i; } snprintf(t, sizeof t, "Ways to win: %u of %u", n, WAYN); text({x, y}, t, 29, INK, Font::Bold); if (s.fastest > 0) { snprintf(t, sizeof t, "fastest %.0f min", s.fastest); text({x + 674, y + 2}, t, 25, DIM, Font::Body, Align::Right); }
    for (u32 i = 0; i < WAYN; i++) { bool d = s.waysDone >> i & 1, fresh = tonight >> i & 1; f32 cx = x + f32(i % 2) * 340, cy = y + 42 + f32(i / 2) * 34; frame({cx, cy + 9, 14, 14}, a_(fresh ? BLAZE : INK, d ? .9f : .4f), 2, 3); if (d) rect({cx + 3, cy + 12, 8, 8}, fresh ? BLAZE : INK, 2); text({cx + 26, cy}, WAYS[i].name, 26, a_(fresh ? BLAZE : INK, d ? 1.f : .5f)); }
    if (next < WAYN) { snprintf(t, sizeof t, "Next time: win %s", WAYS[next].what); text({x, y + 188}, t, 25, DIM, Font::Body, Align::Left, 700); }
}
}
