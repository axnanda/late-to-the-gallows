// Weapons, loads, ballistics, wounds from them, explosives, tools that break things. Data in guns/specs.cpp, bullets in flight.cpp, the player's hands in hands.cpp, blasts and tools in blast.cpp.
//
// What others need to know
//   * A shot is ONE event Shot, a blast ONE event Blast, what a bullet meets is ONE event Hit (joule = what it brought along). No extra Noise is sent for shots and blasts; tools, bolts and magazines send Noise.
//   * mind::hurt(man, bone, ...) and Hit.bone for a man = people::Bone (Head, Spine2, Pelvis, ArmL, ArmR, ThighL, ThighR); for the player = player::Zone; for machines, buildings, things = the `part` of phys::RayHit. Hit.gun: 0 = a blow (tools, thrown things, charges, splinters), else Spec.id: no real gun has number 0. A car gets the whole joule at its skin once and finds out itself who sits behind it.
//   * NearMiss: a bullet went past somebody. Flash: a bright bang; everybody with eyes decides for himself.
//   * mine().now: 0 long, 1 side, 2 back, 3 empty hands. slot[3] is not used by a gun: the pouch is mine().pouch[Thrown].
//   * player/ holds and draws the gun in his hands and says where it points (player::muzzle, player::aimDir); this part says what it does.
#pragma once
#include "../game/game.h"
#include "../phys/phys.h"
struct NearMiss { Id by, to; V3 at; f32 dist; bool crack /* faster than sound */; u32 gun; };
struct Flash { Id by; V3 at; f32 strength /* 1 = a flash can */; };
namespace guns {
enum class Feed : u8 { None, Mag, Each, Clip, Break, Crank, Belt }; enum class Cycle : u8 { Self, Bolt, Lever, Pump }; enum class Tool : u8 { None, Jam, Flame, Saw, Torch, Swing };
struct Load { const char *key, *name; f32 speed = 0 /* 0 = as the gun */, gram = 0, bore = 0, drag = 0, pellets = 1, sigma = 0 /* pattern, rad */, loud = 1, blast = 0 /* kg */, fire = 0, smoke = 0 /* s */, star = 0 /* s */, punch = 0 /* J through a plate */, wound = 1; bool net = false, arrow = false, stone = false, tracer = false; f32 hard = 0 /* goes through more */; };
struct Muzzle { const char *key, *name; f32 loud, kg, metres, kick, flash, speed, spread; bool quiet; }; struct Sight { const char *key, *name; f32 kg, radio /* what it sends out, 0..10 */; u8 kind /* 0 iron, 1 dot, 2 glass, 3 smart, 4 heat */; f32 fov[3] /* degrees, steps of looking closer */; };
struct Spec { u32 id; std::string key, name, maker, model, sound; f32 kg, length, bore /* mm */, speed /* m/s */, gram, drag, pellets = 1, spread /* rad, the gun alone */, rpm, sway, recoil, reload, raise, loud /* metres on a still night */; u32 mag; bool automatic, bolt, sling, launcher, quiet; f32 blast = 0, fire = 0, pen = 1 /* metres of wood */; u8 hands = 2; bool digital; std::string note; f32 zoom = 1; u32 loads = 1; f32 fovAim = 0; u8 place /* 0 long, 1 side, 2 back, 3 thrown, 4 truck */;
    f32 zero = 0 /* metres where it hits what you aim at */, flash = 0, hard = 0 /* steel core: goes through more */, civil = 0 /* 1 = a hunter could own it */, fuel = 0 /* s */, joule = 0 /* of one blow */, back = 0 /* metres behind you nobody should stand in */, radio = 0, hot = 0 /* share of a hot barrel per round */; u32 spare = 0, sights = 1, muzzles = 1 /* one bit for each it can take */; u8 sight = 0, muzzle = 0 /* as it comes */; Feed feed = Feed::None; Cycle cycle = Cycle::Self; Tool tool = Tool::None; bool rides = false /* too heavy to walk with: from the car */, once = false; std::vector<Load> load; };
const std::vector<Spec>& all(); const Spec* find(std::string_view key); const std::vector<Muzzle>& muzzles(); const std::vector<Sight>& sights();
struct Carried { u32 spec = NONE; u32 inMag = 0, spare = 0; f32 dirt = 0, heat = 0; u8 load = 0, sight = 0, muzzle = 0; };
enum class Doing : u8 { Nothing, Up, Down, Cycle, Reload, One /* a single round goes in */, Clear /* a jam */, Swing, Throw, Place, Cool };
struct Solution { bool on = false, sure = false; Id who; f32 range = 0, wind = 0 /* across, m/s */, time = 0, drop = 0; V3 at /* where to hold so that it hits */, body; V2 off /* the same in radians from the barrel: right, up */; };
struct Rig { Carried slot[4]; u32 now = 0; f32 raise = 1, reload = 0 /* 0..1 how far */, aim = 0, wait = 0; bool chambered = true;
    Doing doing = Doing::Nothing; f32 done = 0 /* 0..1 */, secs = 1; bool jammed = false, held = false /* the smart sight holds the shot back */, blocked = false /* no room for the barrel */, rested = false, burst = false /* automatic fire chosen */; u8 why = 0 /* why it does not fire: 1 needs a rest, 2 empty, 3 jammed, 4 no room, 5 too hot */; u8 look = 0 /* step of the sight */, left = 0 /* what the left hand would use: 0..4 frag, flash, smoke, fire bottle, stone; 5 charge, 6 trigger, 7 mine */; u8 pouch[8] = {}; f32 spread = 0 /* rad now */, power = 0 /* throw 0..1 */, tool = 0 /* 0..1 how hard the motor works */;
    u32 shots = 0; Solution sol; u32 spareOf[4][4] = {}; }; Rig& mine();
void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
// Y: a tap changes between the last two weapons; held, the wheel opens with everything he carries, and the right stick chooses (wheel.cpp). Time goes slower while it is open
struct Choice { enum What : u8 { Gun, Left, Deck, Empty } what = Gun; u8 index = 0 /* slot or pouch */; u32 n = 0 /* rounds or pieces */; const Spec* s = nullptr; const char* name = ""; };
struct Wheel { bool open = false; i32 pick = -1; u32 count = 0; Choice item[14]; f64 since = 0, changed = -9 /* when something else came into the hands */; }; const Wheel& wheel(); void input() /* before every other part's step, after hack:: and gear:: */; f32 pace() /* of time: 1, less while the wheel is open */;
struct Handful { Carried c; u32 spareOf[4] = {}; u8 tube[24] = {}; }; Handful fresh(std::string_view key) /* full, as from the shop */; Handful lift(u32 slot) /* out of the slot, with its rounds */; void stow(u32 slot, const Handful& h) /* into the slot; what was there is gone */; void agree() /* the board of the van knows already what he carries now */;   // a gun changes hands: rack, ground, wall
void shoot(Id by, V3 from, V3 dir, const Spec& s, bool quiet = false);        // anybody. A bullet flies, drops, drifts, passes through, glances off. dir = where the barrel points: aim higher by drop()
void shootLoad(Id by, V3 from, V3 dir, const Spec& s, u32 load, bool quiet = false);
void explode(V3 at, f32 kg, f32 fire, Id by);                          // the one way things blow up: phys::blast, matter, player, mind, robots, fx, snd all follow from the event Blast
struct Charge { Id id; V3 at; f32 kg, fuse /* s, <0 = by hand */; Id on; V3 n; f32 step = 0 /* > 0: a mine, goes when somebody comes this close */, age = 0; Id by; V3 local, turn /* place and normal in the frame of what carries it */; bool rides = false; }; const std::vector<Charge>& charges(); void place(V3 at, V3 n, f32 kg, f32 fuse, Id on, Id by); void mine(V3 at, V3 n, f32 kg, f32 r, Id by); void fireCharges(Id by);
enum Thrown : u8 { Frag, FlashCan, SmokeCan, FireBottle, Stone, Throws }; void toss(Id by, V3 from, V3 vel, Thrown what); u32 arc(V3 from, V3 vel, V3* out, u32 most) /* where it would fly: for the picture */; bool fetch(V3 at, f32 r) /* takes a bolt back that sticks there */;
bool powder(const Spec& s) /* it burns something: smoke, flash, a case; not bow, sling and tools */; f32 flightTime(const Spec& s, f32 dist); f32 drop(const Spec& s, f32 dist); // for scopes that tell you where to aim, and for enemies
f32 speedAt(const Spec& s, f32 dist); V3 aimAt(const Spec& s, V3 from, V3 at, V3 vel, bool wind = true);   // the direction that hits something that moves
f32 radio(); /* what your weapon sends out now, 0..10 */ f32 weight(); /* kg of all you carry of it */ const Spec* held(); const Load* heldLoad(); const Sight* heldSight(); bool give(std::string_view key /* "m4" or with parts: "m4+glass+long+slow" (sight, muzzle, load) */, u32 slot, u32 spare = NONE); bool more(std::string_view key, u32 rounds) /* ammunition found; false = he has no such gun */; void need(u32 slot) /* take it into the hands */;
u32 flying(); f32 speedNow();                                   // bullets in the air; for tests and the debug line
struct Seen { V3 p, v; u8 kind /* 0 bullet, 1 arrow, 2 net, 3 forty, 4 rocket, 5 thrown, 6 stone */; u32 gun; }; u32 seen(Seen* out, u32 most);   // slow ones, to be drawn
}
