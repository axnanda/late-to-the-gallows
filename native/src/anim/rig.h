// The moving skeleton of one person: 57 bones. Space: his own frame in metres, x right, y up, -z ahead, origin between the feet (sitting: under the hip).
// Every bone's turn is stored as its change from the standing pose, so a bone at rest has no turn. Everything is worked out from numbers (Ask) and a few walking clips; no memory is taken while playing.
#pragma once
#include "../core/math.h"
#include "../core/rng.h"
#include "../render/res.h"
namespace anim {
enum B : i32 { PELVIS, SPINE, SPINE1, SPINE2, NECK, HEAD, CLAV_L, ARM_L, FORE_L, HAND_L, CLAV_R, ARM_R, FORE_R, HAND_R, THIGH_L, CALF_L, FOOT_L, TOE_L, THIGH_R, CALF_R, FOOT_R, TOE_R, JAW, EYE_L, EYE_R, LID_L, LID_R, FING_L, FING_R = 42, BONES = 57 };
// what is the same for everybody who has these sizes
struct Frame { V3 bind[BONES], off[BONES]; i32 par[BONES]; struct Limb { V3 u, l, hu, hl; f32 lu, ll; } leg[2], arm[2]; struct Palm { V3 dir, palm, curl, thumb; f32 side; } hand[2]; f32 k = 1 /* legs against the middle man's */, fatBody = 1, fatLimb = 1; void make(std::span<const V3> bind, std::span<const i32> parents); bool makeFrom(const res::Model& m); };
struct Gait { f32 stride = 1, sway = 0, bounce = 0, toe = 0, wide = 0, slump = 0, arms = 1, chin = 0, limp = 0; };   // sway: hips; toe: feet turned out; wide: feet apart; slump: round back; chin: head down
using Fingers = f32[5][5];                                              // bend of thumb..little finger, three joints; the thumb also: swing across the palm, turn
enum class Grip : u8 { Rest, Trigger, Hold, Fist, Wheel, Flat, Grip, Open, Press, Pinch, Pen, Slab, Cradle, Claw, Point, Can, Limp, Count };
// what he shall do
struct Ask { f32 moveX = 0, moveZ = 0, crouch = 0, prone = 0, aim = 0, pitch = 0, yaw = 0, lean = 0, reload = 0, sit = 0, wheel = 0, look = 0, lookPitch = 0, scan = 0, relax = 0, hurt = 0, seat = 0 /* m: height of the chair, 0 = in a car */, duck = 0, floor = 0, recline = .5f, tired = 0, kilo = 0, cold = 0, step = -1; bool badLeft = false, lap = false /* sits with hands on the thighs, not at a wheel */, talk = false; };
enum class Do : u8 { None, Empty, Ready, Radio, Phone, Phone2, Notebook, Map, Binos, Torch, Tool, Hammer, Saw, Chop, Match, Cup, Push, Shove, Pull, Pickup, Climb, Haul, Drag, Carry, Drink, Eat, Pouch, Knot, Type, Button, Throw, HandsUp, Startle, Teleop, Tied, Rub, Crank, Smoke, Treat, PressArmL, PressArmR, WrapArmL, WrapArmR, StrapArmL, StrapArmR, PressLegL, PressLegR, WrapLegL, WrapLegR, StrapLegL, StrapLegR, PressBelly, PressChest, WrapBelly, WrapHead, Count };
Do doOf(std::string_view name);
struct Held { bool on = false, pistol = false, heavy = false; V3 fore{0, .03f, -.32f}, mag{0, -.03f, -.1f}, sight{0, .06f, -.1f}, muzzle{0, .04f, -.6f}; f32 butt = .25f, len = .85f; V3 p; Quat q; };   // everything from the right hand's grip, barrel along -Z; p, q: where it is
struct Rig {
    const Frame* D = nullptr; Gait style; Ask ask; Held gun; f32 (*ground)(f32 x, f32 z, f32 y) = nullptr; bool view = false; V3 viewAt; Rng rng{1};
    V3 wp[BONES]; Quat wq[BONES]; Quat lq[BONES]; V3 eye;               // the pose: places and turns in his own space
    struct Work { Do what = Do::None; f32 k = 0, to = 0, clock = 0, t = -1, rate = 11; i8 side = 0; } work[6]; struct Far { bool on = false; f32 k = 0, to = 0, rate = 11; V3 w, d, n; Grip f = Grip::Open; } far[2]; V3 pull; i32 pullBone = -1; f32 pullK = 0;
    struct { V3 at; f32 r = .185f, tilt = .5f; bool on = true; } wheel{{0, .34f, -.44f}};
    void begin(const Frame& f, u32 seed); void update(f32 dt, V3 root, f32 yaw, int detail /* 2 near, 1, 0 far */);
    void act(Do d, f32 k, i32 side = 0, f32 t = -1, f32 rate = 11); void kick(f32 k) { kickV += k * 16; } void flinch(f32 x, f32 z, f32 k) { fxV += -x * 1.9f * k; fzV += z * 1.9f * k; }
    void arms(f32 dt, int detail); bool ownGun = false /* gun.p and gun.q are laid by somebody else */; void die(V3 push, V3 root, f32 yaw); void rise(); bool dead = false; bool asleep = false; f32 deadT = 0; f32 rising = 0; bool landed[2] = {}; f32 planted(int s) const { return plant[s]; } f32 gaitPhase() const { return phase; }
private:
    f32 crouch = 0, prone = 0, aim = 0, sit = 0, vx = 0, vz = 0, run = 0, relax = 0, phase = 0, hipYaw = 0, stride = 0, gait = 0, t = 0, idleT = 0, pel = 0, tilt = 0, bank = 0, yawRate = 0, lastYaw = 1e9f, breath = 0, blink = 2, blinkT = 0, sacX = 0, sacY = 0, sacT = 0, pitch = 0, yaw = 0, floor_ = 0, recline = .5f, bent = 0, tend = 0, bow = 0, first = 0, worn = 0, kilo = 0, stow = 0, chestYaw = 0, chestPitch = 0, fkick = 0, kickV = 0, fx = 0, fxV = 0, fz = 0, fzV = 0; bool back = false, fresh = true; f32 plant[2] = {1, 1};
    struct Foot { f32 x = 0, z = 0, yaw = 0, ox = 0, oz = 0, step = 1, sx = 0, sz = 0, syaw = 0, gy = 0, nx = 0, nz = 0; bool locked = false, ready = false; } feet[2]; Quat restArm[2]; V3 clipP; f32 now[2][5][5] = {}, want[2][5][5] = {}; f32 K[2] = {}; bool based[2] = {}; V3 vue, cam, ht[2], fp[2]; Quat hq[2], fq[2];
    struct Doll { V3 P[16], O[16]; f32 R[25]; V3 ga, gb, goa, gob; f32 gl = 0; bool gun = false; f32 acc = 0, still = 0; } doll; Pose from[BONES]; 
    void chain(i32 i) { wp[i] = wp[D->par[i]] + rot(wq[D->par[i]], D->off[i]); } void fk(i32 i) { wq[i] = wq[D->par[i]] * lq[i]; chain(i); }
    void addClip(int c, f32 ph, f32 w, f32* acc, f32& sum); void reach(const Frame::Limb& L, i32 a, i32 b, i32 c, V3 target, V3 pole, bool arm); void legs(f32 dt, f32 spd, f32 idle, V3 root, f32 yaw, bool near_); void solveLegs(f32 dt); void bendLegs(); void handAt(int s, Quat base, V3 p, V3 d, V3 n, f32 along, f32 out); void armTo(int s, f32 w, V3 pole); void curl(int s, f32 dt); void place(const f32* c, Pose& o); void holdGun(f32 dt); void gunHands(); void wheelHands(); void lapHands(); struct Goal; bool goalOf(Do d, int m, f32 t, Goal& g) const; void putHand(int s, const Goal& h, f32 k, bool level); void workHands(f32 dt, bool b0, bool b1, V3 pr, V3 pl); void face(f32 dt, bool shut); void lieFlat(f32 dt, f32 spd, V3 root, f32 yaw); void onFloor(); void seated(); void ragdoll(f32 dt, V3 root, f32 yaw); V3 pelvisP;
};
void loadMoves();                                                       // the clips (data/people-moves); called by itself when the first person begins
}
