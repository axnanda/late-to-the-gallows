// Jolt Physics behind a small door. Bodies have the Id of who they belong to. The step runs on the workers; results are read afterwards.
#pragma once
#include "../game/game.h"
namespace phys {
enum class Mat : u8 { None, Earth, Rock, Wood, WoodLive, Board, Metal, Sheet, Glass, Brick, Concrete, Flesh, Cloth, Rubber, Plastic, Hay, Water, Ice, Paper, Mesh /* chain link: stops bodies; rays, shots and sight go through */, Count };
struct MatInfo { const char* name; f32 density, strength /* MPa */, friction, bounce, stopsRifle /* metres that stop a rifle bullet */; bool burns; f32 ringsLoud; }; const MatInfo& mat(Mat m);
struct Body { u32 v = NONE; explicit operator bool() const { return v != NONE; } bool operator==(const Body&) const = default; };
struct Shape { enum T : u8 { Box, Ball, Capsule, Cylinder, Hull, Mesh, Heights } t = Box; V3 half{.5f, .5f, .5f}; f32 r = .5f; std::vector<V3> pts; std::vector<u32> idx; Pose at{}; Mat mat = Mat::None /* None = the Def's */; };
struct Def { std::vector<Shape> shapes; Pose at; f32 mass = 0 /* 0 = from the material */; Mat mat = Mat::Wood; bool moves = true, driven = false /* moved by us, pushes others */, sensor = false, small = false /* debris: hits only the world */; Id owner; V3 vel{}, spin{}; f32 friction = -1, damp = .05f; bool sleeps = true; V3 com{}; bool ownCom = false /* com = balance point in the body's own frame */; V3 inertia{} /* kg m2 about the balance point, own axes; 0 = from the shapes */; };
void load(); void start(); void step(); f32 stepMs(); void show(f32 part) /* app.cpp, before all others: moves shown() */;
void dug(V3 p, f32 r);                                                // land calls it after dig(): the heights there are read again
void treeGone(u32 id);                                                // forest calls it when a trunk no longer stands
void treeCut(u32 id, f32 height, bool body);                           // forest: only so much of it still stands. body = false: the stump gets its body for loose things later, when the trunk has left it (call again with true)
void trunksNear(V3 a, V3 b);                                          // trunks along this line get bodies for this step: for something long that moves
void passTrunks(Body b);                                              // hangs in a neighbour: from now on it meets only what never moves
void grip(Body b, f32 friction);
void treesAgain();                                                    // all trunks anew from forest::near (after loading a game)
Body add(const Def& d); void drop(Body b); bool alive(Body b);
Pose pose(Body b); Pose shown(Body b) /* between the last two steps, for the picture */; V3 vel(Body b); V3 spin(Body b); f32 mass(Body b); Mat matOf(Body b); Id owner(Body b); void setOwner(Body b, Id i);
void setPose(Body b, const Pose& p); void drive(Body b, const Pose& p) /* driven bodies: be there at the end of this step */; void setVel(Body b, V3 v, V3 spin = {}); void push(Body b, V3 impulse, V3 at); void wake(Body b); void rest(Body b) /* sleeps where it is until something touches it */; void moves(Body b, bool on);
struct RayHit { V3 at, normal; f32 dist = 0; Body body; Id owner; Mat mat = Mat::None; u32 part = 0; explicit operator bool() const { return mat != Mat::None; } };
enum Layer : u32 { World = 1 /* ground, buildings, trunks (owner = Kind::Tree, index = Tree.id) */, Moving = 2, People = 4 /* and machines, dolls: by the kind of the owner */, Small = 8, Player = 16, All = 31 };
RayHit ray(V3 a, V3 b, u32 layers = All, Id skip = {});               // any thread between steps
bool clear(V3 a, V3 b, Id skipA = {}, Id skipB = {});                 // nothing solid between: sight. Glass, chain link and small debris do not count; trunks do
RayHit sweep(V3 a, V3 b, f32 r, u32 layers = All, Id skip = {});
void around(V3 p, f32 r, std::vector<Body>& out, u32 layers = All);
struct Joint { u32 v = NONE; explicit operator bool() const { return v != NONE; } };
Joint fix(Body a, Body b, V3 at, f32 breakAt = 0 /* newton, 0 = never */); Joint hinge(Body a, Body b, V3 at, V3 axis, f32 lo, f32 hi, f32 friction = 0, f32 breakAt = 0); Joint ball(Body a, Body b, V3 at, f32 cone = PI, f32 breakAt = 0); Joint rope(Body a, V3 onA, Body b, V3 onB, f32 length, f32 breakAt = 0); Joint slide(Body a, Body b, V3 at, V3 axis, f32 lo, f32 hi);
void drop(Joint j); bool alive(Joint j); f32 load(Joint j) /* newton now */; void motor(Joint j, f32 speed, f32 force);
// somebody who walks: a capsule that climbs steps, slides along walls, is pushed by cars, stands on what moves
struct Walker { u32 v = NONE; explicit operator bool() const { return v != NONE; } }; struct WalkState { V3 p /* feet */, v, groundN{0, 1, 0}; bool ground = true; Mat on = Mat::Earth; Body stands; f32 water = 0 /* depth at the feet */; };
Walker walker(V3 feet, f32 height, f32 radius, f32 mass, Id owner, bool player); void drop(Walker w); void size(Walker w, f32 height); bool fits(Walker w, f32 height); WalkState walk(Walker w, V3 wantVel, bool jump, f32 dt) /* once per step; x and z are taken as they are, gravity and slopes are done here; jump: want.y > 0 is the speed upward, else 3.2. Walkers are pushed apart softly. Jobs may do different walkers at once */; void place(Walker w, V3 feet); const WalkState& state(Walker w);
// a body without a will: bones as capsules with joints. Made from a skeleton, gives poses back for draw::skin
struct Doll { u32 v = NONE; explicit operator bool() const { return v != NONE; } }; Doll doll(u32 model, const Pose& root, std::span<const Pose> bones /* model space */, V3 vel, Id owner); struct DollBone { std::string_view name; i32 parent; Pose rest /* parent space */; }; Doll doll(std::span<const DollBone> skeleton, const Pose& root, std::span<const Pose> bones, V3 vel, Id owner, f32 mass = 80) /* limbs are known by their names (thigh, shin, upperarm, forearm...), else by their length */; void drop(Doll d); void read(Doll d, Pose& root, std::span<Pose> bones); void push(Doll d, i32 bone, V3 impulse, V3 at); Body part(Doll d, i32 bone);
struct Wheel { V3 at /* hub at rest, in the body's frame */; f32 r, width, travel, spring /* Hz, 1.2 to 2.5 */, damp /* 0..1 of critical */, grip; bool drives, steers, handbrake; }; struct CarDef { Body body; std::vector<Wheel> wheels; f32 power /* watt */, torque, maxRpm, brake /* Nm */, steer /* radians */; bool fourWheel; f32 topSpeed = 38; };
struct Car { u32 v = NONE; explicit operator bool() const { return v != NONE; } }; Car car(const CarDef& d); void drop(Car c); void drive(Car c, f32 gas /* -1..1 */, f32 brake, f32 steer /* 1 = right */, f32 hand); struct CarState { f32 rpm, speed; i32 gear; struct W { Pose at /* in the body's frame, x = axle, turned by steering and rolling */; f32 slip /* m/s that the tyre slides */; bool ground; Mat on; f32 turn; } w[8]; u32 wheels; }; CarState state(Car c); void wheelGrip(Car c, u32 wheel, f32 grip) /* flat tyre .3, gone 0 */;
void blast(V3 p, f32 kg, Id by);                                      // pushes; breaking is matter's business. The step does this itself for every event Blast: send the event, do not call this too
struct Touch { Body a, b; V3 at, normal; f32 impulse; f32 va = 0, vb = 0; /* how fast each of them came by itself, m/s: 0 for what stands, walks or is moved by us. A machine that leans on a wall gives a big impulse and no blow */ }; const std::vector<Touch>& touches();   // hard ones of this step (over 20 Ns): sounds, damage, breaking
}
