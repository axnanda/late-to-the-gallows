// Things made of something: they break where they are hit, burn, get wet, are tied, nailed, carried, thrown, made into other things. Also buildings: beams, boards, roofs that come down when what holds them is gone. And ASK: any wish in words, answered by the same rules.
#pragma once
#include "../game/game.h"
#include "../phys/phys.h"
#include "../render/draw.h"
namespace matter {
enum class Liquid : u8 { None, Water, Fuel, Oil };
struct Thing { Id id; std::string kind /* "plank", "fuelcan", ... */; phys::Body body; draw::Obj obj; phys::Mat mat = phys::Mat::Wood; f32 mass = 1, wet = 0, heatC = 6, fire = 0 /* 0..1 */, health = 1, fuel = 0 /* litres inside */; u32 able = 0; V3 size; Id heldBy; u32 model = 0; Liquid liquid = Liquid::None /* what the litres are */; Pose at; u16 row = 0 /* in the list of kinds */; bool on = false /* lamp lit */; f32 length = 0 /* metres of cord left */; };
enum Able : u32 { Cuts = 1, Hammers = 2, Clamps = 4, Ties = 8, Pours = 16, Lights = 32, Covers = 64, Rolls = 128, Floats = 256, Holds = 512, Sharp = 1024, Conducts = 2048, Edible = 4096, Reads = 8192, Digs = 16384, Nails = 32768, Tinder = 65536, Rings = 131072, Dresses = 262144, Turns = 524288 /* wrench */, Seals = 1048576 /* closes in radio */, Bangs = 2097152 /* a sealed charge */, Warms = 4194304 };
Thing* find(Id i); Id add(std::string_view kind, const Pose& at, V3 vel = {}); void drop(Id i); void near(V3 p, f32 r, std::vector<Id>& out);
void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
void hit(Id thing, V3 at, V3 dir, f32 joule, Id by); void scrap(V3 at, V3 half, V3 vel, u32 seed) /* a bent piece of painted sheet, off a car: lies there as a thing */; Id limb(const Pose& at, V3 half, f32 kg, V3 vel, V3 spin) /* a part of a machine that came off: a thing without a picture, whoever asked for it draws it at its place (Thing.at) */; void blast(V3 at, f32 kg, f32 fire, Id by); void ignite(V3 at, f32 r, f32 strength); f32 fireNear(V3 p, f32 r) /* watt that reach you */; void douse(V3 p, f32 r);
const char* say(Id i);                                                // its name for people: "a dry stick"
bool isKind(std::string_view kind); u32 loose(); u32 awake();         // counts, for tests and --debug
std::string rubble();                                                 // what still moves, what hangs in the air: for looking at ruins without a picture
struct Fire { V3 p; f32 watt; }; const std::vector<Fire>& fires();    // whole fires, not single flames: seen at night far away, warm from above, good to sit at
f32 smokeAt(V3 p);
// buildings and structures: baked parts. Whoever builds (src/farm) hands every building over once, in its own start(), after matter::start(). What touches holds each other; `ground` = stands on the foundation.
struct Part { u32 id; Id owner; phys::Body body; phys::Mat mat; f32 health; bool holds; }; u32 partOf(phys::Body b); void breakPart(u32 part, V3 at, V3 dir, f32 joule, Id by); bool standing(std::string_view structure);
struct PartDef { u32 model = 0 /* res::ModelId drawn at `at`; 0 = a box of that material is made */; Pose at; V3 half{.5f, .5f, .5f}; phys::Mat mat = phys::Mat::Wood; f32 mass = 0 /* 0 = from the material */; bool ground = false; const char* name = ""; };
u32 structure(std::string_view name, std::span<const PartDef> parts); // returns the number of its first part; the others follow
f32 whole(std::string_view structure); u32 partCount(); const Part* part(u32 i); Pose partPose(u32 i); V3 partHalf(u32 i);
// hands
bool take(Id thing); void throwIt(V3 dir, f32 speed); Id inHand(bool left); void put(V3 at); std::vector<std::string> joins(Id a, Id b) /* what X offers: tie, nail, wedge, hang, pour, light, cut */; bool join(Id a, Id b, std::string_view how, V3 at);
const std::vector<Id>& pockets(); void nextInHand(); f32 carried() /* kg in hands and pockets */; bool give(std::string_view kind, u32 n = 1) /* into his pockets: the van's kit */;
void chop(u32 tree, V3 at, V3 dir, f32 joule, Id by);                 // blades and blows on a standing trunk; at two thirds it falls
// traps: a trigger tied to a release
enum class Trigger : u8 { Cord, Weight, Match, Hand }; struct Trap { Trigger trigger; V3 a, b; f32 slack; Id release; bool armed; f32 fuse; }; const std::vector<Trap>& traps(); u32 trap(Trigger t, V3 a, V3 b, Id release, f32 seconds = 0); void spring(u32 trap); bool cordSeen(V3 eye, V3 p, f32& metres) /* for riders */;
// a Rest: the clock runs until something happens
void rest(f32 untilHour); bool resting(); const char* woke();
// asking in words, offline: understand -> test -> search backward over processes -> an honest answer with a plan
struct Step { std::string text; std::vector<Id> uses; f32 seconds, loud; Pose ghost; u32 model; }; struct Answer { std::string heard /* the wish as understood */, says; bool can = false, partly = false, refused = false; std::vector<Step> steps; std::vector<std::string> missing; }; void ask(const std::string& wish); const Answer* answer() /* null while it thinks */; bool doStep(u32 i);
struct Wheels { std::vector<const char*> effect, what, where; }; const Wheels& wheels(); std::string wheelWish(u32 effect, u32 what, u32 where);   // the three wheels for a pad: gives the words for ask()
}
