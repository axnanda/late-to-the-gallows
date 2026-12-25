// The player: a body with weight, cold, blood and breath; eyes in a head; hands that do things. Senses and hits go through here.
#pragma once
#include "../game/game.h"
#include "../phys/phys.h"
#include "../render/draw.h"
namespace player {
enum Skill : u8 { Strength, Breath, Hands_, Feet_, Points };                   // where the three points of a body went, two at most in one
struct Build { f32 height = 1.78f /* 1.52..2.03 */, muscle = .5f, fat = .3f, age = 34; bool left = false; u8 face = 0, hair = 0; u8 skills[2] = {0, 1}; /* no longer read */ u8 points[Points] = {1, 1, 0, 1}; };
enum Slot : u8 { Head, Face, Top, Shell, Vest, Hands, Legs, Feet, Pack, Slots };
enum class Zone : u8 { Head, Chest, Belly, ArmL, ArmR, LegL, LegR, Count };
struct Wound { Zone zone; f32 deep /* 0..1 */, bleeds /* ml a second */; u8 care /* 0 open, 1 plugged, 2 strapped, 3 dressed */; f32 age; };
struct State {
    V3 p, v; f32 yaw = 0, pitch = 0, roll = 0, lean = 0 /* -1 left .. 1 right */, eye = 1.66f; f32 stance = 0 /* 0 stands, 1 crouched, 2 flat; between while moving */; bool ground = true, third = false, running = false, held = false, down = false, dead = false, asDead = false /* plays dead: lying, B held */; f32 slide = 0;
    f32 strength = 100, blood = 5000 /* ml */, breath = 1, warmth = 1, coreC = 37, wet = 0, mud = 0, noise = 0 /* metres his last step carried */, scent = 1, shake = 0, deaf = 0, dazed = 0, still = 0 /* seconds without moving: 2 = Still */;
    std::vector<Wound> wounds; Id inCar; i32 seat = -1; Id grabbedBy[2]; f32 aiming = 0 /* 0..1, sights at the eye at 1 */; f32 load = 0 /* kg carried */;
};
const State& me(); State& write() /* player, guns and mind (grabs) only */; Pose eyes(); V3 aimDir() /* where the rounds go: sway, recoil and the clumsy gun included; from behind it converges on what the middle of the picture shows */; V3 bodyPoint(Zone z);
void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
void nursed() /* they hold him and have bound his wounds: he stands again, weak */;
void hurt(Zone z, f32 joule, V3 at, V3 dir, Id by); void blast(V3 at, f32 kg); void kick(f32 up, f32 side, f32 back) /* a shot: radians up and sideways, metres a second into the shoulder */; void shove(V3 v); void teleport(V3 p, f32 yaw); void enter(Id car, i32 seat); void leave();
void stepOut(V3 feet, f32 bodyYaw, f32 stance = 0) /* out of the car on his own feet: his eyes stay where they are */; void seatedNow() /* no way in, he sits at once */; f32 standsHigh(f32 stance = 0) /* metres, his eyes when he stands, 1: when he crouches */;   // for cars/ride.cpp
const Build& build(); void setBuild(const Build& b);
// what others can sense of him now (senses in mind/ read only this)
struct Signs { f32 visible /* 0..1 of 90 m, against what is behind him, before distance and leaves */; f32 heatC /* above the air, as seen from above and the side: 20 = a dry man in a coat; mud and foil included */; f32 loud /* metres, now */; f32 smell /* 1 = 80 m downwind */; f32 radio /* 0..10 */; bool lamp, face, weapon; V3 at, head; f32 height; }; const Signs& signs();
// hands: what E or X would do now
std::string_view throwAct(f32 power, bool low) /* the arm for a throw: far, middle, short, from below */; f32 throwWait(f32 power, bool low) /* seconds until it leaves the fingers */;   // acts_body.cpp
struct Offer { std::string verb, what; Id on; V3 at; f32 seconds /* of work with busy hands; walking away breaks it off */; u32 code; }; const std::vector<Offer>& offers();   // up to four, first = tap
void offer(const Offer& o, void (*act)(const Offer&));                // any part offers what is near, every step anew. Same `on` offered by two parts: both stay, the player's own generic ones give way
const char* diedOf() /* one line for the card at the end, "" while he lives */; i32 chosen();                                                          // while X is held: which of the offers is marked (-1 = the list is not open)
f32 working(const char*& what);                                        // 0 = hands free, else 0..1 how far the work is, and its verb (also for tending wounds)
u32 him_() /* people::Who of the player's own body */; draw::Obj handsObj(); void handAct(std::string_view act, V3 at, f32 from = 0) /* a movement of his hands from the tables of player/acts.cpp: push, take, plant, throw_far, clacker, stop, come ... */;  void holdItem(u32 model, const Pose& inHand, const Pose& gripL);   // for tools that are no gun: a model in the right hand (0 = nothing) in place of the gun of guns::mine()
// ---- for guns/, matter/, mind/, cars/, ui/
Pose gun() /* world: frame of the model in his hands, -Z along the barrel */; V3 muzzle(); void piece(std::string_view name, const Pose& off) /* a moving part of the gun, off its rest place, for this step: bolt, magazine, slide */; f32 sway() /* radians the muzzle wanders now */;
Pose hand(bool left);                                                  // world: the palm. What he carries hangs there
Id carrying(); Pose carryAt(); void carry(Id who);                    // a person (down or taken) or a big thing in his arms: whoever owns that Id puts it at carryAt() every step while carrying() names it. carry({}) lays it down
f32 workRate();                                                        // hands: 1 = as usual; cold, blood, wounds and skill change it: divide your seconds by it
f32 reloadRate() /* the same for loading */; f32 oneHanded() /* 1 = two good hands, 2.6 = a long gun in one hand */;
void spend(f32 breath); void choke(f32 k) /* bad air: more than dt / 12 a step, at 1 he falls */; void warm(f32 degrees); void soak(f32 wet); void smear(f32 mud); void bloody(f32 k) /* on his hands, 0..1 */; void burn(f32 watt); bool give(u32 dressings);
void rumble(f32 low, f32 high, f32 lt, f32 rt, f32 seconds);          // everybody's knocks go through here, the strongest wins
bool lamp() /* his hand lamp burns */; void lamp(bool on); bool gunOut() /* something that looks like a weapon is in his hands */; f32 bodyYaw() /* where his body looks: from behind it goes its own way */;
bool handAway(i32 side) /* in a car: that hand has the phone, a flask */; void handBack() /* in a car: he drops the flask or the bread, he needs both hands */; bool tending(); const std::string& saying();                          // one line about the body when it changes: "Left leg, spurting. Strap it."
f32 fell() /* m/s of the last landing, one step */; bool indoors(); V3 marked() /* what the middle of the picture is on */; bool behind() /* the picture is from behind him now */; bool canClimb(), climbsNow();   // for the line that names the button
struct Options { f32 fov = 90 /* degrees across, 16:9 */, shake = 1, bend = 1, blur = 1, rumble = 1, padSpeed = 2.6f, mouseSpeed = .0022f; bool bodyCam = false, invert = false, holdAim = true; }; Options& options();   // ui sets them
struct Traits { f32 kg, tall, wide, run, walk, crouch, crawl, windSecs, restSecs, sway, recoil, noise, seen, cold, work, reach /* highest edge he climbs */, strong, blood, breath; }; const Traits& traits(); Traits traitsOf(const Build& b, f32 loadKg);   // what a body and a load make of him: for the mirror and the board
}
