// What goes off, burns, saws, hits and jams. An explosion is one event; who is hurt and what breaks is decided by those who own it. Game abstractions only: how strong, how far, how long.
#include "../deep/deep.h"
#include "own.h"
namespace guns {
using phys::Mat;
std::vector<Charge> charge; std::vector<Flare> flares; static u32 nextCharge; static Id lastBlast; static f32 toolNoise, toolTick;
struct Later { V3 at; f32 kg, fire, wait; Id by; }; static std::vector<Later> later; struct Cut { u32 tree; f32 share, age; }; static std::vector<Cut> cuts; struct Cloud { V3 at; f32 t; }; static std::vector<Cloud> clouds;
const std::vector<Charge>& charges() { return charge; }
void noise(V3 at, f32 loud, Noise::What w, Id by) { if (loud > 2) ev::send(Noise{by, at, loud, w}); }
void sound(std::string_view name, V3 at, f32 gain, f32 pitch, bool head) { snd::Play p; p.at = at; p.gain = gain; p.pitch = pitch; p.inHead = head; snd::play(name, p); }
void blastStart() { charge.clear(); charge.reserve(MostCharges); flares.clear(); flares.reserve(16); later.clear(); later.reserve(32); cuts.clear(); cuts.reserve(64); clouds.clear(); clouds.reserve(16); nextCharge = 1; toolNoise = toolTick = 0; }
void blastSave(Out& o) { o.put(nextCharge); o.all(charge); o.all(flares); o.all(later); o.all(cuts); o.all(clouds); o.put(toolNoise); o.put(toolTick); }
void blastLoad(In& i) { nextCharge = i.get<u32>(); i.all(charge); i.all(flares); i.all(later); i.all(cuts); i.all(clouds); toolNoise = i.get<f32>(); toolTick = i.get<f32>(); if (charge.size() > MostCharges) charge.resize(MostCharges); if (flares.size() > 16) flares.resize(16); }

void explode(V3 at, f32 kg, f32 fire, Id by) {
    ev::send(Blast{by, at, kg, fire}); f32 reach = 1.5f * std::cbrt(std::max(.01f, kg));
    for (auto& c : charge) if (c.kg > 0 && dist(c.at, at) < reach && dist(c.at, at) > .001f) { if (later.size() < 32) later.push_back({c.at, c.kg, 0, .04f + .06f * rng.f(), c.by}); c.kg = 0; }   // one sets off the next
    // splinters: what was nearest flies; six to twenty rounds of the pool, none beyond 30 m matter
    u32 n = kg < .1f ? 0 : std::min(20u, 6 + u32(kg * 10)); for (u32 i = 0; i < n; i++) { if (bulletCount > MostBullets - 40) break; f32 z = rng.range(-.25f, 1), a = rng.f() * TAU, r = std::sqrt(std::max(0.f, 1 - z * z)); V3 d{r * std::cos(a), z, r * std::sin(a)}; Bullet& b = *launch(); b.p = at + d * .15f; b.v = d * rng.range(280, 620); b.k = .035f; b.gram = rng.range(.4f, 1.4f); b.bore = 5; b.by = by; b.fly = Fly::Splinter; b.gun = 0; }
}
static void smokeAt(V3 at, f32 secs, Id by) { fx::burst({fx::SmokeScreen, at, {0, 1, 0}, 6, 0, {.80f, .80f, .78f, 1}, 0, secs}); noise(at, 22, Noise::Machine, by); sound("gas_leak", at, .8f); if (clouds.size() < 16) clouds.push_back({at, secs}); }
void burst(Bullet& b, V3 at, V3 n) {
    if (b.fly == Fly::Thrown) switch (b.what) {
        case Frag: explode(at, .22f, .05f, b.by); return; case SmokeCan: smokeAt(at, 40, b.by); return; case FireBottle: ev::send(Broke{{}, at, (u32)Mat::Glass, .3f, b.by}); matter::ignite(at, 1.7f, 1); fx::burst({fx::Flame, at, n, 1.8f, 0, {}, 0, 6}); noise(at, 32, Noise::Glass, b.by); sound("break_glass_s_1", at); return;
        case FlashCan: { ev::send(Flash{b.by, at, 1}); ev::send(Noise{b.by, at, 420, Noise::Blast}); fx::burst({fx::Blast, at, n, .5f}); draw::flash({at, 60, {90000, 90000, 88000}, .1f}, .09f); sound("blast_s_1", at, 1.2f, 1.3f);
            V3 e = player::eyes().p; f32 d = dist(e, at); if (d < 22 && phys::clear(at, e, W.player)) { f32 k = clampf(1.25f - d / 18), face = clampf(dot(rot(player::eyes().q, {0, 0, -1}), norm(at - e)) * .7f + .45f); auto& s = player::write(); s.dazed = std::max(s.dazed, k * face); s.deaf = std::max(s.deaf, k); }
            for (auto& m : robots::all()) if (dist(m.p, at) < 14 && phys::clear(at, m.p + V3{0, .6f, 0}, m.id)) robots::jam(m.id, 4); mind::frighten(at, .5f, 14); return; }
        default: return; }
    if (b.smoke > 0) smokeAt(at, b.smoke, b.by); if (b.star > 0) { if (flares.size() < 16) flares.push_back({at + n * .1f, {0, 1.2f, 0}, b.star}); sound("flare_strike", at); if (b.fire > 0 && b.age < .85f) matter::ignite(at, .5f, b.fire); } if (b.blast > 0) explode(at, b.blast, b.fire, b.by);
}

// ---------------------------------------------------------------- behind the tube
void vent(V3 from, V3 dir, f32 far_, Id by) {
    V3 p = from - dir * .9f, back = -dir; f32 room = far_; if (auto h = ask.ray(from - dir * .3f, from - dir * (far_ + .9f), phys::World | phys::Moving, by)) room = std::max(.15f, h.dist - .6f); else { V3 g, gn; Mat gm; if (ask.ground(p, p + back * far_, g, gn, gm)) room = std::max(1.f, dist(g, p)); }
    fx::burst({fx::Muzzle, p, back, 1.5f}); fx::burst({fx::Exhaust, p, back, 2.2f}); draw::flash({p + back, 24, {1500, 900, 380}, .3f}, .12f);
    auto reach = [&](V3 q) { V3 d = q - p; f32 l = len(d); return l < std::min(far_, room + .6f) && dot(d, back) > .8f * l ? 1 - l / far_ : 0.f; };
    for (auto& m : mind::men()) if (f32 k = reach(m.p + V3{0, 1.1f, 0}); k > 0 && m.id != by) mind::hurt(m.id, -1, 300 + 1800 * k, m.p + V3{0, 1.1f, 0}, back, by); for (auto& m : robots::all()) if (f32 k = reach(m.p + V3{0, .6f, 0}); k > 0) { robots::push(m.id, back * (90 * k)); robots::hurt(m.id, 0, 900 * k, m.p, back, by); }
    if (by == W.player && room < 3.4f) { f32 k = 1 - room / 3.4f; player::blast(p + back * (room * .5f), .02f + .09f * k); }   // the wall behind you gives it back
    if (!deep::under(p) && land::spot(p.x, p.z).kind == land::Leaves && W.weather.wetness < .3f && p.y - land::height(p.x, p.z) < 2.4f && rng.chance(.55f)) { V3 q = p + back * std::min(room, 2.2f); q.y = land::height(q.x, q.z); matter::ignite(q, .4f, .4f); }
}

// ---------------------------------------------------------------- charges and mines
void place(V3 at, V3 n, f32 kg, f32 fuse, Id on, Id by) { if (charge.size() >= MostCharges) return; { Charge c{}; c.id = makeId(Kind::Device, 60000 + nextCharge % 5000); c.at = at; c.kg = kg; c.fuse = fuse; c.on = on; c.n = norm(n, {0, 1, 0}); c.by = by; charge.push_back(c); } nextCharge++; sound("tape", at); noise(at, 5, Noise::Tool, by); }
void mine(V3 at, V3 n, f32 kg, f32 r, Id by) { place(at, n, kg, -1, {}, by); if (!charge.empty()) charge.back().step = r; }
static void go(Charge& c) { if (c.kg <= 0) return; f32 kg = c.kg; V3 at = c.at + c.n * .06f; c.kg = 0; if (auto h = ask.ray(at, c.at - c.n * .35f, phys::World | phys::Moving, {})) { Bullet b; b.by = c.by; b.gun = 0; Meets m; m.what = Meets::Solid; m.at = h.at; m.n = h.normal; m.on = h.owner; m.body = h.body; m.part = h.part; m.bone = (i32)h.part; m.mat = h.mat; Bullet q = b; q.v = {200, 0, 0}; give(m, -c.n, 40000 * kg, .2f, q); } explode(at, kg, .15f, c.by); }
void fireCharges(Id by) { f32 wait = 0; for (auto& c : charge) if (c.kg > 0 && c.step <= 0 && c.by == by && c.fuse < 0) { c.fuse = wait; wait += .045f; } }
static void chargesStep(f32 dt) {
    for (auto& c : charge) { if (c.kg <= 0) continue; c.age += dt; if (c.on) { Pose q; bool there = carrier(c.on, -1, q); if (there && !c.rides) { Pose in = inverse(q); c.local = in * c.at; c.turn = rot(in.q, c.n); c.rides = true; } else if (there) { c.at = q * c.local; c.n = rot(q.q, c.turn); } }
        if (c.fuse >= 0 && (c.fuse -= dt) <= 0) { go(c); continue; } if (c.step > 0 && c.age > 3) { bool hit = player::me().ground && dist(player::me().p, c.at) < c.step; for (auto& m : mind::men()) hit |= m.alive && !m.down && dist(m.p, c.at) < c.step; for (auto& m : robots::all()) hit |= m.type != robots::Type::Bird && m.type != robots::Type::Hunter && m.type != robots::Type::Thread && dist(m.p, c.at) < c.step; for (auto& k : cars::all()) hit |= dist(k.at.p, c.at) < 1.6f && len2(phys::vel(k.body)) > .3f; if (hit) go(c); } }
    size_t k = 0; for (size_t i = 0; i < charge.size(); i++) if (charge[i].kg > 0) charge[k++] = charge[i]; charge.resize(k);
    for (size_t i = 0; i < later.size();) if ((later[i].wait -= dt) <= 0) { Later l = later[i]; later[i] = later.back(); later.pop_back(); explode(l.at, l.kg, l.fire, l.by); } else i++;
}

// ---------------------------------------------------------------- the left hand throws
void toss(Id by, V3 from, V3 vel, Thrown what) { Bullet& b = *launch(); b.p = from; b.v = vel; b.fly = Fly::Thrown; b.what = what; b.k = .004f; b.gram = what == Stone ? 180.f : what == FireBottle ? 600.f : 400.f; b.bore = 60; b.by = by; b.gun = 0; b.fuse = what == Frag ? 3.6f : what == FlashCan ? 1.7f : what == SmokeCan ? 2.2f : 1e9f; b.wound = .3f; }
u32 arc(V3 p, V3 v, V3* out, u32 most) { u32 n = 0; if (most) out[n++] = p; for (int i = 0; i < 240 && n < most; i++) { V3 q = p + v * (1 / 30.f); v += (V3{0, -9.81f, 0} - v * (.004f * len(v))) * (1 / 30.f); V3 g, gn; Mat gm; if (auto h = ask.ray(p, q, phys::World | phys::Moving, W.player)) { out[n++] = h.at; break; } if (ask.ground(p, q, g, gn, gm)) { out[n++] = g; break; } p = q; if (i % 3 == 2) out[n++] = p; } return n; }

// ---------------------------------------------------------------- trees that are being cut
bool sawTree(u32 id, f32 share, V3 dir, f32 height, Id by) { const forest::Tree& t = forest::tree(id); if (!t.standing) return false; Cut* c = nullptr; for (auto& x : cuts) if (x.tree == id) c = &x; if (!c) { if (cuts.size() == 64) cuts.erase(cuts.begin()); cuts.push_back({id, 0, 0}); c = &cuts.back(); } f32 thick = std::max(.05f, t.radius * 2); c->share += share / (thick * thick); c->age = 0; if (c->share < .72f) return false; forest::fell(id, flat(dir) * 1.5f, height); ev::send(Broke{makeId(Kind::Tree, id & 0xffff, id >> 16), t.p, (u32)Mat::WoodLive, 600 * thick * thick * t.height, by}); noise(t.p, 260, Noise::Wood, by); c->share = -9; return true; }

// ---------------------------------------------------------------- tools
static Meets reach(V3 from, V3 dir, f32 far_, f32 r, Id by, bool folk = true) {
    Meets m; V3 z = from + dir * far_; auto take = [&](const phys::RayHit& h) { if (!h || h.dist >= m.t || kindOf(h.owner) == Kind::Person || kindOf(h.owner) == Kind::Player) return; m.t = h.dist; m.at = h.at; m.n = h.normal; m.on = h.owner; m.body = h.body; m.part = h.part; m.bone = (i32)h.part; m.mat = h.mat; m.what = kindOf(h.owner) == Kind::Tree ? Meets::Trunk : Meets::Solid; if (m.what == Meets::Trunk) m.tree = h.owner.v & 0xfffffff; };
    take(ask.ray(from, z, phys::World | phys::Moving | phys::Small, by)); take(ask.ray(from, z, phys::People, by)); if (!m.what && r > 0) { take(phys::sweep(from, z, r, phys::World | phys::Moving, by)); take(phys::sweep(from, z, r, phys::People, by)); } V3 g, gn{0, 1, 0}; Mat gm = Mat::Earth; if (ask.ground(from, z, g, gn, gm) && dist(from, g) < m.t) { m = {}; m.t = dist(from, g); m.at = g; m.n = gn; m.mat = gm; m.what = Meets::Ground; }
    static std::vector<forest::Tree> near_; if (near_.capacity() < 256) near_.reserve(256); ask.trees(from + dir * (far_ * .5f), far_ + 1, near_); for (auto& t : near_) { if (!t.standing) continue; f32 k, off, chord; if (rng.s && [&] { V3 a = t.p, b = t.p + V3{0, t.height * .5f, 0}; V3 u = b - a, w = from - a; f32 uu = dot(u, u), ud = dot(u, dir), uw = dot(u, w), dw = dot(dir, w), den = uu - ud * ud, s = den > 1e-6f ? clampf((uw - ud * dw) / den) : 0; f32 tt = clampf(ud * s - dw, 0, far_); f32 q = dist(from + dir * tt, a + u * clampf((uw + ud * tt) / uu)); k = tt; off = q; chord = 0; return q < t.radius + r; }() && k - t.radius < m.t) { m = {}; m.t = std::max(0.f, k - t.radius); m.at = from + dir * m.t; m.n = norm(flat(m.at - t.p)); m.mat = Mat::WoodLive; m.on = makeId(Kind::Tree, t.id & 0xffff, t.id >> 16); m.tree = t.id; m.bone = 0; m.what = Meets::Trunk; (void)off; (void)chord; } }
    if (folk) { for (auto& w : mind::men()) if (w.id != by) { Figure f{w.p, w.yaw, 1.78f, w.down || !w.alive ? 2.f : 0}; if (figure(f, from, dir, far_, r, m)) { m.on = w.id; m.body = {}; m.tree = 0; } } for (auto& q : robots::all()) if (!m.what) { V3 c = q.p + V3{0, .6f, 0} - from; f32 t = clampf(dot(c, dir), 0, far_); if (dist(dir * t, c) < .45f + r) { m.t = t; m.at = from + dir * t; m.n = -dir; m.on = q.id; m.mat = Mat::Metal; m.what = Meets::Solid; m.bone = 0; } } }
    return m;
}
f32 blow(const Spec& s, V3 from, V3 dir, Id by) { // the head of the tool arrives
    f32 J = s.tool == Tool::Swing ? s.joule : 60 + 22 * std::min(6.f, s.kg); Meets m = reach(from, dir, s.tool == Tool::Swing ? .9f + s.length * .8f : 1.25f, .10f, by); if (!m.what) { sound("cloth_m", from, .5f); return 0; } Bullet b; b.by = by; b.gun = 0; b.v = dir * 12.f; b.bore = 40;
    if (m.what == Meets::Trunk && s.key == "felling") sawTree(m.tree, .0034f * J / 620, dir, clampf(m.at.y - forest::tree(m.tree).p.y, .3f, 1.4f), by); f32 k = m.what == Meets::Body ? .45f : 1; give(m, dir, J * k, .04f, b); bool metal = m.mat == Mat::Metal || m.mat == Mat::Sheet; noise(m.at, s.tool == Tool::Swing ? (metal ? s.loud * 1.3f : s.loud) : 10, metal ? Noise::Metal : m.mat == Mat::Glass ? Noise::Glass : Noise::Tool, by); player::kick(-.01f, rng.range(-.01f, .01f), .5f); if (kindOf(m.on) == Kind::Robot) robots::push(m.on, dir * (J * .12f)); else if (m.body && phys::alive(m.body)) phys::push(m.body, dir * (J * .08f), m.at);
    return m.what == Meets::Body ? .4f : m.mat == Mat::Earth || m.mat == Mat::Cloth || m.mat == Mat::Hay || m.mat == Mat::Mesh || m.mat == Mat::Water ? .3f : metal || m.mat == Mat::Rock || m.mat == Mat::Concrete || m.mat == Mat::Brick ? 1.f : .7f;
}
f32 toolStep(const Spec& s, bool on, V3 from, V3 dir, f32 dt, Id by) {
    toolNoise -= dt; toolTick -= dt; Bullet b; b.by = by; b.gun = 0; b.v = dir * 30.f; b.bore = 30; bool turn = toolTick <= 0; if (turn) toolTick = .1f; f32 step = .1f;
    if (s.tool == Tool::Saw) {
        if (toolNoise <= 0) { toolNoise = .5f; noise(from, on ? s.loud : 140, Noise::Machine, by); } if (!on) return dt * .12f; if (!turn) return dt; Meets m = reach(from, dir, 1.05f, .04f, by); if (!m.what) return dt;
        if (m.what == Meets::Trunk) { sawTree(m.tree, .0135f * step, dir, clampf(m.at.y - forest::tree(m.tree).p.y, .3f, 1.6f), by); fx::burst({fx::Splinters, m.at, m.n, .6f, 6, {.75f, .62f, .42f, 1}, (u32)m.mat}); give(m, dir, 40, .05f, b); return dt; } if (m.what == Meets::Ground) { fx::burst({fx::Dust, m.at, m.n, .4f}); return dt; }
        bool metal = m.mat == Mat::Metal || m.mat == Mat::Sheet || m.mat == Mat::Rock || m.mat == Mat::Concrete || m.mat == Mat::Brick; if (metal) fx::burst({fx::Grinder, m.at, norm(cross(dir, V3{0, 1, 0}) + m.n * .35f + V3{0, .25f, 0}), .9f}); else fx::burst({m.what == Meets::Body ? fx::Blood : fx::Splinters, m.at, m.n, .5f}); give(m, dir, metal ? 60 : 420, .05f, b); return dt;
    }
    if (s.tool == Tool::Torch) { if (!on) return 0; if (toolNoise <= 0) { toolNoise = 1; noise(from, s.loud, Noise::Tool, by); } if (!turn) return dt; Meets m = reach(from, dir, .75f, 0, by); draw::flash({from + dir * std::min(.6f, m.t), 14, {180, 260, 420}, .02f}, .12f); if (!m.what) return dt; if (m.mat == Mat::Metal || m.mat == Mat::Sheet) { fx::burst({fx::Grinder, m.at, norm(m.n + V3{0, -.6f, 0}), .8f}); give(m, dir, 700, .02f, b); } else { give(m, dir, 60, .01f, b); matter::ignite(m.at, .12f, .35f); } return dt; }
    if (s.tool == Tool::Flame) { if (!on) return 0; if (toolNoise <= 0) { toolNoise = .5f; noise(from, s.loud, Noise::Machine, by); } V3 air = ask.wind(from); if (!turn) return dt; fx::burst({fx::Flame, from + dir * .4f, norm(dir * 14.f + air), 1.4f, 0, {}, 0, .5f}); draw::flash({from + dir * 3.f, 26, {900, 480, 160}, .6f}, .13f);
        for (int i = 0; i < 2; i++) { V3 d = norm(bent(dir, rng.gauss() * .07f, rng.gauss() * .05f) * 14.f + air * .8f + V3{0, -.9f, 0}); Meets m = reach(from, d, 10 + clampf(dot(air, dir) * .35f, -2, 2), .30f, by, true); if (!m.what) continue; matter::ignite(m.at, .5f, .9f); if (m.what == Meets::Body) mind::hurt(m.on, -1, 70, m.at, d, by); else if (kindOf(m.on) == Kind::Robot || kindOf(m.on) == Kind::Drone) robots::hurt(m.on, m.bone, 45, m.at, d, by); }
        return dt; }
    return 0;
}
// the jam gun, as the design has it: what it points at has no master while you hold it there. Costs radio strength, does nothing to those on a thread
void beam(V3 from, V3 dir, f32, Id) { for (auto& m : robots::all()) { if (m.type == robots::Type::Thread) continue; V3 d = m.p + V3{0, .5f, 0} - from; f32 l = len(d); if (l > 180 || l < .5f || dot(d, dir) < l * .992f) continue; if (!phys::clear(from, m.p + V3{0, .5f, 0}, W.player, m.id)) continue; robots::jam(m.id, .35f); } }

void blastStep(f32 dt) {
    chargesStep(dt); for (size_t i = 0; i < flares.size();) { auto& f = flares[i]; V3 air = ask.wind(f.p); f.v = ease(f.v, V3{air.x * .7f, -1.1f, air.z * .7f}, 1.2f, dt); f.p += f.v * dt; f.t -= dt; f32 g = deep::ground(f.p.x, f.p.z, f.p.y); if (f.p.y < g + .1f) { f.p.y = g + .1f; if (rng.chance(dt * .5f)) matter::ignite(f.p, .3f, .5f); } if (f.t <= 0) { flares[i] = flares.back(); flares.pop_back(); } else i++; }
    for (auto& c : cuts) c.age += dt; for (size_t i = 0; i < clouds.size();) if ((clouds[i].t -= dt) <= 0) { clouds[i] = clouds.back(); clouds.pop_back(); } else i++;
}
}
