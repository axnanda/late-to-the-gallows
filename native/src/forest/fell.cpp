// Trees that fall. A felled tree becomes one long body in physics: it tips over the wood that still holds at the cut, slowly at first, tears off, breaks thin neighbours or slides off thick ones,
// hurts what is below, bounces, comes to rest. Then it is part of the world: cover for eyes, in the way of feet and of the way finder. Its foot stays as a stump.
// Six may be on their way at once (the rest waits its turn), 240 may lie; the one farthest from the player goes when more fall.
#include "wood.h"
#include "../guns/guns.h"
#include "../cars/full.h"
#include "../fx/fx.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../platform/platform.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
#include <algorithm>
namespace forest {
Tree& treeOf_(u32 id); u32 treeCount(); void woodAsItWas();
namespace {
constexpr u32 NODES = 8, MARKS = 24, WAITS = 64;
struct Fall { // one that is on its way
    bool on = false; u8 slot = 0; phys::Joint hinge; V3 dir, hinge_, axis; f32 age = 0, still = 0, hung = 0, tear = 1, mass = 1, crown = 1; f32 landed = -1; bool stump = false, cracked = false, soft = false; Id by; u32 hurt[MARKS]; u32 hurts = 0; f32 creak = 0;
};
struct Wait { u32 id; V3 push; f32 at; Id by; };
struct Kept { u32 id; V3 push; f32 at; Pose rest; bool lies; };          // for the save
Down D[DOWNS]; Fall F[FALLS]; Wait W_[WAITS]; u32 waits; std::vector<u32> changed; std::vector<Kept> kept; u32 lying[DOWNS], lyingN; Rng R(77);
struct Seg { V3 a, b; f32 r; }; Seg segs[DOWNS];                         // what lies, for eyes: same order as lying[]

V3 leanDir(const Plant& p) { f32 a = f32(p.a >> 24) * (PI / 128); return {std::cos(a), 0, std::sin(a)}; }
// the middle of the trunk at height y of a tree of height H: the same lines as shaders/forest.hlsli, placed()
V3 stem(const Plant& p, f32 H, f32 y) { return stemAt(p, H, y); }
f32 thickAt(const Tree& t, f32 y) { return stemThick(t, y); }
f32 hangs(const Plant& p) { auto& v = wood().variants; return v[std::min<size_t>((p.b >> 16) & 255, v.size() - 1)].lo * p.s; }
f32 ground(V3 p) { return land::height(p.x, p.z); }
void hear(const char* n, V3 at, f32 gain, f32 pitch = 1, f32 delay = 0) { snd::Play p; p.at = at; p.gain = gain; p.pitch = pitch; p.delay = delay; p.vary = .06f; snd::play(n, p); }

// where the ground is under it, so that boughs lie on it and do not grow through it
void under(Down& d, V3 along, f32 k) {
    V3 f = flat(along); f32 l = len(f); if (l < d.H * .25f) return; f32 g[4]; for (int i = 0; i < 4; i++) g[i] = ground(d.at.p + f * (i / 3.f)) - d.at.p.y; V3 left{-f.z / l, 0, f.x / l}, m = d.at.p + f * .7f; f32 side = clampf((ground(m + left * 1.8f) - ground(m - left * 1.8f)) / 3.6f, -.7f, .7f);
    for (int i = 0; i < 4; i++) d.g[i] = mix(d.g[i], g[i], k); d.side = mix(d.side, side, k); d.ax = mix(d.ax, f.x / (l * l), k); d.az = mix(d.az, f.z / (l * l), k);
}
u32 freeSlot() { for (u32 i = 0; i < DOWNS; i++) if (!D[i].state) return i; u32 far_ = 0; f32 best = -1; for (u32 i = 0; i < DOWNS; i++) if (D[i].state == 3) if (f32 q = dist2(D[i].at.p, player::me().p); q > best) best = q, far_ = i; phys::drop(D[far_].body); for (u32 k = 0; k < lyingN; k++) if (lying[k] == far_) { lying[k] = lying[--lyingN]; segs[k] = segs[lyingN]; break; } D[far_] = {}; return far_; }

// the foot is cut, a place for the rest is made
u32 cutOff(u32 id, f32& at) {
    auto& t = treeOf_(id); auto& w = wood(); at = std::round(clampf(at, .1f, std::min(25.f, t.height * .8f)) * 10) / 10; t.standing = false; thinRoof(id); auto& p = w.plants[id]; u32 s = freeSlot(); auto& d = D[s]; d = {}; d.tree = id; d.H = t.height; d.cut = at; d.rim = thickAt(t, at); d.at = {t.p, {}}; d.shown = d.at; d.plant = p; u32 dm = (u32)std::lround(at * 10); d.plant.c = (p.c & ~0x00ffff00u) | dm << 8; d.plant.c |= u32(Torn | Hurt) << 16; p.c = (p.c & ~0x0000ff00u) | dm << 8 | u32(NoCrown | Torn) << 16; w.dirty.push_back(id); changed.push_back(s); return s;
}
void bodyOf(Down& d, bool moves, V3 vel, V3 spin) {
    auto& t = treeOf_(d.tree); phys::Def def; f32 H = d.H, top = std::min(H * .90f, d.top - .02f), lo = std::max(hangs(d.plant), H * .45f); bool piece = d.top < H * .9f || d.state == 4; def.shapes.resize(NODES); f32 y0 = d.cut + d.rim;
    for (u32 i = 0; i < NODES; i++) { f32 a = mix(y0, top, f32(i) / NODES), b = mix(y0, top, f32(i + 1) / NODES), m = (a + b) * .5f; auto& s = def.shapes[i]; V3 p = stem(d.plant, H, a), q = stem(d.plant, H, b); s.t = phys::Shape::Capsule; s.half.y = len(q - p) * .5f; s.r = thickAt(t, m); if (m > lo) s.r = std::max(s.r, std::min(.34f, t.crown * .085f) * (1 - .5f * (m - lo) / std::max(1.f, H - lo))); /* boughs under it carry it */ s.at = {(p + q) * .5f, fromTo({0, 1, 0}, norm(q - p, {0, 1, 0}))}; }
    f32 L = std::min(H, d.top) - d.cut, m = std::max(3.f, 850 * PI * sq(t.radius) * H * .42f * (t.evergreen ? 1.35f : 1.2f)); if (piece) m = std::max(3.f, 850 * PI * sq(thickAt(t, d.cut + L * .45f)) * L * 1.15f); def.at = d.at; def.mass = m; def.mat = phys::Mat::WoodLive; def.owner = makeId(Kind::Tree, d.tree & 0xffff, d.tree >> 16); def.moves = moves; def.vel = isPlace(vel) ? vel : V3{}; def.spin = isPlace(spin) ? spin : V3{}; def.friction = .28f; def.damp = .02f; def.com = stem(d.plant, H, d.cut + L * (piece ? .47f : .41f)); def.ownCom = true; f32 I = m * sq(L) * .078f, r = std::max(t.radius, .06f); def.inertia = {I, m * sq(r) * .5f + m * .12f * sq(std::min(t.crown, 3.f) * .4f), I}; d.body = phys::add(def);
}
// it lies: part of the world from now on
void lay(u32 s, bool quiet) {
    auto& d = D[s]; auto& t = treeOf_(d.tree); if (d.body) { if (phys::alive(d.body)) { d.at = phys::pose(d.body); phys::moves(d.body, false); } } else bodyOf(d, false, {}, {}); d.state = 3; V3 a = d.at * stem(d.plant, d.H, d.cut), b = d.at * stem(d.plant, d.H, std::min(d.top, d.H * .9f)); under(d, d.at * stem(d.plant, d.H, d.H) - d.at.p, 1); d.sway = .12f;
    if (lyingN < DOWNS) { segs[lyingN] = {a, d.at * stem(d.plant, d.H, std::max(d.cut, std::min(d.top, d.H * .6f))), std::max(.05f, thickAt(t, d.H * .3f))}; lying[lyingN++] = s; }
    f32 lo = hangs(d.plant), L = len(flat(b - a)); auto& v = d.plant; if (!quiet) forest::press(mix(a, b, .5f), std::min(9.f, L * .5f), .8f, flat(b - a)); if (!quiet && d.top > d.H) { u32 keep = (v.b >> 8) & 255; v.b = (v.b & ~0xff00u) | u32(keep * (t.evergreen ? .92f : .72f)) << 8; changed.push_back(s); }
    for (f32 y = std::max({lo, d.H * .3f, d.cut}); y < std::min(d.H, d.top); y += 1.8f) { V3 p = d.at * stem(d.plant, d.H, y); f32 k = 1 - .6f * (y - lo) / std::max(1.f, d.H - lo); if (p.y - ground(p) < 2.5f) brushOf(p, std::max(.9f, t.crown * .55f * k), t.evergreen ? .55f : .30f, std::min(2.2f, .4f + t.crown * .5f * k)); }
    for (f32 x = 0; x < L; x += .85f) { f32 k = x / std::max(L, .1f); V3 p = mix(a, b, k); f32 r = thickAt(t, mix(d.cut, std::min(d.top, d.H * .9f), k)), h = p.y - ground(p); if (h + r > .36f && h - r < 1.3f) mind::blockWay(p, r * .8f, true); }
}
// without a fall (a saved game, or no physics): the same end, worked out
void layThere(u32 s, V3 dir) { auto& d = D[s]; auto& t = treeOf_(d.tree); V3 foot = d.at.p + dir * (t.radius + .1f), far_ = foot + dir * (d.H * .75f); f32 r0 = d.rim, y0 = ground(foot) + r0, y1 = ground(far_) + thickAt(t, d.H * .75f) + std::min(.3f, t.crown * .08f); V3 want = norm(V3{far_.x, y1, far_.z} - V3{foot.x, y0, foot.z}), a = stem(d.plant, d.H, d.cut), b = stem(d.plant, d.H, d.cut + (d.H - d.cut) * .75f); Quat q = fromTo(norm(b - a, {0, 1, 0}), want); d.at = {V3{foot.x, y0, foot.z} - rot(q, a), q}; d.shown = d.at; lay(s, true); }

void unlay(u32 s) { for (u32 k = 0; k < lyingN; k++) if (lying[k] == s) { lying[k] = lying[--lyingN]; segs[k] = segs[lyingN]; break; } if (D[s].body) phys::drop(D[s].body); D[s].body = {}; }
// a piece that broke off a lying trunk rolls until it is still, then it lies like the rest
void rollStep(u32 s, f32 dt) { auto& d = D[s]; if (!phys::alive(d.body)) { d.body = {}; lay(s, true); return; } d.at = phys::pose(d.body); d.age += dt; V3 v = phys::vel(d.body), w = phys::spin(d.body), up = rot(d.at.q, {0, 1, 0}); w -= up * (dot(w, up) * clampf(3 * dt)); phys::setVel(d.body, v * (1 / (1 + .5f * dt)), w); under(d, d.at * stem(d.plant, d.H, d.H) - d.at.p, .2f); d.calm = len(v) < .12f && len(w) < .15f ? d.calm + dt : 0; if (d.calm > .5f || d.age > 7) { d.top = std::min(d.top, d.H * 2); lay(s, true); } }
// ---- boughs: a small tree of the same kind, broken off: it whirls down and stays
constexpr u32 BOUGHS = 72;
void boughStep(Down& d, f32 dt) {
    d.vel.y -= 9.81f * dt; f32 v = len(d.vel); d.vel = d.vel * (1 / (1 + .17f * v * dt)); d.at.p += d.vel * dt; f32 w = len(d.spin); if (w > 1e-3f) d.at.q = norm(axisAngle(d.spin * (1 / w), w * dt) * d.at.q); V3 along = rot(d.at.q, {0, 1, 0}), tip = d.at.p + along * d.H; f32 g = ground(d.at.p), h = ground(tip);
    if (d.at.p.y > g + .12f && tip.y > h + .15f) return; V3 f = norm(flat(along), {1, 0, 0}), a = d.at.p; a.y = g + .05f; V3 b = a + f * d.H; b.y = ground(b) + .10f; d.at = {a, norm(fromTo(along, norm(b - a)) * d.at.q)}; d.state = 6; d.sway = .2f; under(d, b - a, 1); fx::burst({fx::Leaves, mix(a, b, .5f), {0, 1, 0}, .5f + .3f * d.H}); if (dist2(a, player::me().p) < 1600) hear("branch", a, clampf(.25f + d.H * .15f, .3f, .9f), R.range(.9f, 1.3f)); forest::press(mix(a, b, .5f), std::min(1.6f, d.H * .4f), .7f, f);
}
struct Quake { f32 k = 0, t = 9; } quake;                                 // the ground shakes when something heavy comes down near him
void start_(u32 id, V3 push, f32 at, Id by) {
    auto& t = treeOf_(id); auto& w = wood(); if (!t.standing || !w.loaded) return; if (t.height < .6f) return; /* what gave way to the compound is still in the list, a hand high: to fell it took the root of nothing, its body was nowhere, and one step took 20 seconds */ at = std::min(at, t.height * .6f); u32 s = cutOff(id, at); auto& d = D[s]; V3 dir = norm(flat(push), leanDir(d.plant)); f32 H = d.H, L = H - at; V3 com = stem(d.plant, H, at + L * .41f) - stem(d.plant, H, at); V3 off = flat(com); f32 up = std::max(.3f, com.y), tilt = len(off) / up; if (dot(off, dir) < 0 && tilt > .16f) dir = norm(dir + norm(off) * ((tilt - .10f) * 3.2f), dir); f32 away = -dot(off, dir) / up;
    kept.push_back({id, push, at, {}, false}); u32 f = NONE; for (u32 i = 0; i < FALLS; i++) if (!F[i].on) { f = i; break; } V3 foot = t.p + stem(d.plant, H, at); phys::trunksNear(t.p, t.p + dir * H); phys::treeCut(id, at, false);
    V3 axis = cross({0, 1, 0}, dir), hinge = foot + dir * (d.rim * .55f); f32 k = std::sqrt(9.81f * .41f / (.246f * L)) /* how quickly such a pole tips, 1/s */; f32 m = 850 * PI * sq(t.radius) * H * .5f, w0 = std::hypot(k * std::max(0.f, away) * 1.04f, .115f + .02f * std::min(1.f, 6 / L)) + clampf(len(push) / std::max(m, 5.f) * .1f, 0, .35f);
    if (away < -.1f) w0 = std::max(.05f, w0 - .05f); V3 spin = axis * w0; if (f != NONE) bodyOf(d, true, cross(spin, t.p + com + stem(d.plant, H, at) - hinge), spin);
    if (f == NONE || !d.body) { layThere(s, dir); phys::treeCut(id, at, true); kept.back().rest = d.at; kept.back().lies = true; return; }
    d.state = 1; for (int i = 0; i < 4; i++) d.g[i] = ground(t.p + dir * (H * i / 3.f)) - t.p.y; d.ax = dir.x / H; d.az = dir.z / H; V3 left{-dir.z, 0, dir.x}, mid = t.p + dir * (H * .7f); d.side = clampf((ground(mid + left * 1.8f) - ground(mid - left * 1.8f)) / 3.6f, -.7f, .7f);
    auto& q = F[f]; q = {}; q.on = true; q.slot = (u8)s; q.dir = dir; q.axis = axis; q.hinge_ = hinge; q.by = by; q.mass = phys::mass(d.body); q.crown = t.crown; q.tear = R.range(.95f, 1.25f); q.creak = .5f; q.hinge = phys::hinge({}, d.body, hinge, axis, -.03f, 1.9f);
    f32 big = clampf(std::pow(q.mass / 400, .16f), .6f, 1.5f); fx::burst({fx::Splinters, foot, dir * -1.f, .5f + t.radius * 3, 0, {}, (u32)phys::Mat::WoodLive}); ev::send(Broke{makeId(Kind::Tree, id & 0xffff, id >> 16), t.p, (u32)phys::Mat::WoodLive, q.mass, by}); /* creaks, cracks, comes down: src/snd reads it */ ev::send(Noise{by, foot, 150 * big, Noise::Wood});
    rub(t.p + V3{0, 1, 0}, 1.5f, .8f);
}

bool marked(Fall& f, u32 who) { for (u32 i = 0; i < f.hurts; i++) if (f.hurt[i] == who) return true; if (f.hurts < MARKS) f.hurt[f.hurts++] = who; return false; }
f32 nearSeg(V3 a, V3 b, V3 p, f32& k) { V3 d = b - a; f32 l = dot(d, d); k = l > 1e-6f ? clampf(dot(p - a, d) / l) : 0; return len(p - a - d * k); }
// what it comes down on. Boughs knock down, the trunk kills
void crush(Fall& f, Down& d, V3 v, V3 w, V3 com) {
    auto& t = treeOf_(d.tree); f32 cut = d.cut, H = d.H; V3 a = d.at * stem(d.plant, H, cut), b = d.at * stem(d.plant, H, H * .95f), mid = (a + b) * .5f; f32 reach = H * .55f + 3, lo = hangs(d.plant); auto speed = [&](V3 p) { return v + cross(w, p - com); };
    auto meet = [&](V3 p, f32 kg, f32& joule, V3& dir, V3& at, bool& trunk) { if (dist2(p, mid) > sq(reach + 2)) return false; f32 k; f32 q = nearSeg(a, b, p, k), y = mix(cut, H * .95f, k), r = thickAt(t, y), bough = y > lo ? t.crown * .55f * (1 - .7f * (y - lo) / std::max(1.f, H - lo)) : 0; at = mix(a, b, k); trunk = q < r + .42f; if (!trunk && q > bough) return false; V3 s = speed(at); f32 in = dot(s, norm(p - at, {0, -1, 0})); if (in < 1.6f || len(s) < 2.2f) return false; dir = norm(s); f32 lever = std::max(.35f, k), eff = f.mass / (3 * lever * lever), e = .5f * kg * eff / (kg + eff) * sq(len(s)); joule = trunk ? e * .55f : e * .05f; return true; };
    f32 J; V3 dir, at; bool trunk; auto& me = player::me(); if (!me.dead && !me.inCar && meet(me.p + V3{0, 1.1f - .8f * std::min(1.f, me.stance * .6f), 0}, 80, J, dir, at, trunk) && !marked(f, W.player.v)) { player::hurt(trunk ? (R.chance(.4f) ? player::Zone::Head : player::Zone::Chest) : player::Zone::ArmL, J, at, dir, f.by); player::shove(flat(dir) * 2 + V3{0, -1, 0}); plat::rumble({trunk ? 1.f : .5f, .5f, 0, 0}); }
    for (auto& m : mind::men()) if (m.alive && !m.car && meet(m.p + V3{0, 1.1f - .4f * m.stance, 0}, 80, J, dir, at, trunk) && !marked(f, m.id.v)) mind::hurt(m.id, -1, J, m.p + V3{0, 1.2f, 0}, dir, f.by);
    for (auto& r : robots::all()) if (r.health > 0 && meet(r.p + V3{0, .5f, 0}, 60, J, dir, at, trunk) && !marked(f, r.id.v)) { robots::hurt(r.id, 0, J * (trunk ? 1.f : .5f), at, dir, f.by); robots::push(r.id, dir * std::min(180.f, 60 * len(speed(at)) * .5f)); }
}
// a car under it: the roof takes the blow, then the glass, whoever sits below, what is under the sheet metal
void onCar(Fall& f, Id c, V3 at, f32 e) { auto* q = cars::find(c); if (!q || e < 400) return; Pose P = q->at; V3 l = inverse(P) * at; for (int n = 0; n < 6; n++) { V3 o{clampf(l.x, -.7f, .7f) + R.range(-.45f, .45f), std::max(l.y, 1.2f) + .25f, clampf(l.z, -2.f, 2.f) + R.range(-.7f, .7f)}; cars::hurt(c, P * o, norm(rot(P.q, {R.range(-.45f, .45f), -1, R.range(-.6f, .6f)})), std::min(6000.f, 300 + e * .12f), f.by); } /* and the roof goes in along the trunk */ u32 i; if (auto* full = cars::fullOf(c, &i); full && !full->K->open) { V3 along = rot(conj(P.q), rot(D[f.slot].at.q, {0, 1, 0})); f32 deep = clampf(.18f + .30f * std::sqrt(e / 60000), .18f, .5f); auto& B = full->K->box; for (int n = -1; n <= 1; n++) { V3 o = l + along * (n * .65f); if (std::abs(o.x) > B.x || o.z < B.z0 || o.z > B.z1) continue; o.y = o.z >= std::min(B.roof0, B.roof1) && o.z <= std::max(B.roof0, B.roof1) ? B.top : B.hood; cars::dent(i, o, {0, -1, 0}, deep * (n ? .75f : 1), .85f); } } hear("crash_l", at, clampf(std::pow(e / 60000, .2f), .5f, 1.4f)); ev::send(Noise{c, at, 260, Noise::Metal}); fx::burst({fx::Glass, at, {0, 1, 0}, 1}); }
// what it meets on its way. Thin trunks break where they are hit, thick ones shake and let it slide off. True: its upper part has come down on something
bool meets(Fall& f, Down& d, V3 v, V3 w, V3 com) {
    bool rests = false; for (auto& q : phys::touches()) { bool a = q.a == d.body, b = q.b == d.body; if (!a && !b) continue; Id o = phys::owner(a ? q.b : q.a); if (kindOf(o) == Kind::Car && !marked(f, o.v)) onCar(f, o, q.at, sq(q.impulse) / (2 * std::min(f.mass, 1500.f))); if (kindOf(o) != Kind::Tree) { rests |= q.impulse > 60 && len(flat(q.at - f.hinge_)) > d.H * .4f && kindOf(o) != Kind::Robot && kindOf(o) != Kind::Person && kindOf(o) != Kind::Player; continue; } u32 id = o.v & 0xfffffff; if (id == d.tree || id >= treeCount()) continue; auto& n = treeOf_(id); if (!n.standing) continue; V3 s = v + cross(w, q.at - com); f32 sp = len(s); if (sp < 1) continue; f32 h = q.at.y - n.p.y, lever = clampf(len(q.at - f.hinge_) / d.H, .3f, 1), e = .5f * f.mass / (3 * lever * lever) * sq(sp), r = thickAt(n, h);
        if (marked(f, o.v)) continue; for (int k = 0; k < 2; k++) fx::burst({fx::Leaves, q.at + V3{0, 1.f + 2 * k, 0}, {0, -1, 0}, 2}); if (sp > 3) dropBough(id, q.at + V3{0, 1.5f, 0}, s * .35f, std::min(3.2f, n.height * .18f)); if (sp > 5) dropBough(d.tree, q.at, s * .5f, std::min(2.6f, d.H * .15f)); fx::burst({fx::Splinters, q.at, dot(q.normal, s) > 0 ? q.normal * -1.f : q.normal, .8f, 0, {}, (u32)phys::Mat::WoodLive}); rub(q.at, 2, 1); hear("tree_crack", q.at, clampf(.35f + sp * .05f, .4f, 1), R.range(1.1f, 1.35f));
        if (e > 2.2e7f * r * r * r && r < thickAt(treeOf_(d.tree), d.H * lever * .8f) * 1.1f + .02f) fell(id, flat(s) * n.radius * 300.f, clampf(h, .6f, std::min(6.f, n.height * .55f)), f.by); } return rests;
}
struct Came { V3 a, b; f32 r; f64 when; }; Came came[FALLS]{}; u32 cames = 0;
void down(Fall& f, Down& d, V3 com) { // it hits the ground
    auto& t = treeOf_(d.tree); f.landed = 0; f32 big = clampf(std::pow(f.mass / 400, .2f), .45f, 1.7f); f32 lo = hangs(d.plant); V3 a = d.at * stem(d.plant, d.H, d.cut), tip = d.at * stem(d.plant, d.H, d.H * .9f); /* the boughs give a little more spring than a pole */ hear("tree_land", com, big, clampf(1.15f - .15f * big, .85f, 1.15f)); if (f.mass > 150) hear("body_l", com, .8f * big, .7f);
    came[cames++ % FALLS] = {a, tip, t.radius, W.time};
    ev::send(Noise{f.by, com, 380 * big, Noise::Fall}); ev::send(Noise{f.by, tip, 95, Noise::Fall}); ev::send(Noise{f.by, mix(a, tip, .3f), 95, Noise::Fall}); f32 me = dist(player::me().p, com); if (me < 30) { f32 k = clampf(big * (1 - me / 30)); plat::rumble({k * .8f, k * .35f, 0, 0}); quake = {std::max(quake.t < .8f ? quake.k : 0.f, k), 0}; }
    for (u32 i = 0; i < 6; i++) { V3 p = d.at * stem(d.plant, d.H, mix(d.cut + .5f, d.H * .85f, (i + .5f) / 6)); p.y = ground(p) + .25f; V3 out{-f.dir.z, .35f, f.dir.x}; if (i & 1) out.x = -out.x, out.z = -out.z; /* the crown pushes the air out to both sides, and with it dry earth and leaves: a bank that stands for seconds, paler than the floor it comes from */ fx::burst({fx::Dust, p, norm(out), 1.3f + 1.0f * big, 7, {.54f, .47f, .37f, 1}, 0, 4.5f}); fx::burst({fx::Leaves, p, {0, 1, 0}, 1.6f + 1.6f * big}); }
    for (u32 i = 0, n = 2 + u32(std::min(5.f, t.height * .2f)); i < n; i++) { V3 p = d.at * stem(d.plant, d.H, R.range(std::max(lo, d.H * .35f), d.H * .92f)); p.y = std::max(p.y, ground(p)) + .7f; dropBough(d.tree, p, V3{R.range(-2.2f, 2.2f), R.range(1.5f, 4.f), R.range(-2.2f, 2.2f)} * (.7f + .3f * big), std::min(3.f, d.H * R.range(.08f, .16f))); }
    for (f32 y = lo; y < d.H; y += 2.2f) { V3 p = d.at * stem(d.plant, d.H, y); p.y = std::max(p.y, ground(p) + .6f); fx::burst({fx::Leaves, p, {0, 1, 0}, 1.6f + t.crown * .4f, 0, t.evergreen ? V4{.075f, .115f, .045f, 1} : V4{}}); if (y > lo + 1) hear("branch", p, .8f, R.range(.7f, 1.1f), R.range(0, .25f)); }
    phys::grip(d.body, .75f);
}
void fallStep(Fall& f, f32 dt) {
    auto& d = D[f.slot]; if (!phys::alive(d.body)) { d.body = {}; layThere(f.slot, f.dir); f.on = false; return; } f.age += dt; d.at = phys::pose(d.body); auto& t = treeOf_(d.tree); V3 v = phys::vel(d.body), w = phys::spin(d.body); V3 foot = d.at * stem(d.plant, d.H, d.cut), tip = d.at * stem(d.plant, d.H, d.H * .92f), com = d.at * stem(d.plant, d.H, d.cut + (d.H - d.cut) * .41f), up = norm(tip - foot, {0, 1, 0}); f32 angle = std::acos(clampf(up.y, -1, 1)), W0 = len(w);
    phys::trunksNear(foot, tip); d.sway = mix(1, .12f, smooth(.05f, 1.1f, angle)); if (angle > .6f) under(d, d.at * stem(d.plant, d.H, d.H) - d.at.p, .15f);
    // air in the crown; after it has touched down its boughs hold it: it does not roll like a pipe
    f32 air = (t.evergreen ? .30f : .16f) * std::min(1.6f, t.crown / 2.5f); V3 w1 = w * (1 / (1 + air * W0 * dt)), v1 = v * (f.landed >= 0 ? 1 / (1 + 1.6f * dt) : 1); if (f.landed >= 0 || d.state == 2) w1 -= up * (dot(w1, up) * clampf(7 * dt)); if (f.landed >= 0) w1 *= 1 / (1 + 1.2f * dt);
    // what still holds at the cut creaks, then tears
    if (d.state == 1) { if ((f.creak -= dt) < 0) { f.creak = R.range(.5f, .9f); hear(angle > .25f ? "creak_big" : "trunk_creak", foot, clampf(.5f + angle, .5f, 1.2f), clampf(1.2f - t.radius, .75f, 1.15f)); } if (!f.cracked && angle > .5f) { f.cracked = true; fx::burst({fx::Splinters, f.hinge_, up, .6f + t.radius * 2, 0, {}, (u32)phys::Mat::WoodLive}); hear("tree_crack", foot, 1, R.range(.9f, 1.1f)); }
        if (angle > f.tear || !phys::alive(f.hinge)) { phys::drop(f.hinge); d.state = 2; } }
    if (d.state == 2 && !f.stump && (dist(foot, f.hinge_) > d.rim * 1.6f || f.age > 6 || f.landed > .4f)) { f.stump = true; phys::treeCut(d.tree, d.cut, true); }
    // hangs in a neighbour: first it is pushed aside, then the neighbour's boughs give way
    if (f.landed < 0 && f.age > 2.5f && W0 < .12f && len(v) < .5f) { f.hung += dt; if (f.hung > .5f && f.hung < 1.6f) { V3 side = cross({0, 1, 0}, flat(up)); f32 q = hash32(d.tree) & 1 ? 1.f : -1.f; w1 += (cross(up, side * q) * .35f + cross(up, V3{0, -1, 0}) * .5f) * dt * 3.f; } if (f.hung > 1.6f && !f.soft) { f.soft = true; phys::drop(f.hinge); d.state = 2; phys::passTrunks(d.body); fx::burst({fx::Leaves, mix(foot, tip, .7f), {0, -1, 0}, 3}); hear("branch", mix(foot, tip, .7f), 1.2f, .8f); } }
    if (dist2(w, w1) + dist2(v, v1) > 1e-10f) phys::setVel(d.body, v1, w1); bool rests = meets(f, d, v, w, com); if (f.landed < 1.5f) crush(f, d, v, w, com);
    if (f.landed < 0) { u32 low = 0; for (f32 y : {.55f, .7f, .85f}) { V3 p = d.at * stem(d.plant, d.H, d.H * y); low += p.y - ground(p) < std::max(.34f, t.crown * .1f) + .22f; } if ((low || rests) && angle > .7f) down(f, d, com); } else f.landed += dt;
    f.still = len(v) < .16f && W0 < .06f ? f.still + dt : 0; if ((f.landed > .8f && f.still > .4f) || f.landed > 9 || f.age > 25) { if (!f.stump) phys::treeCut(d.tree, d.cut, true); if (phys::alive(f.hinge)) phys::drop(f.hinge); lay(f.slot, false); for (auto& k : kept) if (k.id == d.tree) k.rest = d.at, k.lies = true; f.on = false; }
}
} // namespace

f32 stemThick(const Tree& t, f32 y) { return std::max(.018f, t.radius * (1 - .86f * clampf(y / t.height))); }
V3 stemAt(const Plant& p, f32 H, f32 y) { f32 a = ((p.a >> 16) & 255) / 255.f * .6109f, bow = (p.b & 255) / 255.f, k = clampf(y / H); V3 l = leanDir(p); f32 off = std::sin(a) * y + bow * H * .33f * k * k; return {l.x * off, y * std::cos(a) - bow * H * .06f * k * k * k, l.z * off}; }
Down* logAt(u32 id, V3 at) { Down* best = nullptr; f32 b = 1.2f; for (auto& d : D) if ((d.state == 3 || d.state == 4) && d.tree == id) { V3 q = inverse(d.at) * at; f32 y = clampf(q.y, d.cut, std::min(d.top, d.H)), l = dist(q, stem(d.plant, d.H, y)); if (l < b) b = l, best = &d; } return best; }
void cleanCut(u32 id) { auto& w = wood(); u32 f = u32(Torn) << 16; w.plants[id].c &= ~f; w.dirty.push_back(id); for (u32 i = 0; i < DOWNS; i++) if (D[i].state && D[i].tree == id) D[i].plant.c &= ~f, changed.push_back(i); }
// a trunk that lies there breaks again: two pieces, both roll free
bool breakLog(Down& d, f32 y, V3 dir, bool torn, Id by) {
    if (d.state != 3 || y < d.cut + .45f || y > std::min({d.top, d.H * .86f, 25.f}) - .45f) return false; u32 s = u32(&d - D); auto& t = treeOf_(d.tree); y = std::round(y * 10) / 10; V3 at = d.at * stem(d.plant, d.H, y); unlay(s); u32 f = u32(Torn) << 16; Down e = d; e.cut = y; e.rim = thickAt(t, y); e.plant.c = (e.plant.c & ~(0x0000ff00u | f)) | (u32)std::lround(y * 10) << 8 | (torn ? f : 0); e.body = {}; e.seen = false; d.top = y; d.state = 4; d.age = d.calm = 0; e.state = 4; e.age = e.calm = 0; u32 n = freeSlot(); D[n] = e; changed.push_back(s); changed.push_back(n);
    V3 axis = norm(d.at * stem(d.plant, d.H, y + .5f) - at), side = norm(cross({0, 1, 0}, axis), {1, 0, 0}); f32 q = dot(side, dir) < 0 ? -1.f : 1.f; bodyOf(D[s], true, side * (q * .5f) + V3{0, .7f, 0} + flat(dir) * .4f, side * -.7f); bodyOf(D[n], true, side * (q * .7f) + V3{0, .9f, 0} + flat(dir) * .5f, side * .8f);
    for (u32 k : {s, n}) if (!D[k].body) lay(k, true); fx::burst({fx::Splinters, at, {0, 1, 0}, 1.4f + t.radius * 4, 0, {}, (u32)phys::Mat::WoodLive}); fx::burst({fx::Dust, at, {0, 1, 0}, 1}); hear("tree_crack", at, 1, R.range(1.05f, 1.25f)); ev::send(Noise{by, at, 150, Noise::Wood}); return true;
}
void dropBough(u32 id, V3 at, V3 vel, f32 size) {
    auto& t = treeOf_(id); if (size < .5f || t.height < 2 || dist2(at, player::me().p) > sq(90.f)) return; u32 n = 0, old = NONE; for (u32 i = 0; i < DOWNS; i++) if (D[i].bough) { n++; if (D[i].state == 6 && (old == NONE || D[i].born < D[old].born)) old = i; } u32 s = NONE; if (n >= BOUGHS) s = old; else for (u32 i = 0; i < DOWNS && s == NONE; i++) if (!D[i].state) s = i; if (s == NONE) return;
    auto& d = D[s]; d = {}; d.tree = id; d.bough = true; d.state = 5; d.born = W.time; d.plant = wood().plants[id]; f32 k = size / t.height; d.plant.s *= k; d.H = size; d.rim = std::max(.012f, t.radius * k); d.plant.c = (d.plant.c & 0xff0000ffu) | u32(Torn) << 16; d.plant.a = (d.plant.a & 0x0000ff00u) | R.below(256); d.plant.b = (d.plant.b & ~0xffu) | 60; f32 a = R.f() * TAU; d.at = {at, norm(fromTo({0, 1, 0}, norm(V3{std::cos(a), R.range(-.2f, .8f), std::sin(a)})))}; d.shown = d.at; d.vel = vel; d.spin = V3{R.range(-1, 1), R.range(-.6f, .6f), R.range(-1, 1)} * 2.6f; d.sway = .8f; d.g[0] = d.g[1] = d.g[2] = d.g[3] = -1e3f; changed.push_back(s);
}
Down* downs() { return D; } std::vector<u32>& downsChanged() { return changed; }
bool comingDown(V3 p, V3& aside) { for (auto& f : F) if (f.on && f.landed < 0) { auto& d = D[f.slot]; V3 l = flat(p - f.hinge_), up = rot(d.at.q, {0, 1, 0}); f32 along = dot(l, f.dir), side = dot(l, V3{-f.dir.z, 0, f.dir.x}); if (along < .5f || along > d.H || std::abs(side) > 1.5f + treeOf_(d.tree).crown * .25f || std::acos(clampf(up.y, -1, 1)) < .38f) continue; aside = V3{-f.dir.z, 0, f.dir.x} * (side < 0 ? -1.f : 1.f); return true; } return false; }
bool fellOn(V3 p, f32 r) { for (u32 i = 0; i < std::min(cames, FALLS); i++) { auto& c = came[i]; f32 k; f64 t = W.time - c.when; if (t >= 0 && t < 1.5 * W.dt && nearSeg({c.a.x, 0, c.a.z}, {c.b.x, 0, c.b.z}, {p.x, 0, p.z}, k) < r + c.r) return true; } return false; }
u32 falling() { u32 n = waits; for (auto& f : F) n += f.on; return n; }
bool lies(u32 id, V3& foot, V3& tip) { for (auto& d : D) if (d.state == 3 && d.tree == id) { foot = d.at * stem(d.plant, d.H, d.cut); tip = d.at * stem(d.plant, d.H, d.H); return true; } return false; }
bool begun(u32 id, V3 push, f32 at, Id by) { u32 n = 0; for (auto& f : F) n += f.on; if (n >= FALLS) { for (u32 i = 0; i < waits; i++) if (W_[i].id == id) return false; if (waits < WAITS) { W_[waits++] = {id, push, at, by}; return false; } } start_(id, push, at, by); return true; }
void fellStart() { cames = 0; quake = {}; biteStart();
    if (changed.capacity() < 1024) changed.reserve(1024); if (kept.capacity() < 2048) kept.reserve(2048); auto& w = wood(); for (auto& k : kept) { treeOf_(k.id).standing = true; w.plants[k.id].c = (w.plants[k.id].c & ~0x00ffff00u) | 255u << 8; w.dirty.push_back(k.id); } kept.clear(); for (auto& d : D) d = {}; for (auto& f : F) f = {}; waits = 0; lyingN = 0; R = Rng(W.seed * 31 + 7); woodAsItWas();
}
void fellStep() {
    f32 dt = W.dt; crownStep(); for (u32 i = 0; i < DOWNS; i++) if (D[i].state == 4) rollStep(i, dt); else if (D[i].state == 5) boughStep(D[i], dt);
    if (quake.t < .7f) { f32 e = std::exp(-quake.t * 5) * quake.k; player::kick(.016f * e * std::sin(quake.t * 62), .010f * e * std::sin(quake.t * 47 + 1), 0); quake.t += dt; }
    u32 n = 0; for (auto& f : F) if (f.on) { fallStep(f, dt); n += f.on; } while (waits && n < FALLS) { Wait q = W_[0]; for (u32 i = 1; i < waits; i++) W_[i - 1] = W_[i]; waits--; if (treeOf_(q.id).standing) { start_(q.id, q.push, q.at, q.by); n++; } }
#ifndef _WIN32
    // for pictures on our test machines: --fell=x,z,dx,dz,how many (nearest first; -3: three that lie there already); a new value fells again
    // pictures of trunks that were hit: --bite=x,z,NAME,n: the nearest tree gets n hits at breast height from where the player stands (a gun's name, axe or saw; log: the trunk that lies there is broken); test machines only
    static std::string bit_; if (std::string o = plat::option("bite"); o != bit_ && W.time > .8) { bit_ = o; f32 x = 0, z = 0; char name[24] = ""; int n = 1; if (sscanf(o.c_str(), "%f,%f,%23[^,],%d", &x, &z, name, &n) >= 3) { if (!strcmp(name, "log")) for (auto& d : D) if (d.state == 3 && !d.bough && sq(d.at.p.x - x) + sq(d.at.p.z - z) < 36) { V3 at = d.at * stem(d.plant, d.H, mix(d.cut, d.H, .3f)); for (int i = 0; i < n && d.state == 3; i++) bite(d.tree, at, {0, -1, 0}, .3f, false, W.player); return; } std::vector<Tree> v; near({x, 0, z}, 6, v); const Tree* t = nullptr; for (auto& q : v) if (q.height > 4 && (!t || sq(q.p.x - x) + sq(q.p.z - z) < sq(t->p.x - x) + sq(t->p.z - z))) t = &q; if (t) { Tree q = *t; bool axe = !strcmp(name, "axe"), saw = !strcmp(name, "saw"); const guns::Spec* g = axe || saw ? nullptr : guns::find(name); V3 e = player::eyes().p, d = norm(flat(q.p - e)), a = q.p + V3{0, 1.2f, 0}; for (int i = 0; i < n; i++) { V3 at = a - d * q.radius + V3{R.range(-.4f, .4f) * q.radius, axe || saw ? 0 : R.range(-.05f, .05f), 0}; bite(q.id, at, d, saw ? .05f : axe ? blowWork(600) : g ? shotWork(u32(g - guns::all().data()), 2500) : .1f, axe || saw, W.player); } LOG("bite: tree %u radius %.2f, %.0f %% through", q.id, q.radius, 100 * bitten(q.id, 1.2f)); } } }
    static std::string did; if (std::string o = plat::option("fell"); o != did && W.time > .5) { did = o; f32 x = 0, z = 0, dx = 1, dz = 0; int many = 1; if (sscanf(o.c_str(), "%f,%f,%f,%f,%d", &x, &z, &dx, &dz, &many) >= 2) { bool lying = many < 0; many = std::abs(many); std::vector<Tree> v; near({x, 0, z}, 14, v); std::sort(v.begin(), v.end(), [&](auto& a, auto& b) { return sq(a.p.x - x) + sq(a.p.z - z) < sq(b.p.x - x) + sq(b.p.z - z); }); for (auto& t : v) if (many > 0 && t.height > 8) { LOG("fell: tree %u, kind %u, %.1f m, radius %.2f at (%.1f %.1f %.1f)", t.id, t.kind, t.height, t.radius, t.p.x, t.p.y, t.p.z); many--; if (!lying) { fell(t.id, {dx, 0, dz}, .5f); continue; } f32 at = .5f; u32 q = cutOff(t.id, at); V3 dir = norm(V3{dx, 0, dz}); layThere(q, dir); phys::treeCut(t.id, at, true); kept.push_back({t.id, dir, at, D[q].at, true}); } } }
#endif
}
void fellSave(Out& o) { o.put((u32)kept.size()); for (auto& k : kept) o.put(k); }
void fellLoad(In& in) { u32 n = in.get<u32>(); for (u32 i = 0; i < n && !in.bad; i++) { auto k = in.get<Kept>(); if (in.bad || k.id >= treeCount() || !treeOf_(k.id).standing || !isNumber(k.rest.p.x + k.rest.p.y + k.rest.p.z)) continue; f32 at = k.at; u32 s = cutOff(k.id, at); if (k.lies) { D[s].at = D[s].shown = k.rest; lay(s, true); } else layThere(s, norm(flat(k.push), {1, 0, 0})); phys::treeCut(k.id, at, true); kept.push_back({k.id, k.push, at, D[s].at, true}); } }
bool fellHides(V3 a, V3 b) { // does a trunk that lies stand in the line from a to b
    if (!lyingN) return false; f32 dx = b.x - a.x, dz = b.z - a.z; for (u32 i = 0; i < lyingN; i++) { auto& l = segs[i]; f32 ex = l.b.x - l.a.x, ez = l.b.z - l.a.z, det = dx * ez - dz * ex; if (std::abs(det) < 1e-4f) continue; f32 px = l.a.x - a.x, pz = l.a.z - a.z, s = (px * ez - pz * ex) / det, u = (px * dz - pz * dx) / det; if (s < 0 || s > 1 || u < 0 || u > 1) continue; if (std::abs(a.y + (b.y - a.y) * s - mix(l.a.y, l.b.y, u)) < l.r) return true; } return false;
}
}
