// How a vehicle moves: a rigid body on four sprung wheels, tyres that grip, slide and load up, an engine, a gearbox and a driver's feet. 120 times a second, tyres and drive line four times faster inside. Knows nothing of the physics engine: it gets a place and a speed and gives back a new speed.
#pragma once
#include "specs.h"
namespace cars::dyn {
constexpr f32 G = 9.81f, H = 1.f / 120;
struct Land { f32 (*height)(f32 x, f32 z); u8 (*kind)(f32 x, f32 z); }; extern Land world;   // tests put their own ground here
struct Wheel {
    u32 i = 0, axle = 0; bool front = false; f32 side = 0; V3 at; f32 r = 0, ru = 0, tw = 0; const Spring* su = nullptr; f32 kt = 0, I = 0, N0 = 0, pre = 0;
    f32 c = 0, cv = 0, om = 0, ux = 0, uy = 0, N = 0, ang = 0, Fx = 0, Fy = 0, Td = 0, Tb = 0, slipV = 0, ratio = 0; Surf s = Surf::Road; u8 kind = 0; bool on = true; f32 p = 1 /* air in the tyre */, dig = 0;
    f32 gap = 1 /* hub to ground plane at the last look */; V3 n{0, 1, 0}, P, Pn /* a point of the ground plane */, t, b, hub, gv; phys::Body stands; f32 Vx = 0, Vy = 0, d = 0, mu = .6f, cap = 0, delta = 0, hit = 0, lockT = 0, rho = 0, down = 0, Nl = -1, stiff = 1, rr = 0, res = 0, sFx = 0, sFy = 0, Fx0 = 0, rim = 0, bumpY = 0;
};
struct Drivers { f32 throttle = 0, brake = 0, steer = 0, hand = 1; bool analog = true, low = false, lock = false; };
struct State {
    const Spec* K = nullptr; V3 p /* balance point */, v, w, X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1}, F, T; Quat q; f32 m = 1, ms = 1; V3 com, I; struct Load { u32 key; f32 kg; V3 at; }; std::vector<Load> loads; Drivers in;
    f32 thr = 0, brk = 0, steer = 0, hand = 1, want = 0; bool wanted = false, on = false /* somebody has the pedals */, run = false /* the engine turns by itself */, hold = false, low = false, lock = false, four = false, free = false /* nobody in it and nothing holds it */;
    f32 speed = 0; i32 gear = 1, next = 0; f32 shiftT = 0, sinceShift = 9, we = 0, load = 0, clutchK = 0, lockUp = 0, cvt = 0, mtq = 0, dir = 1, J = 0, ratioNow = 0, gap0 = 0, plate = 0, tcK = 1, burnt = 0 /* joule */; bool stuck = false, shifted = false;
    f32 power = 1, misfire = 0, bent = 0, brakes = 1; bool shaft = false; f32 cutT = 0;                                       // what is broken
    u32 ground = 0, wheels = 4; Wheel k[4]; f32 slip = 0, bump = 0, squeal = 0, spin = 0, mu = .7f, t = 0, rock = 0, gas = 0, stuckT = 0, startT = 0, foot = 0, sideR = 0, gradeF = 0, yawRate = 0, Nr = 1, esc = 0; i32 escI = -1; f32 escT = 0, absOn = 0, help = 1 /* the hands and feet that keep it straight: 0 while the handbrake is pulled at speed, then back within a second */, bendUse = 0 /* how much of the grip the bend asks for, 0..1 */, drove = 1 /* part of the drive the tyres can take */; V3 ab, al, g{0, 1, 0} /* what people inside feel, own frame */; bool flat = true /* the wheels are below it */;
    V3 toWorld(V3 a) const { a = a - com; return p + X * a.x + Y * a.y + Z * a.z; } V3 toLocal(V3 a) const { a = a - p; return V3{dot(X, a), dot(Y, a), dot(Z, a)} + com; } V3 velAt(V3 a) const { return v + cross(w, a - p); } void force(V3 f, V3 at) { F += f; T += cross(at - p, f); } V3 turned(V3 torque) const { return X * (dot(X, torque) / I.x) + Y * (dot(Y, torque) / I.y) + Z * (dot(Z, torque) / I.z); } void impulse(V3 j, V3 at) { v += j / m; w += turned(cross(at - p, j)); }
    Pose pose() const { return {p - rot(q, com), q}; }
};
void init(State& S, const Spec& K); void weigh(State& S); void put(State& S, const Pose& at); void frame(State& S);
void look(State& S, Id self, f32 wet);                               // where the wheels meet the ground: once per step of the game
void step(State& S, f32 h, f32 wet, f32 frost);                      // driver, engine, tyres, springs -> S.v, S.w, S.p, S.q
struct Route { std::vector<V3> P; std::vector<f32> at, bend; std::vector<V2> q; f32 speed = 9; u32 i = 0; f32 stuck = 0, back = 0; bool over = true, stop = true; }; struct Other { V3 p; f32 speed; bool soft; };
void route(Route& r, const State& S, std::span<const V3> path, f32 speed, bool stopAtEnd = true); void follow(Route& r, State& S, f32 dt, std::span<const Other> others);
struct Person { f32 gas = 0, brake = 0, stick = 0 /* + = left: what the pad says */, hasty = 2.4f, brave = .40f /* g he takes a bend with */, off = 0, here = 0, goal = 0, wait = 0, late[11]{}; i32 foot = 0; u32 n = 0; }; void person(Person& m, Route& r, const State& S, f32 dt);   // person.cpp: a player with a pad, for tests
}
