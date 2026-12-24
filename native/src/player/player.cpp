// Joins the parts of the player, in the right order, once a step: hands and their work, legs, body, head, gun, picture, signs.
#include "parts.h"
#include "../cars/cars.h"
#include "../hack/hack.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
#include "../ui/ui.h"
namespace player {
State S; Build who; Rng rng; static phys::Walker W0; static f32 rumbleT[4]; static Rumble rum; static f32 yawWas, pitchWas; static f32 beat; static bool bodyLong;
const State& me() { return S; } State& write() { return S; }

// ---- the real world, as the legs see it
World_ real{[](V3 v, bool j, f32 dt) { auto r = phys::walk(W0, v, j, dt); if (f32 g = land::height(r.p.x, r.p.z); r.p.y < g - .06f) { r.p.y = g; r.ground = true; phys::place(W0, r.p); } return r; }, [](V3 p) { phys::place(W0, p); }, [](f32 h) { phys::size(W0, h); }, [](f32 h) { return phys::fits(W0, h); },
    [](V3 a, V3 b) { return phys::ray(a, b, phys::World | phys::Moving, S.inCar ? S.inCar : W.player); },   // ground, trunks and boulders are in it
    [](f32 x, f32 z) { return land::spot(x, z); }, [](f32 x, f32 z) { return land::height(x, z); }, [](f32 x, f32 z) { return land::waterLevel(x, z); }, [](V3 p) { return forest::bush(p); }};
World_* world = &real;

void rumble(f32 low, f32 high, f32 lt, f32 rt, f32 s) { f32* v[4] = {&rum.low, &rum.high, &rum.lt, &rum.rt}; f32 n[4] = {low, high, lt, rt}; for (int i = 0; i < 4; i++) if (n[i] >= *v[i] || rumbleT[i] <= 0) if (n[i] > 0) { *v[i] = clampf(n[i]); rumbleT[i] = s; } }
void shove(V3 v) { L.v.x += v.x; L.v.z += v.z; if (v.y > 1) L.thrown = std::max(L.thrown, v.y); if (len(flat(v)) > 2) L.stun = std::max(L.stun, .3f); }
void teleport(V3 p, f32 yaw) { S.p = p; S.yaw = wrapAngle(yaw); yawWas = S.yaw; legsPlace(p); H.fresh = true; Vw.cut = true; Vw.bodyYaw = S.yaw; }
static bool footThird, carThird;   // from behind is asked for on foot and in a car apart: nobody gets behind the car who has not asked for it there
void enter(Id c, i32 s) { if (auto* k = cars::find(c); !k || cars::seats(k->type).empty()) return; /* a trailer has no seat */ s = std::clamp(s, 0, (i32)cars::seats(cars::find(c)->type).size() - 1); handsSpent = true; Pose e = eyes(); Vw.eyeWas = e; if (!S.inCar) { footThird = S.third; S.third = carThird || plat::option("third") == "1"; Vw.k = S.third ? 1.f : 0.f; } S.inCar = c; S.seat = s; L.mode = Mode::Seat; L.v = {}; L.want = 0; carried = {}; Vw.cut = true; S.yaw = 0; S.pitch = 0; }
void leave() { if (!S.inCar) return; handsSpent = true; auto* c = cars::find(S.inCar); f32 y = 0; if (c) { V3 f = rot(c->at.q, {0, 0, -1}); y = std::atan2(-f.x, -f.z); } S.yaw = wrapAngle(S.yaw + y); S.inCar = {}; S.seat = -1; carThird = S.third; S.third = footThird; Vw.k = S.third ? 1.f : 0.f; L.mode = S.down ? Mode::Down : Mode::Walk; legsPlace(L.p); if (S.down) L.mode = Mode::Down; H.fresh = true; Vw.cut = true; }
f32 fell() { return L.land; }
static bool lampOn = false; bool lamp() { return lampOn && !S.inCar; } void lamp(bool on) { lampOn = on; }

static void edge0();
void start() {
    bool third = S.third; S = {}; S.third = third; S.wounds.reserve(8); rng = Rng(W.seed * 31 + 5); lampOn = false; world = &real; if (W0) phys::drop(W0); V3 p{20, 0, -315.4f}; S.yaw = PI; if (auto* v = cars::find(cars::van())) { /* he stands before the van and the valley lies before him: the farm is the first thing he sees */ V3 to = norm(flat(V3{-80, 0, 400} - v->at.p), {0, 0, 1}); for (f32 a : {.35f, -.35f, .7f, -.7f, 0.f, 1.1f, -1.1f}) { V3 q = v->at.p + rot(yawPitchRoll(a, 0), to) * 4.1f; bool shut = false; for (f32 h : {.5f, 1.2f}) for (int k = 0; k < 6; k++) { V3 e = q; e.y = land::height(q.x, q.z) + h; shut |= (bool)phys::ray(e, e + V3{std::cos(k * TAU / 6), 0, std::sin(k * TAU / 6)} * 1.3f, phys::World | phys::Moving, W.player); } if (shut) continue; p = flat(q); break; } V3 look = flat(V3{-80, 0, 400} - p); S.yaw = std::atan2(-look.x, -look.z) + .06f; } p.y = land::height(p.x, p.z); S.p = p; yawWas = S.yaw; pitchWas = 0; workStart(); bodyStart(); W0 = phys::walker(p, tall(0), .28f * T.wide, T.kg + S.load, W.player, true); legsStart(p); H.fresh = true; holdStart(); steadyStart(); viewStart(); S.eye = L.eye; for (auto& t : rumbleT) t = 0; rum = {}; beat = 0; edge0(); bodyLong = false; crouchUsed = false; signsStep(1.f / 60);
}
static f32 edgeT, edgeL, edgeR; static void edge0() { edgeT = edgeL = edgeR = 0; }
static f32 edgeLean(f32 dt) {   // at a trunk or a corner, aiming: the left stick leans first and steps when it is pushed right out
    f32 &t = edgeT, &kL = edgeL, &kR = edgeR; if (S.aiming < .3f || L.mode != Mode::Walk || std::abs(C.move.x) < .12f || std::abs(C.move.y) > .5f) return 0; if ((t -= dt) <= 0) { t = .1f; V3 f = ahead(S.yaw), r = rightOf(S.yaw), e = L.p + V3{0, L.eye - .05f, 0}; auto shut = [&](V3 a) { auto h = world->ray(a, a + f * .95f); return h && h.dist < .95f; }; bool mid = shut(e), sR = shut(e + r * .18f), sL = shut(e - r * .18f); kR = (mid || sL) && !shut(e + r * .36f) ? 1.f : 0; kL = (mid || sR) && !shut(e - r * .36f) ? 1.f : 0; }
    f32 x = C.move.x; if (x > 0 ? kR > 0 : kL > 0) { f32 k = clampf(std::abs(x) / .75f); if (std::abs(x) < .92f) C.move.x = 0; return x > 0 ? k : -k; } return 0;
}
void step() {
    f32 dt = W.dt; if (world == &real) { auto& u = ui::settings(); auto& o = options(); o.fov = u.fov; o.shake = u.shake; o.bodyCam = u.bodycam; } ev::each<Blast>([](const Blast& b) { blast(b.at, b.kg); }); W_.was = W_.at; f32 yaw0 = S.yaw, pitch0 = S.pitch;
    if (!S.dead) {
        workStep(dt); f32 slowLook = (1 / std::max(1.f, zoomNow())) * mix(1.f, slowBy(), .4f) * (S.held ? .35f : 1) * (C.padLast ? 1 - .28f * S.aiming : 1) /* a thumb needs more way when the sight is at the eye */; V2 look = steady({C.look.x * slowLook, C.look.y * slowLook} /* up and down were swapped where the stick is read */, dt); if (look.y > 0) W_.up = std::max(0.f, W_.up - look.y); /* what he pulls down against the climb of the gun himself does not come down a second time */ S.yaw = wrapAngle(S.yaw - look.x); S.pitch = clampf(S.pitch - look.y, L.stance > 1.5f ? -.7f : -1.42f, L.stance > 1.5f ? .75f : 1.4f); if (S.inCar) { S.yaw = clampf(S.yaw, -2.7f, 2.7f); static f32 rests = 0; rests = W.time < .1 || len(C.look) > 1e-5f || C.aimA.down && cars::shooting(S.inCar, W.player) ? 0 : rests + dt; if (auto* c = cars::find(S.inCar); c && S.seat == 0 && rests > .9f && len(phys::vel(c->body)) > 3) { f32 k = 3.2f * smooth(.9f, 1.5f, rests); S.yaw = ease(S.yaw, 0, k, dt); S.pitch = ease(S.pitch, 0, k, dt); } /* whoever drives looks at the road again by himself */ }
        // body: tap = the other view, held = the hand on the wound
        bool& long_ = bodyLong; if (C.body.pressed) long_ = false; if (C.body.down && C.body.held > .3f) long_ = true; if (C.body.released && !long_) { if (S.aiming > .5f && S.third) Vw.sights = !Vw.sights; else S.third = !S.third; } if (C.strike.pressed && S.aiming > .3f) Vw.side = -Vw.side; if (C.lamp.pressed) { lampOn = !lampOn; ev::send(Flashlight{W.player, lampOn}); ev::send(Noise{W.player, S.p, 2, Noise::Tool}); } if (C.dark.pressed) lampOn = false;
        tendStep(C.body.down && long_ && !S.held, dt); holdAct(dt);
    }
    if (!S.inCar && L.mode != Mode::Seat) {
        Wants w; bool can = !S.dead && !S.held && !workStill; w.move = can ? C.move : V2{}; w.yaw = S.yaw; w.lean = can ? clampf(-C.leanX + edgeLean(dt), -1, 1) : 0; if (can) w.move.x = C.move.x; w.run = C.run.down && S.aiming < .3f && !tending(); w.jump = can && C.climb.pressed && !carried; w.divesDown = C.crouch.down; w.aim = S.aiming; w.slow = slowBy() * workSlow * (hack::deck().hand ? .8f : 1) * (tending() ? .5f : 1); w.still = !can; w.drag = carried ? 1.05f * T.strong : 0; w.dark = W.sunLux + W.skyLux < 3 && !lamp() ? 1.f : 0.f; if (S.held) w.move = {};
        bool& lay = crouchUsed; if (can) { if (C.crouch.pressed) lay = false; bool tap = C.crouch.released && !lay && C.crouch.held < .45f; if (L.run && L.speed > 4 && C.crouch.pressed) { w.crouch = true; lay = true; } else if (tap) { if (L.want == 2) w.lie = true; else w.crouch = true; } if (S.asDead && (C.crouch.pressed || C.lie.pressed)) { S.asDead = false; lay = true; C.lie.pressed = false; } if (C.crouch.down && C.crouch.held > .45f && !lay) { lay = true; if (L.stance > 1.9f && L.speed < .3f && !S.down) S.asDead = true; else w.lie = true; } if (C.lie.pressed) w.lie = true; if (S.down) w.crouch = w.lie = false; }
        if (S.asDead && (len(C.move) > .25f || C.aimA.down || C.fireA.down || C.climb.pressed || C.hands.pressed || S.held || S.down || L.stance < 1.5f)) S.asDead = false; if (S.asDead) { w.move = {}; w.still = true; w.jump = false; }   // lying already, B held: he lies there like one who will not get up
        if (Vw.loose) { f32 m = std::min(1.f, len(w.move)); if (m > .06f && can) { f32 way = wrapAngle(S.yaw - std::atan2(w.move.x, w.move.y)), off = wrapAngle(way - Vw.bodyYaw); f32 turn = clampf(off * (1 - std::exp(-9 * dt)), -7 * dt, 7 * dt); Vw.bodyYaw = wrapAngle(Vw.bodyYaw + turn); off = std::abs(off); w.yaw = L.stance > 1.5f ? Vw.bodyYaw : way; w.move = {0, m * (L.stance > 1.5f ? clampf(1.15f - off, .12f, 1) : clampf(1.2f - off * .4f, .36f, 1))}; } else w.yaw = Vw.bodyYaw; } else Vw.bodyYaw = Vw.k > .5f ? wrapAngle(Vw.bodyYaw + wrapAngle(S.yaw - Vw.bodyYaw) * (1 - std::exp(-18 * dt))) : S.yaw;
        if (S.down) { L.mode = L.mode == Mode::Down || L.mode == Mode::Walk ? Mode::Down : L.mode; } legsStep(w, dt); S.p = L.p; S.v = L.v;
    } else if (auto* c = cars::find(S.inCar)) { S.p = c->at.p; L.p = S.p; S.v = phys::vel(c->body); L.speed = L.noise = L.effort = L.depth = 0; L.stance = L.want = 0; L.eye = 1.1f; L.lean = ease(L.lean, clampf(-C.leanX, -1, 1), 9, dt); L.ground = true; L.run = false; H.gap = 0; H.floor = L.p.y; }
    if (S.load < 1 || (i32)(W.time * 4) != (i32)((W.time - dt) * 4)) fitBody();
    bodyStep(dt); headStep(dt); S.stance = L.stance; S.lean = L.lean; S.eye = L.eye; S.ground = L.ground; S.running = L.run; S.slide = L.mode == Mode::Slide ? L.slideT : 0; S.roll = H.roll; f32 yr = wrapAngle(S.yaw - yaw0) / dt, pr = (S.pitch - pitch0) / dt; if (S.inCar) { yr = pr = 0; seatEye(); } holdStep(dt, yr, pr); viewStep(dt); signsStep(dt);
    // sound hears with his head, the pad feels his heart
    snd::ears(eyes(), S.v, S.deaf, L.under ? 1.f : 0.f, indoors() ? 1.f : 0.f); if (!S.dead && (S.strength < 70 || S.breath < .2f)) { beat += dt * B.bpm / 60; if (beat >= 1) { beat -= 1; rumble(clampf((75 - S.strength) / 60, .08f, .4f), 0, 0, 0, .07f); } }
    static Rumble sent; Rumble r = rum; f32* v[4] = {&rum.low, &rum.high, &rum.lt, &rum.rt}; f32* o[4] = {&r.low, &r.high, &r.lt, &r.rt}; for (int i = 0; i < 4; i++) { rumbleT[i] -= dt; if (rumbleT[i] <= 0) *v[i] = *o[i] = 0; } if (memcmp(&r, &sent, sizeof r)) { sent = r; if (options().rumble > 0) { r.low *= options().rumble; r.high *= options().rumble; r.lt *= options().rumble; r.rt *= options().rumble; plat::rumble(r); } } (void)yawWas; (void)pitchWas;
}
void show(f32 part) { viewShow(part); }
void save(Out& o) { static_assert(std::is_trivially_copyable_v<Body> && std::is_trivially_copyable_v<Gait_>); o.put(who); o.put(L); o.put(B); o.put(S.p); o.put(S.yaw); o.put(S.pitch); o.put(S.breath); o.put(S.coreC); o.put(S.wet); o.put(S.mud); o.put(S.scent); o.put(S.third); o.put(S.down); o.put(S.dead); o.put(S.inCar); o.put(S.seat); o.put(rng); o.put(lampOn); o.put(stains()); }
void load(In& i) { who = i.get<Build>(); Gait_ l = i.get<Gait_>(); Body b = i.get<Body>(); V3 p = i.get<V3>(); f32 y = i.get<f32>(); if (i.bad) return; fitBody(); teleport(p, y); f32 st = std::max(l.stance, 0.f); L.stance = st; L.want = l.want; L.eye = l.eye; if (l.mode == Mode::Down) L.mode = Mode::Down; world->size(tall(st)); B = b; S.pitch = i.get<f32>(); S.breath = i.get<f32>(); S.coreC = i.get<f32>(); S.wet = i.get<f32>(); S.mud = i.get<f32>(); S.scent = i.get<f32>(); S.third = i.get<bool>(); S.down = i.get<bool>(); S.dead = i.get<bool>(); S.inCar = i.get<Id>(); S.seat = i.get<i32>(); rng = i.get<Rng>(); lampOn = i.get<bool>(); stainsPut(i.get<people::Stains>()); if (S.inCar) { L.mode = Mode::Seat; footThird = carThird = S.third; } }
}
