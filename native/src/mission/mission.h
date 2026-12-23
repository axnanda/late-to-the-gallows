// Tonight: the van, what you wear and carry, WARDEN's five legs (power, line, wings, chairs, nerve), mast, drive, the way out, failure and the next night. Also the places: farm, trailer, posts.
//   items.cpp    clothes, kit, ready loads, what they do to you: mods(), facts()        places.cpp   places, ways in, exits, weather of the evening
//   mission.cpp  the evening: legs, mast, shutter, drive, count, technician, truck      night.cpp    held, out, next night, saves, end card, what the van radio says
#pragma once
#include "../game/game.h"
#include "../player/player.h"
#include <cstdio>
namespace mission {
enum class Phase : u8 { Van, Down, Work, Yard, Out, Won, Lost, Held };
enum Leg : u32 { Power = 1, Line = 2, Wings = 4, Chairs = 8, Nerve = 16, Mast = 32, Drive = 64 };
constexpr u8 KitSlot = 100;
struct Item { std::string key, name, model, text; u8 slot /* player::Slot, or 100 = kit */; f32 kg, warm /* clo */, dry /* share of the warmth lost when wet */, loud /* m of rustle at a walk */, scent /* added */, pocket /* taken if kit, given if clothes */; V4 color /* of the cloth, linear */; f32 radio /* while it works, 0..10 */, armour /* hits it takes */, dexterity /* x speed of fine work */, heat /* x warmth that gets out: covers */; bool digital;
    V4 match{} /* 0..1 how well it vanishes in dry leaves, hemlock, dead grass, rock */; f32 tread = 1 /* x steps */, hold = 0 /* s until a cover is soaked */, hear = 1, aim = 1, shape = 0 /* breaks your outline while still */, civ = 0 /* + looks like a hunter, - like trouble */, bulk = 0, snag = 0, rest = 0 /* radio even when idle */, grip = 1, climb = 1; u8 n = 1 /* pieces */; bool face = false /* hides it */; std::string tells /* what gives you away with it */, fails /* when it does not work */, pairs /* what it does together with another thing */, with /* key of that thing */; };
const std::vector<Item>& items(); const Item* item(std::string_view key);
struct Loadout { std::string wear[player::Slots]; std::vector<std::string> kit; std::string gun[4] /* long, side, back, pouch: keys of guns::Spec */; player::Build build; std::vector<std::string> truck /* heavy tools in the van's rack, 45 kg */; std::string name, way = "tow" /* where in */; f32 when = 16.33f /* the hour you leave the van */;
    f32 kg() const; f32 pockets() const /* free, below 0 = too much */; f32 digital() const /* 0..1 */; bool has(std::string_view key) const; }; Loadout& loadout();
std::vector<std::string> facts(const Loadout& l) /* "Steps heard at 14 m." the most important first */; std::vector<std::string> factsOf(std::string_view key, const Loadout& l) /* the three things this piece changes most */; const std::vector<Loadout>& ready() /* analog, digital, mixed, loud */; std::vector<std::string> wrong(const Loadout& l) /* why you cannot leave with it; empty = fine */;
void wear(Loadout& l, std::string_view key); void take(Loadout& l, std::string_view key); void leave(Loadout& l, std::string_view key);   // put on, put in, lay down: kit, clothes, guns, heavy tools alike
const char* seems(const Loadout& l) /* who they take you for: Hunter, Local, Guard, A bush, Trouble, Soldier */;
// What the load does to its bearer. player/ multiplies its own numbers with these; mind/ and hack/ may read them too. Changes only with the load.
struct Mods { f32 kg = 12, bulk = 0 /* 0..12 */, tread = 1 /* x noise of a step */, cloth = 0 /* m of rustle at a walk, grows with speed */, clo = .7f /* warmth of the clothes */, wetLoss = .4f, feetDry = .4f, heat = 1 /* x warmth seen */, soak = 0 /* s until a cover is warm through; 0 = none */, scent = 1, track = 1, hear = 1, aim = 1 /* x time to raise */, work = 1 /* x speed of hands */, handsWarm = 0, grip = 1, climb = 1 /* x time over a wall */, shape = 0, snag = 0, radio = 0 /* always */, busy = 0 /* the loudest thing when it works */, battery = 1, civ = .2f /* .6 and more: a hunter */, plates = 0, helmet = 0 /* hits */; V4 match{.8f, .75f, .5f, .6f}; bool face = false /* hidden */, orange = false, theirs = false /* their jacket */, shade = false /* no glint */; };
const Mods& mods(); Mods modsOf(const Loadout& l); u32 left(std::string_view key) /* pieces of a kit thing you still have */; bool use(std::string_view key, u32 n = 1); void give(std::string_view key, u32 n = 1);

// The evening
struct State { Phase phase = Phase::Van; u32 legs = 0 /* broken */; Id driveCase; bool hasDrive = false; f32 hoursSigned = 0; u32 night = 1; f32 away = 0 /* 0..1 of the last 20 s */; std::string aim /* one line: what now */;
    bool grid = true, generator = false /* runs */, power = true /* lamps, cameras, gate, pads */, line = true /* outside */, mast = true /* it speaks */, unbound = false /* 1,000 hours: it needs nobody any more */, driveDead = false, silent = false /* the case is shut in metal */, shock = false, wedged = false, truckComes = false, resting = false, bare = false /* his things lie on the bench: no gun, no Deck, no kit */; f32 mastBattery = 360 /* s it lives without power */, shutter = 0 /* 0 up, 1 down */, driveBattery = 600, count = 0 /* the hour at which 1,000 is reached if nothing changes */; u32 chairs = 0 /* taken now */, charges = 1, answers = 0 /* Habit bits WARDEN has prepared for */; V3 drive /* where it is */; Id truck /* their lorry, once it is on the road */; };
const State& now();
enum Habit : u32 { Lies = 1, HeatTricks = 2, FarShots = 4, QuietHands = 8, Wheels = 16 };
struct Rules { f32 call; u32 riders, pictures, men, hold10 /* x10 */; f32 blows; u32 mayHit; bool arc, line, saveAll; }; const Rules& rules();   // the difficulty table: never their senses
struct Place { std::string key, name; V3 at; f32 r; bool found; u32 color; }; const std::vector<Place>& places(); const Place* place(std::string_view key);
struct Way { std::string key, name; f32 minutes; std::string hides, pass, watched; std::vector<V3> line; }; const std::vector<Way>& ways() /* six ways in, pencil lines for the map and the bots */; const Way* way(std::string_view key); const std::vector<V3>& exits();
Weather evening() /* what the sky of tonight wants to be now: whoever changes the weather for a while goes back to this */; void flicker(f32 seconds) /* a branch lies on the wires: lamps, cameras and gate are dark for so long, and no leg is broken by it */;
const char* forecast();                                                // one line for the van: "Rain at seven."
// What happened, with hour and place: for the map, the end card
struct Words { char c[72] = ""; Words() {} Words(const char* s) { if (s) snprintf(c, sizeof c, "%s", s); } Words(const std::string& s) : Words(s.c_str()) {} operator std::string() const { return c; } bool empty() const { return !c[0]; } const char* c_str() const { return c; } };   // no memory is asked for in the middle of the evening
struct Mark { V3 at; f32 hour; enum What : u8 { Path, Leg, Seen, Shot, Lie, Down, Hurt, Held, Saved, Drive, Talk } what; Words text; }; const std::vector<Mark>& story(); struct Card { std::string head, line; std::vector<std::string> did; f32 minutes = 0; u32 seen = 0, down = 0, killed = 0, lies = 0, shots = 0; bool half = false; }; const Card& card();
struct Slot { std::string file, why; f32 hour = 0; u32 night = 0, legs = 0; f64 when = 0; }; const std::vector<Slot>& slots(); bool loadSlot(u32 i); bool canGoBack() /* "Last quiet moment" exists */;
const char* text(std::string_view key);                                // the sentences of this part (van radio, horns): key -> text, "" = not mine
void keep(std::vector<u8> bytes, const char* why) /* game.cpp: a save is ready */; void start(); void step(); void show(f32 part); void save(Out&); void load(In&); void leaveVan(); void restart(bool nextNight);
void order(std::string_view key, f32 want);                              // WARDEN's order reaches a thing of mine: "shutter" 0 shut .. 1 up (true ones and yours)
void act(const player::Offer& o);                                      // what X does at a pole, a generator, a rack: also for bots and tests
bool offering(u32 code, player::Offer& o);                              // did mission/ offer this in its last step?
}
