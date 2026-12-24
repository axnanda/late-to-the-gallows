// Eight places on the hill, one thing to do at each; four are talked about each evening, by the seed. The pencil ring lies beside the truth until you have been there or somebody who knows has marked it.
// Ken Lessard, 71, boils sap in the sugarhouse. Cut him loose: he marks your map, and ninety seconds later his old truck comes up the road with a stone on the pedal and nobody in it.
#include "inner.h"
#include <bit>
#include "../anim/people.h"
#include "../cars/cars.h"
#include "../forest/forest.h"
#include "../fx/fx.h"
#include "../land/land.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../robots/robots.h"
#if __has_include("../farm/farm.h")
#include "../farm/farm.h"
#define TALES_SPOTS
#endif
namespace tales {
enum Act : u32 { Split, Ken, Dam, Narrows, Camp, Cellar, Register, Tower, Acts };
struct Spot_ { const char *key, *say, *verb, *what, *done; V2 at; f32 seconds, reach, up; };
static const Spot_ PLACE[Acts] = {
    {"split", "They have a radio under Split Rock. You can hear what it tells them.", "Take", "their radio", "Took the radio from Split Rock", {-70, 120}, 1.5f, 3.5f, .8f}, {"ken", "Ken Lessard went to his sugarhouse on Sunday. His stove is cold.", "Cut loose", "Ken Lessard", "Cut Ken Lessard loose", {-392, 172}, 3, 2.2f, .8f},
    {"dam", "The old dam still holds. One wheel, one gate.", "Turn", "the wheel", "Opened the dam", {-340, 268}, 7, 3, 1}, {"narrows", "At the Narrows a pine leans over the road.", "Drive in", "the wedge", "Dropped a pine across the Narrows", {-505, 347}, 6, 4, 1},
    {"camp", "Somebody left a box under the bed in the old camp.", "Go through", "the old box", "Found the box in the camp", {-429, -9}, 2, 3, .5f}, {"cellar", "There is a cellar hole on the west side. Dry, and out of the wind.", "Rest by", "the old wall", "Rested in the cellar hole", {74, 464}, 9, 5, .4f},
    {"register", "Everybody who walks down here signs the register. They do too.", "Read", "the register", "Read the register", {7.5f, -329}, 1.5f, 2, 1.1f}, {"tower", "From the fire tower you see the whole farm.", "Look over", "the farm", "Counted them from the tower", {542, -188}, 4, 5, 1.4f},
};
constexpr V3 WASH{-408, 0, 356}, FARM{-80, 0, 400};
struct State { bool done[Acts]{}; bool orders = false, cut = false; f64 dam = -1e9, orderSaid = -99, kenAt = 0; u8 ken = 0 /* 0 tied, 1 up, 2 walks, 3 drives, 4 has jumped, 5 gone */; V3 kenP; f32 kenYaw = 0; Id truck; f64 horn = -1e9, hornNext = 0, stuck = 0; f32 best = 1e9f; bool crashed = false, easy = false; f64 orderSeen = 0; };
static State A; static std::vector<Rumour> R; static people::Who man; static f64 tick; static std::vector<V3> road; static snd::Voice water; static std::vector<forest::Tree> trees; static V3 gate;
const std::vector<Rumour>& rumours() { return R; } bool ordersHeard() { return A.orders; } bool kenFree() { return A.ken > 0; } bool roadCut() { return A.cut; } f32 roar(V3 p) { f32 age = f32(W.time - A.dam); return age > 0 && age < 180 ? clampf(1.25f - far2(p, {PLACE[Dam].at.x, 0, PLACE[Dam].at.y}) / 260) * clampf((180 - age) / 12) : 0; }
static V3 where[Acts]; static std::vector<V3> whereMore; /* leads of other parts */ static V3 at(u32 i) { return i < Acts ? where[i] : i - Acts < whereMore.size() ? whereMore[i - Acts] : V3{}; }
static void findPlaces() { static const char* const SPOT[Acts] = {"split.radio", "sugar.chair", "dam", "narrows", "camp.box", "cellar.fire", "register", "tower.cab"}; for (u32 i = 0; i < Acts; i++) { V2 p = PLACE[i].at; where[i] = {p.x, land::height(p.x, p.y), p.y};
#ifdef TALES_SPOTS
        if (auto* s = farm::spot(SPOT[i])) where[i] = s->at;
#endif
        (void)SPOT; } }
void confirm(std::string_view key) { for (u32 i = 0; i < R.size(); i++) if (R[i].key == key) { R[i].sure = R[i].live = true; R[i].ring = at(i); R[i].r = 9; } }
void lead(const char* key, const char* text, V3 p, bool live) { Rng r(W.seed * 977 + (u32)R.size() * 31 + 7); f32 a = r.range(0, TAU), d = r.range(3, 14); Rumour q; q.key = key; q.text = text; q.ring = p + V3{std::cos(a) * d, 0, std::sin(a) * d}; q.r = 20; q.live = live; R.push_back(q); whereMore.push_back(p); }
void leadDone(std::string_view key) { for (auto& r : R) if (r.key == key) { r.done = true; r.sure = r.live = true; } }
static void finish(u32 i) { if (A.done[i]) return; A.done[i] = true; R[i].done = true; confirm(PLACE[i].key); tell(PLACE[i].done, at(i), true); }
V3 gateAt() { if (auto* p = mission::place("gate")) return p->at; auto& roads = land::roads(); V3 g = {-40, 0, 372}; f32 best = 1e9f; for (auto& r : roads) if (r.kind == land::Kind{} || true) for (auto& p : r.line) { f32 d = std::abs(far2(p, FARM) - 48); if (d < best) { best = d; g = p; } } g.y = land::height(g.x, g.z); return g; }
// the road from the Narrows to the gate: the road line whose ends come nearest to both
static void findRoad() { road.clear(); f32 best = 1e9f; const std::vector<V3>* l = nullptr; for (auto& r : land::roads()) { if (r.line.size() < 6) continue; f32 a = 1e9f, b = 1e9f; for (auto& p : r.line) { a = std::min(a, far2(p, {-404, 0, 330})); b = std::min(b, far2(p, gate)); } if (a + b < best) { best = a + b; l = &r.line; } } if (!l || best > 260) return; size_t i = 0, j = 0; for (size_t k = 0; k < l->size(); k++) { if (far2((*l)[k], {-404, 0, 330}) < far2((*l)[i], {-404, 0, 330})) i = k; if (far2((*l)[k], gate) < far2((*l)[j], gate)) j = k; } if (i <= j) road.assign(l->begin() + (long)i, l->begin() + (long)j + 1); else { road.assign(l->begin() + (long)j, l->begin() + (long)i + 1); std::reverse(road.begin(), road.end()); } }
const std::vector<V3>& roadUp() { return road; }
void actsStart() {
    A = {}; R.clear(); whereMore.clear(); tick = 0; man = 0; findPlaces(); water = {}; trees.reserve(64); road.reserve(512); Rng r(W.seed * 131 + 5); u32 live = 0; while (std::popcount(live) < 4) live |= 1u << r.below(Acts); if (!(live & (1u << Ken | 1u << Dam | 1u << Narrows))) live |= 1u << (1 + r.below(3));
    for (u32 i = 0; i < Acts; i++) { Rumour q; q.key = PLACE[i].key; q.text = PLACE[i].say; f32 a = r.range(0, TAU), d = r.range(8, 30); V3 p = at(i); q.ring = p + V3{std::cos(a) * d, 0, std::sin(a) * d}; q.r = 40; q.live = live >> i & 1; R.push_back(q); }
    gate = gateAt(); findRoad(); A.kenP = at(Ken); A.kenYaw = r.range(-PI, PI);
}
static void kenSays(const char* s) { say({}, A.kenP + V3{0, 1.4f, 0}, s, 16); }
static void act(const player::Offer& o) {
    u32 i = o.code & 15; if (i >= Acts || A.done[i]) return; V3 p = at(i); finish(i);
    switch (i) {
    case Split: A.orders = true; snd::play("radio_key", {p}); ui::note("It whispers in your pocket. You hear what WARDEN tells them.", 5); break;
    case Ken: A.ken = 1; A.kenAt = W.time; learn("ken"); kenSays("Fifty-one years I have boiled sap in here, and they tie me to my own chair."); { u32 n = 0; for (u32 k = 0; k < Acts && n < 2; k++) if (!A.done[k] && R[k].live) { confirm(R[k].key); n++; } } if (!road.empty()) { V3 a = road[0], b = road[std::min<size_t>(2, road.size() - 1)], d = norm(flat(b - a)); V3 q = a + V3{-d.z, 0, d.x} * 2.6f; q.y = land::height(q.x, q.z) + .1f; A.truck = cars::add(cars::Type::Pickup, {q, axisAngle({0, 1, 0}, std::atan2(-d.x, -d.z))}); } break;
    case Dam: A.dam = W.time; A.cut = true; snd::play("creak_metal", {p}); ev::send(Noise{{}, p, 160, Noise::Splash}); ui::note("Three minutes of water. Nobody hears anything down there, and the road is gone.", 6); break;
    case Narrows: { forest::near(p, 16, trees); const forest::Tree* t = nullptr; f32 best = 0; for (auto& q : trees) { f32 v = q.height * (land::roadDist(q.p.x, q.p.z) < 11 ? 1.f : .4f); if (q.standing && land::roadDist(q.p.x, q.p.z) > 2.5f && v > best) { best = v; t = &q; } } if (t) { V3 to = t->p; f32 e = 1e9f; for (int k = 0; k < 16; k++) { V3 q = t->p + V3{std::cos(k * TAU / 16) * 4, 0, std::sin(k * TAU / 16) * 4}; f32 d = land::roadDist(q.x, q.z); if (d < e) { e = d; to = q; } } forest::fell(t->id, norm(to - t->p) * 1.6f, .5f); } A.cut = true; ev::send(Noise{W.player, p, 220, Noise::Wood}); break; }
    case Camp: for (int k = 0; k < 3; k++) matter::add(k < 2 ? "bandage" : "cord", {p + V3{.25f * (k - 1), .7f, .3f}, {}}); for (u32 k = 0, n = 0; k < Acts && n < 3; k++) if (!A.done[k]) { confirm(R[k].key); n++; } ui::note("Clean bandages, cord, and a map somebody drew with care.", 5); break;
    case Cellar: { auto& P = player::write(); P.warmth = std::min(1.f, P.warmth + .35f); P.wet = std::max(0.f, P.wet - .4f); P.strength = std::min(100.f, P.strength + 15); ui::note("Out of the wind. Your hands come back.", 4); break; }
    case Register: { u32 men = 0, inside = 0; for (auto& m : mind::men()) if (m.alive) { men++; inside += m.inside; } note(strf("The register: %u of them signed in, nobody signed out. They change at six and at midnight; for four minutes the posts are empty.", men), 2, p); learn("shift"); break; }
    case Tower: { u32 men = 0, bodies = 0, birds = 0; for (auto& m : mind::men()) men += m.alive && !m.inside; for (auto& m : robots::all()) if (m.drive != robots::Drive::Off) ((m.type == robots::Type::Bird || m.type == robots::Type::Hunter || m.type == robots::Type::Thread) ? birds : bodies)++; note(strf("From the tower: %u men outside, %u machines on their feet, %u in the air.", men, bodies, birds), 2, p); learn("tower"); break; }
    default: break;
    }
}
bool stepTo(V3& p, f32& yaw, V3 to, f32 speed, V3& v) {
    V3 w = flat(to - p); f32 l = len(w); v = {}; if (l < .5f) return true; w = w * (1 / l); forest::near(p + w, 1.6f, trees); for (auto& q : trees) { V3 e = flat(q.p - p); f32 s = e.x * -w.z + e.z * w.x; if (dot(e, w) > 0 && std::abs(s) < q.radius + .5f) w = norm(w + V3{w.z, 0, -w.x} * (s >= 0 ? 1.2f : -1.2f)); }
    v = w * speed; p = p + v * W.dt; p.y = land::height(p.x, p.z); yaw += clampf(wrapAngle(std::atan2(-w.x, -w.z) - yaw), -4 * W.dt, 4 * W.dt); return false;
}
// The old man. Nobody rides him: he walks to his truck, puts the stone on the pedal, jumps off by the gate and goes home through the trees.
static void ken() {
    if (A.ken == 5) { if (man) { people::drop(man); man = 0; } return; } auto& P = player::me(); f32 d = far2(P.p, A.kenP); if (A.ken == 0 && d > 120) { if (man) { people::drop(man); man = 0; } return; }
    if (!man && A.ken != 3) { if (A.ken) A.kenP.y = land::height(A.kenP.x, A.kenP.z); man = people::add("farmer", {A.kenP, axisAngle({0, 1, 0}, A.kenYaw)}); if (A.ken == 0) people::act(man, "tied"); } V3 v{}; f64 t = W.time - A.kenAt; auto* c = A.truck ? cars::find(A.truck) : nullptr;
    auto walk = [&](V3 to, f32 speed) { return stepTo(A.kenP, A.kenYaw, to, speed, v); };
    if (A.ken == 0) { if (d < 6 && !A.easy) { A.easy = true; kenSays("Easy. You are not one of them. One of them would have wiped his boots."); } }
    else if (A.ken == 1) { if (man && t > .5) people::act(man, "tied", 0); if (t > 5 && t - W.dt <= 5) kenSays("You want them looking at the gate? Give me a minute and a half."); if (t > 7) A.ken = c ? 2 : 4; }
    else if (A.ken == 2) { bool there = c && (walk(c->at.p, 1.55f) || far2(A.kenP, c->at.p) < 2.6f); if (!c) A.ken = 4; else if (there || (t > 90 && d > 25) || t > 200) { A.ken = 3; A.stuck = W.time; A.best = 1e9f; if (man) { people::drop(man); man = 0; } cars::handbrake(A.truck, false); cars::ignition(A.truck, true); std::vector<V3> way = road; V3 in = norm(flat(FARM - gate)); way.push_back(gate + in * 14.f); cars::driveAlong(A.truck, way, 13); } }
    else if (A.ken == 3) { if (!c) { A.ken = 5; return; } A.kenP = c->at.p; f32 g = far2(c->at.p, gate); if (g < A.best - 3) { A.best = g; A.stuck = W.time; } if (g < 95 || W.time - A.stuck > 25) { V3 f = rot(c->at.q, {1, 0, 0}); A.kenP = c->at.p + flat(f) * 2.4f; A.kenAt = W.time; A.ken = 4; cars::wedge(A.truck, .45f); if (far2(P.p, A.kenP) < 60) kenSays("She knows the way."); } }
    else if (A.ken == 4) { walk(at(Ken), 2.2f); if ((t > 30 && d > 45) || t > 240) A.ken = 5; }
    if (c && !A.crashed && A.ken >= 3 && far2(c->at.p, gate) < 9) { A.crashed = true; A.horn = W.time; c->horn = true; ev::send(Noise{A.truck, c->at.p, 220, Noise::Metal}); tell("Ken Lessard's truck went through the gate without him", gate, true); for (auto& m : mind::men()) if (m.alive && !m.down && far2(m.p, gate) < 70) { say(m.id, m.p + V3{0, 1.6f, 0}, "Truck in the gate! There is nobody in it. There is NOBODY in it!", 60); break; } }
    if (A.crashed && W.time - A.horn < 110 && W.time > A.hornNext) { A.hornNext = W.time + 1.5; if (c) ev::send(Noise{A.truck, c->at.p + V3{0, 1, 0}, 150, Noise::Horn}); } else if (A.crashed && W.time - A.horn >= 110 && c) c->horn = false;
    if (man) people::pose(man, {A.kenP, axisAngle({0, 1, 0}, A.kenYaw)}, [&] { anim::Walk w{}; w.vel = {0, 0, -len(v)}; return w; }());
}
void actsStep() {
    auto& P = player::me(); ken();
    for (u32 i = 0; i < Acts; i++) { if (A.done[i] || P.inCar || P.down) continue; V3 p = i == Ken ? A.kenP : at(i); f32 d = far2(P.p, p); if (d < 26 && !R[i].sure && W.time > 1) { confirm(PLACE[i].key); ui::note(PLACE[i].say, 5); } if (d < PLACE[i].reach && std::abs(P.p.y - p.y) < (i == Tower ? 4.f : 2.6f)) { player::Offer o; o.verb = PLACE[i].verb; o.what = PLACE[i].what; o.at = p + V3{0, PLACE[i].up, 0}; o.seconds = PLACE[i].seconds; o.code = 0x7A00 | i; player::offer(o, act); } }
    if (f32 k = roar(P.p); W.time - A.dam < 180) { V3 p = at(Dam) + V3{0, 1, 0}; if (!water) { snd::Play q; q.at = p; q.loop = true; q.gain = 2; q.near_ = 25; water = snd::play("dam", q); } else snd::set(water, 1 + k, 1); } else if (water) { snd::stop(water, 4); water = {}; }
    // the radio from Split Rock whispers WARDEN's orders
    if (A.orders && W.time > A.orderSaid + 14 && !(mission::now().legs & mission::Mast)) for (auto& l : mind::links()) { bool said = false; for (auto& b : l.beads) if (b.c.says == mind::Says::Order && b.c.time > A.orderSeen) { A.orderSeen = b.c.time; A.orderSaid = W.time; const char* who = "One of them"; for (auto& m : mind::men()) if (m.id == b.c.about && m.name) who = m.name; for (auto& m : robots::all()) if (m.id == b.c.about) who = "A machine"; V3 to = b.c.at - P.p; static const char* DIR[] = {"north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"}; const char* s = keep(strf("%s: go and look, %d metres %s of you.", who, int(len(flat(to)) / 10 + .5f) * 10, DIR[int(std::floor(std::fmod(std::atan2(to.x, -to.z) / TAU + 1 + 1 / 16.f, 1.f) * 8)) & 7])); snd::Play q; q.inHead = true; q.gain = .5f; snd::play("radio_chat", q); say(W.player, P.p + V3{0, 1.1f, 0}, s, 1); note(s, 3, b.c.at); said = true; break; } if (said) break; }
}
void actsSave(Out& o) { o.put(A); for (auto& r : R) { o.put(r.ring); o.put(r.r); o.put(r.sure); o.put(r.done); o.put(r.live); } } void actsLoad(In& i) { if (man) { people::drop(man); man = 0; } A = i.get<State>(); for (auto& r : R) { r.ring = i.get<V3>(); r.r = i.get<f32>(); r.sure = i.get<bool>(); r.done = i.get<bool>(); r.live = i.get<bool>(); } }
}
