// Everything with an engine: your van, pickup, SUV, ATV, tractor, trailer, their truck. Driving on real wheels, doors, glass, tyres, fuel, damage, towing.
// The driving itself (springs, tyres, engine, gearbox, a driver's feet) is ours: dyn.cpp, 120 times a second; physics gets the resulting speed and does the touching.
#pragma once
#include "../game/game.h"
#include "../phys/phys.h"
namespace cars {
enum class Type : u8 { Van, Pickup, Suv, Atv, Tractor, Trailer, Truck, Types };
struct Seat { V3 at; bool drives; V3 door; }; struct Car { Id id; Type type; phys::Body body; phys::Car wheels /* unused */; Pose at; f32 fuel = 40, engine = 1 /* 0 = dead */, hot = 0; bool on = false, lights = false, locked = false, horn = false; f32 gas = 0, brake = 0, steer = 0, hand = 0; Id seat[4]; f32 tyre[8]; u32 doorsOpen = 0; };
const std::vector<Car>& all(); Car* find(Id i); const std::vector<Seat>& seats(Type t) /* own frame of the car: at = where he sits, door = where he stands to get in */; Id van();
void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
Id add(Type t, const Pose& at); void control(Id c, f32 gas /* -1..1: negative brakes, then backs */, f32 brake, f32 steer /* + = left */, f32 hand); void ignition(Id c, bool on); void hurt(Id c, V3 at, V3 dir, f32 joule, Id by); bool enter(Id c, Id who, i32 seat); void leave(Id c, Id who); void driveAlong(Id c, std::span<const V3> road, f32 speed) /* an enemy at the wheel */;
bool place(Id c, V3 at, f32 yaw) /* it stands there now, at rest, on its wheels: before an evening begins */; bool arrived(Id c); void halt(Id c) /* forget the road, brake */; void drop(Id c);
// ---- for whoever sits in it (player, people): world places. Look: yaw + = left, relative to the car
struct Eye { Pose at; bool busy = false /* getting in or out: do not steer, hands are at the door */; }; Eye eye(Id c, i32 seat, f32 yaw = 0, f32 pitch = 0, f32 lean = 0 /* -1..1: out of the window */, const Pose* car = nullptr /* where the car is taken to be; none = where it is drawn */);
struct Hands { Pose l, r; f32 gripL = 1, gripR = 1; bool wheel = false; }; Hands hands(Id c, i32 seat);   // palm places: +Y out of the palm, -Z along the fingers
Pose seatPose(Id c, i32 seat, f32 part = 1); bool shooting(Id c, Id who) /* LT, RT are for the gun, not for the pedals */;
bool isOpen(Id c, u32 side) /* one of the doors there */; bool door(Id c, u32 side /* 0 left, 1 right, 2 back, 3 bonnet */, bool open); void wedge(Id c, f32 gas) /* something on the pedal */; bool wedged(Id c);
void carry(Id c, u32 key, f32 kg, V3 at) /* weight put on it, own frame; 0 kg takes it off */; bool hitch(Id c, Id trailer); void unhitch(Id trailer); void handbrake(Id c, bool on);
// ---- for sound, effects and the picture: what the machine does now
struct Tell { f32 rpm = 0, idle = 640, maxRpm = 5000, load = 0 /* 0..1 how hard it works */, throttle = 0, speed = 0 /* m/s, + = ahead */, slip = 0, squeal = 0, bump = 0, wind = 0, scrape = 0, wiper = 0 /* 0..1 of its sweep */, turbo = 0; i32 gear = 0; bool running = false, starting = false, misfire = false, electric = false, diesel = false, air = false, braking = false, shifted = false /* in this step */; struct W { V3 at /* where it touches */; f32 slip = 0 /* 0..1 past its grip */, spin = 0 /* m/s */, load = 0 /* newton */, hit = 0 /* a hard knock in this step */, flat = 0; u8 surface = 0 /* land::Kind */; bool ground = false; } w[4]; u32 wheels = 4; }; const Tell& tell(Id c);
struct Hurt { f32 engine = 1, radiator = 1, battery = 1, tank = 1, steering = 1, coolant = 1, oil = 1, tempC = 20, fire = 0, mud = 0; u32 glassGone = 0, partsGone = 0; }; const Hurt& damage(Id c);
}
