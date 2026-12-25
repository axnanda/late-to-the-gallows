// The graph is really there: every camera, gate, lamp and horn hangs on a cable that runs along walls and poles through a box at hand height; men, machines and riders speak over the mast.
#include "in.h"
#include "../fx/fx.h"
#include "../cars/cars.h"
#if __has_include("../farm/farm.h")
#include "../farm/farm.h"
#endif
#include "../forest/forest.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include "../render/res.h"
#include <cstdio>
namespace hack {
G g; static Rng rng{7}; Rng& dice() { return rng; }
// ---- the place (world metres, from the site plan of the first version; the drive now stands in the barn)
struct Row { const char *key, *name; Dev kind; f32 x, z, up, yaw; const char* box; V2 way[4]; };
static const Row rows[] = {   // way: corners of the cable between the core and the thing, box included by itself
    {"box0", "Barn door box", Dev::Box, -90.4f, 390.0f, 1.3f, 0, "", {}}, {"box1", "Server box", Dev::Box, -115.8f, 404.6f, 1.3f, 0, "", {}}, {"box2", "Booth box", Dev::Box, -51.9f, 363.2f, 1.3f, 0, "", {}}, {"box3", "Trailer box", Dev::Box, -38.6f, 391.4f, 1.2f, 0, "", {}}, {"box4", "House box", Dev::Box, -61.2f, 402.6f, 1.3f, 0, "", {}}, {"box5", "Barn back box", Dev::Box, -103.2f, 380.4f, 1.3f, 0, "", {}},
    {"cam1", "Camera 1", Dev::Camera, -83.5f, 387.3f, 4.2f, -1.7f, "box0", {{-88.3f, 391.4f}}}, {"cam2", "Camera 2", Dev::Camera, -105.5f, 382.6f, 4.2f, 1.4f, "box5", {{-103.9f, 381.3f}}}, {"cam3", "Camera 3", Dev::Camera, -52.4f, 360.3f, 3.4f, -1.2f, "box2", {{-79.5f, 384.4f}, {-64.6f, 372.1f}}}, {"cam4", "Camera 4", Dev::Camera, -105.f, 403.f, 3.2f, -1.9f, "box1", {{-96.f, 400.7f}, {-110.7f, 406.5f}}}, {"cam5", "Camera 5", Dev::Camera, -63.f, 405.8f, 4.4f, 1.5f, "box4", {{-79.5f, 384.4f}}},
    {"trail", "Trail camera", Dev::Trail, 121.f, 361.f, 1.3f, -.6f, "box6", {{104.f, 364.f}}}, {"box6", "Trail box", Dev::Box, 116.f, 363.4f, 1.2f, 0, "", {}},
    {"gate", "Gate", Dev::Gate, -48.7f, 365.8f, 1.1f, 0, "box2", {{-79.5f, 384.4f}, {-64.6f, 372.1f}}}, {"shutter", "Barn shutter", Dev::Shutter, -101.7f, 384.6f, 2.3f, 0, "box0", {}}, {"horn", "Horns", Dev::Horn, -88.9f, 389.6f, 5.6f, 0, "box0", {}}, {"phone", "House phone", Dev::Phone, -57.5f, 404.8f, 1.2f, 0, "box4", {{-79.5f, 384.4f}}},
    {"lamp0", "Barn lamps", Dev::Lamp, -90.3f, 394.4f, 5.2f, 0, "box0", {}}, {"lamp1", "Yard lamps", Dev::Lamp, -105.6f, 401.1f, 2.4f, 0, "box1", {{-96.f, 400.7f}, {-110.7f, 406.5f}}}, {"lamp2", "Gate lamps", Dev::Lamp, -55.1f, 361.6f, 2.6f, 0, "box2", {{-79.5f, 384.4f}, {-64.6f, 372.1f}}},
    {"log", "Paper log", Dev::Log, -33.6f, 395.4f, 1.f, 0, "", {}}, {"post0", "Marker post", Dev::Post, -105.f, 377.f, .8f, 0, "", {}}, {"post1", "Marker post", Dev::Post, -66.f, 413.f, .8f, 0, "", {}}, {"post2", "Marker post", Dev::Post, -84.f, 371.f, .8f, 0, "", {}},
};
static f32 ground(f32 x, f32 z) { return land::height(x, z); }
f32 hardly(f32 fair, f32 hard, f32 real) { return W.hard == Hard::Fair ? fair : W.hard == Hard::Hard ? hard : real; }
mind::Node& node(u32 i) { static mind::Node none{}; auto& n = mind::nodes(); return i < n.size() ? n[i] : none; } mind::Link& link(u32 i) { static mind::Link none{}; auto& l = mind::links(); return i < l.size() ? l[i] : none; }
Extra& ex(u32 i) { static Extra none; if (i >= MaxLinks) return none = {}; if (i >= g.x.size()) g.x.resize(i + 1); return g.x[i]; }
static bool upper(u32 n) { return n == g.core || n == g.mast; }
u32 far_(const mind::Link& l) { return upper(l.a) && !upper(l.b) ? l.b : l.a; }
const char* nameOfNode(u32 n) { auto& x = node(n); return x.name && *x.name ? x.name : "?"; }
Device* deviceOf(u32 n) { for (auto& v : g.dev) if (v.node == n) return &v; return nullptr; }
u32 linkOf(u32 n) { u32 any = NONE; for (auto& l : mind::links()) if (l.a == n || l.b == n) { if (l.alive) return l.id; any = l.id; } return any; }
const std::vector<Device>& devices() { return g.dev; } const Device* find(std::string_view key) { for (auto& v : g.dev) if (key == v.key) return &v; return nullptr; } static Device* get(std::string_view key) { return const_cast<Device*>(find(key)); } Device* find(Id id) { for (auto& v : g.dev) if (v.id == id) return &v; return nullptr; }
f32 open(std::string_view key) { auto* v = find(key); return v ? v->on : 1; }
u32 core() { if (!g.built) build(); return g.core; } u32 mast() { if (!g.built) build(); return g.mast; }
bool mindRead() { return g.mindRead; }
void cue(Cue::What w, V3 at, u32 l, f32 how) { ev::send(Cue{w, at, l, how}); }
static void named(u32 n, const char* s) { if (n >= MaxNodes) return; snprintf(g.names[n], sizeof g.names[n], "%s", s); node(n).name = g.names[n]; }

static u32 nodeFor(Device& v) { if (auto* have = mind::nodeOf(v.id)) return have->id; using K = mind::NodeKind; mind::Node n{}; n.kind = v.kind == Dev::Camera || v.kind == Dev::Trail ? K::Eye : v.kind == Dev::Gate || v.kind == Dev::Shutter ? K::Gate : v.kind == Dev::Lamp ? K::Lamp : v.kind == Dev::Mast ? K::Relay : v.kind == Dev::Core ? K::Core : K::Relay; n.body = v.id; n.at = v.at; n.name = v.name; return mind::addNode(n); }
static void toWall(Device& v); static void pictures();
// the cameras hang where the farm hung them
static void fromFarm(Device& v) {
#if __has_include("../farm/farm.h")
    char n[24]; snprintf(n, sizeof n, "camera.%s", v.key); if (auto* s = farm::spot(n)) v.at = s->at, v.yaw = v.turn = s->yaw;
#else
    (void)v;
#endif
}
void build() {
    if (g.built) return; g.built = true; g.dev.reserve(64); g.x.reserve(MaxLinks); t.plays.reserve(8); t.asks.reserve(16); mind::nodes().reserve(MaxNodes); mind::links().reserve(MaxLinks); rng = Rng(W.seed * 31ull + 5);
    for (auto& n : mind::nodes()) { if (n.kind == mind::NodeKind::Core) g.core = n.id; if (n.kind == mind::NodeKind::Relay) g.mast = n.id; }
    auto dev = [&](const char* key, const char* name, Dev k, V3 at, f32 yaw) -> Device& { Device v{}; v.id = makeId(Kind::Device, (u32)g.dev.size() + 1); v.kind = k; v.key = key; v.name = name; v.at = at; v.yaw = v.turn = yaw; g.dev.push_back(v); return g.dev.back(); };
    { auto& c = dev("core", "WARDEN", Dev::Core, g.core != NONE ? node(g.core).at : V3{-95, ground(-95, 385) + 1.2f, 385}, 0); if (g.core == NONE) g.core = nodeFor(c); c.node = g.core; auto& m = dev("mast", "The mast", Dev::Mast, g.mast != NONE ? node(g.mast).at : V3{-131, ground(-131, 403) + 17.5f, 403}, 0); if (g.mast == NONE) g.mast = nodeFor(m); m.node = g.mast; }
    for (auto& r : rows) { auto& v = dev(r.key, r.name, r.kind, {r.x, ground(r.x, r.z) + r.up, r.z}, r.yaw); if (r.kind == Dev::Box) toWall(v); if (r.kind == Dev::Camera) fromFarm(v); }
    V3 c = node(g.core).at; auto wire = [&](Device& v, std::span<const V2> way, u32 box) {
        u32 l = linkOf(v.node); if (l == NONE) l = mind::addLink(v.node, g.core, mind::LinkType::Cable); v.link = l; auto& e = ex(l); e.mine = true; e.box = box; auto& w = e.w; w.n = 0; auto put = [&](V3 p) { if (w.n < 8 && (!w.n || dist(w.p[w.n - 1], p) > .3f)) w.p[w.n++] = p; };
        put(v.at); if (box != NONE) { V3 b = g.dev[box].at; if (dist(flat(b), flat(v.at)) > 3) put({b.x, v.at.y, b.z}); put(b); put({b.x, b.y + 2.4f, b.z}); } for (size_t i = way.size(); i-- > 0;) if (way[i].x || way[i].y) put({way[i].x, ground(way[i].x, way[i].y) + 5.4f, way[i].y}); put({c.x, c.y + 2.5f, c.z}); put(c); };
    { u32 n = 0; for (auto& r : rows) { Device* v = get(r.key); n++; if (r.kind == Dev::Box || r.kind == Dev::Log || r.kind == Dev::Post) continue; v->node = nodeFor(*v); u32 box = NONE; for (u32 i = 0; i < g.dev.size(); i++) if (*r.box && !strcmp(g.dev[i].key, r.box)) box = i; wire(*v, r.way, box); if (r.kind == Dev::Gate) v->on = v->want = 0; if (r.kind == Dev::Lamp) v->on = v->want = 0; if (r.kind == Dev::Phone) v->on = v->want = 0; } }
    { auto* m = get("mast"); u32 box = NONE; for (u32 i = 0; i < g.dev.size(); i++) if (!strcmp(g.dev[i].key, "box1")) box = i; bool have = false; for (auto& l : mind::links()) if ((l.a == g.mast && l.b == g.core) || (l.a == g.core && l.b == g.mast)) { m->link = l.id; have = true; } V2 way[] = {{-96.f, 400.7f}, {-110.7f, 406.5f}}; if (!have) wire(*m, way, box); else { auto& e = ex(m->link); e.box = box; e.w.p[0] = m->at; e.w.p[1] = g.dev[box].at; e.w.p[2] = c; e.w.n = 3; } }
    for (auto& v : g.dev) if (v.node != NONE && v.node < mind::nodes().size()) named(v.node, v.name);
    for (auto& l : mind::links()) l.beads.reserve(8);
    pictures();
    g.nextGate = W.time + 40 + rng.f() * 60;
}
// ---- what one sees of it: boxes on the walls, a clip on them, a coat over a lens, the marker posts of the loops
struct Pic { draw::Obj a, b; bool on = false; f32 turn = 99; }; static Pic pics[64];
static void toWall(Device& v) { f32 best = 3; V3 at, n; for (int i = 0; i < 16; i++) { f32 a = TAU * f32(i) / 16; V3 dir{std::cos(a), 0, std::sin(a)}; auto h = phys::ray(v.at, v.at + dir * 3, phys::World); if (h && h.dist < best && h.dist > .02f && std::abs(h.normal.y) < .3f && h.mat != phys::Mat::Earth && h.mat != phys::Mat::Rock) best = h.dist, at = h.at, n = h.normal; } if (best < 3) { v.at = at + n * .08f; v.yaw = v.turn = std::atan2(-n.x, -n.z); } }
static void pictures() {
    for (auto& p : pics) { if (p.a) draw::drop(p.a); if (p.b) draw::drop(p.b); p = {}; }
    for (u32 i = 0; i < g.dev.size() && i < 64; i++) { auto& v = g.dev[i]; auto& p = pics[i]; Quat q = yawPitchRoll(v.yaw, 0); u32 box = res::model("box"), tube = res::model("cylinder");
        if (v.kind == Dev::Box) { p.a = draw::add(box, {v.at, q}, {.30f, .42f, .15f}); draw::look(p.a, {.30f, .32f, .31f, 1}); p.b = draw::add(box, {v.at + rot(q, {.04f, -.26f, -.05f}), q}, {.05f, .11f, .06f}); draw::look(p.b, {.72f, .52f, .10f, 1}); draw::show(p.b, false); }
        else if (v.kind == Dev::Post) { p.a = draw::add(tube, {v.at + V3{0, -.25f, 0}, q}, {.09f, 1.1f, .09f}); draw::look(p.a, {.55f, .50f, .42f, 1}); p.b = draw::add(box, {v.at + rot(q, {0, .2f, -.05f}), q}, {.13f, .13f, .02f}); draw::look(p.b, {.80f, .78f, .70f, 1}); }
        else if (v.kind == Dev::Trail) { p.a = draw::add(box, {v.at, q}, {.11f, .15f, .08f}); draw::look(p.a, {.10f, .12f, .07f, 1}); }
        if (v.kind == Dev::Camera || v.kind == Dev::Trail) { p.b = draw::add(res::model("ball"), {v.at, q}, {.42f, .5f, .55f}); draw::look(p.b, {.16f, .12f, .08f, 1}); draw::show(p.b, false); } }
}
void picturesStep() { for (u32 i = 0; i < g.dev.size() && i < 64; i++) { auto& v = g.dev[i]; auto& p = pics[i]; bool want = v.kind == Dev::Box ? v.clip : v.covered > 0; if (p.b && v.kind != Dev::Post && want != p.on) draw::show(p.b, p.on = want); if (v.kind == Dev::Post && p.b && p.turn != v.turn) { p.turn = v.turn; Quat q = yawPitchRoll(v.turn, 0); draw::move(p.b, {v.at + rot(q, {0, .2f, -.05f}), q}); } } }
// our three lamps are the switches of the farm's lights: each light hangs on the nearest one
static void lampsStep() {
#if __has_include("../farm/farm.h")
    static bool was[8]; if (W.time < .05) for (auto& w : was) w = true; auto& ls = farm::lights(); u32 k = 0;
    for (auto& v : g.dev) { if (v.kind != Dev::Lamp || k >= 8) continue; bool on = v.on > .5f && !v.dead; if (on != was[k]) { was[k] = on; for (u32 i = 0; i < ls.size(); i++) { if (land::height(ls[i].at.x, ls[i].at.z) - ls[i].at.y > 1 /* the halls have breakers of their own: by day the yard's lamps are off, and with them went every room right below */ || dist(flat(ls[i].at), flat(v.at)) > 28) continue; const Device* best = &v; for (auto& o : g.dev) if (o.kind == Dev::Lamp && dist(o.at, ls[i].at) < dist(best->at, ls[i].at)) best = &o; if (best == &v) farm::lightSwitch(i, on); } } k++; }
#endif
}
// Men and machines that nobody has tied into the graph yet
void adopt() {
    auto& n = mind::nodes(); char b[28]; static const char* tn[] = {"Hand", "Dog", "Mule", "Sentry", "Hunter", "Thread", "Big Bird", "Hornet"};
    for (auto& m : robots::all()) { if (m.below) continue; /* no radio through rock */
        mind::Node* x = mind::nodeOf(m.id); u32 id = x ? x->id : NONE; if (!x) { if (n.size() + 2 > MaxNodes) return; mind::Node q{}; q.kind = mind::NodeKind::Body; q.body = m.id; q.at = m.p; q.trust = 80; id = mind::addNode(q); mind::addLink(id, g.mast, m.type == robots::Type::Thread ? mind::LinkType::Thread : mind::LinkType::Radio); link((u32)mind::links().size() - 1).beads.reserve(8); if (auto* w = robots::find(m.id)) w->node = id; }
        if (id < MaxNodes && !g.names[id][0]) { if (m.type == robots::Type::Bird) snprintf(b, sizeof b, "Big Bird"); else snprintf(b, sizeof b, "%s %u", tn[(int)m.type % 8], indexOf(m.id)); named(id, b); } }   // the same name on the wrist, on the map and in what WARDEN says
    for (auto& c : cars::all()) if ((c.type == cars::Type::Suv || c.type == cars::Type::Truck) && !mind::nodeOf(c.id)) { if (n.size() + 2 > MaxNodes) return; mind::Node q{}; q.kind = mind::NodeKind::Lamp; q.body = c.id; q.at = c.at.p; u32 id = mind::addNode(q); named(id, c.type == cars::Type::Suv ? "Officer's car" : "Their truck"); mind::addLink(id, g.mast, mind::LinkType::Radio); link((u32)mind::links().size() - 1).beads.reserve(8); }   // an order for lamps works on a car as well: lights and horn
    for (auto& m : mind::men()) if (!mind::nodeOf(m.id)) { if (n.size() + 2 > MaxNodes) return; mind::Node q{}; q.kind = mind::NodeKind::Man; q.body = m.id; q.at = m.p; q.trust = 85; u32 id = mind::addNode(q); named(id, m.name ? m.name : "Somebody"); mind::addLink(id, g.mast, mind::LinkType::Radio); link((u32)mind::links().size() - 1).beads.reserve(8); }
}
// ---- how well radio gets there: leaves halve it, a hill, a cellar or closed metal end it, wet leaves swallow a little more
f32 through(V3 a, V3 b, f32 open_, f32 leaves) {
    f32 m = dist(a, b); if (m >= open_) return 0; f32 c = clampf(forest::cover(a, b) * 1.4f), r = mix(open_, leaves, c) * (1 - .15f * W.weather.wetness * c); f32 q = clampf((1 - m / r) * 2.2f); if (q <= 0) return 0; V3 h; if (land::ray(a, b, h) && dist(h, b) > 1.5f) return 0;
    if (m < 160) { V3 dir = norm(b - a); auto hit = phys::ray(a + dir * .5f, b - dir * .6f, phys::World); if (hit) switch (hit.mat) { case phys::Mat::Metal: case phys::Mat::Sheet: case phys::Mat::Concrete: case phys::Mat::Brick: case phys::Mat::Rock: case phys::Mat::Earth: return 0; default: q *= .8f; } } return q;
}
bool alive(u32 n) { auto& x = node(n); if (x.state == mind::NodeState::Dead || !x.power) return false; switch (kindOf(x.body)) { case Kind::Person: { auto* m = mind::man(x.body); return m && m->alive && !m->down && !m->tied; } case Kind::Robot: case Kind::Drone: case Kind::Dog: { auto* m = robots::find(x.body); return m && m->health > 0 && m->drive != robots::Drive::Off && m->drive != robots::Drive::Lost; } default: return true; } }
V3 pointAt(u32 l) { auto& k = link(l); auto& e = ex(l); if (k.type == mind::LinkType::Cable && e.box < g.dev.size() && g.dev[e.box].clip && far_(k) != g.mast) return g.dev[e.box].at; u32 n = far_(k); return node(n).at + V3{0, node(n).kind == mind::NodeKind::Man ? 1.3f : 0, 0}; }
bool canPoint(u32 l) { auto& k = link(l); if (!k.alive || k.type == mind::LinkType::Voice) return false; if (far_(k) == g.mast) return node(g.mast).power; if (k.type != mind::LinkType::Cable) return true; auto& e = ex(l); return e.box < g.dev.size() && g.dev[e.box].clip; }
bool viewOf(u32 n, V3& eye, V3& dir, f32& range, f32& ch) {
    auto& x = node(n); if (auto* v = deviceOf(n)) { if (v->kind != Dev::Camera && v->kind != Dev::Trail) return false; eye = v->at; f32 p = v->kind == Dev::Trail ? -.05f : -.22f; dir = rot(yawPitchRoll(v->turn, p), {0, 0, -1}); eye += dir * (v->kind == Dev::Trail ? .12f : .25f) + V3{0, .06f, 0}; /* in front of its own housing */ range = v->kind == Dev::Trail ? 16.f : 45.f; ch = .84f; return true; }
    if (auto* m = robots::find(x.body)) { static const f32 up[] = {1.6f, .55f, 1.1f, 1.9f, 0, 0, 0}, see[] = {18, 14, 10, 26, 22, 0, 0}, rid[] = {32, 24, 24, 60, 34, 40, 0}; int k = (int)m->type; if (k > 6) return false; eye = m->p + V3{0, up[k], 0}; dir = rot(m->q, {0, 0, -1}); range = m->drive == robots::Drive::Rider ? rid[k] : see[k]; ch = .8f; return range > 0 && !m->blind; }
    if (auto* m = mind::man(x.body)) { eye = m->p + V3{0, 1.65f, 0}; dir = {-std::sin(m->yaw), 0, -std::cos(m->yaw)}; range = 40; ch = .4f; return true; } return false;
}
bool covers(u32 n, V3 p) { V3 e, dir; f32 r, c; if (!alive(n) || !viewOf(n, e, dir, r, c)) return false; if (auto* v = deviceOf(n)) if (v->covered > 0 || v->fed > 0 || v->dead || !v->power) return false; V3 to = p + V3{0, 1, 0} - e; f32 m = len(to); if (m > r) return false; if (m > 1.5f && dot(to, dir) < c * m) return false; return forest::cover(e, p + V3{0, 1, 0}) < .6f && phys::clear(e, p + V3{0, 1, 0}, node(n).body); }

// ---- acts of the hand
static void doCover(const player::Offer& o) { cover(o.on, 180); } static void doCut(const player::Offer& o) { if (auto* b = find(o.on)) for (auto& l : mind::links()) if (ex(l.id).box < g.dev.size() && &g.dev[ex(l.id).box] == b) cut(l.id, b->at); }
static void doClip(const player::Offer& o) { if (auto* b = find(o.on)) { if (b->clip) { b->clip = false; d.clips++; act("Clip taken back"); return; } if (!d.clips) return; d.clips--; b->clip = true; cue(Cue::Clip, b->at); act("Clip set: point at it"); } }
static void doArm(const player::Offer& o) { if (auto* b = find(o.on)) b->armed = !b->armed; }
static void doPost(const player::Offer& o) { if (auto* b = find(o.on)) { b->turn = b->turn != b->yaw ? b->yaw : b->yaw + PI; cue(Cue::Cover, b->at); f32 best = 1e9f; Id who; for (auto& m : robots::all()) if (m.type == robots::Type::Hand && m.drive == robots::Drive::Loop && dist(m.p, b->at) < std::min(best, 80.f)) best = dist(m.p, b->at), who = m.id; if (who) { V3 at = b->at + V3{std::sin(b->turn) * 24, 0, std::cos(b->turn) * 24}; robots::order(who, at, 0); } } }
static void doRead(const player::Offer&) { g.mindRead = true; g.reading = 60; cue(Cue::Catch, player::me().p); act("Ten claims, with places"); }
static void doPencil(const player::Offer&) { if (auto* v = get("cam4")) { node(v->node).state = mind::NodeState::Doubted; node(v->node).trust = 1; node(v->node).strikes = 3; node(v->node).stateAt = W.time; v->sure = 0; cue(Cue::Mistake, player::me().p); act("Camera 4 sticks. Ignore."); if (rng.chance(.2f)) prove(v->node, v->link, v->at); } }
static void offers() {
    V3 p = player::me().p; if (player::me().inCar || d.seat) return; for (auto& v : g.dev) { V3 to = v.at - p; f32 flatD = len(flat(to)); if (flatD > 2.6f || to.y > 4.8f || v.dead) continue; auto say = [&](const char* verb, f32 sec, void (*f)(const player::Offer&), u32 code) { player::offer({verb, v.name, v.id, v.at, sec, code}, f); };
        if (v.kind == Dev::Camera || v.kind == Dev::Trail) { if (v.covered <= 0 && (v.kind == Dev::Trail || to.y < 4.6f)) say("Coat over", 1.6f, doCover, 0x4801); }
        else if (v.kind == Dev::Box && flatD < 1.5f) { bool any = false; for (auto& l : mind::links()) any |= l.alive && ex(l.id).box < g.dev.size() && &g.dev[ex(l.id).box] == &v; if (!any) continue; if (has() && (d.clips || v.clip)) say(v.clip ? "Take clip off" : "Clip onto", v.clip ? .6f : 2.f, doClip, 0x4802); if (v.clip) say(v.armed ? "Disarm" : "Arm", .3f, doArm, 0x4803); say("Cut cables in", 1.2f, doCut, 0x4804); }
        else if (v.kind == Dev::Post && flatD < 1.4f) say(v.turn != v.yaw ? "Turn back" : "Turn round", 1.f, doPost, 0x4805);
        else if (v.kind == Dev::Log && flatD < 1.5f && std::abs(to.y) < 2) { say("Read", 2.f, doRead, 0x4806); say("Write in", 2.f, doPencil, 0x4807); } }
    // a chair nobody sits in: the picture is still warm
    for (auto& c : robots::chairs()) { if (dist(flat(c.at), flat(p)) > 1.5f || std::abs(c.at.y - p.y) > 1.6f) continue; auto* who = mind::man(c.person); if (who && who->alive && !who->down && !who->tied && dist(who->p, c.at) < 1.5f) continue; player::offer({"Sit down", c.rides ? nameOfNode(mind::nodeOf(c.rides) ? mind::nodeOf(c.rides)->id : NONE) : "the chair", c.id, c.at, .8f, 0x4809}, [](const player::Offer& o) { for (auto& q : robots::chairs()) if (q.id == o.on) { Id m = q.rides; f32 best = 120; if (!m || !robots::find(m) || robots::find(m)->drive == robots::Drive::Off) for (auto& r : robots::all()) if (r.type != robots::Type::Bird && r.type != robots::Type::Hunter && r.drive != robots::Drive::Off && r.drive != robots::Drive::Lost && dist(r.p, q.at) < best) best = dist(r.p, q.at), m = r.id; if (m) sit(m, 150, true); } }); }
    if (d.wedged && dist(p, d.wedge.p) < 2.2f) player::offer({"Take", "the Deck", {}, d.wedge.p, .4f, 0x4808}, [](const player::Offer&) { d.wedged = false; act("Deck in your hands"); });
}
void inform(const mind::Claim& c) { auto* m = get("mast"); if (!m || m->link == NONE || !link(m->link).alive || !node(g.core).power) return; auto& b = link(m->link).beads; if (b.size() < 8) b.push_back({c, .9f, .8f}); }
void cut(u32 l, V3 at) { auto& k = link(l); if (!k.alive) return; k.alive = false; k.beads.clear(); cue(Cue::Cut, at, l); if (auto* v = deviceOf(far_(k))) { v->clip = false; if (v->kind == Dev::Camera) node(v->node).state = mind::NodeState::Lost; } inform({g.core, mind::Says::Fault, at, 6, .7f, W.time, {}, 0, false}); act("Cut. They know which cable"); }
void uncover(Id id) { if (auto* v = find(id)) v->covered = 0; }
void cover(Id id, f32 s) { if (auto* v = find(id)) { v->covered = s; v->sure = 0; cue(Cue::Cover, v->at); act("It sees cloth"); } }
void kill(Id id) { if (auto* v = find(id)) { if (v->dead) return; v->dead = true; v->on = 0; if (v->node != NONE) { node(v->node).state = mind::NodeState::Dead; if (v->link != NONE && v->kind != Dev::Mast) link(v->link).alive = false; } cue(Cue::Cut, v->at, v->link); if (v->kind == Dev::Camera) fx::burst({fx::Sparks, v->at}); } }
void order(Id id, f32 want) { auto* v = find(id); if (!v || v->link == NONE || !link(v->link).alive || !node(g.core).power) return; mind::Claim c{g.core, mind::Says::Order, v->at, 0, 1, W.time, id, u32(clampf(want) * 100), false}; auto& b = link(v->link).beads; if (b.size() < 8) b.push_back({c, 0, .8f}); }

// While nobody runs the beads (mind is not there yet, or a test), we do
void moveBeads() {
    static f32 was; static u32 link_; static bool mine; if (W.time < .02) was = -1, link_ = NONE, mine = false; auto& ls = mind::links(); if (link_ < ls.size()) { auto& b = ls[link_].beads; if (b.size() && !b[0].held) mine = b[0].t == was; }
    if (mine) for (auto& l : ls) for (size_t i = 0; i < l.beads.size(); i++) { auto& b = l.beads[i]; if (b.held) continue; b.t += W.dt / std::max(.05f, b.seconds); if (b.t >= 1) { mind::Arrived a{l.id, b.c}; l.beads.erase(l.beads.begin() + (ptrdiff_t)i); i--; ev::send(a); } }
    link_ = NONE; for (auto& l : ls) if (l.beads.size() && !l.beads[0].held) { link_ = l.id; was = l.beads[0].t; break; }
}
// ---- every step
static void devicesStep() {
    auto& ms = mission::now(); f32 dt = W.dt; bool power = !(ms.legs & mission::Power); f32 dark = smooth(400.f, 60.f, W.sunLux + W.skyLux); bool night = W.sunDir.y < .06f || dark > .5f;
    for (auto& v : g.dev) {
        if (v.node != NONE) { auto& n = node(v.node); if (v.kind == Dev::Mast) { n.power = !v.dead && !(ms.legs & mission::Mast); } else if (v.kind == Dev::Core) { n.power = !(ms.legs & mission::Drive); v.power = n.power; } else { v.power = v.kind == Dev::Trail ? true : power; n.power = v.power && !v.dead && link(v.link).alive; } n.at = v.at; }
        // the technician: 15 s at a thing that is out of order and it works again
        if (v.node != NONE && !v.dead && (v.kind == Dev::Camera || v.kind == Dev::Lamp || v.kind == Dev::Gate || v.kind == Dev::Horn || v.kind == Dev::Shutter)) { bool out = !link(v.link).alive || node(v.node).state == mind::NodeState::Doubted || v.covered > 0; if (!out) v.since = -1, v.mend = 0; else { if (v.since < 0) v.since = W.time; V3 box = ex(v.link).box < g.dev.size() ? g.dev[ex(v.link).box].at : v.at; bool there = false; for (auto& m : mind::men()) there |= m.alive && !m.down && !m.tied && ((dist(flat(m.p), flat(v.at)) < 4 || dist(flat(m.p), flat(box)) < 4)); v.mend = there ? v.mend + dt : 0; if (v.mend > 15) { link(v.link).alive = true; auto& n = node(v.node); n.state = mind::NodeState::Fine; n.strikes = 0; n.trust = 100; v.covered = 0; v.mend = 0; } else if (W.time - v.since > 180 && std::fmod(W.time - v.since, 90.) < dt) inform({g.core, mind::Says::Fault, box, 6, .5f, W.time, {}, 0, false}); } }
        v.covered = std::max(0.f, v.covered - dt); v.fed = std::max(0.f, v.fed - dt);
        if (v.kind == Dev::Camera) { v.turn = v.yaw + .7f * std::sin(f32(std::fmod(W.time * .21 + indexOf(v.id), TAU))); } else if (v.kind == Dev::Gate) { v.on = toward(v.on, v.want, dt / 4); if (v.power && v.want > .5f && g.gateShut > 0 && W.time > g.gateShut) { g.gateShut = -1; order(v.id, 0); } } else if (v.kind == Dev::Lamp) v.on = toward(v.on, node(v.node).power ? v.want : 0, dt * 6); else if (v.kind == Dev::Phone) { if (v.on > 0) { f32 b = v.on; v.on = std::max(0.f, v.on - dt / 14); if (int(b * 5) != int(v.on * 5)) ev::send(Noise{v.id, v.at, 30, Noise::Machine}); } }
        else if (v.kind == Dev::Shutter) v.on = v.want;
    }
    if (night != g.night) { g.night = night; for (auto& v : g.dev) if (v.kind == Dev::Lamp) order(v.id, night ? 1.f : 0.f); }
    if (W.time > g.nextGate) { g.nextGate = W.time + 150 + rng.f() * 120; if (auto* v = get("gate"); v && W.alarm < Alarm::Look) { order(v->id, 1); g.gateShut = W.time + 16; } }   // Dunphy tests the bar, a truck passes: orders you can catch
}
// the eyes on the walls: one camera a step
static void eyes() {
    u32 n = 0; for (auto& v : g.dev) { if (v.kind != Dev::Camera && v.kind != Dev::Trail) continue; if (n++ % 6 != g.sensed % 6) continue; f32 dt = W.dt * 6; auto& nd = node(v.node); if (v.dead || !nd.power || v.covered > 0 || v.fed > 0 || nd.state == mind::NodeState::Doubted || nd.state == mind::NodeState::Dead) { v.sure = 0; continue; }
        V3 e, dir; f32 r, c; if (!viewOf(v.node, e, dir, r, c)) continue; mind::Sense s{}; s.range = v.kind == Dev::Trail ? 40.f : 90.f; s.fovDeg = 65; s.warmth = 0; s.ears = 0; s.nose = 0; s.night = true; f32 k = mind::sees(v.id, e, dir, s); bool was = v.sure >= 1; v.sure = clampf(v.sure + (k > 0 ? k * dt : -dt * .25f), 0, 1.2f);
        if (k > 0) ex(v.link).saw = {{v.node, mind::Says::Person, player::me().p, 3, .9f, W.time, W.player}, W.time};
        if (v.sure >= 1 && k > 0 && (!was || W.time - ex(v.link).said.t > 4)) { mind::Claim q{v.node, mind::Says::Person, player::me().p, 3, .9f, W.time, W.player}; ex(v.link).said = {q, W.time}; mind::tell(q); } }
    g.sensed++;
}
void graphStep() {
    if (!g.built) build(); if (g.scan % 60 == 30) adopt(); g.scan++;
    for (auto& l : mind::links()) for (auto& b : l.beads) { auto& e = ex(l.id); if (b.c.lie) continue; Past q{b.c, W.time}; if (b.c.says == mind::Says::Order) e.order = q; else if (b.c.says == mind::Says::Help) e.help = q; else { e.said = q; if (b.c.says == mind::Says::Person) e.saw = q; } }   // what the link carried: tapes are made of it
    for (auto& n : mind::nodes()) { if (n.kind == mind::NodeKind::Body) { if (auto* m = robots::find(n.body)) n.at = m->p; } else if (n.kind == mind::NodeKind::Man) { if (auto* m = mind::man(n.body)) n.at = m->p; } else if (kindOf(n.body) == Kind::Car) { if (auto* c = cars::find(n.body)) { n.at = c->at.p + V3{0, 1, 0}; n.power = c->engine > 0; if (g.hornCar == c->id && W.time > g.hornTill) c->horn = false, g.hornCar = {}; } } }
    auto& ls = mind::links(); u32 count = (u32)ls.size(); if (count) for (u32 i = 0; i < std::max(1u, count / 20 + 1); i++) { auto& l = ls[g.turn++ % count]; if (l.type != mind::LinkType::Radio) continue; u32 f = far_(l); V3 a = node(f).at + V3{0, 1.2f, 0}, b = node(g.mast).at; f32 m = dist(a, b), c = forest::cover(a, b); V3 h; bool hill = land::ray(a, b, h) && dist(h, b) > 2; l.quality = clampf(1.25f - m / 1100) * (1 - .4f * c) * (hill ? .35f : 1); if (!node(g.mast).power) l.quality = 0; }
    // the housing may be a part of the farm: then the hit is on a structure, right at our device
    auto near_at = [](V3 p, f32 m) -> Device* { for (auto& v : g.dev) if (!v.dead && (v.kind == Dev::Camera || v.kind == Dev::Trail || v.kind == Dev::Box || v.kind == Dev::Lamp || v.kind == Dev::Horn) && dist(v.at, p) < m) return &v; return nullptr; };
    ev::each<Hit>([&](const Hit& h) { if (kindOf(h.on) == Kind::Device) { if (h.joule > 15) kill(h.on); } else if (h.joule > 60 && (!h.on || kindOf(h.on) == Kind::Structure)) if (auto* v = near_at(h.at, .35f)) kill(v->id); });
    ev::each<Broke>([&](const Broke& b) { if (auto* v = near_at(b.at, .3f)) if (v->kind == Dev::Camera || v->kind == Dev::Trail) kill(v->id); });
    ev::each<Blast>([](const Blast& b) { for (auto& v : g.dev) if (v.kind != Dev::Core && v.kind != Dev::Mast && dist(v.at, b.at) < 2.5f * std::cbrt(b.kg)) kill(v.id); });
    ev::each<mind::Arrived>([](const mind::Arrived& a) { arrived(a); });
    devicesStep(); eyes(); offers(); picturesStep(); lampsStep(); if (g.mindRead && g.reading > 0) { g.reading -= W.dt; if (g.reading <= 0) g.mindRead = false; }
}
}
