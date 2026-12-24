// The moving skeleton: does it reach, do the feet stay where they stand, what does a crowd cost
#include "test.h"
#include "../src/anim/rig.h"
#include "../src/core/clock.h"
#include "../src/core/jobs.h"
#include "../src/core/pack.h"
#include <cstdio>
#include <cstring>
#include <memory>
#include <vector>
using namespace anim;
static bool frameOf(const char* who, Frame& f) { auto x = pack::find(std::string("model/folk/") + who + ".lfm"); if (!x) x = pack::find(std::string("model/people/") + who + ".lfm"); if (!x) return false; std::string_view t((const char*)x.bytes.data(), x.bytes.size()); size_t a = t.find("[{\"name\": \"pelvis\""); if (a == t.npos) return false; V3 b[BONES]; i32 p[BONES]; for (int i = 0; i < BONES; i++) { size_t q = t.find("\"parent\": ", a); if (q == t.npos) return false; char num[200] = {}; memcpy(num, t.data() + q + 10, 60); p[i] = atoi(num); q = t.find("\"rest\": [", q); memcpy(num, t.data() + q + 9, 120); sscanf(num, "%f, %f, %f", &b[i].x, &b[i].y, &b[i].z); if (p[i] >= 0) b[i] += b[p[i]]; a = q; } f.make(b, p); f.k = .97f; return true; }
static f32 flatGround(f32, f32, f32) { return 0; } static f32 slope(f32 x, f32 z, f32) { return x * .2f - z * .25f; }
static bool sound(const Rig& r) { for (int i = 0; i < BONES; i++) { V3 p = r.wp[i]; Quat q = r.wq[i]; f32 n = q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w; if (!(std::abs(p.x) + std::abs(p.y) + std::abs(p.z) < 6) || !(std::abs(n - 1) < .02f)) return false; } return true; }
static f32 armLength(const Rig& r, i32 a) { return dist(r.wp[a], r.wp[a + 1]); }
TEST("people: planted feet do not slide") {
    static Frame f; if (!frameOf("wade", f)) { printf("   no people in the packs, skipped\n"); return; } for (f32 v : {.9f, 1.4f, 2.6f, 4.5f}) for (int hill = 0; hill < 2; hill++) {
        auto r = std::make_unique<Rig>(); r->ground = hill ? slope : flatGround; r->begin(f, 3); r->ask.moveZ = -v; V3 root; f32 worst = 0, through = 0; V3 last[2]; int held[2] = {}, n = 0, steps = 0; f32 dt = 1.f / 60;
        for (int i = 0; i < 600; i++) { root.z -= v * dt; root.y = r->ground(0, root.z, 0); r->update(dt, root, 0, 2); steps += r->landed[0] + r->landed[1]; if (!sound(*r)) { EXPECT(!"broken pose"); return; } if (i < 120) continue; for (int s = 0; s < 2; s++) { V3 b = root + r->wp[s ? TOE_R : TOE_L]; through = std::max(through, r->ground(b.x, b.z, 0) - b.y); if (r->planted(s) > .5f && held[s]++ > 6) { f32 e = len(flat(b - last[s])); worst = std::max(worst, e); n++; } if (r->planted(s) <= .5f) held[s] = 0; last[s] = b; } }
        printf("   %.1f m/s %s: %d steps in 10 s, slides at most %.1f mm a picture, goes %.0f mm into the ground\n", v, hill ? "hill" : "flat", steps, worst * 1000, through * 1000); EXPECT(steps > 8 && steps < 40); if (v < 3) EXPECT(worst < .012f); EXPECT(through < (hill ? .035f : .02f)); }
}
TEST("people: feet hold while he starts, stops, turns and goes sideways") {
    static Frame f; if (!frameOf("wade", f)) { printf("   no people in the packs, skipped\n"); return; } static const char* const N[] = {"start", "stop", "turn", "side", "zigzag", "crouched"};
    for (int k = 0; k < 6; k++) {   // a foot that lies on the ground (ball no more than 6 mm over its place in rest) may not wander: metres it slid in all, and the worst step
        auto r = std::make_unique<Rig>(); r->ground = flatGround; r->begin(f, 11); r->gun.on = true; V3 root, last[2]; f32 yaw = 0, slid = 0, worst = 0, went = 0; bool low[2] = {}; const f32 dt = 1.f / 60, rest = f.bind[TOE_L].y;
        for (int i = 0; i < 420; i++) { const f32 t = f32(i) / 60; f32 v = 0, s = 0; if (k == 0) v = t > 2 ? 1.5f * clampf((t - 2) / .4f) : 0; if (k == 1) v = t < 3 ? 1.5f : 1.5f * clampf(1 - (t - 3) / .4f); if (k == 2) yaw += t > 2 && t < 3.2f ? 1.8f * dt : 0; if (k == 3) s = 1.3f; if (k == 4) { v = 1.2f; yaw = std::sin(t * 1.6f) * .9f; } if (k == 5) { v = 1; r->ask.crouch = 1; }
            r->ask.moveZ = -v; r->ask.moveX = s; V3 go = rot(axisAngle({0, 1, 0}, yaw), {s, 0, -v}) * dt; root += go; went += len(go); r->update(dt, root, yaw, 2); if (!sound(*r)) { EXPECT(!"broken pose"); return; }
            for (int j = 0; j < 2; j++) { V3 q = root + rot(axisAngle({0, 1, 0}, yaw), r->wp[j ? TOE_R : TOE_L]); bool on = q.y < rest + .006f && r->planted(j) > .5f; if (on && low[j] && i > 60) { f32 e = len(flat(q - last[j])); slid += e; worst = std::max(worst, e); } low[j] = on; last[j] = q; } }
        printf("   %s: went %.1f m, feet on the ground slid %.0f mm in all, %.1f mm at most in one picture\n", N[k], went, slid * 1000, worst * 1000); EXPECT(worst < .03f); EXPECT(slid < .05f * std::max(went, 2.f));
    }
}
TEST("people: hands reach what they are told") {
    static Frame f; if (!frameOf("wade", f)) return; auto r = std::make_unique<Rig>(); r->ground = flatGround; r->begin(f, 5); for (V3 t : {V3{.3f, 1.3f, -.4f}, V3{-.05f, 1.1f, -.35f}, V3{.35f, .9f, -.2f}, V3{.2f, 1.7f, -.3f}}) for (int s = 0; s < 2; s++) { V3 q = s ? t : V3{-t.x, t.y, t.z}; r->far[1 - s].to = 0; auto& o = r->far[s]; o.on = true; o.to = 1; o.w = q; o.n = {0, -1, 0}; o.d = {0, 0, -1}; for (int i = 0; i < 90; i++) r->update(1.f / 60, {}, 0, 2); V3 palm = r->wp[s ? HAND_R : HAND_L] + V3{0, 0, -.09f}; f32 e = dist(palm, q); if (e > .05f) printf("   side %d (%.2f %.2f %.2f) off by %.3f\n", s, q.x, q.y, q.z, e); EXPECT(e < .05f); i32 A = s ? ARM_R : ARM_L; NEAR(armLength(*r, A), f.arm[s].lu, .002f); NEAR(armLength(*r, A + 1), f.arm[s].ll, .002f); }
}
TEST("people: everything they can do keeps whole") {
    static Frame f; if (!frameOf("carla", f)) return; for (int d = 1; d < (int)Do::Count; d++) for (int sit = 0; sit < 3; sit++) { auto r = std::make_unique<Rig>(); r->ground = slope; r->begin(f, (u32)d); r->ask.sit = sit > 0; r->ask.seat = sit == 1 ? .46f : 0; r->act(Do(d), 1); for (int i = 0; i < 80; i++) { r->ask.moveZ = i > 40 && !sit ? -1.2f : 0; r->update(1.f / 30, {0, slope(0, 0, 0), 0}, .3f, i & 1 ? 2 : 0); if (!sound(*r)) { printf("   work %d sit %d step %d\n", d, sit, i); EXPECT(!"broken pose"); return; } } }
    auto r = std::make_unique<Rig>(); r->ground = flatGround; r->begin(f, 9); r->gun.on = true; for (int i = 0; i < 400; i++) { r->ask.aim = i % 100 > 50; r->ask.prone = i > 300; r->ask.crouch = i > 200; r->ask.reload = f32(i % 100) / 100; r->ask.yaw = std::sin(f32(i) * .1f); r->ask.pitch = std::cos(f32(i) * .13f); r->update(1.f / 60, {}, 0, 2); if (!sound(*r)) { EXPECT(!"broken pose with a gun"); return; } V3 grip = r->gun.p; f32 e = dist(r->wp[HAND_R], grip); if (e > .16f) { printf("   hand is %.2f m from the grip at %d\n", e, i); EXPECT(e < .16f); break; } }
}
TEST("people: who falls comes to rest and gets up again") {
    static Frame f; if (!frameOf("wade", f)) return; for (int k = 0; k < 12; k++) { auto r = std::make_unique<Rig>(); r->ground = k & 1 ? slope : flatGround; r->begin(f, (u32)k + 1); r->ask.moveZ = k % 3 ? -2.f : 0.f; for (int i = 0; i < 40; i++) r->update(1.f / 60, {0, 0, 0}, 0, 2); f32 a = f32(k); r->die({std::sin(a) * 3, .5f, std::cos(a) * 3}, {}, 0); int i = 0; for (; i < 400 && !r->asleep; i++) { r->update(1.f / 60, {0, 0, 0}, 0, 2); if (!sound(*r)) { EXPECT(!"broken doll"); return; } } EXPECT(i < 330); f32 h = r->wp[HEAD].y - r->ground(r->wp[HEAD].x, r->wp[HEAD].z, 0); if (h > .45f) printf("   fall %d: head at %.2f m\n", k, h); EXPECT(h < .45f); NEAR(dist(r->wp[THIGH_L], r->wp[CALF_L]), f.leg[0].lu, .03f); r->rise(); r->ask.moveZ = 0; for (i = 0; i < 260; i++) { r->update(1.f / 60, {}, 0, 2); if (!sound(*r)) { EXPECT(!"broken rising"); return; } } EXPECT(r->wp[HEAD].y > 1.4f); }
}
// the ground of the game: the earth when it is near the asked height, otherwise the asked height itself (floors of houses). A head 1.7 m up is not on a floor of its own
static f32 gameGround(f32 x, f32 z, f32 y) { f32 g = slope(x, z, 0); return std::abs(g - y) < .9f ? g : y; } static f32 loft(f32 x, f32 z, f32 y) { f32 g = slope(x, z, 0) - 4; return std::abs(g - y) < .9f ? g : y; }
TEST("people: who falls falls down, on a slope and on the floor of a house") {
    static Frame f; if (!frameOf("wade", f)) return; for (int k = 0; k < 16; k++) { bool up = k >= 12; auto r = std::make_unique<Rig>(); r->ground = up ? loft : gameGround; r->begin(f, (u32)k + 1); V3 at{f32(k) * 3, 0, f32(k) * 2}; at.y = up ? 0 : slope(at.x, at.z, 0); for (int i = 0; i < 40; i++) r->update(1.f / 60, at, 1.f, 2); f32 a = f32(k); r->die({std::sin(a) * 5, .5f, std::cos(a) * 5}, {}, 1.f); f32 top = 0; for (int i = 0; i < 400 && !r->asleep; i++) { r->update(k & 1 ? 1.f / 15 : 1.f / 60, at, 1.f, 2); top = std::max(top, r->wp[HEAD].y); } V3 h = r->wp[HEAD], w = at + rot(axisAngle({0, 1, 0}, 1.f), h); f32 over = h.y + at.y - (up ? 0 : slope(w.x, w.z, 0)); if (top > 2 || over > .5f || over < -.05f) printf("   fall %d: head rose to %.2f m, lies %.2f m over the floor\n", k, top, over); EXPECT(top < 2); EXPECT(over < .5f); EXPECT(over > -.05f); }
}
TEST("people: what 41 cost") {
    static Frame f; if (!frameOf("wade", f)) return; std::vector<Rig> all(41); for (u32 i = 0; i < 41; i++) { all[i].ground = slope; all[i].begin(f, i); all[i].gun.on = i % 3 == 0; all[i].ask.moveZ = -f32(i % 5) * .8f; } for (int det = 2; det >= 0; det--) { f64 one = 0, many = 0; for (int k = 0; k < 60; k++) { f64 a = clk::now(); for (auto& r : all) r.update(1.f / 60, {}, 0, det); f64 b = clk::now(); jobs::each(41, 2, [&](u32 p, u32 q) { for (; p < q; p++) all[p].update(1.f / 60, {}, 0, det); }); one += b - a; many += clk::now() - b; } printf("   41 people, detail %d: %.3f ms on one thread, %.3f ms on the workers\n", det, one / 60 * 1000, many / 60 * 1000); EXPECT(one / 60 < .01); }
}
