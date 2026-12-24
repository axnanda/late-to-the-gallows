// What every vehicle is made of, as numbers. Own frame: metres, front is -Z, +X right, ground at y 0 when it stands level. Figures follow real vehicles of the class; nothing here is a real make.
#pragma once
#include "cars.h"
namespace cars {
enum class Surf : u8 { Tarmac, Road, Gravel, Grass, Leaves, Mud, Rock, Wood, Metal, Water, Ice, Snow, Count };
// mu: peak grip. slide: what is left when locked or sideways. ap: slip angle (tangent) and kp: slip ratio at the peak. rr: rolling resistance. soft: how far a spinning wheel digs in. rough: small bumps, m. drag: thrown water, mud, brush, N per (m/s)^2
struct Ground { f32 mu, slide, ap, kp, rr, soft, rough, drag, wash, wet, frost, C = 0, B = 0; }; const Ground& ground(Surf s); Surf surfOf(u8 kind /* land::Kind */);
enum class Tread : u8 { AllTerrain, Road, Farm, Quad, Trailer }; f32 tread(Tread t, Surf s);
struct Spring { f32 k, bump, reb, droop, travel, arb, mu, rc; };
enum class Drive : u8 { None, Auto, Manual, Cvt, Electric };
struct Engine { Drive kind = Drive::None; bool all = false, part = false, diesel = false, lock = false; V2 tq[10]{}; u32 tqs = 0; f32 max = 5000, idle = 640, fric0 = 0, fric1 = 0, Ie = .3f; f32 gears[6]{}; i32 n = 1; f32 rev = 3, final = 1, eff = .85f, kf = 0, tr = 1, lsd0 = 40, lsd1 = .08f, shift = .28f, clutch = 0, low = 0, cvtHi = 0, cvtLo = 0, shiftAt0 = 0, shiftAt1 = 0, bite = 0, kw = 0, nm = 0, split = .5f, ratio = 1, regen = 0; bool tc = false; f32 at(f32 rpm) const; };
struct Bay { V3 lo, hi; f32 stop = 0; bool any() const { return hi.x > lo.x; } };   // a volume behind the sheet metal and how much of a rifle bullet it stops
struct Spec {
    const char *name, *model; bool open, trailer, electric; f32 mass; V3 com, inertia; f32 axleZ[2]; f32 track[2], radius[2], width[2]; u32 axles; bool pivotF; f32 rider;
    struct { f32 x, z0, z1, top, hood, belt, clear, roof0, roof1; } box; f32 top, grip; bool awd; V3 seat, eye, wheelAt; f32 wheelR, wheelTilt; bool bars;
    Spring f, r; struct { f32 k, c; Tread tread; f32 Lx, Ly, wall, kr; } tyre; f32 Iw[2]; struct { f32 lock, rate, ratio, calm; } steer; f32 aero; struct { f32 f, r, hand; bool abs, esc; f32 hold; } brakes; Engine drive; f32 tank; f32 help = 1 /* how much the hands and feet of the driver put right, see dyn.cpp */;
    Bay radiator, engine, battery, fuel, steering; V3 lampF, lampR; V3 hitch, hitchF, tongue; Seat seats[4]; u32 seatCount; V3 bed, bedSize; bool towable;
};
const Spec& spec(Type t);
}
