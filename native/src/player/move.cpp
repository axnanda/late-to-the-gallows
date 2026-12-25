// Legs: walk, run, crouch, lie, slide, jump, over walls and logs, wade and swim, ladders and trees, landings, stumbling, leaning. Numbers and rules of the first version (tested there), on the walker of phys.
#include "parts.h"
namespace player {
Gait_ L; static constexpr f32 Grav = 9.81f;
static const f32 Eye0[3] = {1.66f, 1.06f, .3f}, Tall0[3] = {1.78f, 1.2f, .56f};
f32 tall(f32 s) { f32 h = T.tall, a = Tall0[0] * h, b = Tall0[1] * mix(1.f, h, .9f), c = Tall0[2]; return s < 1 ? mix(a, b, s) : mix(b, c, s - 1); }
static f32 eyeAt(f32 s) { f32 h = T.tall, a = Eye0[0] * h, b = Eye0[1] * mix(1.f, h, .9f), c = Eye0[2]; auto e = [](f32 k) { return k * k * (3 - 2 * k); }; return s < 1 ? mix(a, b, e(s)) : mix(b, c, e(clampf(s - 1))); }
// how the ground takes a push (dry, soaked) and how often it catches a tired foot
struct Floor { f32 grip, wet, rough; }; static Floor floorOf(land::Kind k, phys::Mat on) {
    using phys::Mat; if (on != Mat::Earth && on != Mat::None) switch (on) { case Mat::Wood: case Mat::Board: case Mat::WoodLive: return {1, .68f, .02f}; case Mat::Metal: case Mat::Sheet: return {.95f, .6f, .02f}; case Mat::Rock: return {1, .58f, .6f}; case Mat::Ice: return {.4f, .3f, .4f}; case Mat::Hay: return {.9f, .8f, .3f}; default: return {1, .92f, .02f}; }
    static const Floor f[land::Kinds] = {{.86f, .68f, 1}, {.96f, .88f, .8f}, {.95f, .78f, .35f}, {.95f, .78f, .35f}, {.84f, .6f, .7f}, {.6f, .5f, .5f}, {.92f, .88f, .15f}, {1, .92f, .05f}, {1, .58f, .6f}, {.7f, .7f, .8f}, {.66f, .6f, .4f}, {1, .68f, .02f}, {.9f, .8f, .3f}}; return f[k < land::Kinds ? k : 0];
}
static f32 stepLen(f32 v, f32 st) { return st > 1.5f ? .5f + .16f * v : st > .5f ? .42f + .2f * v : .56f + .2f * v; }
static f32 uphill(f32 g) { return g > 0 ? 1 / (1 + 1.55f * g + .9f * g * g) : g > -.28f ? 1 - .22f * g : clampf(1.06f + (g + .28f) * 1.1f, .55f, 1.06f); }
static bool rootsAt(V3 p, f32 risk) { return (hash32((i32)std::floor(p.x / 1.1f), (i32)std::floor(p.z / 1.1f), 77) & 0xffff) < risk * 65536; }   // always the same places
static void noise(f32 loud, Noise::What what) { if (loud > .5f) ev::send(Noise{W.player, L.p + V3{0, .1f, 0}, loud, what}); }
f32 standsHigh(f32 stance) { return eyeAt(stance); }
void legsPlace(V3 p) { L.p = p; L.v = {}; world->place(p); L.mode = Mode::Walk; L.air = 0; L.top = p.y; L.ground = true; L.safe = .3f; L.over = {}; L.landT = 0; }
void legsStart(V3 p) { L = {}; L.eye = eyeAt(0); legsPlace(p); world->size(tall(0)); }
void stumble(f32 k, f32 dir) { L.tripK = k; L.tripT = 1.05f; L.tripDir = dir != 0 ? dir : rng.chance(.5f) ? -1.f : 1.f; L.stun = std::max(L.stun, .35f + .45f * k); L.v.x *= 1 - .45f * k; L.v.z *= 1 - .45f * k; if (k > .85f && L.want < 1) { L.want = 1; L.rise = .9f; } noise(14, Noise::Step); rumble(.5f, .2f, 0, 0, .16f); }

static void stances(const Wants& w, f32 dt) {   // the body goes through its poses with weight and stops where there is no room to rise
    f32 to = L.mode == Mode::Down ? 2.f : L.mode == Mode::Slide ? 1.f : L.mode == Mode::Climb || L.mode == Mode::Swim ? 0.f : L.want, s = L.stance, heavy = 1 + .012f * std::max(0.f, S.load - 10), rate; if (L.mode == Mode::Over) { const Over& o = L.over; f32 a = o.up > 1.2f || o.hop ? .85f : .5f; to = std::max(L.want, a * std::sin(PI * clampf(o.k))); L.stance = to; L.eye = eyeAt(to); return; }
    bool low = std::min(s, to) < 1 && s <= 1.001f && to <= 1.001f; rate = (low ? 1 / .34f : 1 / .62f) / (to < s ? heavy * 1.12f : 1 + (heavy - 1) * .4f); f32 n = s < to ? std::min(to, s + rate * dt) : std::max(to, s - rate * dt); L.lowRoof = false; if (n < s) { if (!world->fits(tall(n))) { n = s; L.lowRoof = true; } } if (n != s) world->size(tall(n)); L.stance = n; L.eye = eyeAt(n);
}
static void leaning(const Wants& w, f32 dt) {
    f32 k = L.run || (L.mode != Mode::Walk && L.mode != Mode::Down) ? 0 : clampf(w.lean, -1, 1), reach = (L.stance > 1.5f ? .2f : .32f * T.tall) * ((k > 0) == !who.left ? 1.06f : .92f); if (std::abs(k) > .01f) { V3 a = L.p + V3{0, L.eye, 0}, d = rightOf(w.yaw) * (k > 0 ? 1.f : -1.f); auto h = world->ray(a, a + d * (reach + .16f)); if (h) k *= clampf((h.dist - .16f) / reach); }
    for (int i = 0; i < 2; i++) { L.leanV += (620 * (k - L.lean) - 46 * L.leanV) * dt * .5f; L.lean += L.leanV * dt * .5f; } if (k == 0 && std::abs(L.lean) < .002f && std::abs(L.leanV) < .02f) L.lean = L.leanV = 0;
}
// ---- the edge in front of the hands: {up, where a foot would stand}; thin = a wall one can only go over
struct Edge { f32 up = 0, at = 0; V3 to; bool thin = false; f32 top = 0; explicit operator bool() const { return up > 0; } };
static bool freeWay(V3 a, V3 d, f32 far_) { V3 s{-d.z, 0, d.x}; for (f32 k : {0.f, .2f, -.2f}) { auto h = world->ray(a + s * k, a + s * k + d * far_); if (h && h.dist < far_ - .05f) return false; } return true; }
static f32 dropAt(V3 at, f32 from, f32 down, f32& ny) { auto h = world->ray({at.x, from, at.z}, {at.x, from - down, at.z}); ny = h ? h.normal.y : 1; return h ? h.at.y : -1e9f; }
static Edge edge(V3 d, f32 far_, f32 most) {
    Edge e; f32 top = -9, at = 0, y0 = L.p.y; V3 bestTo; bool low = false; for (f32 f = .4f; f <= far_ + .45f; f += .13f) {
        V3 q = L.p + d * f; f32 ny; f32 y = dropAt(q, y0 + most + .25f, most + 1.3f, ny), u = y - y0; if (u > most) { if (top < .38f) return {}; break; }
        if (u > top + .03f && u > .38f) { if (top > .38f && u > top + .4f) break; top = u; at = f; low = false; }
        if (top > .38f && !low && f > at && u > top - .16f && ny > .6f && f <= far_ + .3f) { low = true; bestTo = {q.x, y, q.z}; }                                            // deep enough to stand on
        else if (top > .38f && u < top - .3f) { f32 fa = f + .22f; q = L.p + d * fa; y = dropAt(q, y0 + top + .3f, top + 2.2f, ny); if (y < -1e8f) break; if (low) break; if (y - y0 > .6f || y0 - y > 1.6f) break; if (!freeWay(L.p + V3{0, top + .45f, 0}, d, fa) || !freeWay(L.p + V3{0, top + .9f, 0}, d, fa)) return {}; e.up = top; e.at = at; e.thin = true; e.top = y0 + top; e.to = {q.x, y, q.z}; return e; }
    }
    if (!low || at > far_) return {}; if (!freeWay(L.p + V3{0, top + .5f, 0}, d, at + .3f)) return {}; auto roof = world->ray(bestTo + V3{0, .1f, 0}, bestTo + V3{0, tall(1) + .02f, 0}); if (roof) return {}; e.up = top; e.at = at; e.top = y0 + top; e.to = bestTo; return e;
}
bool canClimb() { return L.mode == Mode::Walk && L.ground && !carrying() && (bool)edge(ahead(S.yaw), .82f, T.reach); }   // for the line that names the button
bool climbing() { return L.mode == Mode::Climb; }   // on a ladder or a tree
bool climbsNow() { return L.mode == Mode::Over; }
bool climbOver(const Wants& w, f32 most) {
    if (w.still || w.drag > 0 || w.carry > 15) return false; f32 far_ = .82f + clampf(L.speed - 2.2f, 0, 3.6f) * .17f; Edge e; V3 d; for (f32 turn : {0.f, .36f, -.36f}) { d = ahead(w.yaw + turn); if ((e = edge(d, far_, most))) break; } if (!e) return false;
    f32 chest = 1.35f * T.tall, lowTo = 1.2f * T.tall, vault = .72f * (1 + .008f * S.load); if (e.up > chest && (S.load > 32 * T.strong || B.one)) return false; bool lowOne = e.up < lowTo; f32 t = lowOne ? .5f * vault / .72f : mix(.8f, 1.15f, clampf((e.up - lowTo) / .9f)) * vault / .72f; Over o; o.from = L.p; o.to = e.to; o.up = e.up; o.top = e.top; o.dir = d; o.hop = e.thin; o.speed = L.speed; o.eye0 = L.eye;
    if (!e.thin && lowOne && L.speed > 2.2f) { f32 f = e.at + .75f, ny; V3 q = L.p + d * f; f32 y = dropAt(q, e.top + .5f, 3, ny); if (y > -1e8f && y < e.top - .3f && y > L.p.y - 1.6f && freeWay(L.p + V3{0, e.up + .5f, 0}, d, f)) { o.hop = true; o.to = {q.x, y, q.z}; } }
    o.time = (o.hop ? t * 1.15f : t) / std::max(.6f, B.hands); L.over = o; L.mode = Mode::Over; L.run = false; noise(e.up > 1.2f ? 14.f : 11.f, Noise::Step); spend(e.up > 1.2f ? .12f : .05f); return true;
}
static void over(const Wants&, f32 dt) {
    Over& m = L.over; m.t += dt; f32 k = m.k = clampf(m.t / m.time), y, f; V3 a = m.from, b = m.to; f32 lowTo = 1.2f * T.tall;
    if (m.hop) { f = k; f32 lift = m.top - a.y + .03f; y = k < .45f ? a.y + lift * smooth(0, .45f, k) : mix(a.y + lift, b.y, smooth(.5f, 1, k)); }
    else if (m.up < lowTo) { f = smooth(.15f, 1, k); y = mix(a.y, b.y, smooth(0, .75f, k)) + std::sin(k * PI) * .05f; }
    else { f = .22f * smooth(0, .3f, k) + .78f * smooth(.55f, 1, k); y = mix(a.y, b.y, k < .62f ? .74f * smooth(0, .62f, k) : mix(.74f, 1.f, smooth(.62f, .96f, k))); }   // pull to the chest, then a knee over the edge
    V3 n = mix(a, b, f); n.y = y; L.v = (n - L.p) / dt; L.p = n; world->place(n); L.speed = 0; L.noise = 0; L.effort = 1.2f; L.air = 0; L.top = y;
    if (k >= 1) { f32 v = m.hop ? m.speed * .8f : m.up < lowTo ? std::min(2.f, m.speed * .5f) : .4f; L.v = m.dir * v; L.speed = v; L.mode = Mode::Walk; L.ground = true; L.safe = .15f; L.landT = .12f; if (L.want < 1 && !world->fits(tall(0))) L.want = 1; world->size(tall(std::max(L.want, L.stance))); }
}
static void slideNow(f32 grip) { L.mode = Mode::Slide; L.slideT = 0; L.slideV = std::max(L.speed, 5.2f) * 1.24f; L.slideDrag = mix(4.f, 6.4f, clampf((grip - .55f) / .45f)); L.want = 1; L.run = false; noise(30, Noise::Step); }

static void steps(const Wants& w, f32 dt, bool low) {
    f32 v = L.speed, st = L.stance; L.noise = 0; if (L.mode == Mode::Slide) { L.noise = 30 * L.spot.loud * 1.25f; return; } if (!L.ground) return; if (v < .22f) { L.phase = L.phase > .5f ? ease(L.phase, 1, 6, dt) : ease(L.phase, 0, 6, dt); if (L.phase > .999f) L.phase = 0; return; }
    f32 len_ = stepLen(v, low ? 2 : st) * std::sqrt(T.tall) * (L.grade > .25f ? .85f : 1), limp = B.limp > 0 ? 1 + .3f * B.limp * ((L.foot == 0) == (B.limpSide < 0) ? 1.f : -1.f) : 1; L.phase += v * dt / len_ * limp;
    using phys::Mat; f32 floor = L.on == Mat::Earth || L.on == Mat::None ? L.spot.loud * 1.25f : L.on == Mat::Metal || L.on == Mat::Sheet ? 1.4f : L.on == Mat::Rock ? .65f : 1; if (L.depth > .06f) floor = 1.1f;
    f32 top = st > 1.5f ? .7f : st > .5f ? 1.7f : L.run ? 5.f : 3.2f, base = st > 1.5f ? 3.f : st > .5f ? 6.5f : L.run ? 31.f : 15.f;
    L.noise = (base * mix(.55f, 1.f, clampf(v / top)) * floor * (1 + .01f * (S.load - 10)) * T.noise + L.brush * 9 * clampf(v / 3)) * B.step;                                  // the table of the design: 3 flat, 6.5 crouched, 15 walking, 31 running
    if (L.phase >= 1) {
        L.phase -= std::floor(L.phase); L.foot = 1 - L.foot; L.stepped = true; noise(L.noise, L.depth > .12f ? Noise::Splash : L.brush > .4f ? Noise::Bush : Noise::Step); if (L.brush > .2f) forest::rub(L.p + V3{0, .5f, 0}, .5f, L.brush * clampf(v / 4));
        V3 at = L.p + rightOf(w.yaw) * (L.foot ? .1f : -.1f); if (L.depth <= .02f && (L.on == phys::Mat::Earth) && (L.spot.soft > .45f || L.spot.wet > .7f || L.spot.kind == land::Snow || L.spot.kind == land::Mud)) land::stain(at, .15f, 4, w.yaw);
        if (L.on == phys::Mat::Earth && st < .4f && v > 3.6f) { f32 rough = floorOf(L.spot.kind, L.on).rough, tired = clampf((.5f - S.breath) / .5f), risk = .004f + .03f * tired + .05f * clampf(-L.grade - .3f) + .05f * B.limp + .03f * L.brush + .03f * w.dark; if ((tired > .25f || L.grade < -.42f || B.limp > .2f || w.dark > .6f) && rootsAt(L.p, risk * rough * 2.2f)) stumble(clampf(.45f + tired * .55f + (v - 4) * .1f, .4f, 1), 0); }
    }
}
static bool kickAside(V3 d) { // nobody stays behind a door because a beam and three boards lie before it: he puts his foot and his shoulder to it, and what is lighter than two men goes a step aside, loudly
    if (world != &real) return false; phys::Body done[5]; u32 n = 0; V3 s{-d.z, 0, d.x}; for (f32 y : {.15f, .4f, .75f, 1.2f}) for (f32 k : {0.f, .22f, -.22f}) { V3 a = L.p + s * k + V3{0, y, 0}; auto h = phys::ray(a, a + d * .8f, phys::Moving, W.player); if (!h || n >= 5) continue; Kind kd = kindOf(h.owner); f32 m = phys::mass(h.body); if ((kd != Kind::None && kd != Kind::Thing && kd != Kind::Structure) || m <= 0 || m > 170) continue; bool had = false; for (u32 i = 0; i < n; i++) had |= done[i] == h.body; if (had) continue; done[n++] = h.body; phys::wake(h.body); phys::push(h.body, (d + s * (k >= 0 ? .35f : -.35f) + V3{0, .45f, 0}) * (std::min(m, 90.f) * 1.9f * std::sqrt(T.strong)), h.at); }
    if (n) { noise(16, Noise::Wood); spend(.05f); rumble(.4f, .1f, 0, 0, .1f); } return n > 0;
}
static void walk(const Wants& w0, f32 dt) {
    Wants w = w0; f32 mag = std::min(1.f, len(w.move)); bool fwd = w.move.y > .3f && std::abs(w.move.x) < w.move.y * 1.6f, low = L.mode == Mode::Down; f32 kg = std::max(0.f, S.load + w.carry - 10); Floor fl = floorOf(L.spot.kind, L.on); f32 grip = mix(fl.grip, fl.wet, clampf(std::max(W.weather.wetness, L.spot.wet))), up = 0;
    if (!low) {
        if (L.rise > 0) { L.rise -= dt; if (w.crouch || w.lie || L.want != 1) L.rise = 0; else if (L.rise <= 0) L.want = 0; }
        if (w.crouch) { if (L.run && L.speed > 4 && L.ground && L.depth < .3f) slideNow(grip); else L.want = L.want >= .5f && L.want < 1.5f ? 0.f : 1.f; }
        if (w.lie && L.depth < .5f) L.want = L.want == 2 ? 1.f : 2.f;
        if (L.wish > 0) { L.wish -= dt; if (climbOver(w, T.reach)) { L.wish = 0; return; } }                                                                         // pressed a little early, running at a wall: wait for it instead of hopping into it
        if (!L.ground && w.jump) L.grab = .5f; if (L.grab > 0) { L.grab -= dt; if (L.ground && L.hop <= 0) L.grab = 0; else if (!L.ground && fwd && L.air > .1f && climbOver(w, T.reach)) { L.grab = 0; return; } }
        if (w.jump && L.mode != Mode::Slide) {
            if (L.want == 2) L.want = 1; else if (climbOver(w, L.stance > .5f ? 1.3f : T.reach)) return; else if (L.want >= 1) L.want = 0;
            else if (L.speed > 2.4f && edge(ahead(w.yaw), .9f + L.speed * .3f, T.reach)) L.wish = .4f;
            else if (L.ground && L.stun <= 0 && L.hop <= 0 && !w.still && w.drag <= 0 && w.carry < 15 && B.canRun) { up = 2.75f * std::sqrt(T.strong) * (1 - .009f * kg) * (.75f + .25f * S.breath); L.hop = .55f; L.grab = .9f; spend(.05f); noise(6, Noise::Step); }
        }
    }
    bool room = !w.still && w.drag <= 0 && w.carry < 20 && L.stance < 1.4f && L.depth < .5f && w.aim < .3f && !low, run = w.run && fwd && mag > .5f && room && !L.tired && L.stun <= 0 && B.canRun; L.brush = ease(L.brush, L.ground ? world->bush(L.p) : 0, 10, dt);
    if (run && L.want > 0 && L.mode != Mode::Slide) L.want = 0; if (L.lowRoof || L.stance > .6f) run = false; if (S.load > 35 * T.strong && run) w.slow *= .92f; L.run = run;
    f32 st = L.stance, walkV = mix(T.walk, 1.75f, clampf(w.aim)), flatV = st < 1 ? mix(run ? T.run * (1 + .14f * B.fear) : walkV * (1 + .1f * B.fear), T.crouch, st) : mix(T.crouch, T.crawl, st - 1), v = low ? .34f : flatV * w.slow * (run ? std::min(1.f, .82f + .18f * B.walk) : B.walk);
    if (w.move.y < -.1f) v *= .74f; else if (std::abs(w.move.x) > std::abs(w.move.y) + .1f) v *= .88f; if (std::abs(L.stance - L.want) > .01f && st > 1) v *= .45f; if (L.stun > 0) v *= .4f; if (L.landT > 0) { L.landT -= dt; v *= .55f; } if (w.still) v = 0; if (w.drag > 0) v = std::min(v, w.drag); if (w.carry > 0) v *= clampf(1 - w.carry * .009f, .4f, 1); if (S.warmth < .2f) v *= .8f;
    v *= 1 - L.brush * (run ? .42f : .26f) * (1 - .4f * B.fear); v *= 1 - .3f * clampf(L.spot.soft - .5f) * (L.on == phys::Mat::Earth ? 1.f : 0.f); if (L.depth > .08f) v *= 1 - .62f * std::pow(clampf(L.depth / 1.15f), .8f);
    f32 sn = std::sin(w.yaw), cs = std::cos(w.yaw), l = std::max(1e-6f, len(w.move)); V3 way{(w.move.x * cs - w.move.y * sn) / l, 0, (-w.move.x * sn - w.move.y * cs) / l}; if (mag < .02f) way = {}; f32 mv = std::hypot(L.v.x, L.v.z);
    V3 d = mv > .4f ? V3{L.v.x / mv, 0, L.v.z / mv} : way; f32 gr = 0; if (L.ground && (mag > .1f || mv > .2f)) { if (L.on == phys::Mat::Earth) { f32 e = .45f; gr = clampf((world->height(L.p.x + d.x * e, L.p.z + d.z * e) - world->height(L.p.x - d.x * e, L.p.z - d.z * e)) / (2 * e), -1.4f, 1.4f); } else if (L.groundN.y > .5f) gr = clampf(-dot(flat(L.groundN), d) / L.groundN.y, -1.1f, 1.1f); }
    L.grade = ease(L.grade, gr, 9, dt); v *= uphill(L.grade) * mag;
    if (L.mode == Mode::Slide) {
        L.slideT += dt; f32 gain = L.slideT < .12f ? std::max(0.f, (L.slideV - mv) / .12f) : -(L.slideDrag + Grav * L.grade * .8f), f = std::max(0.f, mv + gain * dt); if (mv > .01f) { L.v.x *= f / mv; L.v.z *= f / mv; } f32 turn = clampf(w.move.x, -1, 1) * 1.4f * dt, c = std::cos(turn), q = std::sin(turn), nx = L.v.x * c - L.v.z * q; L.v.z = L.v.x * q + L.v.z * c; L.v.x = nx; if (f < 2.4f || L.slideT > 2.2f || (!L.ground && L.slideT > .3f)) { L.mode = Mode::Walk; L.want = 1; L.stance = std::max(L.stance, .9f); }
    } else if (L.ground) {   // the push of the legs: heavy men start slowly and stop slowly, and wet leaves take a part of it
        f32 heavy = 1 / (1 + .032f * kg), ex = way.x * v - L.v.x, ez = way.z * v - L.v.z, el = std::hypot(ex, ez); bool braking = way.x * v * L.v.x + way.z * v * L.v.z < mv * mv * .9f && mv > v; f32 a = (braking ? 11.5f : run ? mv < 2 ? 9.f : 5.2f - .35f * mv : 10.5f) * heavy * mix(.45f, 1.f, grip) * (L.grade > 0 && !braking ? 1 - .35f * L.grade : 1.f); if (st > 1.3f) a *= .55f; if (L.depth > .3f) a *= .6f;
        f32 m = std::min(a * dt, el * (1 - std::exp(-13 * dt)) * 1.25f); if (el > 1e-5f) { L.v.x += ex / el * m; L.v.z += ez / el * m; } L.slip = clampf((el - v * .25f) / 3) * (1 - grip) * clampf(mv / 3);
        if (L.groundN.y < .72f && L.on == phys::Mat::Earth && L.safe <= 0) { L.v.x += L.groundN.x * 7 * dt; L.v.z += L.groundN.z * 7 * dt; }                                    // too steep to stand on
    } else { L.v.x += way.x * 1.6f * mag * dt; L.v.z += way.z * 1.6f * mag * dt; }
    if (L.thrown > 0) { up = L.thrown; L.thrown = 0; }                                                                                                                        // a blast: see shove()
    V3 was = L.p, ask = L.v; ask.y = up; auto r = world->walk(ask, up > 0, dt); L.p = r.p; L.on = r.on; L.groundN = r.groundN; f32 ax = (r.p.x - was.x) / dt, az = (r.p.z - was.z) / dt, got = std::hypot(ax, az), asked = std::hypot(L.v.x, L.v.z); if (asked > .3f && got < asked * .85f) { f32 k = 1 - std::exp(-22 * dt); L.v.x += (ax - L.v.x) * k; L.v.z += (az - L.v.z) * k; } L.blocked = ease(L.blocked, (asked > .5f && got < asked * .4f) || (len(w.move) > .6f && !w.still && got < .3f) ? 1.f : 0.f, 8, dt); L.v.y = (r.p.y - was.y) / dt;
    // against something low without gaining ground (a stone, a curb, a sill): half a second later the foot goes up by itself
    if (w.move.y < .6f || !L.ground || L.want != 0 || L.stun > 0 || dist(flat(L.p), flat(L.stayAt)) > .25f) { L.stayAt = L.p; L.stay = 0; } else if ((L.stay += dt) > .45f && L.blocked > .3f) { L.stay = -.4f; if (climbOver(w, .85f)) return; kickAside(way); }
    bool airWas = !L.ground; L.ground = r.ground; if (!L.ground) { L.air += dt; L.top = std::max(L.top, L.p.y); }
    else { if (airWas) { f32 h = std::max(0.f, L.top - L.p.y), vy = h > .12f ? std::sqrt(2 * Grav * h) : 0; if (L.air > .08f && vy > 1.2f && L.safe <= 0 && L.depth < 1) { L.land = vy; L.fell = h * (1 + .009f * kg); L.landT = clampf(vy * .055f, 0, .7f); if (vy > 5.5f && L.want < 1) { L.want = 1; L.rise = clampf(vy * .11f, .6f, 1.3f); } if (vy > 3) { L.v.x *= .6f; L.v.z *= .6f; } noise(clampf(vy * 4, 4, 38), Noise::Step); rumble(clampf(vy * .09f), clampf(vy * .03f), 0, 0, .12f); if (L.fell > 2) fall(L.fell, L.rollT > 0); } } L.air = 0; L.top = L.p.y; }
    if (w.crouch || (w.jump && !L.ground)) L.rollT = .4f; else L.rollT = std::max(0.f, L.rollT - dt);
    L.speed = std::hypot(L.v.x, L.v.z); L.idle = L.speed < .15f ? L.idle + dt : 0; L.effort = L.run ? 1 + std::max(0.f, L.grade) * 1.6f + L.brush * .5f : clampf(L.speed / 5) + std::max(0.f, L.grade) * L.speed * .35f;
    f32 deep = 1.32f * T.tall; if (!low && L.depth > deep) { L.mode = Mode::Swim; L.v.y = 0; L.stroke = 0; noise(6 + 14 * clampf(L.speed / 4 + (airWas ? .6f : .2f)), Noise::Splash); return; } if (!low && L.want > 0 && L.depth > .9f) L.want = std::max(0.f, L.want - 1);
    steps(w, dt, low);
}
static void swim(const Wants& w, f32 dt) {
    static bool spent = false; if (B.choke > .7f) spent = true; else if (B.choke < .3f) spent = false; bool dive = w.divesDown && !spent;   // nobody holds himself under until he drowns
    f32 lv = world->level(L.p.x, L.p.z), bed = world->height(L.p.x, L.p.z); L.stance = std::max(0.f, L.stance - 3 * dt); if (lv - bed < 1.18f * T.tall) { L.mode = Mode::Walk; L.want = 0; L.under = false; V3 v = L.v; legsPlace({L.p.x, std::max(bed, L.p.y), L.p.z}); L.v = flat(v); return; }
    f32 mag = std::min(1.f, len(w.move)), sn = std::sin(w.yaw), cs = std::cos(w.yaw), top = (w.run && !L.tired ? 1.25f : .8f) / (1 + .018f * S.load), l = std::max(1e-6f, len(w.move)); V3 way{(w.move.x * cs - w.move.y * sn) / l, 0, (-w.move.x * sn - w.move.y * cs) / l}; f32 was = L.stroke; L.stroke += dt * (mag > .1f ? .85f : .4f); f32 pull = mag > .1f ? .55f + .9f * std::max(0.f, std::sin(L.stroke * TAU)) : 0, sink = clampf((S.load - 10) / 25) * (1 - clampf(S.breath / .3f));
    L.v.x = ease(L.v.x, way.x * top * mag * pull, 2.4f, dt); L.v.z = ease(L.v.z, way.z * top * mag * pull, 2.4f, dt); f32 want = lv - (dive ? 1.75f : .93f) * T.tall - sink * .9f + (dive ? 0 : std::sin(L.stroke * TAU) * .025f), y = std::max(want, bed + .02f); L.v.y = clampf((y - L.p.y) * 3.2f, -1.3f, 1.1f);
    V3 n = L.p + L.v * dt; V3 a = L.p + V3{0, .9f, 0}, d = flat(L.v); f32 dl = len(d); if (dl > .05f) { auto h = world->ray(a, a + d * ((.35f + dl * dt) / dl)); if (h && h.normal.y < .5f) { n.x = L.p.x; n.z = L.p.z; L.v.x *= .3f; L.v.z *= .3f; } } n.y = std::max(n.y, world->height(n.x, n.z)); L.p = n; world->place(n); L.speed = std::hypot(L.v.x, L.v.z); L.under = L.p.y + 1.06f * T.tall < lv - .03f; L.run = w.run && mag > .5f && !L.tired; L.ground = false; L.air = 0; L.top = L.p.y; L.noise = L.under ? 1 : 5 + 9 * mag; L.effort = (mag > .1f ? .8f : .35f) + S.load * .02f;
    if (mag > .1f && std::floor(L.stroke) != std::floor(was)) { noise(L.noise, Noise::Splash); L.stepped = true; } if (w.jump) { Wants q = w; q.still = false; if (climbOver(q, 1.6f)) L.under = false; }
}
void holdOn(V3 at, f32 yaw, f32 y0, f32 y1, V3 top, bool tree, f32 r) { L.mode = Mode::Climb; L.want = 0; L.run = false; auto& c = L.climb; c = {}; c.at = at; c.yaw = yaw; c.y0 = y0; c.y1 = y1; c.top = top; c.tree = tree; c.r = r; c.y = clampf(L.p.y, y0, y1 - .2f); c.from = L.p; L.v = {}; }
void letGo(f32 push) { if (L.mode != Mode::Climb) return; f32 y = L.climb.yaw; L.mode = Mode::Walk; L.v = ahead(y) * -push; L.ground = false; L.top = L.p.y; L.air = 0; }
static void climbing(const Wants& w, f32 dt) {
    auto& c = L.climb; V3 f = ahead(c.yaw); f32 off = c.tree ? c.r + .42f : .55f; c.t += dt; if (w.jump) return letGo(w.move.y < -.2f ? .4f : 2.f); f32 up = w.still ? 0 : w.move.y, heavy = 1 / (1 + .012f * std::max(0.f, S.load - 10)), top = (c.tree ? .62f : 1.1f) * std::sqrt(T.strong) * heavy * (.55f + .45f * S.breath) * (up < 0 ? w.run ? 2.9f : 1.25f : w.run && !L.tired ? 1.3f : 1) * (B.one ? .5f : 1), rung = c.tree ? .36f : .3f;
    c.v = ease(c.v, up * top, 9, dt); f32 d = c.v * (.5f + std::abs(std::sin(c.rung / rung * PI)) * .78f) * dt; f32 a = std::floor(c.rung / rung); c.y += d; c.rung += d; if (std::floor(c.rung / rung) != a) { L.foot = 1 - L.foot; L.stepped = true; noise(c.tree ? 11.f : 8.f, c.tree ? Noise::Wood : Noise::Metal); }
    f32 k = smooth(0, .32f, c.t); V3 g = c.at - f * off; g.y = c.y; V3 n = mix(c.from, g, k); L.v = {0, c.v, 0}; L.p = n; world->place(n); L.speed = std::abs(c.v); L.noise = L.speed > .1f ? c.tree ? 11.f : 8.f : 0.f; L.effort = L.speed > .1f ? .85f : .25f; L.ground = true; L.air = 0; L.top = L.p.y; L.want = 0;
    if (c.y <= c.y0 + .02f && up < -.1f) { V3 q = L.p - f * .1f; q.y = c.y0; legsPlace(q); return; } if (c.y >= c.y1 - (c.tree || up <= .1f ? .25f : .8f)) { if (c.tree) { c.y = std::min(c.y, c.y1 - .25f); return; } Over o; o.from = L.p; o.to = c.top; o.up = std::max(.5f, c.top.y - L.p.y); o.top = c.top.y; o.dir = f; o.time = 1; o.eye0 = L.eye; L.over = o; L.mode = Mode::Over; }
}
void legsStep(const Wants& w0, f32 dt) {
    Wants w = w0; L.safe = std::max(0.f, L.safe - dt); L.land = 0; L.stepped = false; L.stun = std::max(0.f, L.stun - dt); L.tripT = std::max(0.f, L.tripT - dt); if (L.hop > 0) L.hop = std::max(0.f, L.hop - dt);
    if (S.breath < .08f) L.tired = true; else if (S.breath > .4f) L.tired = false; L.spot = world->spot(L.p.x, L.p.z); f32 lv = world->level(L.p.x, L.p.z); L.depth = std::max(0.f, lv - L.p.y); if (L.mode != Mode::Swim) L.under = L.depth > L.eye;
    switch (L.mode) { case Mode::Over: over(w, dt); break; case Mode::Climb: climbing(w, dt); break; case Mode::Swim: swim(w, dt); break; case Mode::Seat: L.speed = L.noise = L.effort = 0; return; default: walk(w, dt); }
    stances(w, dt); leaning(w, dt);
    if (L.p.x < -1016 || L.p.x > 1016 || L.p.z < -1016 || L.p.z > 1016) { V3 p{clampf(L.p.x, -1016, 1016), L.p.y, clampf(L.p.z, -1016, 1016)}; world->place(p); L.p = p; L.v = {}; }
}
}
