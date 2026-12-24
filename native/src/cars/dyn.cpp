#include "dyn.h"
#include "../land/land.h"
namespace cars::dyn {
static f32 landHeight(f32 x, f32 z) { return land::height(x, z); } static u8 landKind(f32 x, f32 z) { auto s = land::spot(x, z); return s.water > .06f ? (u8)land::Water : (u8)s.kind; }
Land world{landHeight, landKind};
static f32 sgn(f32 x) { return x > 0 ? 1.f : x < 0 ? -1.f : 0.f; } using std::abs; using std::min; using std::max;
constexpr f32 RPM = 60 / TAU;
void frame(State& S) { S.X = rot(S.q, {1, 0, 0}); S.Y = rot(S.q, {0, 1, 0}); S.Z = rot(S.q, {0, 0, 1}); }
void weigh(State& S) { // weight, balance point and inertia from the empty vehicle plus whatever is on it
    const Spec& K = *S.K; f32 m = K.mass; V3 c = K.com * m; for (auto& l : S.loads) { m += l.kg; c += l.at * l.kg; } c = c / m; V3 I = K.inertia; auto add = [&](f32 kg, V3 d) { I.x += kg * (d.y * d.y + d.z * d.z); I.y += kg * (d.x * d.x + d.z * d.z); I.z += kg * (d.x * d.x + d.y * d.y); }; add(K.mass, K.com - c); for (auto& l : S.loads) add(l.kg, l.at - c);
    S.p += rot(S.q, c - S.com); S.com = c; S.I = I; S.m = m; S.Nr = K.mass * G * (K.trailer ? .92f : 1) / S.wheels; f32 mu = 0; for (u32 i = 0; i < S.wheels; i++) if (S.k[i].on) mu += S.k[i].su->mu; S.ms = m - mu;
}
void init(State& S, const Spec& K) {
    S = {}; S.K = &K; S.wheels = K.axles * 2; S.com = K.com; S.four = K.awd; S.cvt = K.drive.cvtHi; S.loads.reserve(16);
    for (u32 i = 0; i < S.wheels; i++) { auto& w = S.k[i]; w.i = i; w.axle = i / 2; w.front = w.axle == 0 && !K.trailer; w.side = i & 1 ? 1.f : -1.f; w.r = w.ru = K.radius[w.axle]; w.at = {w.side * K.track[w.axle], w.r, K.axleZ[w.axle]}; w.tw = K.width[w.axle]; w.su = w.axle ? &K.r : &K.f; w.kt = w.axle && K.tyre.kr > 0 ? K.tyre.kr : K.tyre.k; w.I = K.Iw[w.axle]; w.c = w.su->droop;
        f32 zf = K.axleZ[0], zr = K.axleZ[1], share = K.trailer ? .92f : w.axle ? (K.com.z - zf) / (zr - zf) : (zr - K.com.z) / (zr - zf); w.N0 = K.mass * G * share / 2; w.pre = w.N0 - w.su->mu * G - w.su->k * w.su->droop; w.ru = w.r + w.N0 / w.kt; w.N = w.N0; }
    weigh(S);
}
void put(State& S, const Pose& at) { S.q = norm(at.q); frame(S); S.p = at.p + rot(S.q, S.com); S.v = S.w = {}; for (u32 i = 0; i < S.wheels; i++) { auto& w = S.k[i]; w.c = w.su->droop; w.cv = w.om = w.ux = w.uy = 0; w.N = w.N0; w.Nl = -1; w.dig = 0; } S.we = 0; S.gear = 1; S.shiftT = 0; S.steer = 0; S.dir = 1; S.speed = 0; S.ab = S.al = {}; S.g = {0, 1, 0}; }

// Small bumps that no map holds: the same everywhere on every run
static f32 bumps(f32 x, f32 z) { return std::sin(x * 2.9f + z * 1.7f) * std::sin(z * 3.7f - x * .8f) * .55f + std::sin(x * 7.1f + 1) * std::sin(z * 6.3f) * .30f + std::sin(x * 15.7f + z * 5.1f) * std::sin(z * 13.9f - x * 3.3f) * .15f; }
static V3 forwardOf(const State& S, f32 delta) { f32 c = std::cos(delta), s = std::sin(delta); return -(S.Z * c + S.X * s); }
void look(State& S, Id self, f32) { // the nearest point of the ground's profile to the hub, so a tyre bridges ruts and climbs stones; then whatever stands on the ground, by rays of the physics
    static const f32 at[7] = {-1, -.62f, -.3f, 0, .3f, .62f, 1}; S.flat = S.Y.y > .30f; if (!S.flat) return;
    for (u32 i = 0; i < S.wheels; i++) {
        auto& w = S.k[i]; w.hub = S.toWorld({w.at.x, w.r - w.su->droop + w.c, w.at.z}); V3 f = norm(flat(forwardOf(S, w.delta)), {0, 0, -1}), side{-f.z, 0, f.x}, H0 = w.hub; f32 r = w.ru, ys[7]; for (int j = 0; j < 7; j++) ys[j] = world.height(H0.x + f.x * at[j] * r, H0.z + f.z * at[j] * r) - w.dig;
        f32 best = 1e9f, bs = 0, by = ys[3]; bool deep = ys[3] > H0.y - .02f; if (!deep) for (int j = 0; j < 6; j++) { f32 s0 = at[j] * r, ds = at[j + 1] * r - s0, dy = ys[j + 1] - ys[j], t = clampf(-(s0 * ds + (ys[j] - H0.y) * dy) / (ds * ds + dy * dy)), s = s0 + ds * t, y = ys[j] + dy * t, d = std::hypot(s, H0.y - y); if (d < best) { best = d; bs = s; by = y; } }
        V3 n = deep ? V3{0, 1, 0} : (V3{0, H0.y - by, 0} - f * bs) / max(best, 1e-3f), P = V3{H0.x, by, H0.z} + f * bs; f32 a = w.tw * .55f, gl = clampf((world.height(P.x + side.x * a, P.z + side.z * a) - world.height(P.x - side.x * a, P.z - side.z * a)) / (2 * a), -1.2f, 1.2f); n = norm(n - side * (gl * n.y)); f32 gap = deep ? H0.y - ys[3] : dot(H0 - P, n);
        u8 kind = world.kind(H0.x, H0.z); w.kind = kind; w.s = surfOf(kind); auto& Q = ground(w.s); f32 rough = bumps(H0.x, H0.z) * Q.rough; if (Q.wash > 0) rough += std::sin((dot(H0, f)) * 10.1f + w.side * .5f) * Q.wash * clampf((abs(S.speed) - 1.5f) / 4) * clampf(std::sin((H0.x + H0.z) * .093f) * 1.6f + std::sin((H0.x - H0.z) * .031f + 1) * .8f + .1f);
        gap -= rough; w.stands = {}; w.gv = {};
        // boards, stones, logs, floors, wrecks: three rays out of the hub
        V3 top = H0 + S.Y * .12f; static const f32 lean[3] = {0, .72f, -.72f}; for (int j = 0; j < 3; j++) { V3 d = norm(f * std::sin(lean[j]) - S.Y * std::cos(lean[j])); auto h = phys::ray(j ? H0 : top, H0 + d * (r + .12f), phys::World | phys::Moving, self); if (!h || h.normal.y < .15f) continue; f32 dist2_ = dot(H0 - h.at, h.normal); f32 real = len(H0 - h.at); f32 g = j ? max(dist2_, real * .92f) : max(dist2_, 0.f); if (g < gap - .012f) { gap = g; n = h.normal; P = h.at; w.stands = h.body; if (h.body) w.gv = phys::vel(h.body) + cross(phys::spin(h.body), P - phys::pose(h.body).p);
                switch (h.mat) { case phys::Mat::Wood: case phys::Mat::WoodLive: case phys::Mat::Board: case phys::Mat::Plastic: w.s = Surf::Wood; w.kind = (u8)land::Boards; break; case phys::Mat::Metal: case phys::Mat::Sheet: w.s = Surf::Metal; w.kind = (u8)land::Boards; break; case phys::Mat::Rock: case phys::Mat::Brick: case phys::Mat::Concrete: w.s = Surf::Rock; w.kind = (u8)land::Rock; break; case phys::Mat::Ice: w.s = Surf::Ice; break; default: break; } } }
        w.gap = gap; w.n = n; w.Pn = H0 - n * gap;
    }
}

// ---------------------------------------------------------------- the driver
static void pilot(State& S, f32 h) {
    const Spec& K = *S.K; auto& D = K.drive; auto& I = S.in; f32 V = abs(S.speed), vf = S.speed; bool on = S.on; f32 thr = on ? clampf(I.throttle, -1, 1) : 0, brk = on ? clampf(I.brake) : 0; if (D.kind == Drive::None) { S.thr = S.brk = S.hand = 0; return; }
    if (thr < 0 && (vf > .7f || (S.dir > 0 && vf > .25f))) { brk = max(brk, -thr); thr = 0; } else if (thr > 0 && (vf < -.7f || (S.dir < 0 && vf < -.25f))) { brk = max(brk, thr); thr = 0; }
    if (thr < -.02f && S.dir > 0 && V < .8f) { S.dir = -1; S.gear = -1; S.next = 0; S.shiftT = max(S.shiftT, .25f); } else if (thr > .02f && S.dir < 0 && V < .8f) { S.dir = 1; S.gear = 1; S.next = 0; S.shiftT = max(S.shiftT, .25f); }
    // a trigger pulled flat is "as much as it takes", not "all of it": what the tyres cannot take is held back in the drive line (carry() below). Here the pedal only gets a foot's weight: soft at the start of the way, down in a fifth of a second
    f32 t = abs(thr), grip = 1; if (I.analog) t = t * (.55f + .45f * t); { bool pulled = on && I.hand > .3f && V > 2.5f; S.help = pulled ? max(0.f, S.help - h * 8) : min(1.f, S.help + h * 1.4f); }
    if (D.diesel) { f32 f = (S.k[0].N + S.k[1].N) / S.k[0].N0 / 2; if (f < .12f) grip *= .3f; }
    S.thr += clampf(t * grip - S.thr, -h * 9, h * (I.analog ? 5.5f : 5.2f)); S.brk += clampf(brk - S.brk, -h * 9, h * (I.analog ? 8 : 6)); S.hand = on ? clampf(I.hand) : max(clampf(I.hand), S.free ? 0.f : 1.f);
    S.low = I.low && D.low > 0; S.lock = I.lock; S.stuckT = clampf(S.stuckT + (S.spin > .3f && V < 9 ? h : V > 13 ? -h * .5f : 0)); S.four = K.awd || (D.part && (S.low || (S.four ? S.stuckT > 0 : S.stuckT > .6f)));
    S.hold = on && S.run && t < .02f && brk < .02f && V < (S.hold ? 1.2f : .55f) && !S.free;   // engine on and nobody on the pedals: the foot rests on the brake. Engine off: it rolls, that is the trick with the hill
    S.startT = t > .02f && V < .6f ? min(2.f, S.startT + h) : V > .6f ? 0 : S.startT * .99f; f32 hb = K.brakes.hold; S.foot = S.hold ? hb : max(S.brk, on && S.run && t > .02f && brk < .02f && V < .6f && S.speed * S.dir < .05f ? hb * clampf(1.15f - S.startT * 4.f) : 0);
    // Steering. Full stick means "as much as the front tyres can use at this speed", so it neither ploughs on nor runs on rails; hands are quick when slow and calm when fast. Without the engine the wheel is heavy.
    f32 L = K.axleZ[1] - K.axleZ[0], s = clampf(I.steer, -1, 1), rate = K.steer.rate / (1 + V / 20) * (S.run || K.electric || K.bars ? 1.f : .45f + .55f * clampf(V / 6)), beta = V > 3 ? std::atan2(S.sideR, max(V, 3.f)) : 0, goal, lock = K.steer.lock;
    if (S.wanted) { goal = clampf(S.want + clampf(sgn(beta) * max(0.f, abs(beta) - .07f), -.5f, .5f) * .9f * clampf((V - 3) / 4), -lock, lock); rate = K.steer.rate * 1.2f; }
    else { f32 ay = min(S.mu * .84f, K.track[0] / max(S.com.y, .2f) * .74f /* before it tips */) * G, lim = min(lock, std::atan(L * ay / max(V * V, .5f)) + (.030f + S.mu * .030f) * K.steer.calm), over = clampf(abs(beta) - .06f, 0, .5f); bool into = s != 0 && sgn(s) == sgn(beta);   // tail out: more lock to catch it, less to make it worse
        f32 e = I.analog ? sgn(s) * std::pow(abs(s), 1.25f) : s; goal = e * (lim + (into ? over * 1.15f : -min(over * .55f, lim * .5f))); goal += sgn(beta) * clampf(abs(beta) - .07f, 0, .45f) * .6f * clampf((V - 3) / 5) * (1 - .35f * abs(s)); }
    bool back = abs(goal) < abs(S.steer) || sgn(goal) != sgn(S.steer); f32 q = h * rate * (back ? 1.45f : 1); S.steer = clampf(S.steer + clampf(goal - S.steer, -q, q), -lock, lock);
}
// ---------------------------------------------------------------- engine to wheels
static void gearbox(State& S, f32 h) {
    const Spec& K = *S.K; auto& D = K.drive; S.shifted = false; if (D.kind == Drive::None || D.kind == Drive::Electric) return; f32 V = abs(S.speed), r = S.k[2].r; i32 n = D.n; if (S.shiftT > 0) { S.shiftT -= h; if (S.shiftT <= 0 && S.next) { S.gear = S.next; S.next = 0; } return; } if (S.dir < 0) { S.gear = -1; return; } if (S.gear < 1) S.gear = 1;
    if (D.kind == Drive::Cvt) { S.gear = 1; f32 a = mix(D.shiftAt0, D.shiftAt1, S.thr), wheel = V / r * RPM * D.final; S.cvt += (clampf(a / max(wheel, 1.f), D.cvtLo, D.cvtHi) - S.cvt) * min(1.f, h * 5); return; }
    f32 low = S.low ? D.low : 1, wheel = V / r * RPM * D.final * low, t = S.thr; auto at = [&](i32 g) { return wheel * D.gears[g - 1]; }; bool dz = D.diesel, au = D.kind == Drive::Auto; f32 up = dz ? D.max * (.80f + .16f * t) : au ? 1750 + 2950 * std::pow(t, 1.25f) : 2350 + 2150 * std::pow(t, 1.1f), dn = dz ? D.max * (.30f + .14f * t) : au ? 1050 + 1500 * std::pow(t, 1.6f) : 1250 + 1300 * std::pow(t, 1.4f); i32 g = S.gear;
    bool down = S.thr < .05f && S.gradeF > .04f;   // a shut throttle on a downhill keeps the gear, so the engine holds the van back
    if (g < n && at(g) > (down ? D.max * .86f : up) && S.spin < .5f && S.sinceShift > .7f && (au || S.m * G * (max(0.f, -S.gradeF) + .035f) * r / (D.gears[g] * D.final * low * D.eff) < (dz ? .5f : .82f) * D.at(at(g + 1)))) g++; else if (g > 1 && at(g) < (down ? 1900 : dn) && at(g - 1) < D.max * .92f && S.sinceShift > .55f) g--; S.sinceShift += h;
    if (g != S.gear) { S.next = g; S.shiftT = D.shift; S.sinceShift = 0; S.shifted = true; }
}
static void diff(Wheel& a, Wheel& b, f32 T, f32 l0, f32 l1, f32 h, bool hard) { f32 cap = hard ? 1e6f : l0 + l1 * abs(T), m = min(a.I, b.I) * .36f / h, q = clampf((a.om - b.om) * m, -cap, cap); a.Td += T / 2 - q; b.Td += T / 2 + q; }
// What the driven wheels can put on the ground now, as torque: the grip that the bend leaves over, and a little more so that a start still throws stones. Whoever pulls the handbrake gets all of it.
static f32 carry(State& S, u32 a) {
    Wheel &l = S.k[a], &r = S.k[a + 1]; auto left = [&](Wheel& w) { f32 use = max(clampf(S.bendUse), clampf(abs(w.Fy) / max(w.cap, 1.f))) * .92f, kp = ground(w.s).kp, over = max(0.f, abs(w.ratio) / kp - 1); return w.cap * w.r * std::sqrt(1 - use * use) * clampf(1.12f + .16f * clampf(1.5f - abs(S.speed) / 4) - .22f * use - over * (.5f - .3f * clampf(1.5f - abs(S.speed) / 4)), .35f, 1.3f); };
    f32 x = left(l), y = left(r); return 2 * min(x, y) + .5f * abs(x - y);
}
static void driveline(State& S, f32 h) {
    const Spec& K = *S.K; auto& D = K.drive; auto* w = S.k; bool alive = S.run && S.power > 0 && S.cutT <= 0; for (u32 i = 0; i < S.wheels; i++) w[i].Td = 0; S.J = 0; if (D.kind == Drive::None) return; f32 fw = (w[0].om + w[1].om) / 2, rw = (w[2].om + w[3].om) / 2;
    if (D.kind == Drive::Electric) { f32 P = D.kw * 1000 * S.power, sum = 0; auto one = [&](f32 om, f32 share, Wheel& a, Wheel& b) { f32 v = om * S.dir, top = min(D.nm * D.ratio * share, P * share / max(abs(om), 8.f)) * (abs(om) * D.ratio * RPM > D.max ? 0.f : 1.f), T = alive ? S.thr * top * S.dir : 0; if (alive && S.thr < .04f && v > .4f) T = -D.regen * S.m * G * K.radius[0] * share * clampf(v * K.radius[0] / 4) * S.dir; if (D.tc && T * om >= 0) { f32 sp = max(a.ratio * S.dir, b.ratio * S.dir); S.tcK = sp > .10f ? max(.05f, S.tcK - h * 14) : min(1.f, S.tcK + h * 3); T *= S.tcK; } diff(a, b, T * D.eff, D.lsd0, D.lsd1, h, false); sum += T; };
        one(fw, D.split, w[0], w[1]); one(rw, 1 - D.split, w[2], w[3]); S.we = abs(rw) * D.ratio; S.mtq = sum; S.load += (S.thr - S.load) * min(1.f, h * 9); S.burnt += max(0.f, abs(sum) * abs(rw)) * h; return; }
    bool four = S.four, rev = S.gear < 0; f32 out = four ? (fw + rw) / 2 : rw, ratio = (D.kind == Drive::Cvt ? rev ? -D.rev : S.cvt : rev ? -D.rev : D.gears[clampf(f32(S.gear - 1), 0, 5) > 0 ? S.gear - 1 : 0]) * D.final * (S.low ? D.low : 1), wt = out * ratio, idle = D.idle / RPM; bool shifting = S.shiftT > 0; S.ratioNow = ratio; const bool slow = D.diesel; f32 most = 1e9f; if (S.help > 0 && !slow) { most = carry(S, 2) + (four ? carry(S, 0) : 0); most = max(most, S.m * 1.2f * S.k[2].r * .25f) / max(S.help, .05f); }
    // engine: what it gives at this speed and pedal, less its own friction and pumping
    f32 rpm = S.we * RPM, blip = shifting && D.kind == Drive::Manual ? 0.f : 1.f, fr = (D.fric0 + D.fric1 * rpm) * clampf(S.we / 12), pw = S.power * (S.misfire > 0 && std::sin(S.t * 61) + std::sin(S.t * 23.7f) < S.misfire * 2.4f - 1.6f ? .1f : 1.f), thr = S.thr * blip, gov = clampf((idle - S.we) * .035f + .10f, 0, .6f); thr = max(thr, gov); if (D.diesel) thr = max(thr, clampf((D.idle * 1.02f + (D.max - D.idle) * S.thr - rpm) * .02f)) * clampf((D.max * 1.04f - rpm) * .02f); if (rpm > D.max) thr *= clampf(1 - (rpm - D.max) / 120);
    f32 Te = alive ? thr * (D.at(rpm) + fr) * pw - fr : -fr * 1.4f, Tp = 0, Tt = 0, bear = most / max(abs(ratio) * D.eff, .1f); if (D.kind != Drive::Auto && Te > bear) Te = bear; S.load += (clampf(max(S.thr * blip, gov * .4f)) * (alive ? 1.f : 0.f) - S.load) * min(1.f, h * 10);
    if (!alive) { S.we = max(0.f, S.we + Te / D.Ie * h); if (S.we < 8) S.we = 0; S.clutchK = 0; S.stuck = false; return; }    // the engine is off: out of gear, it rolls silently
    if (D.kind == Drive::Auto) {
        if (wt < S.we) { f32 nu = clampf(wt / max(S.we, 1.f), -1, 1), c = nu < .72f ? 1.f : 1 - std::pow((nu - .72f) / .28f, 1.6f); Tp = D.kf * S.we * S.we * c; Tt = Tp * max(1.f, D.tr - (D.tr - 1) * max(nu, 0.f) / .86f); } else { Tp = -min(D.kf * wt * wt, 260.f) * clampf((wt - S.we) / max(wt, 20.f) * 5.5f); Tt = Tp; }
        S.lockUp += ((S.gear >= 3 && !shifting && S.thr < .7f && abs(wt - S.we) < 60 ? 1.f : 0.f) - S.lockUp) * min(1.f, h * 3); if (S.lockUp > .02f) { f32 c = clampf((S.we - wt) * D.Ie * .3f / h, -300, 300) * S.lockUp; Tp = Tp * (1 - S.lockUp) + c; Tt = Tt * (1 - S.lockUp) + c; } if (shifting) { Tt *= .35f; Tp *= .7f; } Tt = min(Tt, bear);
    } else {
        f32 bite = D.bite / RPM, k; if (shifting) k = 0; else if (D.kind == Drive::Cvt) k = clampf((S.we - bite) / 45); else { bool slow = abs(wt) < idle * 1.15f; k = slow ? S.thr > .02f && wt > -5 ? std::pow(clampf((S.we - idle * .8f) / (idle * (.9f + S.thr * .9f))), 1.4f) : 0.f : 1.f; }
        S.clutchK += clampf(k - S.clutchK, -h * 14, h * (shifting ? 14 : 5)); f32 cap = (D.clutch > 0 ? D.clutch : D.at(4000) * 1.6f) * S.clutchK, gap = S.we - wt;
        // the plate slips with a steady drag until both sides turn alike, then engine and wheels are one mass until the drag is not enough
        if (S.stuck && (S.clutchK < .06f || abs(S.plate) > cap * 1.02f)) S.stuck = false; else if (!S.stuck && S.clutchK > .06f && (abs(gap) < 2.5f || gap * S.gap0 < 0)) S.stuck = true; S.gap0 = gap;
        if (S.stuck) { S.J = D.Ie * ratio * ratio; S.we += clampf(wt - S.we, -400 * h, 400 * h); if (abs(wt - S.we) < 4) S.we = max(0.f, wt); Tt = Tp = Te; } else { Tt = Tp = cap * sgn(gap); if (Tt > bear) Tt = Tp = bear; }
    }
    if (S.J <= 0) S.we = max(0.f, S.we + (Te - Tp) / D.Ie * h); if (S.we < idle * .35f) S.we += (idle * .35f - S.we) * min(1.f, h * 12); S.we = min(S.we, D.max * 1.15f / RPM);
    S.burnt += max(0.f, Te + fr) * S.we * h; f32 T = (S.shaft ? 0 : Tt) * ratio * D.eff; if (Tt * ratio * out < 0) T = Tt * ratio / D.eff * .92f; S.mtq = Tp;
    if (four) { f32 c = min(w[0].I, w[2].I) * .32f / h * 2, q = clampf((fw - rw) * c, -4000, 4000); diff(w[0], w[1], T / 2 - q, 15, .02f, h, false); diff(w[2], w[3], T / 2 + q, D.lsd0, D.lsd1, h, S.lock); } else diff(w[2], w[3], T, D.lsd0, D.lsd1, h, S.lock && D.lock);
}
// ---------------------------------------------------------------- forces of one small step
static void forces(State& S, f32 h, f32 wet, f32 frost) {
    const Spec& K = *S.K; const V3 u = S.Y; u32 nw = S.wheels; S.F = S.T = {}; S.t += h; S.ground = 0; if (S.cutT > 0) S.cutT -= h;
    f32 vx = dot(S.X, S.v), vz = dot(S.Z, S.v), yr = dot(S.Y, S.w); S.speed = -vz; f32 V = abs(vz); S.yawRate = yr; S.sideR = -(vx + yr * (K.axleZ[1] - S.com.z)) * sgn(-vz == 0 ? 1 : -vz); S.gradeF = S.Z.y;   // sideR: sideways speed of the back axle, positive when steering left would catch it
    f32 d0 = S.steer + S.bent * .06f, muF = 0, muN = 0, bump = 0, L = max(K.axleZ[1] - K.axleZ[0], .5f);
    { f32 g = S.on && abs(S.in.throttle) > .4f ? sgn(S.in.throttle) : 0; if (g != 0 && g != S.gas) { if (S.gas != 0 && V < 1.4f) { S.rock = min(1.f, S.rock + .3f); for (u32 i = 0; i < nw; i++) S.k[i].dig *= .5f; } S.gas = g; } if (S.rock > 0) S.rock = max(0.f, S.rock - h * (V > 2.5f ? .7f : .035f)); }   // rocking it out of a hole
    for (u32 i = 0; i < nw; i++) {
        Wheel& k = S.k[i]; Wheel& ax = S.k[i ^ 1]; const Spring& su = *k.su; k.delta = 0; if (k.front) { k.delta = d0; if (abs(d0) > .02f) k.delta = std::atan(L / (L / std::tan(d0) + k.at.x)); }   // the inner wheel turns further
        k.hub = S.toWorld({k.at.x, k.r - su.droop + k.c, k.at.z}); V3 f = forwardOf(S, k.delta); k.d = 0;
        if (!S.flat) { k.N = 0; k.cv += (-k.c * 40 - k.cv * 6) * h; k.c = clampf(k.c + k.cv * h, 0, su.travel); k.om *= .995f; continue; }
        f32 ru = k.on ? k.ru - (1 - k.p) * K.tyre.wall * .82f * (K.radius[k.axle] / K.radius[0]) : .17f; const V3 n = k.n; k.d = ru - dot(k.hub - k.Pn, n); k.P = k.hub - n * (ru - k.d);
        // the tyre is a spring too; past its side wall the rim meets the ground
        V3 hv = S.velAt(k.hub) + u * k.cv - k.gv; f32 vn = dot(hv, n), wall = K.tyre.wall * .85f * (.3f + .7f * k.p), N = 0; if (k.d > 0) { f32 kt = k.on ? k.kt * (.35f + .65f * k.p) : 9e5f; N = kt * k.d + K.tyre.c * -vn * clampf(k.d / .008f) * (1 + 2 * (1 - k.p)); if (k.d > wall) { N += kt * 5 * (k.d - wall); k.rim = max(k.rim, (k.d - wall) * kt * 6); } N = clampf(N, 0, S.m * G * 6); } k.N = N; if (N > 0) S.ground++;
        // spring, damper, anti-roll bar, bump stop
        f32 nu = dot(n, u), v1 = k.cv, damp = (v1 > 0 ? su.bump : su.reb) * v1 / (1 + abs(v1) * .55f), c = K.pivotF && !k.axle ? (k.c + ax.c) / 2 : k.c, Fs = k.pre + su.k * c + damp + (su.arb > 0 ? su.arb * (k.c - ax.c) : 0), x = c - (su.travel - .035f); if (x > 0) Fs += su.k * x * (3 + sq(x / .016f) * 2.2f); Fs = clampf(Fs, 0, S.m * G * 5.5f); if (x > .012f && v1 > .5f) k.hit = max(k.hit, clampf(v1 / 2.6f));
        // the hub's own up and down, relative to a body that is itself being thrown about
        f32 au = dot(S.ab + cross(S.al, k.hub - S.p), u); k.cv += ((N * nu - Fs - k.down) / su.mu - G * u.y - au) * h / (1 + ((v1 > 0 ? su.bump : su.reb) + K.tyre.c) * h / su.mu); k.cv = clampf(k.cv, -9, 9); k.c += k.cv * h; f32 push = Fs; if (k.c > su.travel + .02f) { k.c = su.travel + .02f; if (k.cv > 0) { k.hit = max(k.hit, clampf(k.cv / 2.6f)); k.cv = 0; } push = max(Fs, N * nu); } if (k.c < 0) { k.c = 0; k.cv = max(k.cv, 0.f); }
        S.force(u * push, k.hub); bump += k.Nl < 0 ? 0 : abs(N - k.Nl); k.Nl = N; if (N <= 0) { k.ux *= .9f; k.uy *= .9f; k.Fx = k.Fy = 0; k.cap = 0; continue; }
        S.force((n - u * nu) * N, k.hub);   // what of the ground's push does not go along the strut goes straight into the body (a wheel climbing a rock shoves the van back)
        k.t = norm(f - n * dot(f, n)); k.b = cross(k.t, n); V3 pv = S.velAt(k.P) - k.gv; k.Vx = dot(pv, k.t); k.Vy = dot(pv, k.b);
        const Ground& Q = ground(k.s); f32 tr = tread(K.tyre.tread, k.s), mu = Q.mu * (1 - wet * (1 - Q.wet)) * (1 - frost * (1 - Q.frost)) * tr * K.grip * (k.on ? .62f + .38f * k.p : .55f), nr = N / S.Nr; mu *= clampf(1.09f - .09f * nr, .70f, 1.09f); k.stiff = 1 / clampf(.62f + .38f * nr, .7f, 1.5f); if (k.s == Surf::Water) mu *= clampf(1.2f - V * .02f, .4f, 1); if (S.rock > 0 && mu < .62f) mu = min(.62f, mu * (1 + .9f * S.rock)); k.mu = mu; k.cap = mu * N; if (k.front || K.trailer) { muF += mu; muN++; }
        // a wheel that spins in soft ground digs a hole; it climbs out by rolling
        f32 soft = Q.soft * (1 + wet * .6f); if (soft > 0) { f32 sv = max(0.f, abs(k.om * k.r) - abs(k.Vx)); k.dig = clampf(k.dig + soft * sv * clampf(1 - V / 2) * h * .035f * (k.dig < k.r * .55f ? 1.f : 0.f) - k.dig * max(0.f, V - .25f) * h * 1.6f, 0, k.r * .6f); } else k.dig *= 1 - min(1.f, V * h * 3);
        k.rr = (min(Q.rr, .02f) + (1 - k.p) * .16f) * N * k.r; k.res = (max(0.f, Q.rr - .02f) * (tr > 1.2f ? .8f : 1.f) + k.dig / k.r * .85f + (k.on ? 0.f : .35f)) * N;
    }
    if (muN > 0) S.mu += (muF / muN - S.mu) * min(1.f, h * 6); S.bump += (clampf(bump / (S.m * G) * 1.6f * clampf(V / 3)) - S.bump) * min(1.f, h * 7);
    // pedals to wheel brakes, with ABS where the vehicle is young enough
    gearbox(S, h); auto& B = K.brakes; f32 foot = S.foot, dec = clampf(S.g.z); S.absOn = max(0.f, S.absOn - h * 4); u32 locked = 0; f32 servo = S.run || K.electric || K.bars ? 1.f : .55f;
    for (u32 i = 0; i < nw; i++) { Wheel& k = S.k[i]; f32 t = foot * (k.axle ? B.r * (1 - .38f * dec) : B.f) * S.brakes * servo; bool lockd = abs(k.om * k.r) < abs(k.Vx) * .25f && abs(k.Vx) > 2.2f && t > 0;
        if (B.abs && S.help > .2f) { f32 e = ground(k.s).kp * (1.05f - (k.axle ? .70f : .60f) * S.bendUse) + k.ratio * sgn(k.Vx), most = abs(k.Vx) < 1.4f ? 1e9f : max(0.f, abs(k.Fx) * k.r + clampf(e, -.4f, .25f) * k.N * k.r * 3.2f); if (most < t) { t = most; if (foot > .05f) S.absOn = 1; } } else { k.lockT = lockd ? k.lockT + h : max(0.f, k.lockT - h * 2.5f); t *= 1 - .52f * clampf((k.lockT - .22f) * 4); }   // no ABS: a sliding wheel is given back a little pedal, as a driver would
        if (S.escI == (i32)i) t += S.escT; if (k.axle) t += S.hand * B.hand; if (lockd) locked++; k.Tb = t; }
    S.squeal += (clampf(foot * clampf(V / 3) * clampf(6 - V) * .3f + (locked ? .2f : 0)) - S.squeal) * min(1.f, h * 6);
    // tyres and driveline, four small steps
    constexpr int NI = 4; f32 hi = h / NI, slow = 1 - clampf(V / 2.2f), sm = 0, spun = 0; auto& Y = K.tyre; for (u32 i = 0; i < nw; i++) S.k[i].sFx = S.k[i].sFy = 0;
    for (int it = 0; it < NI; it++) {
        driveline(S, hi); u32 n0 = S.four ? 0 : 2; if (S.J > 0 && nw > n0) { // the engine's flywheel hangs on the driven wheels: share what it holds back between them
            f32 t = 0, I = S.J; for (u32 i = n0; i < nw; i++) { Wheel& k = S.k[i]; I += k.I; t += k.Td - k.Fx0 * k.r - sgn(k.om) * min(k.Tb + k.rr, abs(k.om) * k.I / hi + abs(k.Td)); } f32 hold = -S.J * t / I; S.plate = -hold / max(abs(S.ratioNow), .1f); for (u32 i = n0; i < nw; i++) S.k[i].Td += hold / f32(nw - n0); }
        for (u32 i = 0; i < nw; i++) { Wheel& k = S.k[i];
            if (k.N <= 0 || !S.flat) { f32 o = k.om + k.Td / k.I * hi, d = (k.Tb + 6) / k.I * hi; k.om = abs(o) < d ? 0 : clampf(o - sgn(o) * d, -260, 260); if (S.help > 0 && S.flat && V > 3) { f32 roll = -vz / k.r, much = abs(k.om - roll) - abs(roll) * .12f; if (much > 0) k.om -= sgn(k.om - roll) * much * min(1.f, hi * 14) * S.help; } /* a wheel in the air neither races nor stands: it lands rolling */ k.ratio = 0; k.ang += k.om * hi; continue; }
            const Ground& Q = ground(k.s); f32 sx = k.om * k.r - k.Vx, Vt = max(abs(k.Vx), abs(k.om * k.r)); k.ux = (k.ux + sx * hi) / (1 + hi * Vt / Y.Lx); k.uy = (k.uy - k.Vy * hi) / (1 + hi * Vt / Y.Ly); f32 a = k.ux / Y.Lx / Q.kp, b = k.uy / Y.Ly / Q.ap * k.stiff, rho = std::hypot(a, b), top = 1.25f + 9 * clampf(Vt / 5); if (rho > top) { f32 q = top / rho; k.ux *= q; k.uy *= q; a *= q; b *= q; rho = top; }
            f32 f = rho > 1e-5f ? std::sin(Q.C * std::atan(Q.B * rho)) / rho : Q.B * Q.C, lo = slow * min(1.f, k.N / k.N0), Fx = k.cap * f * a + sx * 1800 * lo, Fy = k.cap * f * b - k.Vy * 5200 * lo * (S.m / 2500), q = std::hypot(Fx, Fy); if (q > k.cap) { Fx *= k.cap / q; Fy *= k.cap / q; }
            k.Fx0 = Fx; k.rho = rho; k.ratio = k.ux / Y.Lx; k.sFx += Fx; k.sFy += Fy; f32 o = k.om + (k.Td - Fx * k.r) / k.I * hi, d = (k.Tb + k.rr) / k.I * hi; k.om = abs(o) <= d ? 0 : o - sgn(o) * d; if (!k.on) k.om = 0; k.ang += k.om * hi; }   // brakes and rolling drag are dry friction: they stop a wheel, they never push it
    }
    for (u32 i = 0; i < nw; i++) { Wheel& k = S.k[i]; k.down = 0; k.ang = std::fmod(k.ang, TAU); if (k.N <= 0 || !S.flat) { k.slipV *= .8f; continue; } f32 Fx = k.sFx / NI, Fy = k.sFy / NI; k.Fx = Fx; k.Fy = Fy; f32 drag = ground(k.s).drag * k.Vx * abs(k.Vx) + k.res * clampf(k.Vx * 9, -1, 1); S.force(k.t * (Fx - drag), k.P); S.force(k.b * Fy, k.P + u * k.su->rc);
        f32 sx = abs(k.om * k.r - k.Vx), past = clampf((k.rho - .85f) / 1.6f) * clampf((sx + abs(k.Vy)) / 2); k.slipV += (past - k.slipV) * min(1.f, h * 16); sm = max(sm, k.slipV); if (abs(k.om * k.r) > abs(k.Vx)) spun = max(spun, clampf((sx - 1) / 6) * past); }
    for (u32 a = 0; a < K.axles; a++) { Wheel &l = S.k[a * 2], &r = S.k[a * 2 + 1]; f32 q = (l.Fy + r.Fy) * l.su->rc / (r.at.x - l.at.x); l.down = q; r.down = -q; }   // the part of the weight shift that goes through the linkage, not the springs
    S.slip += (sm - S.slip) * min(1.f, h * 12); S.spin += (spun - S.spin) * min(1.f, h * 8);
    // Hands and feet that keep it straight. The car turns as the wheel says, as far as there is grip for it, and it does not look further past its way than a few degrees: what is too much is taken out as a turning moment, never more than the four tyres could give. Off while the handbrake is pulled at speed: that is the way to slide
    { f32 cap = 0, ay = S.mu * G; for (u32 i = 0; i < nw; i++) cap += S.k[i].cap; f32 vv = max(V, 1.f), ref = S.speed * std::tan(S.steer) / (L * (1 + V * V / 1100)), most = .92f * ay / vv; S.bendUse += (clampf(abs(ref) * vv / max(ay, .5f)) * clampf((V - 2) / 3) - S.bendUse) * min(1.f, h * 14); ref = clampf(ref, -most, most); S.escI = -1; S.esc = max(0.f, S.esc - h * 4);
        if (K.help > 0 && S.ground >= 1 && V > 3 && S.help > 0 && !K.trailer) /* on fewer wheels it can do less, for the grip under them is its measure */ { f32 past = std::atan2(vx, abs(vz)) * sgn(-vz == 0 ? 1 : -vz) /* + = it goes to the right of where it looks */, much = sgn(past) * max(0.f, abs(past) - .055f), e = ref - yr - much * 3.2f, M = S.I.y * e * 7, top = cap * .55f * L * .5f; M = clampf(M, -top, top) * K.help * S.help * clampf((V - 3) / 4) * (.45f + .55f * f32(S.on)); S.T += S.Y * M; if (abs(e) > .2f) S.esc = 1; }
        // over a hump: it comes down again sooner than a stone would, and does not turn on its way
        else if (K.help > 0 && S.ground == 0 && S.flat && V > 4 && S.help > 0 && !K.trailer) { f32 past = std::atan2(vx, abs(vz)) * sgn(-vz == 0 ? 1 : -vz); S.T += S.Y * ((-yr * 2.2f - clampf(past, -.6f, .6f) * 3) * S.I.y * S.help) - S.Z * (dot(S.w, S.Z) * S.I.z * 1.5f); S.F.y -= S.m * G * .7f; }
        // it does not fall over because a wheel dropped off the edge of the road: past the lean its springs allow it is held, as far as the weight on its own wheels could hold it. Thrown further than that it rolls
        if (K.help > 0 && S.ground >= 1 && !K.trailer && !K.pivotF) { V3 n; for (u32 i = 0; i < nw; i++) n += S.k[i].n; n = norm(n, {0, 1, 0}); f32 lean = std::asin(clampf(dot(S.X, n), -1, 1)), past = max(0.f, abs(lean) - .11f), top = S.m * G * K.track[0] * .8f; if (past > 0 && abs(lean) < 1) S.T += S.Z * clampf(-sgn(lean) * past * top * 5 - dot(S.w, S.Z) * S.I.z * 6, -top, top) * K.help; } }
    f32 ka = K.aero * len(S.v); S.force(S.v * -ka, S.p + V3{0, .1f, 0}); S.T -= S.w * S.I * .02f;
}
static void integrate(State& S, f32 h) {
    f32 fu = dot(S.F, S.Y); S.ab = S.F / S.m + S.Y * (fu * (1 / S.ms - 1 / S.m)) + V3{0, -G, 0}; S.al = S.turned(S.T); S.v += S.ab * h; S.w += S.al * h; f32 sp = len(S.w); if (sp > 14) S.w *= 14 / sp;
    V3 a = S.ab + V3{0, G, 0}, g = V3{dot(S.X, a), dot(S.Y, a), dot(S.Z, a)} / G; S.g += (g - S.g) * min(1.f, h * 28); S.p += S.v * h; Quat d = Quat{S.w.x * h / 2, S.w.y * h / 2, S.w.z * h / 2, 0} * S.q; S.q = norm(Quat{S.q.x + d.x, S.q.y + d.y, S.q.z + d.z, S.q.w + d.w}); frame(S);
}
void step(State& S, f32 h, f32 wet, f32 frost) { pilot(S, h); forces(S, h, wet, frost); integrate(S, h); }
}
