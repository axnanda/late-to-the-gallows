// The vehicles, all together: who sits in them, what the pedals say, one step of driving, and the bond to physics.
#include <array>
#include "full.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../core/clock.h"
namespace cars {
using std::abs; using std::min; using std::max;
constexpr u32 MOST = 24;
static std::vector<Car> list; static std::vector<Full> full; static u32 lives = 0; static Id theVan; static bool frozenStart = false;
std::vector<Full>& fulls() { return full; } std::vector<Car>& cars_() { return list; } const std::vector<Car>& all() { return list; }
Car* find(Id i) { for (auto& c : list) if (c.id == i) return &c; return nullptr; } Full* fullOf(Id i, u32* at) { for (u32 k = 0; k < list.size(); k++) if (list[k].id == i) { if (at) *at = k; return &full[k]; } return nullptr; }
const std::vector<Seat>& seats(Type t) { static const auto a = [] { std::array<std::vector<Seat>, (size_t)Type::Types> r; for (size_t k = 0; k < r.size(); k++) { auto& s = spec(Type(k)); r[k].assign(s.seats, s.seats + s.seatCount); } return r; }(); return a[(size_t)t]; } Id van() { return theVan; }
Pose poseNow(const Full& f) { return f.S.pose(); } Pose poseShown(const Full& f) { return f.shown; }

// ---------------------------------------------------------------- the body for physics: a hull below the windows with narrowed corners, a cabin, or a bed with walls
static phys::Shape hull(f32 x, f32 y0, f32 y1, f32 z0, f32 z1, f32 nose, f32 tail) { phys::Shape s; s.t = phys::Shape::Hull; f32 c = min(.45f, (z1 - z0) * .22f); for (f32 y : {y0, y1}) { f32 in = y == y0 ? .93f : 1.f; for (f32 q : {-1.f, 1.f}) { s.pts.push_back({q * x * nose * in, y, z0}); s.pts.push_back({q * x * in, y, z0 + c}); s.pts.push_back({q * x * in, y, z1 - c}); s.pts.push_back({q * x * tail * in, y, z1}); } } return s; }
static phys::Shape block(V3 lo, V3 hi) { phys::Shape s; s.t = phys::Shape::Box; s.half = (hi - lo) * .5f; s.at.p = (lo + hi) * .5f; return s; }
template <class D> static void balance(D& d, const dyn::State& S) { if constexpr (requires { d.com; }) d.com = S.com; if constexpr (requires { d.ownCom; }) d.ownCom = true; if constexpr (requires { d.inertia; }) d.inertia = S.I; }
static void makeBody(u32 i) {
    Full& f = full[i]; const Spec& K = *f.K; auto& B = K.box; phys::Def d; d.at = f.S.pose(); d.mass = f.S.m; d.mat = phys::Mat::Sheet; d.owner = list[i].id; d.friction = .35f; d.damp = 0; d.sleeps = true; balance(d, f.S);
    switch (f.type) {
    case Type::Van: d.shapes = {hull(B.x, B.clear + .10f, B.belt, B.z0, B.z1, .74f, .93f), hull(B.x * .90f, B.belt - .02f, B.top, -1.15f, B.z1 - .02f, .92f, .95f)}; break;
    case Type::Suv: case Type::Truck: d.shapes = {hull(B.x, B.clear + .10f, B.belt, B.z0, B.z1, .76f, .84f), hull(B.x * .84f, B.belt - .02f, B.top, -.95f, B.z1 - .15f, .90f, .92f)}; break;
    case Type::Pickup: d.shapes = {hull(B.x, B.clear + .10f, .68f, B.z0, B.z1, .82f, .90f), hull(B.x * .97f, .66f, B.belt, B.z0 + .05f, .98f, .80f, 1), hull(B.x * .82f, B.belt - .02f, B.top, -.90f, .90f, .9f, .95f), block({-B.x, .66f, .98f}, {-B.x + .16f, 1.10f, B.z1 - .06f}), block({B.x - .16f, .66f, .98f}, {B.x, 1.10f, B.z1 - .06f}), block({-B.x + .16f, .68f, B.z1 - .12f}, {B.x - .16f, 1.08f, B.z1 - .04f})}; break;
    case Type::Tractor: d.shapes = {hull(.30f, .52f, 1.40f, B.z0, .10f, .8f, 1), hull(.52f, .50f, 1.02f, .10f, 1.42f, .8f, 1)}; break;
    case Type::Atv: d.shapes = {hull(.42f, .34f, .88f, B.z0, B.z1, .7f, .7f)}; break;
    case Type::Trailer: d.shapes = {block({-.80f, .50f, B.z0}, {.80f, .58f, B.z1}), block({-.80f, .58f, B.z0}, {-.76f, .90f, B.z1}), block({.76f, .58f, B.z0}, {.80f, .90f, B.z1}), block({-.76f, .58f, B.z0}, {.76f, .90f, B.z0 + .04f}), block({-.76f, .58f, B.z1 - .04f}, {.76f, .90f, B.z1}), block({-.05f, .42f, -2.20f}, {.05f, .50f, B.z0})}; break;
    default: break; }
    if (f.hollow.depth > .05f && d.shapes.size() > 1 && f.type != Type::Trailer) { // the front has a hollow where the trunk came in: two horns beside it, the rest stands back
        f32 z = B.z0 + f.hollow.depth, y0 = B.clear + .12f, y1 = f.type == Type::Pickup ? .68f : B.belt, w = B.x * .78f, l = f.hollow.x - f.hollow.r, r = f.hollow.x + f.hollow.r; d.shapes[0] = hull(B.x, B.clear + .10f, y1, z, B.z1, .96f, .84f); if (f.type == Type::Pickup) d.shapes[1] = hull(B.x * .97f, .66f, B.belt, z + .05f, .98f, .96f, 1); f32 top = B.belt - .03f; if (l + w > .10f) d.shapes.push_back(block({-w, y0, B.z0 + .02f}, {min(l, w), top, z + .08f})); if (w - r > .10f) d.shapes.push_back(block({max(r, -w), y0, B.z0 + .02f}, {w, top, z + .08f})); }
    f.body = phys::add(d);
}
void notch(u32 i) { Full& f = full[i]; if (!f.body || f.trailer != NONE || f.tow != NONE) return; phys::drop(f.body); f.body = {}; makeBody(i); }
void wake(u32 i) { Full& f = full[i]; f.still = 0; if (!f.asleep) return; f.asleep = false; if (f.body) { phys::moves(f.body, true); phys::wake(f.body); } f.S.v = f.S.w = f.told = {}; if (f.trailer != NONE && full[f.trailer].asleep) wake(f.trailer); if (f.tow != NONE && full[f.tow].asleep) wake(f.tow); }
static void sleep(u32 i) { Full& f = full[i]; f.asleep = true; f.S.v = f.S.w = f.told = {}; for (auto& w : f.S.k) w.cv = w.om = 0; if (f.body) { phys::setVel(f.body, {}, {}); phys::moves(f.body, false); } f.tell.slip = f.tell.bump = f.tell.squeal = 0; }

Id add(Type t, const Pose& at) {
    if (list.size() >= MOST) return {}; if (full.capacity() < MOST) { full.reserve(MOST); list.reserve(MOST); } u32 i = (u32)list.size(); list.emplace_back(); full.emplace_back(); Car& c = list[i]; Full& f = full[i]; c.id = makeId(Kind::Car, i, ++lives); c.type = f.type = t; f.K = &spec(t); f.others.reserve(32); dyn::init(f.S, *f.K); dyn::put(f.S, at);
    // let it sink onto its springs before anybody sees it
    f.S.on = f.S.run = false; f.S.in.hand = 1; if (!f.K->trailer) for (int k = 0; k < 90; k++) { dyn::look(f.S, c.id, W.weather.wetness); dyn::step(f.S, dyn::H, 0, 0); dyn::step(f.S, dyn::H, 0, 0); f.S.v = f.S.v * V3{.9f, 1, .9f}; f.S.w = f.S.w * .97f; }
    f.S.v = f.S.w = {}; c.at = f.shown = f.before = f.now = f.S.pose(); c.fuel = f.K->tank * .6f; c.hand = 1; for (auto& p : c.tyre) p = 1; makeBody(i); sleep(i); showStart(i); return c.id;
}
void drop(Id id) { u32 i; Full* f = fullOf(id, &i); if (!f || f->gone) return; f->gone = true; if (f->body) phys::drop(f->body); f->body = {}; showStop(i); list[i].at.p.y = -500; list[i].on = false; }

// ---------------------------------------------------------------- the fleet of the evening
static Pose onGround(f32 x, f32 z, f32 yaw) { V3 f = rot(yawPitchRoll(yaw, 0), {0, 0, -1}), r{-f.z, 0, f.x}; auto h = [&](V3 a) { return dyn::world.height(x + a.x, z + a.z); }; f32 p = std::atan2(h(f * 1.5f) - h(f * -1.5f), 3.f), q = std::atan2(h(r * .8f) - h(r * -.8f), 1.6f); return {{x, (h(f * 1.5f) + h(f * -1.5f)) / 2 + .02f, z}, yawPitchRoll(yaw, p, q)}; }
bool place(Id id, V3 at, f32 yaw) { u32 i; Full* f = fullOf(id, &i); if (!f || f->gone) return false; Car& c = list[i]; dyn::put(f->S, onGround(at.x, at.z, yaw)); f->S.v = f->S.w = {}; c.at = f->shown = f->before = f->now = f->S.pose(); c.hand = 1; f->told = {}; f->last = {}; if (f->body) { phys::setPose(f->body, f->S.pose()); phys::setVel(f->body, {}); } sleep(i); return true; }   // for mission/: where the van waits at the start of the evening
static V3 farm(f32 a, f32 b) { return {-80 + a * .72f - b * .694f, 0, 400 - a * .694f - b * .72f}; }   // the farm's own plan
void start() {
    for (u32 i = 0; i < full.size(); i++) if (!full[i].gone) { full[i].body = {}; showStop(i); } shellStop(); list.clear(); full.clear(); full.reserve(MOST); list.reserve(MOST); lives = 0; phys::Mat m{}; (void)m;
    V3 a{20, 0, -315.4f}; f32 yaw = PI * .5f + PI; auto& roads = land::roads(); for (auto& r : roads) for (size_t k = 0; k + 3 < r.line.size(); k++) if (dist2(flat(r.line[k]), a) < 64) { V3 d = r.line[min(k + 3, r.line.size() - 1)] - r.line[k]; if (dist2(flat(r.line.back()), {-80, 0, 400}) > dist2(flat(r.line[0]), {-80, 0, 400})) d = -d; yaw = std::atan2(-d.x, -d.z); goto found; } found:;
    theVan = add(Type::Van, onGround(a.x, a.z, yaw)); constexpr f32 front = .7675f; auto put = [&](Type t, V3 p, f32 y) { return add(t, onGround(p.x, p.z, y)); };
    put(Type::Pickup, farm(-37, 9.6f), front + 1.5f); put(Type::Suv, farm(20.4f, 7.2f), front + 1.6f); put(Type::Truck, farm(-27, 8.2f), front + 1.55f); f32 nw = std::atan2(-.694f, -.72f); Id tr = put(Type::Tractor, farm(17, 16.32f), nw), tl = put(Type::Trailer, farm(17, 16.32f + 3.97f), nw); hitch(tr, tl);
    { f32 y = 20 * PI / 180, c = std::cos(y), s = std::sin(y), px = -3.1f, pz = 7.6f; put(Type::Atv, {-429 + px * c + pz * s, 0, -9 - px * s + pz * c}, 215 * PI / 180); }
    LOG("cars: %u, the van at (%.0f, %.1f, %.0f)", (u32)list.size(), list[0].at.p.x, list[0].at.p.y, list[0].at.p.z); frozenStart = true;
}
bool hitch(Id c, Id trailer) { u32 i, k; Full *a = fullOf(c, &i), *b = fullOf(trailer, &k); if (!a || !b || !b->K->towable || a->trailer != NONE || b->tow != NONE) return false; wake(i); wake(k); a->trailer = k; b->tow = i; V3 at = a->S.pose() * a->K->hitch, to = b->S.pose() * b->K->tongue, d = at - to; if (len(d) < 2.5f) { b->S.p += d; if (b->body) phys::setPose(b->body, b->S.pose()); } if (a->body && b->body) a->hook = phys::ball(a->body, b->body, at, 1.2f); return true; }
void unhitch(Id trailer) { u32 k; Full* b = fullOf(trailer, &k); if (!b || b->tow == NONE) return; Full& a = full[b->tow]; if (a.hook) phys::drop(a.hook); a.hook = {}; a.trailer = NONE; b->tow = NONE; }

// ---------------------------------------------------------------- orders
void control(Id c, f32 gas, f32 brake, f32 steer, f32 hand) { if (Full* f = fullOf(c)) { f->asked = true; f->gas = gas; f->brake = brake; f->steer = steer; f->hand = hand; } }
void ignition(Id c, bool on) { u32 i; Full* f = fullOf(c, &i); if (!f || f->dead) return; wake(i); if (on) { if (!f->S.run && f->starting <= 0) { f->starting = f->K->electric ? .15f : f->hurt.battery > .1f ? 1.1f + (1 - list[i].engine) * 1.5f : 0; f->wantRun = true; } } else { f->S.run = false; f->wantRun = false; f->starting = 0; list[i].on = false; } }
void handbrake(Id c, bool on) { u32 i; if (Full* f = fullOf(c, &i)) { list[i].hand = on ? 1.f : 0.f; f->S.free = !on; wake(i); } }
void wedge(Id c, f32 gas) { u32 i; if (Full* f = fullOf(c, &i)) { f->wedge = gas; if (gas > 0) wake(i); } } bool wedged(Id c) { Full* f = fullOf(c); return f && f->wedge > 0; }
bool isOpen(Id c, u32 side) { Full* f = fullOf(c); if (!f) return false; auto D = doorsOf(f->type); for (u32 k = 0; k < D.size(); k++) if (D[k].side == side && (f->off[k] || f->open[k] > .4f)) return true; return false; }
bool door(Id c, u32 side, bool open) { u32 i; Full* f = fullOf(c, &i); if (!f) return false; bool any = false; auto D = doorsOf(f->type); for (u32 k = 0; k < D.size(); k++) if (D[k].side == side && !f->off[k]) { any = true; if ((f->goal[k] > .5f) != open) { f->goal[k] = open; ev::send(Noise{list[i].id, f->S.pose() * D[k].grip, 22, Noise::Metal}); } } if (any) f->still = 0; return any; }
void carry(Id c, u32 key, f32 kg, V3 at) { u32 i; Full* f = fullOf(c, &i); if (!f) return; auto& L = f->S.loads; for (size_t k = 0; k < L.size(); k++) if (L[k].key == key) { if (kg <= 0) L.erase(L.begin() + k); else L[k] = {key, kg, at}; dyn::weigh(f->S); wake(i); return; } if (kg > 0 && L.size() < 16) { L.push_back({key, kg, at}); dyn::weigh(f->S); wake(i); } }
void driveAlong(Id c, std::span<const V3> road, f32 speed) { u32 i; Full* f = fullOf(c, &i); if (!f || road.size() < 2) return; wake(i); dyn::route(f->road, f->S, road, speed); f->cruise = speed; f->routed = !f->road.over; list[i].hand = 0; f->S.free = false; ignition(c, true); list[i].lights = true; }
bool arrived(Id c) { Full* f = fullOf(c); return !f || !f->routed || f->road.over; } void halt(Id c) { if (Full* f = fullOf(c)) { f->routed = false; f->road.over = true; f->S.wanted = false; f->S.in = {}; f->S.in.brake = 1; } }
const Tell& tell(Id c) { static const Tell none; Full* f = fullOf(c); return f ? f->tell : none; } const Hurt& damage(Id c) { static const Hurt none; Full* f = fullOf(c); return f ? f->hurt : none; }
bool shooting(Id c, Id who) { u32 i; Full* f = fullOf(c, &i); if (!f) return true; return !(list[i].seat[0] == who) || (!f->S.run && f->starting <= 0) || f->wedge > 0; }

bool enter(Id c, Id who, i32 seat) {
    u32 i; Full* f = fullOf(c, &i); if (!f || f->gone || seat < 0 || seat >= (i32)f->K->seatCount) return false; Car& a = list[i]; if (a.seat[seat] == who) return true; if (a.seat[seat]) return false; for (auto& s : a.seat) if (s == who) s = {};
    a.seat[seat] = who; wake(i); carry(c, 100 + seat, 85, f->K->seats[seat].at + V3{0, .25f, 0}); auto& h = f->head[seat]; h = {}; bool me = who == W.player; f32 T = f->K->open ? 1.5f : 2.6f; u8 side = f->K->seats[seat].door.x < -.5f ? 0 : f->K->seats[seat].door.x > .5f ? 1 : 2; h.door = side; if (me) { h.enter = h.enterAll = T; h.slowPitch = 0; } if (!f->K->open) door(c, side, true);
    if (seat == 0) { f->S.free = false; f->wedge = 0; if (!me) a.hand = 0; } if (me) { player::enter(c, seat); W.inVan = c == theVan; } return true;
}
void leave(Id c, Id who) {
    u32 i; Full* f = fullOf(c, &i); if (!f) return; Car& a = list[i]; for (i32 s = 0; s < 4; s++) if (a.seat[s] == who) { a.seat[s] = {}; carry(c, 100 + s, 0, {}); V3 at = f->S.pose() * f->K->seats[s].door; u8 side = f->K->seats[s].door.x < -.5f ? 0 : f->K->seats[s].door.x > .5f ? 1 : 2; if (!f->K->open) door(c, side, true);
            // the other side if this one is against a wall or tree
            V3 from = f->S.pose() * (f->K->seats[s].at + V3{0, .3f, 0}); if (!phys::clear(from, at + V3{0, 1, 0}, c, who)) { V3 o = f->S.pose() * (f->K->seats[s].door * V3{-1, 1, 1}); if (phys::clear(from, o + V3{0, 1, 0}, c, who)) at = o; }
            f32 g = dyn::world.height(at.x, at.z); if (auto h = phys::ray({at.x, f->S.p.y + 1.2f, at.z}, {at.x, g - 1, at.z}, phys::World | phys::Moving, c)) g = max(g, h.at.y); at.y = g; if (s == 0) { a.gas = 0; f->S.in = {}; if (abs(f->S.speed) < 3) { a.hand = 1; } else f->S.free = a.hand < .5f; }
            if (who == W.player) { V3 v = f->S.v; W.inVan = false; player::leave(); V3 d = rot(f->S.q, {0, 0, -1}); player::teleport(at + V3{0, .03f, 0}, std::atan2(-d.x, -d.z)); if (len(v) > 2) player::shove(v); if (f32 e = len(v) - 5; e > 0) player::hurt(player::Zone::LegL, e * e * 6, at, norm(v), {}); } return; }
}
// ---------------------------------------------------------------- what the hands of the player may do beside a car
enum Do : u32 { Get = 0x100, OpenIt = 0x200, Brake = 0x300, Unstick = 0x400, Hook = 0x500, Unhook = 0x600 };
static void act(const player::Offer& o) {
    u32 i; Full* f = fullOf(o.on, &i); if (!f) return; u32 k = o.code & 0xff; switch (o.code & 0xff00) {
    case Get: if (list[i].locked) { list[i].locked = false; ev::send(Noise{W.player, o.at, 30, Noise::Metal}); } enter(o.on, W.player, (i32)k); break;
    case OpenIt: { auto D = doorsOf(f->type); if (k < D.size()) door(o.on, D[k].side, f->goal[k] < .5f); if (f->type == Type::Pickup || k < D.size()) wake(i); break; }
    case Brake: handbrake(o.on, !(list[i].hand < .5f)); ev::send(Noise{W.player, o.at, 8, Noise::Metal}); break;
    case Unstick: { wake(i); V3 p = f->S.pose().p; f32 yaw = std::atan2(f->S.Z.x, f->S.Z.z); V3 best = p; f32 bd = 225; for (auto& r : land::roads()) for (size_t j = 1; j + 1 < r.line.size(); j++) if (f32 d = dist2(flat(r.line[j]), flat(p)); d < bd) { bd = d; best = r.line[j]; V3 q = r.line[j + 1] - r.line[j - 1]; f32 y = std::atan2(-q.x, -q.z); if (std::cos(y - yaw) < 0) y += PI; yaw = y; } dyn::put(f->S, onGround(best.x, best.z, yaw)); if (f->body) { phys::setPose(f->body, f->S.pose()); phys::setVel(f->body, {}); } f->told = {}; break; }
    case Hook: for (u32 t = 0; t < full.size(); t++) if (full[t].K->towable && full[t].tow == NONE && !full[t].gone && dist(full[t].S.pose() * full[t].K->tongue, f->S.pose() * f->K->hitch) < 2) { hitch(o.on, list[t].id); break; } break;
    case Unhook: if (f->trailer != NONE) unhitch(list[f->trailer].id); break; }
}
static void offers() {
    auto& me = player::me(); if (me.inCar || me.down || me.dead) return; for (u32 i = 0; i < full.size(); i++) { Full& f = full[i]; if (f.gone || dist2(f.S.p, me.p) > 36) continue; Car& c = list[i]; Pose at = f.S.pose(); V3 l = inverse(at) * me.p; V3 look = player::aimDir(); f32 V = len(f.S.v); if (V > 2.5f) continue; auto say = [&](const char* verb, const char* what, V3 p, f32 sec, u32 code, f32 reach) { V3 w = at * p; if (len(flat(l - p)) < reach && dot(flat(look), norm(flat(w - me.p), {1, 0, 0})) > -.2f) player::offer({verb, what, c.id, w, sec, code}, act); };
        if (!f.dead && !f.K->trailer && f.S.Y.y > .5f) for (u32 s = 0; s < f.K->seatCount; s++) if (!c.seat[s]) { V3 p = f.K->seats[s].door; p.y = 1; p.x *= .7f; say(s ? "Ride" : "Drive", f.K->name, p, c.locked ? 6.f : 0.f, Get | s, s ? 1.1f : 1.25f); }
        auto D = doorsOf(f.type); for (u32 k = 0; k < D.size(); k++) if (D[k].side >= 2 && !f.off[k] && !(k && D[k].side == 2 && D[k - 1].side == 2)) say(f.goal[k] > .5f ? "Shut" : "Open", D[k].word, D[k].grip, 0, OpenIt | k, 1.2f);
        if (!c.seat[0] && f.K->drive.kind != Drive::None && !f.dead) { V3 p = f.K->seats[0].door; p.y = 1; p.x *= .7f; say(c.hand > .5f ? "Let roll" : "Stop", "handbrake", p, 1, Brake, 1.25f); }
        bool lies = f.S.Y.y < .72f; u32 hang = 0; for (u32 k = 0; k < f.S.wheels; k++) hang += f.S.k[k].dig > .05f; if (!c.seat[0] && V < .3f && (lies || hang > 1)) say(lies ? "Tip up" : "Work free", f.K->name, {0, .8f, f.K->box.z1}, lies ? 6.f : 9.f, Unstick, 2.4f);
        if (f.trailer != NONE) say("Unhitch", "the trailer", f.K->hitch, 1.6f, Unhook, 1.3f); else if (!f.K->trailer && f.type != Type::Atv) for (auto& t : full) if (t.K->towable && t.tow == NONE && !t.gone && dist2(t.S.pose() * t.K->tongue, at * f.K->hitch) < 2.5f) say("Hitch", "the trailer", f.K->hitch, 2, Hook, 1.5f); }
}
static void myHands(u32 i) { // the player at the wheel
    Full& f = full[i]; Car& c = list[i]; auto& h = f.head[0]; bool busy = h.enter > 0; if (f.asked) return; f.asked = true; f.gas = f.brake = f.steer = 0; f.hand = 0; f.horn = 0; if (busy) { f.hand = 1; f.brake = 1; return; }
    if (C.hands.down && C.hands.held > .55f && !h.leaving) { h.leaving = true; leave(c.id, W.player); return; } if (C.hands.released && C.hands.held <= .55f) ignition(c.id, !(f.S.run || f.starting > 0));
    f32 gas = C.fire > .04f ? C.fire : 0, back = C.aim > .04f ? C.aim : 0; bool power = f.S.run || f.starting > 0; if (power) { if (f.S.speed < .7f && gas < .05f) f.gas = -back; else { f.gas = gas; f.brake = back; } } else f.brake = f.wedge > 0 ? 0 : abs(f.S.speed) > .2f || C.move.y < -.3f ? clampf(-C.move.y * 1.6f) : 0;   // engine off: RT and LT belong to the gun, the stick pulled back is the brake
    f.steer = -C.move.x; f.hand = C.climb.down ? 1.f : 0.f; if (!power && f.wedge <= 0 && c.hand > .5f && C.climb.pressed) c.hand = 0; else if (!power && C.climb.pressed && abs(f.S.speed) < .5f) c.hand = 1; if (power && (gas > .1f || back > .1f)) c.hand = 0; f.hand = max(f.hand, c.hand);
    f.horn = C.swap.down ? 1.f : 0.f; if (C.run.pressed) c.lights = !c.lights; if (C.nextR.pressed) f.wipers = u8((f.wipers + 1) % 3); if (C.nextL.pressed) f.low = !f.low;
}
static void tellAll(u32 i, f32 dt) {
    Full& f = full[i]; auto& S = f.S; auto& T = f.tell; auto& D = f.K->drive; T.wheels = S.wheels; T.rpm = S.we * 60 / TAU; if (f.starting > 0 && !f.K->electric) T.rpm = 180 + 40 * std::sin(S.t * 31); T.idle = D.idle; T.maxRpm = D.max; T.load = S.load; T.throttle = S.thr; T.speed = S.speed; T.gear = S.gear; T.slip = S.slip; T.squeal = S.squeal; T.bump = S.bump; T.wind = clampf(sq(len(S.v) / 35)); T.scrape = max(0.f, T.scrape - dt * 5); T.running = S.run; T.starting = f.starting > 0; T.misfire = S.misfire > 0; T.electric = f.K->electric; T.diesel = D.diesel; T.air = S.ground == 0; T.braking = S.foot > .05f && S.on; T.shifted = S.shifted; T.wiper = f.wiper;
    for (u32 k = 0; k < S.wheels; k++) { auto& w = S.k[k]; T.w[k] = {w.P, w.slipV, w.om * w.r - w.Vx, w.N, w.hit, 1 - w.p, w.kind, w.N > 0}; w.hit = 0; }
}
// What the driver's hands feel of the road, in the pad: the gravel under the wheels, knocks, the brake pedal that pulses at the limit (left trigger), wheels that scratch (right trigger). It says "dirt road" and "that was all the grip" without the car having to slide for it
static void feel(const Full& f) {
    auto& S = f.S; auto& T = f.tell; f32 V = abs(S.speed), go = clampf(V / 14), hit = 0, rough = 0; for (u32 k = 0; k < S.wheels; k++) { hit = max(hit, T.w[k].hit); if (T.w[k].ground) rough = max(rough, clampf(ground(S.k[k].s).rough / .016f)); }
    f32 low = go * (.05f + .10f * rough) + .30f * S.bump * go, high = S.slip * .30f * clampf(V / 4) + (S.run && V < 2 && !T.electric ? .03f : 0.f); if (hit > .2f) player::rumble(.25f + .6f * hit, .2f * hit, 0, 0, .10f + .08f * hit); if (f.starting > 0) low = max(low, .28f); if (T.shifted && f.K->drive.kind == Drive::Manual) player::rumble(.18f, 0, 0, 0, .06f);
    player::rumble(min(low, .55f), min(high, .45f), S.absOn > .5f ? .22f + .16f * std::sin(S.t * 75) : 0, clampf(S.spin * 1.2f + (S.thr > .7f && V < 6 ? S.slip * .35f : 0)), .05f);
}
// ---------------------------------------------------------------- for us: --drive=van,12 puts the player at the wheel and a driver keeps the road; --drive=van,12,up the other way; --drive=van,20,person a player with a pad instead: flat trigger, stick in jerks, late (person.cpp)
static struct { bool on = false, ram = false, near_ = false, person = false; dyn::Person who; dyn::Route way; f32 slide = 0; u32 car = 0; f32 v = 12, off = 0, top = 0, ms = 0, worst = 0, g = 0; u32 n = 0; std::vector<V3> road; } trial;
static void trialStart() { trial = {}; std::string o = plat::option("drive"); if (o.empty()) return; size_t k = o.find(','); std::string t = o.substr(0, k); if (k != std::string::npos) trial.v = (f32)atof(o.c_str() + k + 1); for (u32 i = 0; i < full.size(); i++) if (t == full[i].K->name) trial.car = i; if (land::roads().empty()) return; f32 best = 1e18f; for (auto& r : land::roads()) if (r.line.size() > 3) { f32 d = min(dist2(flat(r.line[0]), {20, 0, -315}), dist2(flat(r.line.back()), {20, 0, -315})); if (d < best) { best = d; trial.road = r.line; } } if (dist2(flat(trial.road[0]), {20, 0, -315}) > dist2(flat(trial.road.back()), {20, 0, -315})) std::reverse(trial.road.begin(), trial.road.end()); if (o.find(",up") != std::string::npos) std::reverse(trial.road.begin(), trial.road.end()); if (size_t q = o.find("from="); q != std::string::npos) { f32 m = (f32)atof(o.c_str() + q + 5); size_t k0 = 0; while (k0 + 5 < trial.road.size() && m > 0) { m -= dist(trial.road[k0], trial.road[k0 + 1]); k0++; } trial.road.erase(trial.road.begin(), trial.road.begin() + (std::ptrdiff_t)k0); trial.n = 300; trial.near_ = true; }
    trial.on = true; trial.ram = o.find("ram") != std::string::npos; Full& f = full[trial.car]; V3 a = trial.road[0], d = trial.road[3] - a; dyn::put(f.S, onGround(a.x, a.z, std::atan2(-d.x, -d.z))); if (f.body) phys::setPose(f.body, f.S.pose()); f.now = f.before = f.shown = list[trial.car].at = f.S.pose(); enter(list[trial.car].id, W.player, 0); f.head[0].enter = .02f; if (f.trailer != NONE) { Id t = list[f.trailer].id; Full& b = full[f.trailer]; unhitch(t); V3 h = f.S.pose() * f.K->hitch, back = rot(f.S.q, {0, 0, 1}); V3 w = h + back * 2.25f; dyn::put(b.S, onGround(w.x, w.z, std::atan2(back.x, back.z))); if (b.body) phys::setPose(b.body, b.S.pose()); hitch(list[trial.car].id, t); } driveAlong(list[trial.car].id, trial.road, trial.v); if (o.find("person") != std::string::npos) { trial.person = true; f.routed = false; f.road.over = false; dyn::route(trial.way, f.S, trial.road, trial.v); } }
static void trialHands(u32 i) { // the same way in as the real pad: triggers and stick into C, then the hands of the player
    Full& f = full[i]; dyn::person(trial.who, trial.way, f.S, 1 / 60.f); Controls c; c.fire = trial.who.gas; c.aim = trial.who.brake; c.move.x = -trial.who.stick; const auto was = C; C = c; myHands(i); C = was; if (f.S.speed > 3) trial.slide = max(trial.slide, abs(std::atan2(f.S.sideR, f.S.speed)) * 57.3f); if (trial.way.over) f.road.over = true; }
static void trialStep(f32 ms) { Full& f = full[trial.car]; trial.n++; trial.ms += ms; trial.worst = max(trial.worst, ms); V3 q = flat(f.S.pose().p); f32 m = 1e9f; for (size_t k = 0; k + 1 < trial.road.size(); k++) { V3 a = flat(trial.road[k]), b = flat(trial.road[k + 1]); m = min(m, dist(q, mix(a, b, alongSegment(q, a, b)))); } trial.off = max(trial.off, m); trial.top = max(trial.top, f.S.speed); trial.g = max(trial.g, len(f.S.g)); if (trial.ram && trial.n > 480) { if (!f.road.over) halt(list[trial.car].id); control(list[trial.car].id, trial.n < 900 ? 1.f : 0.f, trial.n < 900 ? 0.f : 1.f, trial.near_ ? 0.f : .12f, 0); if (trial.n % 60 == 0) { auto& h = f.hurt; u32 up = 0; for (auto& x : full) up += !x.asleep; LOG("ram %s: (%.0f %.0f) %.1f m/s engine %.2f radiator %.2f bent %.2f glass %x off %x dents %u fire %.2f tilt %.2f awake %u", f.K->name, q.x, q.z, f.S.speed, list[trial.car].engine, h.radiator, f.S.bent, h.glassGone, h.partsGone, (u32)f.dents.size(), h.fire, f.S.Y.y, up); } return; } if (trial.n % 300 == 0 || f.road.over) { LOG("drive %s: %.0f s at (%.0f %.1f %.0f) %.1f m/s gear %d %.0f rpm, off the middle %.2f (most %.2f), top %.1f, felt %.1f g, cars %.3f ms (worst %.3f), slides at most %.1f deg", f.K->name, trial.n / 60.f, q.x, f.S.pose().p.y, q.z, f.S.speed, f.S.gear, f.tell.rpm, m, trial.off, trial.top, trial.g, trial.ms / trial.n, trial.worst, trial.slide); if (f.road.over) { LOG("drive: arrived"); trial.on = false; } } }
// --wreck=pickup,blow=8,fire=.4,radiator=.2,engine=.3,flat=1,run=1,at=X:Z:YAW : a car that has suffered already, for pictures and tests
static void wreckStart() {
    std::string o = plat::option("wreck"); if (o.empty()) return; auto num = [&](const char* k, f32 d) { size_t q = o.find(std::string(k) + "="); return q == std::string::npos ? d : (f32)atof(o.c_str() + q + strlen(k) + 1); }; u32 i = 0; for (u32 k = 0; k < full.size(); k++) if (o.substr(0, o.find(',')) == full[k].K->name) i = k; Full& f = full[i]; Car& c = list[i];
    if (size_t q = o.find("at="); q != std::string::npos) { f32 x = 0, z = 0, y = 0; if (sscanf(o.c_str() + q + 3, "%f:%f:%f", &x, &z, &y) >= 2) { dyn::put(f.S, onGround(x, z, y * PI / 180)); if (f.body) phys::setPose(f.body, f.S.pose()); f.now = f.before = f.shown = c.at = f.S.pose(); if (f.obj && !f.box) draw::jump(f.obj, c.at); } }
    wake(i); f.hurt.radiator = num("radiator", 1); c.engine = num("engine", 1); if (f32 v = num("blow", 0); v > 0) { V3 at = f.S.pose() * V3{.5f, f.K->box.belt - .25f, f.K->box.z0 + .1f}; dent(i, f.S.toLocal(at), {0, -.1f, 1}, clampf((v - 1) * .042f, .02f, .42f), clampf(.3f + v * .055f, .3f, 1.1f)); crash(i, f.S.Z * v, at); } if (num("side", 0) > 0) crash(i, f.S.X * num("side", 0), {});
    f.hurt.fire = num("fire", 0); for (u32 w = 0; w < f.S.wheels; w++) if (u32(num("flat", 0)) >> w & 1) burst(i, w, true); if (num("run", 0) > 0) { ignition(c.id, true); f.engineC = 92; } LOG("wreck %s: engine %.2f radiator %.2f bent %.2f lamps %d%d%d%d dents %u doors open %x", f.K->name, c.engine, f.hurt.radiator, f.S.bent, f.lampL, f.lampR, f.tailL, f.tailR, (u32)f.dents.size(), f.hurt.partsGone);
}
// The evening begins where the van stands: whoever would stand inside its walls stands at the driver's door instead, not on top of a wheel arch
static void besideVan() { auto& me = player::me(); if (me.inCar) return; for (Full& f : full) { auto& B = f.K->box; Pose at = f.S.pose(); V3 l = inverse(at) * me.p; if (f.gone || abs(l.x) > B.x + .25f || l.z < B.z0 - .25f || l.z > B.z1 + .25f || l.y < -1 || l.y > B.top - .3f) continue; V3 p = at * f.K->seats[0].door; p.y = dyn::world.height(p.x, p.z) + .02f; player::teleport(p, me.yaw); return; } }
// ---------------------------------------------------------------- one step
// --crash=van,x,z,yaw,m/s: that car stands there at once and moves at that speed. For pictures and tests of what a blow does
static void wantedCrash() { static std::string was; if (static const bool on = !plat::option("crash").empty(); !on) return; auto o = plat::option("crash"); if (o == was) return; was = o; char n[24]; f32 x, z, y, v; if (sscanf(o.c_str(), "%23[^,],%f,%f,%f,%f", n, &x, &z, &y, &v) != 5) return; for (u32 i = 0; i < full.size(); i++) if (!strcmp(full[i].K->name, n) && !full[i].gone) { Full& f = full[i]; Pose at = onGround(x, z, y * PI / 180); wake(i); dyn::put(f.S, at); f.S.v = rot(at.q, V3{0, 0, -v}); f.told = f.S.v; f.S.t = 1; list[i].hand = 0; list[i].at = f.S.pose(); if (f.body) { phys::setPose(f.body, list[i].at); phys::setVel(f.body, f.S.v); } return; } }
void step() {
    wantedCrash();
    f64 t0 = clk::now(); if (frozenStart) { frozenStart = false; besideVan(); trialStart(); wreckStart(); }
    f32 dt = W.dt > 0 ? W.dt : 1 / 60.f, wet = W.weather.wetness, frost = clampf((-1 - W.weather.tempC) / 4); auto& me = player::me(); if (me.inCar) { u32 i; Full* f = fullOf(me.inCar, &i); if (f) { if (list[i].seat[0] == W.player) { if (!(trial.on && trial.car == i)) myHands(i); else if (trial.person) trialHands(i); } else if (C.hands.down && C.hands.held > .55f) { for (auto& h : f->head) h.enter = 0; leave(me.inCar, W.player); } } } offers();
    for (u32 i = 0; i < full.size(); i++) {
        Full& f = full[i]; Car& c = list[i]; if (f.gone) continue; auto& S = f.S; f.before = f.now; cabStep(i, dt); harmStep(i, dt);
        // doors
        auto D = doorsOf(f.type); c.doorsOpen = 0; for (u32 k = 0; k < D.size(); k++) { if (f.open[k] != f.goal[k]) { f32 e = .35f + 1.5f * std::sin(PI * clampf(f.open[k], .06f, .94f)); bool was = f.open[k] > 0; f.open[k] = toward(f.open[k], f.goal[k], dt / D[k].seconds * e); if (was && f.open[k] <= 0) ev::send(Noise{c.id, S.pose() * D[k].grip, 45, Noise::Metal}); } if (f.open[k] > .02f) c.doorsOpen |= 1u << k; }
        // a bonnet that is only pushed shut: above 60 the wind takes it, and the driver sees no road
        for (u32 k = 0; k < D.size(); k++) if (D[k].side == 3 && !f.off[k] && f.goal[k] > .05f && f.goal[k] < .5f && S.speed > 17 && W.rng.chance(dt * (S.speed - 16) * .12f)) { f.goal[k] = 1; ev::send(Noise{c.id, S.pose() * D[k].grip, 90, Noise::Metal}); }
        // the engine
        if (f.starting > 0) { f.starting -= dt; if (f.starting <= 0) { bool ok = c.fuel > 0 && c.engine > .02f && f.hurt.battery > .08f && f.wantRun && !f.dead; if (ok) { S.run = true; S.we = f.K->drive.idle / 60 * TAU * 1.25f; c.on = true; } f.starting = 0; } }
        if (S.run && (c.fuel <= 0 || c.engine <= .02f)) breakDown(i, "engine"); c.on = S.run;
        // orders
        bool driver = bool(c.seat[0]) || f.routed; if (f.routed && !f.asked && (c.seat[0] != W.player || trial.on)) {
            if ((f.sees -= dt) <= 0) { f.sees = .15f; f.others.clear(); V3 p = S.p; auto say = [&](V3 q, f32 v, bool soft) { if (f.others.size() < 30 && dist2(q, p) < 60 * 60) f.others.push_back({q, v, soft}); }; for (u32 j = 0; j < full.size(); j++) if (j != i && !full[j].gone && j != f.trailer) say(full[j].S.p, dot(full[j].S.v, -S.Z), false); if (!me.inCar && c.seat[0] && W.alarm < Alarm::Hunt) say(me.p, 0, true); for (auto& m : mind::men()) if (!m.car && m.alive) say(m.p, 0, true); }
            if (!trial.on) { f.road.speed = max(2.5f, f.cruise * (1 - lame(f))); if (!S.run && f.starting <= 0 && abs(S.speed) < .6f && (c.engine <= .02f || c.fuel <= 0 || f.dead)) f.road.over = true; if (f.hurt.fire > .08f) { if (abs(S.speed) < .6f) f.road.over = true; else f.road.speed = 0; } }   // lame it creeps on; dead or burning it ends here, and whoever sits in it gets out here
            dyn::follow(f.road, S, dt, f.others); if (f.road.over) { f.routed = false; c.hand = 1; } c.gas = S.in.throttle; c.brake = S.in.brake; c.steer = S.steer / max(f.K->steer.lock, .1f);
        } else { S.wanted = false; auto& I = S.in; I.analog = true; I.low = f.low; I.throttle = driver && f.asked ? f.gas : 0; I.brake = driver && f.asked ? f.brake : 0; I.steer = driver && f.asked ? f.steer : 0; I.hand = driver && f.asked ? f.hand : c.hand; if (f.wedge > 0 && (!driver || I.brake < .1f)) { I.throttle = f.wedge; I.hand = 0; } c.gas = I.throttle; c.brake = I.brake; c.steer = I.steer; }
        S.on = driver || f.wedge > 0; S.free = !driver && c.hand < .5f; f.asked = false; c.horn = f.horn > 0 && f.hurt.battery > .1f; if (!driver) f.horn = 0;
        if (f.asleep) { if (S.on || S.free) wake(i); else if (f.trailer == NONE && f.tow == NONE) { bool close = false; for (u32 j = 0; j < full.size() && !close; j++) close = j != i && !full[j].gone && !full[j].asleep && dist2(full[j].S.p, S.p) < 100; if (close) wake(i); } if (f.asleep) { tellAll(i, dt); f.now = f.shown = c.at; continue; } }
        // what physics made of it since the last step
        if (f.body) { Pose p = phys::pose(f.body); S.q = norm(p.q); dyn::frame(S); S.p = p.p + rot(S.q, S.com); S.v = phys::vel(f.body); S.w = phys::spin(f.body); V3 dv = S.v - f.told; f.sinceCrash += dt; f.folding = max(0.f, f.folding - dt); if (f.sinceCrash < 90 && len(dv) > .45f && S.t > .2f) crash(i, dv, S.p); }
        dyn::look(S, c.id, wet); dyn::step(S, dt / 2, wet, frost); dyn::step(S, dt / 2, wet, frost); if (!(len2(S.v) < 1e6f) || !(len2(S.p) < 1e8f)) { WARN("car %s lost its numbers", f.K->name); dyn::put(S, c.at); if (f.body) phys::setPose(f.body, c.at); }
        if (f.body) { phys::setVel(f.body, S.v + V3{0, dyn::G * dt, 0}, S.w); f.told = S.v; } else if (f.tow == NONE) { f32 g = dyn::world.height(S.p.x, S.p.z) + .25f; if (S.p.y < g) { S.p.y = g; S.v.y = max(S.v.y, 0.f); S.v *= .97f; } }
        c.at = f.now = S.pose(); strikes(i); tellAll(i, dt); if (c.seat[0] == W.player && me.inCar == c.id) feel(f);
        f32 burnt = S.burnt; S.burnt = 0; c.fuel = max(0.f, c.fuel - (f.K->electric ? burnt / 3.6e6f / .9f : burnt / 34e6f / .30f) - (S.run ? dt * .0002f : 0));
        // how far it is heard: engine, tyres, horn
        if ((f.noise -= dt) <= 0) { f.noise = .5f; f32 V = len(S.v), e = S.run ? f.K->electric ? 6 + V * 1.2f : f.type == Type::Tractor ? 160 + 220 * S.load : f.type == Type::Atv ? 110 + 240 * S.load : 70 + 230 * S.load * (.4f + .6f * clampf(S.we * 60 / TAU / 4000)) : 0; f32 roll = V > .4f ? 10 + V * 4.5f : 0; f32 L = std::sqrt(e * e + roll * roll); if (c.horn) L = 650; if (L > 4) ev::send(Noise{driver ? c.seat[0] : c.id, S.p, L, c.horn ? Noise::Horn : Noise::Engine}); }
        if (S.on || S.run || S.free || f.starting > 0 || len(S.v) > .05f || len(S.w) > .04f || (f.trailer != NONE && len(full[f.trailer].S.v) > .08f) || (f.tow != NONE && !full[f.tow].asleep)) f.still = 0; else if ((f.still += dt) > 1) sleep(i);
    }
    if (trial.on) trialStep(f32((clk::now() - t0) * 1e3));
}
}
