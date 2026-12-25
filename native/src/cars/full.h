// Inside of src/cars: everything that is known of one vehicle. cars.cpp runs them, harm.cpp breaks them, cab.cpp sits in them, show.cpp draws them.
#pragma once
#include "dyn.h"
#include "../core/log.h"
#include "../fx/fx.h"
#include "../render/draw.h"
#include <unordered_map>
namespace cars {
// a door, a lid: turns about an axis through a point (own frame of the car), or slides
struct DoorDef { const char* piece; const char* with[3]; V3 hinge, axis; f32 turn; V3 slide; f32 seconds; V3 grip; u8 side /* 0 left, 1 right, 2 back, 3 bonnet, 4 other */; const char* word; };
struct PaneDef { const char* piece; V3 at, n; V2 half; };              // a window: middle, direction, half width and half height
std::span<const DoorDef> doorsOf(Type t); std::span<const PaneDef> panesOf(Type t);
inline bool stalkL(Type t) { return t == Type::Van || t == Type::Pickup; }   // both stalks left of the wheel, else the wipers are on the right
// what a hand is at (ride.cpp says where that is and how it lies there)
enum class At : u8 { Free, Rim, HandleOut, HandleIn, PushDoor, DoorTop, Frame, Key, Lever, Brake, Horn, Lamps, Wipers, Radio, Lap, Thigh, SeatBack, Sill, Dash, Roof, Bar, Fender, Gate, Low, Held, Count };
struct Hold_ { At at = At::Free; Pose now, from; f32 t = 1 /* 0..1 of the way to it */, secs = .3f, k = 0 /* 1: the arm is led, 0: it hangs as it likes */, k0 = 0, far_ = 0; bool set = false; };
// getting in or out: a plan of a few points, laid when it begins from where he stands or sits, in the car's own frame
struct Ride {
    struct Point { f32 t; V3 p; }; struct Glance { f32 t; V3 at; bool ahead; f32 roll; }; static constexpr u32 MOST = 12;
    bool on = false, out = false, hasty = false, falls = false, me = false; i32 door = -1, seat = 0; f32 sx = -1, t = 0, end = 1, rate = 1, step = .5f /* the first foot leaves the ground */, sits = 1.3f /* or stands */, shutAt = -1, openAt = -1, ajar = 1 /* how far the door stood open when it began */, was = 0; u32 said = 0;
    Point eye[MOST], back[MOST] /* turn of the body, bend forward, bend to the right */, foot[2][6]; Glance look[MOST]; u32 eyes = 0, backs = 0, looks = 0, feet[2]{}; struct Reach_ { f32 t; At at; }; Reach_ hand[2][MOST]; u32 hands[2]{};
    V3 speed /* of his head when it began */, bodyWas; f32 yawV = 0, pitchV = 0, roll = 0, rollV = 0, own = 0 /* seconds in which he looks where he likes */, gazeYaw = 0, gazePitch = 0, homeV = 0, homeP = 0, height = 1.66f, ground = 0; Pose stand /* the last place on his feet */; V3 vel;
};
constexpr u32 DOORS = 8; struct Dent { V3 at, dir; f32 depth, r; };
struct Full {
    Type type = Type::Van; const Spec* K = nullptr; dyn::State S; phys::Body body; bool asleep = false, gone = false; f32 still = 0; V3 told /* the speed physics was given */, last; f32 sinceCrash = 9; f32 rammed = 0 /* seconds left in which matter gives back the push of what broke: ram() has kept it already */; V3 spun /* the turning physics was given */;
    // orders for this step
    bool asked = false; f32 gas = 0, brake = 0, steer = 0, hand = 0; f32 wedge = 0; bool low = false; dyn::Route road; bool routed = false; f32 sees = 0; std::vector<dyn::Other> others; f32 horn = 0;
    f32 starting = 0; bool wantRun = false; u8 wipers = 0; f32 wiper = 0;
    f32 open[DOORS]{}, goal[DOORS]{}; bool off[DOORS]{}; phys::Body loose[DOORS]; f32 flap = 0;
    Tell tell; Hurt hurt; f32 leak = 0 /* litres a second */, drip = 0, engineC = 20; bool lampL = true, lampR = true, tailL = true, tailR = true, dead = false; f32 cruise = 0 /* what the road was ordered with: a lame car goes slower */, crackle = 0; Id lastBy; f32 burning = 0; f32 tyreLeak[4]{}; f32 noise = 0;
    u32 trailer = NONE, tow = NONE; phys::Joint hook;
    struct Struck { Id who; f32 t; } struck[6]{};
    // whoever sits in it
    struct Head { V3 x, v; f32 roll = 0, rv = 0; f32 slowPitch = 0; Ride ride; Hold_ hand[2]; bool leaving = false; } head[4]; struct Left { f32 t = 9; i32 door = -1; Hold_ hand[2]; } left /* he is out and shuts the door behind him */;
    struct Grip { f32 g = 0 /* where on the rim, radians, anticlockwise from 3 o'clock */, k = 1 /* 1 held fast, below: the rim runs through the fingers */, lift = 0, t = 1 /* below 1: on its way to a new hold */, from = 0, to = 0, high = 0, off = 0 /* seconds away from home */; } grip[2]{{2.47f}, {.67f}}; f32 rim = 0, rimV = 0, shiftHand = 0, straight = 0, idleT = 6, idleFor = 0, tapT = 5, tap = 0, brace = 0, braceT = 0, thrown = 0, lampHand = 0, wiperHand = 0, brakeHand = 0, handWas = 0; At idleAt = At::Free; int idleHand = 1; i32 gearShown = 0; u8 wipersWas = 0; bool lightsWas = false, look = false /* he looks back over the seats */;
    // picture
    draw::Obj inside /* the van: walls, floor, shelves and tools behind the seats (car/van_bay) */; u32 insideModel = 0; i32 insideDoor[2]{-1, -1}; draw::Lamp strip; bool insideOn = true, insideAhead = false;
    draw::Obj obj; u32 model = 0; bool box = false; Pose shown, before, now; std::vector<i32> doorPiece, panePiece; i32 hub[4]{-1, -1, -1, -1}, steerPiece = -1, mirror = -1, needle[7]{-1, -1, -1, -1, -1, -1}, pedalT = -1, pedalB = -1, pedalC = -1, wiperP[2]{-1, -1}, axleF = -1, hatPiece = -1, lampPiece[4]{-1, -1, -1, -1}; draw::Lamp head_[2], tail; bool lampsOn = false; fx::Source exhaust, steam, flame, cabin /* the fire has gone through the wall behind the engine */, smoke; f32 spray = 0; std::vector<Dent> dents; struct Hollow { f32 x = 0, depth = 0, r = 0; } hollow; f32 folding = 0 /* seconds in which the front still gives way: no second blow is counted */; f32 dial[7]{}, gate[2]{}; i32 shifter = -1; std::vector<u16> lampPart[4] /* parts with a lamp glass: head, red, amber, the dials */, stripPart; draw::Lamp dash, dome; f32 domeK = 0 /* the lamp under the roof: on while a front door is open, a breath longer after it */; bool stripLit = true; u32 glassShown = 0, glassTeeth = 0; V3 crackAt /* own frame: where the windscreen was struck */; u8 lampShown = 0; i32 cell[3]{-1, -1, -1} /* the speed in figures */, figures = -1;
};
std::vector<Full>& fulls(); Full* fullOf(Id i, u32* index = nullptr); std::vector<Car>& cars_();
Pose poseNow(const Full& f); Pose poseShown(const Full& f);
f32 rebound(f32 speed) /* m/s it comes back with from something hard: a fifth at a walk, hardly more in a crash */; f32 crush(f32 joule) /* metres a front gives way round a post */; void wrap(u32 i, V3 at, V3 dir, f32 depth, f32 r) /* dent.cpp: the front lays itself round a trunk */; void notch(u32 i) /* cars.cpp: the body for physics has the same hollow */; f32 trunkJoule(f32 radius) /* that break a living trunk */;
void crash(u32 i, V3 dv, V3 at); void harmStep(u32 i, f32 dt); void strikes(u32 i); void burst(u32 i, u32 wheel, bool fast); void breakPane(u32 i, u32 pane); void takeOff(u32 i, u32 door, V3 v); void wheelOff(u32 i, u32 wheel, V3 push); void breakDown(u32 i, const char* why); void breakLamp(u32 i, u32 which /* 0 left, 1 right, 2 left behind, 3 right behind */); f32 lame(const Full& f) /* 0 whole .. 1 it cannot go on */;
void cabStep(u32 i, f32 dt); void rideIn(u32 i, i32 seat, bool cut); bool rideOut(u32 i, i32 seat); bool doorShut(u32 i, f32 side) /* something stands against that side: no way out there */; void rideStep(u32 i, f32 dt); void seatNow(u32 i, i32 seat); f32 seated(const Ride& r) /* 0 on his feet .. 1 in the seat */; V3 rideEye(const Ride& r); V3 seatEye(const Full& f, i32 seat); Pose contact(const Full& f, i32 seat, int hand, At at); void handStep(Full& f, i32 seat, int hand, At want, f32 dt, f32 secs = 0); Quat palmTo(V3 n, V3 d); At rideHand(const Ride& r, int hand); void showStart(u32 i); void showOne(u32 i, f32 part); void showStop(u32 i); void wake(u32 i);
bool paneLook(u32 i, u32 pane) /* dent.cpp: cracks, or teeth in the rubber; false: this car has no net of its own to write on */; void shellStart(u32 i); void shellStop(); void dent(u32 i, V3 at, V3 dir, f32 depth, f32 r);
}
