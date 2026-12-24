// Bullets, pellets, bolts, stones, grenades and rockets: one pool, one law. Each step has two halves: where would each go and what does it meet (spread over the workers, nothing is changed),
// then what comes of it, one after the other in a fixed order, so that the same seed gives the same game.
#include "../deep/deep.h"
#include "own.h"
#include "../core/jobs.h"
#include "../anim/people.h"
#include "../fx/wounds.h"
#include "../matter/frame.h"
#if __has_include("../farm/farm.h")
#include "../farm/farm.h"
#define GUNS_FARM 1
#endif
namespace guns {
using phys::Mat;
Bullet bullets[MostBullets]; u32 bulletCount; Arrow arrows[MostArrows]; u32 arrowCount; Rng rng;
static void trees(V3 p, f32 r, std::vector<forest::Tree>& out) { forest::near(p, r, out); }
static bool ground(V3 a, V3 b, V3& at, V3& n, Mat& mat) { if (!land::ray(a, b, at)) return false; auto s = land::spot(at.x, at.z); n = land::normal(at.x, at.z); if (len2(n) < .5f) n = {0, 1, 0}; mat = s.kind == land::Rock || s.kind == land::Asphalt ? Mat::Rock : s.kind == land::Snow ? Mat::Ice : Mat::Earth; return true; }
static f32 water(V3 p) { if (deep::under(p)) return deep::water(p.x, p.z, p.y); f32 w = land::waterLevel(p.x, p.z); return w > -1e8f && land::height(p.x, p.z) < w ? w : -1e9f; }
Ask real{phys::ray, ground, water, trees, ::wind, true}, ask = real;

// ---------------------------------------------------------------- stuff
// J a metre that a .30 bullet spends in it (first version, measured against each other in play)
f32 toughness(Mat m) { switch (m) { case Mat::Earth: return 16000; case Mat::Rock: return 2.6e5f; case Mat::Wood: return 5600; case Mat::WoodLive: return 6800; case Mat::Board: return 6200; case Mat::Metal: return 8.5e5f; case Mat::Sheet: return 6e5f; case Mat::Glass: return 9000; case Mat::Brick: return 9e4f; case Mat::Concrete: return 2e5f; case Mat::Flesh: return 3000; case Mat::Cloth: return 2600; case Mat::Rubber: return 9000; case Mat::Plastic: return 9000; case Mat::Hay: return 1500; case Mat::Water: return 2600; case Mat::Ice: return 12000; case Mat::Paper: return 5000; default: return 9000; } }
f32 costOf(Mat m, f32 bore, f32 hard) { f32 metal = m == Mat::Metal || m == Mat::Sheet || m == Mat::Concrete || m == Mat::Brick || m == Mat::Rock; return toughness(m) * std::pow(std::max(bore, 1.5f) / 7.8f, 1.35f) / (1 + std::max(-.8f, hard) * (metal ? .8f : .35f)); }
// Does it glance off? graze = angle between way and surface. Share of speed it keeps, or 0
f32 skips(Mat m, f32 graze, f32 dice) { f32 c; switch (m) { case Mat::Rock: case Mat::Concrete: c = .30f; break; case Mat::Metal: c = .34f; break; case Mat::Sheet: c = .20f; break; case Mat::Ice: c = .16f; break; case Mat::Water: c = .11f; break; case Mat::Wood: case Mat::WoodLive: case Mat::Board: c = .12f; break; case Mat::Earth: c = .085f; break; case Mat::Brick: c = .24f; break; default: return 0; } if (graze > c) return 0; f32 q = graze / c, p = 1 - q * q * .8f; return dice < p ? .42f + .35f * (1 - q) : 0; }
static bool soft(Mat m) { return m == Mat::Glass || m == Mat::Cloth || m == Mat::Paper || m == Mat::Hay; }
// how thick is what it met, along its way? Looks back from behind. false: it stays inside
bool through(const Meets& m, V3 dir, f32 most, f32& thick, V3& out) {
    V3 far_ = m.at + dir * (most + .012f), in = m.at + dir * .002f; thick = most; u32 layers = phys::World | phys::Moving | phys::Small | (machineKind(kindOf(m.on)) ? (u32)phys::People : 0u);
    for (int i = 0; i < 10; i++) { auto h = ask.ray(far_, in, layers, {}); if (!h) return false; if (h.body == m.body && (h.part == m.part || i == 9)) { if (h.dist < .004f) { if (!i) return false; /* the step out of what stands behind (a wall behind an open door) ended in it: its back is here */ out = far_; thick = dist(far_, m.at); return thick > .004f; } out = h.at; thick = dist(h.at, m.at); return true; } if (h.body == m.body) { out = h.at; thick = dist(h.at, m.at); return h.dist > .004f; } f32 l = dist(h.at, in); if (l < .02f || h.dist < .0005f) { far_ = far_ - dir * .02f; if (dot(far_ - in, dir) < .01f) return false; } else far_ = h.at - dir * .004f; }
    return false;
}

// ---------------------------------------------------------------- people: seven parts instead of one fat capsule
struct Limb { V3 a, b; f32 r; i32 zone; }; static constexpr Limb limbs[] = { {{0, 1.60f, -.02f}, {0, 1.68f, -.02f}, .105f, 0}, {{0, 1.20f, 0}, {0, 1.42f, 0}, .185f, 1}, {{0, .92f, 0}, {0, 1.10f, 0}, .165f, 2}, {{-.24f, 1.42f, 0}, {-.27f, .92f, -.10f}, .058f, 3}, {{.24f, 1.42f, 0}, {.27f, .92f, -.10f}, .058f, 4}, {{-.10f, .86f, 0}, {-.13f, .06f, 0}, .082f, 5}, {{.10f, .86f, 0}, {.13f, .06f, 0}, .082f, 6} };
static bool rod(V3 p, V3 d, f32 len_, V3 a, V3 b, f32 r, f32& t, f32& off, f32& chord) { // a ray (d = 1 long) and a thick line
    V3 u = b - a, w = p - a; f32 uu = dot(u, u), ud = dot(u, d), uw = dot(u, w), dw = dot(d, w), den = uu - ud * ud, s = den > 1e-7f ? clampf((uw - ud * dw) / den) : 0; f32 tt = clampf(ud * s - dw, 0, len_); s = uu > 1e-9f ? clampf((uw + ud * tt) / uu) : 0; tt = clampf(ud * s - dw, 0, len_); f32 q = dist2(p + d * tt, a + u * s); if (q > r * r) return false; f32 h = std::sqrt(r * r - q); t = std::max(0.f, tt - h); off = std::sqrt(q); chord = 2 * h; return true;
}
bool figure(const Figure& f, V3 a, V3 d, f32 len_, f32 r, Meets& m) {
    f32 k = f.tall / 1.78f, s = f.stance, flat_ = clampf(s - 1), low = 1 - .43f * clampf(s), head = 1 - .35f * clampf(s); Quat q = axisAngle({0, 1, 0}, f.yaw); V3 p = rot(conj(q), a - f.feet) / k, e = rot(conj(q), d); bool any = false; f32 best = m.t;
    for (auto& l : limbs) { V3 x = l.a, y = l.b; auto pose = [&](V3 v) { V3 c{v.x, v.y * (l.zone ? low : head), v.z - (l.zone > 4 ? 0 : .10f * clampf(s))}, g{v.x, .16f, .9f - v.y}; return mix(c, g, flat_); }; x = pose(x); y = pose(y); f32 t, off, chord; if (rod(p, e, len_ / k, x, y, l.r + r / k, t, off, chord) && t * k < best) { best = t * k; any = true; m.t = best; m.what = Meets::Body; m.bone = l.zone; m.at = a + d * best; m.n = -d; m.mat = Mat::Flesh; m.thick = std::max(.03f, chord * k); m.slip = off * k; } }
    return any;
}
// a drawn person is asked bone by bone, everybody else by the figure above
template <class M> static f32 low(const M& m) { if constexpr (requires { m.stance; }) return (f32)m.stance; else return 0; } template <class M> static u32 drawn(const M& m) { if constexpr (requires { m.who; }) return m.who; else return 0; }
static const i32 boneOf[7] = {people::Head, people::Spine2, people::Pelvis, people::ArmL, people::ArmR, people::ThighL, people::ThighR};
static bool person(const mind::Man& w, V3 a, V3 d, f32 l, f32 r, Meets& m) { if (u32 k = drawn(w)) { f32 at = 0; auto z = people::hit(k, a, d, std::min(l, m.t), at); if (z == people::Part::None || at >= m.t) return false; m = {}; m.t = at; m.what = Meets::Body; m.bone = (i32)z; m.at = a + d * at; m.n = -d; m.mat = Mat::Flesh; m.thick = z == people::Part::Chest ? .26f : z == people::Part::Belly ? .24f : z == people::Part::Head ? .18f : .11f; } else { Figure f{w.p, w.yaw, 1.78f, w.down || !w.alive ? 2.f : w.seat >= 0 ? .75f : low(w)}; f32 was = m.t; if (!figure(f, a, d, l, r, m) || m.t >= was) return false; } m.on = w.id; m.body = {}; m.tree = 0; return true; }
static Figure playerFigure() { auto& p = player::me(); return {p.p, p.yaw, player::build().height, p.stance}; }

// ---------------------------------------------------------------- what does it meet between a and b
static bool canMeetPlayer(const Bullet& b) { return !player::me().inCar /* cars:: finds who sits in them */ && !(b.by == W.player && b.way < 4 && b.hops == 0); }
// machines lie in the layer of people, whose bodies there are only posts for walking: those are looked through, men are asked bone by bone
static phys::RayHit machine(V3 a, V3 z, V3 d, f32 l, Id skip) {
    bool any = false; for (auto& r : robots::all()) { f32 t = clampf(dot(r.p + V3{0, .6f, 0} - a, d), 0, l); if (dist2(a + d * t, r.p + V3{0, .6f, 0}) < 2.4f * 2.4f) { any = true; break; } } if (!any) return {};
    V3 at = a; for (int i = 0; i < 4; i++) { auto h = ask.ray(at, z, phys::People, skip); if (!h) return {}; if (machineKind(kindOf(h.owner))) { h.dist = dist(a, h.at); return h; } at = h.at + d * .65f; if (dot(z - at, d) <= 0) return {}; } return {};
}
static Meets meet(const Bullet& b, V3 a, V3 z) {
    Meets m; V3 d = z - a; f32 l = len(d); if (l < 1e-6f) return m; d = d * (1 / l); u32 layers = phys::World | phys::Moving | phys::Small; Id skip = b.way < 1.5f && b.hops == 0 ? b.by : Id{};
    auto h = ask.ray(a, z, layers, skip); if (auto q = machine(a, z, d, l, skip); q && (!h || q.dist < h.dist)) h = q; if (h) { Kind k = kindOf(h.owner); if (k != Kind::Player && !(k == Kind::Person)) { m.t = h.dist; m.at = h.at; m.n = h.normal; m.mat = h.mat; m.on = h.owner; m.body = h.body; m.part = h.part; m.bone = (i32)h.part; m.what = h.mat == Mat::Water ? Meets::Water : k == Kind::Tree ? Meets::Trunk : (h.mat == Mat::Earth && !h.owner) ? Meets::Ground : Meets::Solid; if (k == Kind::Tree) { m.tree = h.owner.v & 0xfffffff; m.body = {}; f32 r = forest::tree(m.tree).radius, e = d.x * d.x + d.z * d.z; m.thick = e > 1e-4f ? std::max(.02f, 2 * (r > 0 ? r : .15f) * std::max(.05f, -(h.normal.x * d.x + h.normal.z * d.z)) / e) : .3f; } } }
    V3 g, gn{0, 1, 0}; Mat gm = Mat::Earth; f32 most = std::min(l, m.t); if (ask.ground(a, a + d * most, g, gn, gm)) { f32 t = dist(a, g); if (t < m.t) { m = {}; m.t = t; m.at = g; m.n = gn; m.mat = gm; m.what = Meets::Ground; } }
    if (f32 w = ask.water(a + d * (l * .5f)); w > -1e8f && a.y > w && z.y < w) { f32 t = (a.y - w) / std::max(1e-5f, a.y - z.y) * l; if (t < m.t && ask.water(a + d * t) > -1e8f) { m = {}; m.t = t; m.at = a + d * t; m.n = {0, 1, 0}; m.mat = Mat::Water; m.what = Meets::Water; } }
    // trunks: the real ray sees them all, the small world of the tests is asked here
    if (!ask.woods) { static thread_local std::vector<forest::Tree> near_; if (near_.capacity() < 512) near_.reserve(512); ask.trees(a + d * (l * .5f), l * .5f + 1.5f, near_); V2 p{a.x, a.z}, e{d.x, d.z}; f32 ee = dot(e, e); if (ee > 1e-6f) for (auto& t : near_) { if (!t.standing) continue; V2 c{p.x - t.p.x, p.y - t.p.z}; f32 bb = dot(c, e), hy = a.y - t.p.y, r = t.radius * clampf(1.05f - .75f * std::max(0.f, hy) / std::max(1.f, t.height), .12f, 1), cc = dot(c, c) - r * r, disc = bb * bb - ee * cc; if (disc < 0 || cc < 0) continue; f32 s = (-bb - std::sqrt(disc)) / ee; if (s < 0 || s > std::min(l, m.t)) continue; f32 y = a.y + d.y * s; if (y < t.p.y - .3f || y > t.p.y + t.height * .95f) continue; m = {}; m.t = s; m.at = a + d * s; m.n = norm(V3{m.at.x - t.p.x, 0, m.at.z - t.p.z}); m.mat = Mat::WoodLive; m.on = makeId(Kind::Tree, t.id & 0xffff, t.id >> 16); m.tree = t.id; m.bone = 0; m.thick = 2 * std::sqrt(disc) / ee; m.what = Meets::Trunk; } }
    f32 r = b.bore * .0005f; auto& men = mind::men();
    for (auto& w : men) { if (w.id == b.by && b.way < 4 && b.hops == 0) continue; if (b.last == w.id || w.car) continue; V3 c = w.p + V3{0, .9f, 0} - a; f32 t = clampf(dot(c, d), 0, l); if (dist2(a + d * t, a + c) > 1.6f) continue; person(w, a, d, l, r, m); }
    if (canMeetPlayer(b) && b.last != W.player && W.player) { Figure f = playerFigure(); V3 c = f.feet + V3{0, .9f, 0} - a; f32 t = clampf(dot(c, d), 0, l); if (dist2(a + d * t, a + c) < 1.6f) { f32 was = m.t; if (figure(f, a, d, l, r, m) && m.t < was) { m.on = W.player; m.body = {}; m.tree = 0; } } }
    return m;
}

// ---------------------------------------------------------------- who is told
void give(const Meets& m, V3 dir, f32 joule, f32 depth, const Bullet& b, bool cut) {
    i32 bone = m.bone; if (kindOf(m.on) == Kind::Person && bone >= 0 && bone < 7) bone = boneOf[bone];
#ifdef GUNS_FARM
    if (kindOf(m.on) == Kind::Structure && m.body) if (u32 q = farm::partOf(m.body, m.part); q != NONE) bone = (i32)q;   // the number of the board
#endif
    ev::send(Hit{b.by, m.on, m.at, m.n, dir, joule, depth, (u32)m.mat, bone, b.gun, cut}); f32 push = 2 * joule / std::max(20.f, len(b.v));
    switch (kindOf(m.on)) { case Kind::Person: mind::hurt(m.on, bone, joule, m.at, dir, b.by); break; case Kind::Player: player::hurt((player::Zone)clampf((f32)m.bone, 0, 6), joule, m.at, dir, b.by); break; case Kind::Robot: case Kind::Drone: case Kind::Dog: robots::hurt(m.on, (i32)m.part, joule, m.at, dir, b.by); break; case Kind::Car: cars::hurt(m.on, m.at, dir, joule, b.by); break; default: break; }   // things, buildings, trees: matter reads the event
    if (m.body && phys::alive(m.body)) phys::push(m.body, dir * std::min(push, 60.f), m.at);
}

// The hole itself. Radius of a hole by bore and joule: sheets and boards close to the bore, stone breaks out a bowl, thick steel gets a bright crater. Grows with both, never past its limit
f32 holeOf(Mat m, f32 bore, f32 joule) { f32 r = std::max(bore, 2.f) * .0005f; switch (m) { case Mat::Sheet: return std::min(r * (1.7f + .5f * joule / (joule + 3000)) /* wider than life: seen on a television across a room */, .03f); case Mat::Metal: return std::min(r * (1.3f + 1.2f * joule / (joule + 3000)), .03f); case Mat::Wood: case Mat::Board: case Mat::WoodLive: return std::min(r * (1.6f + .8f * joule / (joule + 4000)), .03f); case Mat::Brick: case Mat::Concrete: case Mat::Rock: return clampf(.009f + .00042f * std::sqrt(std::max(joule, 0.f)) + r * .6f, .010f, .075f); default: return std::min(r * 1.1f, .03f); } }
static bool cut(const Bullet& b, const Meets& m, V3 dir, f32 J, f32 thick, bool out, V3 exit_) {
    if (m.what != Meets::Solid || !m.on || J < 25 || b.fly == Fly::Stone) return false; Kind k = kindOf(m.on); if (k != Kind::Structure && k != Kind::Thing && k != Kind::Car) return false; fx::Into in; switch (m.mat) { case Mat::Sheet: in = fx::Into::Sheet; break; case Mat::Metal: in = out ? fx::Into::Sheet : fx::Into::Plate; break; case Mat::Wood: case Mat::Board: case Mat::WoodLive: in = fx::Into::Wood; break; case Mat::Brick: case Mat::Concrete: case Mat::Rock: in = fx::Into::Stone; break; case Mat::Rubber: case Mat::Plastic: case Mat::Hay: case Mat::Cloth: in = fx::Into::Soft; break; default: return false; }
    V3 grain{}; auto host = matter::hostAt(m.on, m.at, grain);
#ifdef GUNS_FARM
    if (k == Kind::Structure && m.body) if (u32 q = farm::partOf(m.body, m.part); q < farm::parts().size()) if (auto& leaf = farm::parts()[q]; leaf.flags & farm::Leaf) { // a door that stands open: matter looks where its boards are when it is shut, and the hole came into the wall behind it
        host = {fx::Host::Farm, q, {}}; V3 h = leaf.half, l = h.x > h.y && h.x > h.z ? V3{1, 0, 0} : h.y > h.z ? V3{0, 1, 0} : V3{0, 0, 1}; Quat turn = leaf.structure < farm::structures().size() ? farm::frameOf(q).q * conj(farm::structures()[leaf.structure].at.q) : Quat{}; grain = rot(turn * leaf.q, l); }
#endif
    if (host.of == fx::Host::None) return false; fx::Cut c{in, m.at, dir, m.n, holeOf(m.mat, b.bore, J), std::max(thick, .003f), out, grain}; if (b.many > 1) c.r *= 1 + .12f * f32(b.many);
    if (in == fx::Into::Stone) c.through = out && thick < .12f; if (in == fx::Into::Sheet) { bool skins = thick > .03f; if (skins) c.thick = .0025f; bool hole = out || skins; c.through = hole; if (!hole) c.r *= 1.6f; /* it only bulges */ if (!fx::wound(host, c)) return false; if (skins && out) { c.at = exit_ - dir * .0015f; c.r *= 1.12f; fx::wound(host, c); } fx::ripple(m.at, clampf(.05f + J * 3e-5f, .06f, .4f)); return true; }
    if (in != fx::Into::Stone || c.through) c.thick = std::min(c.thick, .6f); if (!out) c.thick = clampf(thick, .01f, .10f); return fx::wound(host, c);
}

// ---------------------------------------------------------------- a round leaves
Bullet* launch() { u32 i = bulletCount; if (i < MostBullets) bulletCount++; else { f32 least = 1e30f; i = 0; for (u32 k = 0; k < MostBullets; k++) { auto& b = bullets[k]; f32 w = len2(b.v) * b.gram * b.many + (b.blast + b.smoke + b.star) * 1e9f; if (w < least) { least = w; i = k; } } } bullets[i] = {}; return &bullets[i]; }   // full: the weakest one goes
f32 riseFor(const Spec&, f32 v, f32 k, f32 x) { if (x <= 0 || v <= 0) return 0; k = std::max(1e-6f, k); f32 e = std::exp(k * x); return 9.81f / (4 * k * k * v * v) * (e * e - 1 - 2 * k * x) / x; }
void fireLoad(Id by, V3 from, V3 dir, const Spec& s, const Load* l, const Muzzle* mz, f32 spread, bool quiet) {
    static const Load none{"", ""}; if (!l) l = s.load.empty() ? &none : &s.load[0]; const Muzzle& z = mz ? *mz : muzzles()[0]; dir = norm(dir);
    f32 speed = (l->speed > 0 ? l->speed : s.speed) * z.speed, gram = l->gram > 0 ? l->gram : s.gram, bore = l->bore > 0 ? l->bore : s.bore, k = l->drag > 0 ? l->drag : s.drag, pattern = l->sigma * z.spread; u32 pellets = std::max(1u, (u32)l->pellets), many = pellets > 100 ? 12 : pellets > 20 ? 4 : 1, n = (pellets + many - 1) / many;
    V3 aim = bent(dir, rng.gauss() * spread * z.spread, rng.gauss() * spread * z.spread);
    for (u32 i = 0; i < n; i++) { Bullet& b = *launch(); f32 v = speed * (1 + rng.gauss() * .006f); b.p = from; b.v = (pattern > 0 ? bent(aim, rng.gauss() * pattern, rng.gauss() * pattern) : aim) * v; b.k = k; b.gram = gram; b.bore = bore; b.by = by; b.gun = s.id; b.many = (u16)std::min(many, pellets - i * many); b.hard = s.hard + l->hard; b.wound = l->wound; b.blast = l->blast; b.fire = l->fire; b.smoke = l->smoke; b.star = l->star; b.punch = l->punch; b.load = u8(l - (s.load.empty() ? l : s.load.data())); b.crack = v > 345; b.warned = i ? 3 : 0; b.tracer = l->tracer && (s.rpm < 200 || rng.chance(by == W.player ? .2f : .34f)) /* theirs glow more often: he shall see where it comes from */; b.fly = l->net ? Fly::Net : l->arrow ? Fly::Arrow : l->stone ? Fly::Stone : s.launcher ? (s.back > 0 ? Fly::Rocket : Fly::Forty) : Fly::Bullet; }
    bool still = quiet || z.quiet || s.quiet; ev::send(Shot{by, from, dir, s.id, s.loud * z.loud * l->loud * (quiet && !s.quiet && !z.quiet ? .24f : 1), still});
    if (s.back > 0) vent(from, dir, s.back, by); if (by != W.player && l->speed >= 0 && dist2(from, player::me().p) < 30 * 30) eject(s, from - dir * (s.length * .5f), lookAlong(dir), {}, 1);
}
void shootLoad(Id by, V3 from, V3 dir, const Spec& s, u32 load_, bool quiet) { fireLoad(by, from, dir, s, load_ < s.load.size() ? &s.load[load_] : nullptr, s.muzzle < muzzles().size() ? &muzzles()[s.muzzle] : nullptr, s.load.empty() || s.load[0].sigma > 0 ? 0 : s.spread, quiet); }
void shoot(Id by, V3 from, V3 dir, const Spec& s, bool quiet) { shootLoad(by, from, dir, s, 0, quiet); }

// ---------------------------------------------------------------- one more length of way
static V3 pull(const Bullet& b, V3 v, V3 air) { V3 r = v - air; return r * (-b.k * len(r)) + V3{0, -9.81f, 0}; }
struct Way { V3 a, z, v; Meets m; }; static Way ways[MostBullets];
static void look(u32 i, f32 dt) { Bullet& b = bullets[i]; Way& w = ways[i]; b.fresh = false; V3 air = ask.wind(b.p), a1 = pull(b, b.v, air), vm = b.v + a1 * (dt * .5f), a2 = pull(b, vm, air); w.a = b.p; w.v = b.v + a2 * dt; w.z = b.p + vm * dt; w.m = meet(b, w.a, w.z); }

// two pieces of line: how near they come, and where
static f32 nearest(V3 a, V3 d, f32 l, V3 p, V3 q, f32& s) { V3 e = q - p, r = a - p; f32 ee = std::max(1e-6f, dot(e, e)), b = dot(d, e), c = dot(d, r), f = dot(e, r), den = ee - b * b; s = den > 1e-6f ? clampf((b * f - c * ee) / den, 0, l) : 0; f32 t = clampf((b * s + f) / ee); s = clampf(b * t - c, 0, l); return len(a + d * s - (p + e * t)); }
// a round cuts what is stretched: trip cords, lines of light and power
static void cords(const Bullet& b, V3 a, V3 d, f32 l) {
    f32 s; guns_cords::each([&](u32 i, auto& t) { if ((int)t.trigger == 0 && t.armed && nearest(a, d, l, t.a, t.b, s) < .014f) guns_cords::cut(i); });
#ifdef GUNS_FARM
    auto& all = farm::cables(); for (u32 i = 0; i < all.size(); i++) { auto& c = all[i]; if (!c.alive || nearest(a, d, l, c.a, c.b, s) > c.sag + .2f) continue; V3 p = c.a; for (int k = 1; k <= 12; k++) { V3 q = farm::cableAt(c, k / 12.f); if (nearest(a, d, l, p, q, s) < c.r + .012f) { V3 at = a + d * s; sound("rope_snap", at, .7f); farm::cutCable(i, at, b.by); break; } p = q; } }
#endif
    (void)b;
}
static void passBy(Bullet& b, V3 a, V3 d, f32 l) { // what flies past an ear is heard, and frightens
    if (b.fly == Fly::Net || b.fly == Fly::Thrown || b.fly == Fly::Stone) return; auto at = [&](V3 head, f32& q) { f32 t = clampf(dot(head - a, d), 0, l); q = dist(a + d * t, head); return t > 0 && t < l ? a + d * t : V3{1e9f, 0, 0}; }; f32 q;
    if (b.by != W.player && !(b.warned & 1)) { V3 h = player::eyes().p, c = at(h, q); if (q < 4 && c.x < 1e8f) { b.warned |= 1; ev::send(NearMiss{b.by, W.player, c, q, b.crack, b.gun, d}); if (b.fly == Fly::Bullet) fx::burst({fx::Whizz, c, d, len(b.v)}); } }
    auto& men = mind::men(); f32 best = 3; const mind::Man* who = nullptr; V3 there; if (!(b.warned & 2)) for (auto& m : men) { if (m.id == b.by || !m.alive || m.id == b.last) continue; V3 h = m.p + V3{0, m.down ? .3f : 1.6f, 0}; if (std::abs(dot(h - a, d) - l * .5f) > l * .5f + 1) continue; V3 c = at(h, q); if (q < best && c.x < 1e8f) { best = q; who = &m; there = c; } } if (who) { b.warned |= 2; ev::send(NearMiss{b.by, who->id, there, best, b.crack, b.gun}); mind::frighten(there, (b.crack ? .08f : .05f) * (1 + b.bore / 20), 2.5f); }
}
// what a bolt or a charge hangs on: a car, a machine, a man (at the bone it struck), a thing
bool carrier(Id on, i32 bone, Pose& at) {
    switch (kindOf(on)) { case Kind::Car: if (auto* c = cars::find(on)) { at = c->at; return true; } break; case Kind::Robot: case Kind::Drone: case Kind::Dog: if (auto* m = robots::find(on)) { at = {m->p, m->q}; return true; } break; case Kind::Thing: if (auto* t = matter::find(on)) if (t->body && phys::alive(t->body)) { at = phys::pose(t->body); return true; } break;
        case Kind::Player: at = {player::me().p, axisAngle({0, 1, 0}, player::me().yaw)}; return true; case Kind::Person: if (auto* m = mind::man(on)) { if (u32 k = drawn(*m); k && bone >= 0) at = people::bone(k, bone); else at = {m->p, axisAngle({0, 1, 0}, m->yaw)}; return true; } break; default: break; }
    return false;
}
static void stick(const Bullet& b, const Meets& m, V3 dir) {
    if (arrowCount == MostArrows) { for (u32 i = 1; i < arrowCount; i++) arrows[i - 1] = arrows[i]; arrowCount--; } Arrow a{}; a.p = m.at; a.dir = dir; a.on = m.on; a.gun = b.gun; a.stone = b.fly == Fly::Stone; if (kindOf(m.on) == Kind::Person && m.bone >= 0 && m.bone < 7) a.bone = boneOf[m.bone];
    Pose q; if (carrier(m.on, a.bone, q)) { Pose in = inverse(q); a.local = in * m.at; a.turn = rot(in.q, dir); a.rides = true; } arrows[arrowCount++] = a;
}

// what comes of it: true = it flies on
static bool lands(Bullet& b, const Meets& m, V3& p, V3& v) {
    f32 speed = len(v); V3 dir = speed > 1e-4f ? v * (1 / speed) : V3{0, -1, 0}; f32 J = .5f * b.gram * .001f * speed * speed, graze = std::asin(clampf(-dot(dir, m.n)));
    if (b.fly == Fly::Thrown || ((b.fly == Fly::Forty || b.fly == Fly::Rocket) && (b.way < (b.fly == Fly::Forty ? 15.f : 9.f) || b.hops) && b.star <= 0)) { // it bounces: thrown things always, a fired one while it is still asleep
        if (b.what == FireBottle && b.fly == Fly::Thrown) { burst(b, m.at + m.n * .05f, m.n); return false; } if (b.fly == Fly::Thrown && b.what == Stone) { give(m, dir, J, 0, b); noise(m.at, m.mat == Mat::Sheet || m.mat == Mat::Metal ? 45.f : m.mat == Mat::Glass ? 30.f : m.mat == Mat::Wood || m.mat == Mat::Board ? 24.f : m.mat == Mat::Water ? 16.f : 13.f, m.mat == Mat::Metal || m.mat == Mat::Sheet ? Noise::Metal : m.mat == Mat::Glass ? Noise::Glass : m.mat == Mat::Water ? Noise::Splash : m.mat == Mat::Earth ? Noise::Bush : Noise::Wood, b.by); }
        else { if (b.fly != Fly::Thrown && b.hops == 0) give(m, dir, std::min(J, 900.f), 0, b); if (speed > 3 && b.hops < 6) { sound(m.mat == Mat::Metal || m.mat == Mat::Sheet ? "debris_metal_1" : "drop_item", m.at, .5f); noise(m.at, m.mat == Mat::Earth ? 6.f : 14.f, Noise::Metal, b.by); } }
        if (b.fly != Fly::Thrown && b.hops > 3) return false; if (b.fly == Fly::Thrown && b.what == Stone && (b.hops > 3 || speed < 1.5f)) return false; if (m.what == Meets::Water) { v = v * .2f; p = m.at - V3{0, .02f, 0}; return true; }
        f32 bounce = m.mat == Mat::Earth ? .22f : m.mat == Mat::Hay || m.mat == Mat::Cloth || m.mat == Mat::Flesh ? .10f : .42f, rub = m.mat == Mat::Earth ? .55f : .75f; f32 vn = dot(v, m.n); V3 t = v - m.n * vn; v = t * rub - m.n * (vn * bounce); if (len(v) < .5f) v = {}; p = m.at + m.n * .035f; b.hops = (u8)std::min(250, b.hops + 1); return true;
    }
    if (b.fly == Fly::Forty || b.fly == Fly::Rocket || b.star > 0) { if (b.punch > 0) { give(m, dir, b.punch, .3f, b); Meets n = m; V3 in = m.at + dir * .05f; for (int i = 0; i < 3; i++) { auto h = ask.ray(in, in + dir * 2.2f, phys::World | phys::Moving, {}); if (!h) break; if (h.body == n.body && h.part == n.part) { in = h.at + dir * .15f; continue; } n = {}; n.what = Meets::Solid; n.at = h.at; n.n = h.normal; n.on = h.owner; n.body = h.body; n.part = h.part; n.bone = (i32)h.part; n.mat = h.mat; give(n, dir, b.punch * .3f, .2f, b); in = h.at + dir * .15f; } } burst(b, m.at + m.n * .12f, m.n); return false; }
    if (b.fly == Fly::Net) { Kind k = kindOf(m.on); if (k == Kind::Drone || k == Kind::Robot) { auto* r = robots::find(m.on); if (r && (r->type == robots::Type::Hunter || r->type == robots::Type::Thread || r->type == robots::Type::Hornet)) robots::switchOff(m.on); else if (r && r->type == robots::Type::Dog) robots::jam(m.on, 6); robots::push(m.on, dir * .8f); } give(m, dir, std::min(J, 40.f), 0, b); return false; }
    if (b.blast > 0 && b.fly == Fly::Bullet && m.what != Meets::Water && !soft(m.mat)) { give(m, dir, J * b.many, .05f, b); explode(m.at + m.n * .04f, b.blast, b.fire, b.by); return false; }
    // into somebody
    if (m.what == Meets::Body) { f32 need = costOf(Mat::Flesh, b.bore, b.hard) * m.thick; b.last = m.on; bool out = J > need * 1.15f && b.fly != Fly::Arrow && b.fly != Fly::Stone; give(m, dir, J * b.many * b.wound, out ? m.thick : m.thick * clampf(J / need), b); if (b.fire > 0) matter::ignite(m.at, .3f, b.fire); if (!out) { if (b.fly == Fly::Arrow) stick(b, m, dir); return false; } f32 e = J - need; v = bent(dir, rng.gauss() * .05f, rng.gauss() * .05f) * (speed * std::sqrt(e / J)); p = m.at + dir * (m.thick + .01f); b.k *= 1.7f; b.holes++; return b.holes < 8; }
    if (f32 keep = b.hops < 4 && b.fly != Fly::Arrow ? skips(m.mat, graze, rng.f()) : 0; keep > 0) { f32 lost = J * (1 - keep * keep); bool dent = false; if (m.what == Meets::Solid && (m.mat == Mat::Sheet || m.mat == Mat::Metal)) { V3 g; auto host = matter::hostAt(m.on, m.at, g); V3 way = norm(dir - m.n * (dot(dir, m.n) * .4f)); if (host.of != fx::Host::None) dent = fx::wound(host, {m.mat == Mat::Sheet ? fx::Into::Sheet : fx::Into::Plate, m.at, norm(way - m.n), m.n, holeOf(m.mat, b.bore, lost) * 1.3f, .004f, false}); fx::burst({fx::Sparks, m.at, norm(dir + m.n * .4f), clampf(.4f + J / 4000, .4f, 1.6f)}); } give(m, dir, lost * b.many, .002f, b, dent); f32 vn = dot(v, m.n); V3 t = norm(v - m.n * vn, dir); f32 up = std::max(.02f, graze * rng.range(.35f, .95f)); v = bent(norm(t + m.n * up), rng.gauss() * .03f, rng.gauss() * .02f) * (speed * keep); p = m.at + m.n * .01f; b.hops++; b.k *= 2.2f; if (speed > 150 && rng.chance(.7f)) sound(rng.chance(.5f) ? "ricochet_1" : "ricochet_2", m.at, .8f, rng.range(.9f, 1.15f)); if (b.many > 1) b.many = u16((b.many + 1) / 2); return true; }
    f32 cost = costOf(m.mat, b.bore, b.hard), most = J / cost, thick = most; V3 out; bool on = false;
    if (b.fly == Fly::Arrow) { give(m, dir, J * (m.mat == Mat::Glass ? 1 : .8f), std::min(most, .06f), b); if (b.fire > 0) matter::ignite(m.at, .4f, b.fire); if (m.mat == Mat::Glass) { v = v * .7f; p = m.at + dir * .03f; return b.holes++ < 3; } noise(m.at, 9, m.mat == Mat::Metal || m.mat == Mat::Sheet ? Noise::Metal : Noise::Wood, b.by); if (m.mat != Mat::Rock && m.mat != Mat::Metal && m.mat != Mat::Concrete && m.mat != Mat::Water) stick(b, m, dir); return false; }
    if (m.what == Meets::Ground) { give(m, dir, J * b.many, std::min(most, .6f), b); if (b.fly == Fly::Stone) noise(m.at, 7, Noise::Bush, b.by); return false; }
    if (m.what == Meets::Water) { give(m, dir, J * b.many * .5f, .5f, b); return false; }
    if (m.what == Meets::Trunk) { thick = m.thick; if (thick <= 0) thick = .3f; on = thick < most; out = m.at + dir * thick; }
    else if (m.mat == Mat::Sheet || kindOf(m.on) == Kind::Car) { // skin, air, skin; and in the nose of a car a block of iron
        f32 skin = costOf(Mat::Sheet, b.bore, b.hard) * .0011f, room = 2.6f; bool found = through(m, dir, room, thick, out); if (!found) thick = m.mat == Mat::Sheet ? .02f : room; f32 iron = 0; if (kindOf(m.on) == Kind::Car) if (auto* c = cars::find(m.on)) { Pose in = inverse(c->at); V3 a = in * m.at, z = in * (m.at + dir * thick); for (int i = 0; i < 8; i++) { V3 q = mix(a, z, (i + .5f) / 8); if (q.z < -1.15f && q.z > -2.05f && std::abs(q.x) < .38f && q.y > .45f && q.y < 1.05f) iron += thick / 8; } }
        cost = 1; most = J; f32 spent = skin * 2 + iron * costOf(Mat::Metal, b.bore, b.hard) * .030f; if (!found) out = m.at + dir * thick; on = J > spent && thick < room; bool hole = cut(b, m, dir, J, found ? thick : .02f, on || J > skin, out); if (on) { f32 e = J - spent; give(m, dir, (kindOf(m.on) == Kind::Car ? J : spent) * b.many, thick, b, hole); v = bent(dir, rng.gauss() * .035f, rng.gauss() * .035f) * (speed * std::sqrt(e / J)); p = out + dir * .012f; b.k *= 1.5f; b.holes++; b.last = {}; if (found && !hole) fx::mark(fx::HoleMetal, out, dir, .045f, m.on); if (found) fx::burst({fx::Sparks, out, dir, clampf(.25f + J / 9000, .25f, 1.2f)}); return b.holes < 10 && e > 8; } give(m, dir, J * b.many, thick * .5f, b, hole); return false;
    }
    else on = through(m, dir, std::min(most, 2.5f), thick, out) && thick <= most;
    if (!on || b.fly == Fly::Stone) { if (b.fly == Fly::Stone) { noise(m.at, m.mat == Mat::Sheet || m.mat == Mat::Metal ? 42.f : m.mat == Mat::Glass ? 28.f : 16.f, m.mat == Mat::Sheet || m.mat == Mat::Metal ? Noise::Metal : m.mat == Mat::Glass ? Noise::Glass : Noise::Wood, b.by); if (m.mat == Mat::Glass) { give(m, dir, J, thick, b); v = v * .6f; p = m.at + dir * .03f; return b.holes++ < 3; } } give(m, dir, J * b.many, std::min(thick, most), b, cut(b, m, dir, J, std::min(thick, most), false, m.at)); return false; }
    f32 spent = cost * thick, e = J - spent, share = spent / J; bool hole = cut(b, m, dir, J, thick, e >= 6, out); give(m, dir, spent * b.many, thick, b, hole); if (e < 6) return false; if (spent > 150) fx::burst({m.mat == Mat::Glass ? fx::Glass : m.mat == Mat::Wood || m.mat == Mat::WoodLive || m.mat == Mat::Board ? fx::Splinters : fx::Dust, out, dir, clampf(.3f + spent / 2200, .35f, 1.2f), 0, {}, (u32)m.mat}); if (m.mat == Mat::Wood || m.mat == Mat::Board || m.mat == Mat::WoodLive) if (!hole) fx::mark(fx::HoleWood, out, dir, clampf(.045f + J * 1.2e-5f, .05f, .12f), m.on); /* where it comes out the hole is torn, and light wood flies */ f32 off = (.006f + .16f * share) / (1 + std::max(0.f, b.hard) * .5f);
    v = bent(dir, rng.gauss() * off, rng.gauss() * off) * (speed * std::sqrt(e / J)); p = out + dir * .012f; b.k *= 1 + .9f * share; b.holes++; b.last = {}; if (b.many > 3 && share > .5f) b.many = u16(b.many / 2); return b.holes < 10;
}

// --shots=gun,x,metres above ground,z,to x,up,z,second[,how many];...   for pictures and tests: exactly these rounds, nobody has to aim
static void wantedShots() {
    static const bool any = plat::option("shots") != "" || plat::option("places") != ""; if (!any) return; static std::string o = plat::option("shots"); static u32 tick; tick++; if (auto n = plat::option("shots"); n != o) o = n, tick = 0; const char* c = o.c_str(); while (c && *c) { char g[40]; f32 a[7], n = 1, r = .25f; int k = sscanf(c, "%39[^,],%f,%f,%f,%f,%f,%f,%f,%f,%f", g, a, a + 1, a + 2, a + 3, a + 4, a + 5, a + 6, &n, &r); if (k >= 8) if (u32 t0 = (u32)(a[6] * 60); tick >= t0 && tick - t0 < (u32)n) if (auto* s = find(g)) { u32 q = tick - t0; f32 w = (f32)q * 2.4f, e = n > 1 ? r * std::sqrt((f32)q / n) : 0; V3 from{a[0], land::height(a[0], a[2]) + a[1], a[2]}, to{a[3], land::height(a[3], a[5]) + a[4], a[5]}, d = norm(to - from), x = norm(cross(d, {0, 1, 0}), {1, 0, 0}), y = cross(x, d); shootLoad({}, from, norm(to + x * (std::cos(w) * e) + y * (std::sin(w) * e) - from), *s, 0, false); } c = strchr(c, ';'); if (c) c++; }
}
void flightStart() { bulletCount = arrowCount = 0; }
void flightStep(f32 dt) {
    wantedShots();
    u32 n = bulletCount; if (n > 20) jobs::each(n, 12, [&](u32 a, u32 b) { for (u32 i = a; i < b; i++) look(i, dt); }); else for (u32 i = 0; i < n; i++) look(i, dt);
    for (u32 i = 0; i < n; i++) { Bullet& b = bullets[i]; if (!b.live || b.fresh) continue; Way w = ways[i]; f32 left = 1; b.age += dt; b.fuse -= dt; if (b.fuse <= 0) { burst(b, b.p, {0, 1, 0}); b.live = false; continue; }
        if (b.fly == Fly::Rocket) { fx::burst({fx::Smoke, b.p, norm(b.v) * -1.f, .5f, 0, {.42f, .41f, .39f, 1}, 0, 2.5f}); } if (b.star > 0 && b.age > .9f && b.v.y < 2) { burst(b, b.p, {0, 1, 0}); b.live = false; continue; }
        for (int k = 0; k < 8 && b.live; k++) { V3 d = w.z - w.a; f32 l = len(d); V3 e = l > 1e-6f ? d * (1 / l) : V3{0, -1, 0}; f32 go = std::min(l, w.m.t); if (b.age > dt * .5f || k) passBy(b, w.a, e, go); if (b.by == W.player && b.fly != Fly::Thrown) cords(b, w.a, e, go); if (w.m.what == Meets::Nothing) { b.p = w.z; b.v = w.v; b.way += l; if (b.tracer) fx::tracer(w.a, w.z, len(w.v), {1, .55f, .22f, 1}); break; }
            b.way += go; if (b.tracer) fx::tracer(w.a, w.m.at, len(w.v), {1, .55f, .22f, 1}); b.p = w.m.at; b.v = mix(b.v, w.v, l > 1e-6f ? go / l : 0); if (!lands(b, w.m, b.p, b.v)) { b.live = false; break; } f32 used = l > 1e-6f ? go / l : 1; left *= 1 - used; if (left < .02f || len2(b.v) < .04f) break; w.a = b.p; w.z = b.p + b.v * (dt * left); w.v = b.v; w.m = meet(b, w.a, w.z); }
        f32 s2 = len2(b.v); if (b.fly == Fly::Bullet || b.fly == Fly::Splinter || b.fly == Fly::Net) { if (s2 < 900) b.live = false; } if (b.age > 14 || b.p.y < -400 || std::abs(b.p.x) > 1500 || std::abs(b.p.z) > 1500 || b.p.y > 2500) { if (b.blast <= 0) b.live = false; else if (b.age > 20) b.live = false; } if (b.crack && s2 < 345 * 345) b.crack = false;
    }
    u32 k = 0; for (u32 i = 0; i < bulletCount; i++) if (bullets[i].live) { if (k != i) bullets[k] = bullets[i]; k++; } bulletCount = k;
    for (u32 i = 0; i < arrowCount; i++) { auto& a = arrows[i]; a.age += dt; Pose q; if (a.rides && carrier(a.on, a.bone, q)) { a.p = q * a.local; a.dir = rot(q.q, a.turn); } }
}
bool fetch(V3 at, f32 r) { for (u32 i = 0; i < arrowCount; i++) if (!arrows[i].stone && dist(arrows[i].p, at) < r) { arrows[i] = arrows[--arrowCount]; return true; } return false; }
u32 flying() { return bulletCount; } f32 speedNow() { return bulletCount ? len(bullets[0].v) : 0; }
u32 seen(Seen* out, u32 most) { u32 n = 0; for (u32 i = 0; i < bulletCount && n < most; i++) if (auto& b = bullets[i]; b.fly != Fly::Bullet && b.fly != Fly::Splinter) out[n++] = {b.p, b.v, (u8)b.fly, b.gun}; return n; }

// ---------------------------------------------------------------- arithmetic for scopes and for those who shoot at you
f32 flightTime(const Spec& s, f32 x) { if (s.speed <= 0) return 0; f32 k = std::max(1e-6f, s.drag); return (std::exp(std::min(12.f, k * x)) - 1) / (k * s.speed); }
f32 speedAt(const Spec& s, f32 x) { return s.speed * std::exp(-s.drag * x); }
f32 drop(const Spec& s, f32 x) { if (s.speed <= 0) return 0; f32 k = std::max(1e-6f, s.drag), kx = std::min(6.f, k * x), e = std::exp(kx); if (kx < .02f) return .5f * 9.81f * sq(x / s.speed) * (1 + 2 * kx / 3); return 9.81f / (4 * k * k * s.speed * s.speed) * (e * e - 1 - 2 * kx); }
V3 aimAt(const Spec& s, V3 from, V3 at, V3 vel, bool windToo) { if (s.speed <= 0) return norm(at - from); V3 to = at; V3 w = windToo ? ask.wind(from) : V3{}; for (int i = 0; i < 4; i++) { V3 d = to - from; f32 x = len(d), t = flightTime(s, x), h = len(flat(d)) / std::max(.01f, x); to = at + vel * t + V3{0, drop(s, x) * h, 0} - flat(w) * std::max(0.f, t - x / s.speed); } return norm(to - from); }
}
