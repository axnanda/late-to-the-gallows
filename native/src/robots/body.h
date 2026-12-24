// The bodies: how a machine walks, rolls, flies, falls and gets up, and where that puts its bones. No decisions here, no drawing. Everything works on its own machine only, so many run at once.
#pragma once
#include "robots.h"
namespace robots::body {
using Ground = f32 (*)(f32 x, f32 z, f32 y /* he stands about here: a floor above him does not count */);
enum Act : u8 { None, Raise /* the asking hand */, Grab, Hold, Point, Hood /* pulls a jacket off its head */, Listen /* dog: one foot up */, Sniff, Press, Carry, Sip, Aim, Shake, Crash, Acts };
struct Move { V3 p, v; f32 yaw = 0, turn = 0, lookYaw = 0, lookPitch = 0, crouch = 0, style = 0 /* 0 machine .. 1 person */, aim = 0, accel = 0, side = 0; Act act = None; V3 reach /* what the hands go for */; u8 lost = 0 /* bit per leg or wheel */; bool limp = false, slack = false /* no power */, gun = false /* it carries one in both hands */; f32 kick = 0 /* of a shot */, load = 0 /* 0..1 of putting in a magazine */; u32 seed = 0; f32 time = 0; f32 pace = 0 /* its speed without the small unrest: from this the length of a far one's steps */, stride = 0 /* where the legs of a far one are, 0..1: goes on with the speed, never jumps */; u8 broken = 0 /* bits: 1 right arm, 2 left arm, 4 head or gun */; };
struct Foot { V3 at, from, to, n{0, 1, 0}, fn{0, 1, 0}, tn{0, 1, 0}; f32 yaw = 0, fyaw = 0, tyaw = 0, u = .5f, pit = 0, load = 1; bool swings = false, set = false; };
struct Spring1 { f32 x = 0, v = 0; f32 step(f32 to, f32 w, f32 z, f32 dt) { v += (w * w * (to - x) - 2 * z * w * v) * dt; return x += v * dt; } };
// what the bones are made from: small enough to keep twice and to mix between two steps
struct Ctl { V3 pel; Quat pq, cq, hq, gq /* where the gun points */; V3 foot[4], knee[2], hand[2], pole[2]; Quat fq[2]; f32 spin[4] = {}, tY = 0, tP = 0, whipX = 0, whipZ = 0, curl = .35f; };
struct Gait { Foot f[4]; f32 off[4] = {0, .5f, .5f, 0}; f32 phase = 0, gy = 0, y = 0, lat = 0, cy = 0, twist = 0, dip = 0, bend = 0, actT = 0; Spring1 lean, roll, hy, hp, wx, wz, pit; V3 arm[2], armV[2]; f32 armK[2] = {}; V3 goal[2]; bool going = false, ready = false; u8 last = 0; Act act = None; };
struct Step { V3 at; f32 hard; };                                     // a foot landed
struct Doll { V3 p[15], o[15]; f32 t = 0, rest = 0; u8 hits = 0; };
constexpr u32 MaxBones = 54;
struct Bone { const char* name; i8 parent; V3 o; V3 lo, hi; }; std::span<const Bone> bones(Type t);   // at rest, model space, nothing turned
void plant(Gait& g, Type t, const Move& m, Ground H);
u32 walk(Gait& g, Type t, const Move& m, f32 dt, Ground H, Ctl& out, Step* steps /* room for 4 */);   // near machines: feet that stay where they land
f32 strideTime(Type t, f32 speed); void cheap(Type t, const Move& m, Ground H, Ctl& out);                // far ones: nothing remembered
void solve(Type t, const Ctl& c, const Pose& root, Pose* out);        // per bone: from model space at rest to where it is now, model space
Ctl blend(const Ctl& a, const Ctl& b, f32 t);
void fall(Doll& d, Type t, const Ctl& c, V3 v, V3 kick); bool tumble(Doll& d, Type t, f32 dt, Ground H, f32& thud); void lie(const Doll& d, Type t, Ctl& c);   // tumble: true when it has come to rest
Pose eye(Type t, const Ctl& c); V3 muzzle(Type t, const Ctl& c); V3 button(Type t, const Ctl& c); Pose pod(const Ctl& c) /* the gun under a drone */;
f32 noise(f32 t, u32 seed);                                           // slow wandering, -1..1
f32 footWide(Type t); void selfTest(Type t, const Ctl& c, f32& gap) /* metres by which joints come apart */;
}
