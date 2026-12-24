// How machines get along: rolling and walking to a place, between trunks, over ground; flying with weight and wind; falling. One machine at a time, on any thread: reads the world, writes only its own unit.
#include "../deep/deep.h"
#include "unit.h"
#include "../forest/forest.h"
#include "../land/land.h"
namespace robots {
static thread_local f32 floorHere = -1e9f; void setFloor(f32 y) { floorHere = y; }
static f32 landUnder(V3 p) { return deep::ground(p.x, p.z, p.y); }
f32 groundAt(f32 x, f32 z, f32 y) { f32 g = deep::ground(x, z, y + .25f); return floorHere > g && floorHere < y + .6f ? floorHere : g; }
static f32 yawOf(V3 d) { return std::atan2(-d.x, -d.z); }

// between trunks: tries directions round the wanted one and takes the freest. s: how far it looks
static V3 between(Unit& u, V3 p, V3 dir, f32 s, f32 r, f32 y) {
    static const f32 FAN[] = {0, .22f, -.22f, .45f, -.45f, .7f, -.7f, 1, -1, 1.35f, -1.35f, 1.8f, -1.8f}; if (!u.trunks) return dir; f32 base = std::atan2(dir.x, dir.z), best = -9; V3 out = dir;
    for (f32 a : FAN) { f32 A = base + a; V3 c{std::sin(A), 0, std::cos(A)}; f32 freeWay = s; for (u32 i = 0; i < u.trunks; i++) { V4 t = u.trunk[i]; if (y > t.w) continue; f32 ex = t.x - p.x, ez = t.y - p.z, along = ex * c.x + ez * c.z, R = t.z + r + .12f, q = ex * ex + ez * ez - along * along; if (along < -.1f || q > R * R) continue; freeWay = std::min(freeWay, std::max(0.f, along - std::sqrt(R * R - q))); } f32 k = freeWay / s * 1.25f - std::abs(a) * .3f; if (k > best) { best = k; out = c; } }
    for (u32 i = 0; i < u.trunks; i++) { V4 t = u.trunk[i]; if (y > t.w) continue; V3 e{p.x - t.x, 0, p.z - t.y}; f32 d = len(e), gap = d - t.z - r; if (gap < .25f && d > .01f) out += e * ((.25f - gap) * 2.5f / d); } return norm(out, dir);
}
static void pushOut(Unit& u, V3& p, f32 r, f32 y) { for (u32 i = 0; i < u.trunks; i++) { V4 t = u.trunk[i]; if (y > t.w) continue; f32 dx = p.x - t.x, dz = p.z - t.y, d = std::sqrt(dx * dx + dz * dz), R = t.z + r; if (d < R && d > .001f) { p.x = t.x + dx / d * R; p.z = t.y + dz / d * R; } } }

static void aside(body::Ctl& c, V3 d) { c.pel += d; for (V3& f : c.foot) f += d; for (V3& h : c.hand) h += d; }
constexpr f32 SWAP = .45f;
void nearer(u32 i, bool near_) {
    Machine& m = ms[i]; Unit& u = us[i]; if (u.near_ == near_) return; const bool legs = !flies(m.type) && u.fall == Fall::No && u.g.ready == u.near_;
    if (legs) {
        body::Ctl c = seenAs(i, 1); u.swap = c; aside(u.swap, m.p * -1.f); u.swapT = SWAP; body::Move mv = u.mv; mv.p = m.p; mv.yaw = m.yaw; mv.v = m.v;
        if (near_) { setFloor(u.floorY); body::plant(u.g, m.type, mv, groundAt); if (u32 n = m.type == Type::Hand ? 2 : m.type == Type::Dog ? 4 : 0) { u.g.phase = u.mv.stride; u.g.going = len(m.v) > .05f; for (u32 q = 0; q < n; q++) { body::Foot& f = u.g.f[q]; const f32 lift = f.at.y - groundAt(f.at.x, f.at.z, m.p.y); V3 p = c.foot[q]; p.y = groundAt(p.x, p.z, m.p.y) + lift; f.at = f.from = f.to = p; } } setFloor(-1e9f); u.now = c; u.was = c; }
        else u.mv.stride = u.g.phase;
    } else u.swapT = 0;
    u.near_ = near_;
}
body::Ctl seenAs(u32 i, f32 part) {
    const Machine& m = ms[i]; const Unit& u = us[i]; body::Ctl c = body::blend(u.was, u.now, part); if (flies(m.type) || u.fall != Fall::No) return c; const V3 p = m.p - m.v * (W.dt * (1 - part));
    if (!u.near_) { body::Move mv = u.mv; mv.p = p; setFloor(u.floorY); body::cheap(m.type, mv, groundAt, c); setFloor(-1e9f); }
    if (u.swapT > 0) { body::Ctl b = u.swap; aside(b, p); c = body::blend(c, b, smooth(0, SWAP, u.swapT)); }
    return c;
}
static void ground(Machine& m, Unit& u, const Spec& S, f32 dt) {
    body::Move& mv = u.mv; bool person = m.drive == Drive::Rider || m.drive == Drive::Player, still = m.does == Does::Ask || m.does == Does::Charge || m.does == Does::Rack || m.does == Does::Sit || m.does == Does::Out || m.drive == Drive::Off || (newWords && m.drive != Drive::Player); f32 st = mv.style = toward(mv.style, person ? 1.f : 0.f, dt * 2.5f); u32 lost = mv.lost, legs = (lost & 1) + (lost >> 1 & 1) + (lost >> 2 & 1) + (lost >> 3 & 1);
    V3 old = m.p, oldV = m.v; u.shove = u.shove * std::exp(-3.2f * dt);
    if (m.does == Does::Loop && u.onLoop && m.drive == Drive::Loop && u.ahead <= 0 && !m.blind) {   // exact: its place is a function of time
        if (m.sure < .6f && !newWords) u.phase += dt; f32 v, head, yaw; V3 p; loops[u.loop].at(u.phase, p, yaw, v, head); f32 d = len(flat(p - m.p)); if (d > .6f) u.onLoop = false; else { f32 k = std::min(1.f, dt * 6); V3 way = flat(p - m.p) * k; if (const f32 l = len(way), most = (len(flat(oldV)) + S.accel * dt) * dt; l > most) way = way * (most / l); /* it falls in step, it does not jump into it */ m.p.x += way.x + u.shove.x * dt; m.p.z += way.z + u.shove.z * dt; mv.turn = toward(mv.turn, clampf(wrapAngle(yaw - m.yaw) * 6, -2.2f, 2.2f), 9 * dt); m.yaw += mv.turn * dt; if (u.headT <= 0) { u.lookYaw = head; u.lookPitch = 0; } }
    } else {
        V3 to = flat(u.to - m.p); f32 d = len(to), most = std::min(u.speed, S.run), limp = legs ? (m.type == Type::Dog ? 1.3f : .8f) : mv.limp ? 1.1f : 9.f; most = still ? 0 : std::min(most, limp); f32 want = 0, face = u.faces ? u.face : m.yaw, vf = dot(m.v - u.shove, fwd(m.yaw));
        if (m.drive == Drive::Player) { want = u.to.y; face = u.face; }
        else if (d > u.stop && most > 0) {
            V3 dir = to * (1 / d); dir = between(u, m.p, dir, std::min(3.5f, most * 1.2f + 1), S.radius, m.p.y); face = yawOf(dir); f32 off = std::abs(wrapAngle(face - m.yaw)), room = std::max(0.f, d - u.stop); want = std::min(most, std::sqrt(2 * S.accel * .8f * (room + st * .3f)) + .15f);      // a person brakes late and overshoots
            if (off > (wheels(m.type) ? .5f : .9f)) want = std::min(want, off > 1.3f || st < .5f ? 0.f : .5f); else want *= 1 - .5f * off;
            if (u.ahead > 0) want = 0;
        }
        if (st > .3f && !still) {   // at the sticks: starts late, wobbles, stops to think
            u.hesT -= dt; if (u.hesT < 0) { if (u.hes > 0) { u.hes = 0; u.hesT = 2.5f + u.rng.f() * 8; } else { u.hes = u.rng.chance(.3f) ? .95f : .35f + u.rng.f() * .3f; u.hesT = .25f + u.rng.f() * .7f; } } if (m.does != Does::Hunt && m.drive != Drive::Player) want *= (1 - u.hes * st * .85f) * (1 + .13f * st * body::noise(mv.time * .8f, mv.seed)); face += st * .10f * body::noise(mv.time * .55f, mv.seed + 1) * clampf(want);
        } else u.hes = 0;
        f32 turn = clampf(wrapAngle(face - m.yaw) * (st > .5f ? 3.4f : 6), -S.turn, S.turn); if (still) turn = m.does == Does::Charge && u.bay >= 0 ? clampf(wrapAngle(u.face - m.yaw) * 3, -S.turn * .6f, S.turn * .6f) : 0; /* in its bay it turns its back to the plug */ if (st > .5f) { mv.turn += (turn - mv.turn) * (1 - std::exp(-7 * dt)); } else mv.turn = toward(mv.turn, turn, (std::abs(turn) < std::abs(mv.turn) ? 16.f : 8.f) * dt);   // gathers way before it spins, and does not swing past
        m.yaw = wrapAngle(m.yaw + mv.turn * dt);
        f32 a = S.accel; vf = st < .5f ? toward(vf, want, a * dt) : vf + (want - vf) * (1 - std::exp(-a * .7f * dt)); f32 slope = m.below ? 1.f : land::normal(m.p.x, m.p.z).y; if (slope < .8f) vf *= .6f; m.p += (fwd(m.yaw) * vf + u.shove) * dt;
        if (d > u.stop && want > .3f) { f32 made = len(flat(m.p - old)) / dt; u.stuck = made < .15f ? u.stuck + dt : std::max(0.f, u.stuck - dt); } else u.stuck = 0;
    }
    if (u.leap == 2 && m.type == Type::Dog) { if (phys::sweep(old + V3{0, .55f, 0}, old + V3{0, .55f, 0} + u.leapV * (dt * 2) + norm(u.leapV, {}) * .4f, .16f, phys::World | phys::Moving, m.id)) u.leapV = {}; m.p = old + u.leapV * dt; u.hopV -= 9.81f * dt; u.hop = std::max(0.f, u.hop + u.hopV * dt); m.yaw = len2(u.leapV) > 1 ? yawOf(u.leapV) : m.yaw; } else u.hop = std::max(0.f, u.hop - 3 * dt);
    pushOut(u, m.p, S.radius, m.p.y); if (m.below) { /* along the walls, never through */ V3 e{m.p.x, old.y, m.p.z}; if (!deep::clear(old, e)) { if (V3 x{e.x, old.y, old.z}; deep::clear(old, x)) m.p.z = old.z; else if (V3 z{old.x, old.y, e.z}; deep::clear(old, z)) m.p.x = old.x; else { V3 n = deep::nearest(old, 2), to = flat(n - old); const f32 l = len(to); m.p.x = old.x; m.p.z = old.z; if (l > .02f) { m.p.x += to.x / l * std::min(l, dt); m.p.z += to.z / l * std::min(l, dt); } u.stuck += dt * 2; } } } setFloor(u.floorY); m.p.y = groundAt(m.p.x, m.p.z, m.p.y); setFloor(-1e9f);
    m.v = flat(m.p - old) * (1 / dt); m.v.y = 0; if (len(m.v) > S.run * 1.5f && !u.leap) m.v = m.v * (S.run * 1.5f / len(m.v)); V3 a = (m.v - oldV) * (1 / dt); f32 k = 1 - std::exp(-10 * dt); mv.accel += (clampf(dot(a, fwd(m.yaw)), -12, 12) - mv.accel) * k; mv.side += (clampf(dot(a, V3{std::cos(m.yaw), 0, -std::sin(m.yaw)}), -12, 12) - mv.side) * k; 
}

// ---- flying: weight, wind, and never closer than an arm to a trunk
static void hover(Machine& m, Unit& u, const Spec& S, f32 dt) {
    body::Move& mv = u.mv; mv.style = toward(mv.style, m.drive == Drive::Rider || m.drive == Drive::Player ? 1.f : 0.f, dt * 2); f32 g = landUnder(m.p), low = m.type == Type::Hunter ? .089f : .109f; bool parked = m.does == Does::Charge || m.does == Does::Rack || (m.does == Does::Out && u.fall != Fall::Falling); if (parked) { m.v = {}; mv.v = {}; m.p.y = std::max(m.p.y, g + low); m.motor = toward(m.motor, 0, dt); m.q = nlerp(m.q, axisAngle({0, 1, 0}, m.yaw), std::min(1.f, dt * 4)); return; }
    V3 to = u.to - m.p; f32 d = len(flat(to)), agl = u.floorY /* how high it wants to be: robots.cpp */, ahead = deep::ground(m.p.x + m.v.x * 1.4f, m.p.z + m.v.z * 1.4f, m.p.y), y = std::max(g, ahead) + agl; bool under = agl < 6 && u.headT != -77; f32 top = -1e9f; for (u32 i = 0; i < u.trunks; i++) top = std::max(top, u.trunk[i].w); if (!under && agl > 4 && top + 2.2f > y) y = top + 2.2f; if (m.does == Does::Dock && d < 1.2f) y = u.to.y + low + std::max(0.f, d * 3 - .1f);
    V3 dir = d > .01f ? flat(to) * (1 / d) : V3{}; f32 want = std::min(u.speed, d * 1.1f); if (m.drive == Drive::Player) { dir = norm(flat(u.goal), {}); want = len(flat(u.goal)); } if (under || m.p.y < top + 1) { if (want > .2f) dir = between(u, m.p, dir, want * 1.5f + 2.2f, S.radius + .25f, m.p.y - .4f); if (under) want = std::min(want, 5.5f); } if (!under && y > m.p.y + 2) want = std::min(want, 2.5f);
    V3 wish = dir * want; wish.y = clampf((y - m.p.y) * 1.6f, m.does == Does::Dock && m.p.y - g < 3 ? -1.1f : -2.6f, 3.2f); if (mv.style > .5f) wish += V3{body::noise(mv.time * .7f, mv.seed + 3), body::noise(mv.time * .9f, mv.seed + 4) * .4f, body::noise(mv.time * .8f, mv.seed + 5)} * .35f;
    V3 a = (wish - m.v) * 2.6f; f32 al = len(a); if (al > S.accel) a = a * (S.accel / al); V3 air = wind(m.p) * (m.does == Does::Dock && d < 3 ? 0.f /* over the pad it leans into the wind until it stands still: otherwise it hangs half a metre beside it until the battery is empty */ : under ? .35f : 1) - m.v; V3 drag = air * (.10f + .03f * std::min(8.f, len(air))); m.v += (a + drag) * dt; V3 from = m.p; m.p += m.v * dt; pushOut(u, m.p, S.radius, m.p.y);
    if (u.near_ && len2(m.v) > .02f && m.does != Does::Dock) if (auto h = phys::sweep(from, m.p + norm(m.v) * .1f, .2f, phys::World | phys::Moving, m.id); h && kindOf(h.owner) != Kind::Tree) { V3 n = h.normal; m.v = (m.v - n * (1.4f * std::min(0.f, dot(m.v, n)))) * .7f + n * .3f; m.p = from + n * (.6f * dt); u.stuck += dt; if (u.stuck > .4f) m.v.y = std::max(m.v.y, 1.8f); /* a wall: along it, or over it, never through */ } else u.stuck = std::max(0.f, u.stuck - dt * .2f); if (m.p.y < g + low) { m.p.y = g + low; m.v.y = std::max(0.f, m.v.y); m.v.x *= .8f; m.v.z *= .8f; }
    f32 face = u.faces ? u.face : want > .6f ? yawOf(dir) : m.yaw; mv.turn += (clampf(wrapAngle(face - m.yaw) * 3, -S.turn, S.turn) - mv.turn) * (1 - std::exp(-6 * dt)); m.yaw = wrapAngle(m.yaw + mv.turn * dt); V3 up = norm(a - drag * .5f + V3{0, 9.81f, 0}); m.q = nlerp(m.q, norm(fromTo({0, 1, 0}, up) * axisAngle({0, 1, 0}, m.yaw)), 1 - std::exp(-9 * dt)); m.motor += (clampf(.75f + m.v.y * .06f + al * .03f, .4f, 1.4f) - m.motor) * (1 - std::exp(-5 * dt));
}
static void wing(Machine& m, Unit& u, const Spec& S, f32 dt) {   // circles round u.goal; its note drops when it feels something
    V3 r = flat(m.p - u.goal); f32 d = len(r), R = u.stop; V3 out = d > 1 ? r * (1 / d) : V3{1, 0, 0}, tangent{out.z, 0, -out.x}; V3 dir = norm(tangent - out * clampf((d - R) / 60, -1, 1)); f32 want = yawOf(dir), bank = clampf(wrapAngle(want - m.yaw) * 1.6f, -.6f, .6f); u.mv.side += (bank - u.mv.side) * (1 - std::exp(-1.6f * dt)); f32 v = m.sure > .4f ? 17.f : S.walk; f32 sp = len(flat(m.v)); if (sp < 5) sp = v; sp = toward(sp, v, 2 * dt);
    m.yaw = wrapAngle(m.yaw + 9.81f * std::tan(u.mv.side) / sp * dt); f32 y = std::max(landUnder(m.p), deep::ground(m.p.x + m.v.x * 4, m.p.z + m.v.z * 4, m.p.y)) + u.floorY; f32 vy = clampf((y - m.p.y) * .25f, -3, 3); V3 w = wind(m.p); m.v = fwd(m.yaw) * sp; m.v.y = u.lastV.y + (vy - u.lastV.y) * dt; m.p += (m.v + flat(w) * .5f) * dt; m.motor += ((m.sure > .4f ? .62f : 1.f) - m.motor) * (1 - std::exp(-1.5f * dt)); m.q = yawPitchRoll(m.yaw, m.v.y / sp, u.mv.side); u.lastV = m.v;
}
static void crash(Machine& m, Unit& u, f32 dt) {   // a flyer without lift: it falls, turns, bounces and lies
    if (u.fall != Fall::Falling) return; m.v.y -= 9.81f * dt; m.v = m.v * (1 - (m.type == Type::Bird ? .15f : .3f) * dt); if (u.netted) m.v = m.v * (1 - 1.5f * dt); m.p += m.v * dt; m.q = norm(axisAngle(u.spinAx, u.spinV * dt) * m.q); f32 g = landUnder(m.p) + (m.type == Type::Bird ? .16f : .07f); m.motor = toward(m.motor, 0, dt * .8f);
    if (m.p.y < g) { m.p.y = g; f32 hit = -m.v.y; if (hit > 1.2f) { u.thud = std::max(u.thud, clampf(hit / 9)); m.v = {m.v.x * .45f, hit * .22f, m.v.z * .45f}; u.spinV *= .5f; } else { m.v = {}; u.spinV = 0; u.fall = Fall::Lies; V3 up = rot(m.q, {0, 1, 0}); if (std::abs(up.y) < .8f) m.q = nlerp(m.q, axisAngle({0, 1, 0}, m.yaw), .8f); } }
}

void moveOne(u32 i, f32 dt) {
    Machine& m = ms[i]; Unit& u = us[i]; const Spec& S = specOf(m.type); body::Move& mv = u.mv; u.was = u.now; u.nSteps = 0; u.thud = 0; mv.time += dt; u.swapT = std::max(0.f, u.swapT - dt); if (m.type == Type::Hand || m.type == Type::Dog) { mv.pace += (len(flat(m.v)) - mv.pace) * (1 - std::exp(-6 * dt)); mv.stride += dt / body::strideTime(m.type, mv.pace); mv.stride -= std::floor(mv.stride); } mv.broken = m.type == Type::Hand ? u8((u.hp[2] <= 0) | (u.hp[3] <= 0) << 1 | (u.hp[1] <= 0) << 2) : m.type == Type::Dog || m.type == Type::Sentry ? u8((u.hp[1] <= 0) << 2) : u8(0); u.lastV = flies(m.type) && m.type == Type::Bird ? u.lastV : m.v; bool slack = m.battery <= 0 || m.drive == Drive::Off || m.health <= 0 || m.does == Does::Sit; mv.slack = slack;
    if (flies(m.type)) {
        if (u.fall != Fall::No) crash(m, u, dt); else if (m.type == Type::Hornet) hornetFly(m, u, S, dt); else if (m.type == Type::Bird) wing(m, u, S, dt); else hover(m, u, S, dt);
        mv.p = m.p; mv.v = m.v; mv.yaw = m.yaw; mv.lookYaw = u.lookYaw; mv.lookPitch = u.lookPitch; mv.act = u.fall != Fall::No || m.motor < .05f ? body::Crash : body::None; mv.aim = m.motor; u.now.pel = m.p; body::walk(u.g, m.type, mv, dt, groundAt, u.now, u.steps); u.now.pq = u.now.cq = u.now.hq = m.q; return;
    }
    if (u.fall == Fall::Falling) {
        setFloor(u.floorY); bool rest = body::tumble(u.doll, m.type, dt, groundAt, u.thud); body::lie(u.doll, m.type, u.now); m.p.x = u.now.pel.x; m.p.z = u.now.pel.z; m.p.y = groundAt(m.p.x, m.p.z, u.now.pel.y); setFloor(-1e9f); m.v = {}; u.fallT += dt; if (rest) { u.fall = Fall::Lies; u.fallT = 0; } m.motor = toward(m.motor, .1f, dt); m.q = u.now.pq; m.eye = body::eye(m.type, u.now).p; return;
    }
    if (u.fall == Fall::Lies) { m.v = {}; u.fallT += dt; m.motor = toward(m.motor, 0, dt); return; }
    if (u.fall == Fall::Tipped) { u.tip = std::min(1.55f, u.tip + (.6f + u.tip * 3) * dt); if (u.tip >= 1.55f && u.fallT == 0) { u.fallT = 1; u.thud = .9f; } m.v = {}; mv.v = {}; mv.turn = 0; mv.slack = true; setFloor(-1e9f); body::walk(u.g, m.type, mv, dt, groundAt, u.now, u.steps); f32 s = u.carry < 0 ? -1.f : 1.f; Quat q = axisAngle(rot(u.now.pq, {0, 0, 1}), -s * u.tip); V3 edge = u.now.pel + rot(u.now.pq, V3{s * .66f, -.5f, 0}); u.now.pel = edge + rot(q, u.now.pel - edge); u.now.pq = u.now.cq = u.now.hq = norm(q * u.now.pq); m.q = u.now.pq; for (f32& w : u.now.spin) w += dt * 6 * (m.motor); m.motor = toward(m.motor, 0, dt * .3f); return; }
    if (u.fall == Fall::No) ground(m, u, S, dt); else { m.v = {}; mv.turn = 0; }
    mv.p = m.p; mv.v = m.v; mv.yaw = m.yaw; mv.lookYaw = slack ? 0 : u.lookYaw; mv.lookPitch = slack ? 0 : u.lookPitch; mv.crouch = toward(mv.crouch, m.does == Does::Sit || (slack && m.drive == Drive::Off) ? 1.f : m.does == Does::Rack || (m.does == Does::Charge && m.type == Type::Dog) ? .8f : u.leap == 1 ? .45f : u.reloadT > 0 && m.type == Type::Hand && len(m.v) < .5f ? .7f : 0.f, dt * (u.leap ? 4.f : 1.6f));
    f32 busy = clampf(len(m.v) / S.run * 1.6f + std::abs(mv.turn) * .2f + (mv.act != body::None && mv.act != body::Listen ? .25f : 0)); m.motor += ((slack ? 0 : m.listens ? .02f : .08f + busy) - m.motor) * (1 - std::exp(-8 * dt)); m.q = axisAngle({0, 1, 0}, m.yaw);
    if (u.near_) { setFloor(u.floorY); body::Ctl c = u.now; u.nSteps = (u8)body::walk(u.g, m.type, mv, dt, groundAt, c, u.steps); setFloor(-1e9f);
        if (u.fall == Fall::Rises) { u.fallT += dt; f32 T = m.type == Type::Hand ? 2.2f : 1.4f, k = clampf(u.fallT / T); body::Ctl low = c; if (m.type == Type::Hand) { low.pel.y = m.p.y + mix(.32f, .62f, smooth(0, .6f, k)); low.cq = yawPitchRoll(m.yaw, -.75f); low.hand[0] = m.p + fwd(m.yaw) * .42f + rot(axisAngle({0, 1, 0}, m.yaw), V3{.24f, .06f, 0}); low.hand[1] = m.p + fwd(m.yaw) * .42f + rot(axisAngle({0, 1, 0}, m.yaw), V3{-.24f, .06f, 0}); } else low.pel.y = m.p.y + .18f; body::Ctl lying; body::lie(u.doll, m.type, lying); lying.curl = c.curl; for (u32 j = 0; j < 4; j++) lying.spin[j] = c.spin[j]; u.now = body::blend(body::blend(lying, low, smooth(0, .5f, k)), c, smooth(.45f, 1, k)); if (k >= 1) { u.fall = Fall::No; u.fallT = 0; } }
        else u.now = c; if (u.hop > 0) { u.now.pel.y += u.hop; for (u32 j = 0; j < 4; j++) { V3 home = u.now.pel + rot(u.now.pq, V3{j & 1 ? -.24f : .24f, -.38f, j < 2 ? -.52f : .52f}); u.now.foot[j] = mix(u.now.foot[j], home, smooth(0, .12f, u.hop)); } }
    } else { u.g.ready = false; if (u.fall == Fall::Rises && (u.fallT += dt) > 2) { u.fall = Fall::No; u.fallT = 0; } u.now.pel = m.p + V3{0, m.type == Type::Hand ? .97f : wheels(m.type) ? .55f : .53f, 0}; u.now.pq = m.q; u.now.cq = m.q; u.now.hq = yawPitchRoll(m.yaw + u.lookYaw, u.lookPitch); u.now.tY = u.lookYaw; u.now.tP = u.lookPitch; }
}
}
