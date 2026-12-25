// Inside of matter/: what the files of this folder share. Nobody else includes this.
#pragma once
#include "matter.h"
#include "../core/jobs.h"
#include <array>
#include <string>
namespace matter {
inline u32 treeOf(Id i) { return i.v & 0xfffffff; } inline Id treeId(u32 t) { return makeId(Kind::Tree, t & 0xffff, t >> 16); }   // a tree's number is longer than an index: its upper part lies where others keep their life
using phys::Mat;
// one row per material: how it breaks and burns (numbers from the first version of the game, where they were tuned)
struct Stuff { f32 density /* kg/m3 */, tough /* J per kg until it is in pieces */, bend /* MPa */, press /* MPa along it */, ignite /* degrees C, 0 = never */, rate /* kg/s per m2 burnt */, heat /* MJ/kg */, smoke, soak /* kg of water per kg */, cap /* J/kg/K */; enum How : u8 { Splinter, Shard, Chunk, Dent, Tear, Crumble, Spill } how; bool stiff; };
const Stuff& stuff(Mat m);
struct Kind_ { const char *key, *say; Mat mat; f32 mass; u32 able; f32 litres; Liquid liquid; f32 holds /* kg a cord or strap carries, or what a hook carries */; f32 length /* metres of cord */; f32 fine /* 0..1: how easily a small flame lights it */; const char* form /* shape in small words, see shapes.cpp */; V3 size{}; std::vector<phys::Shape> solid; std::vector<u32> models; bool worn = false /* a scanned model from the packs */; Pose seat{}; f32 fit = 1; /* model -> frame of the thing */ };
std::vector<Kind_>& kinds(); i32 kindRow(std::string_view key);
constexpr u32 MaxThings = 1700, MaxLoose = 980, MaxAwake = 190, MaxMade = 1100;
enum class Is : u8 { Free, Litter /* lies about, no body yet */, Loose, Held, Pocket, Fixed /* nailed, tied up, still */ };
struct Extra { Is is = Is::Free; bool piece = false, moved = false, asleep = false; u8 calm = 0; u16 life = 0; u32 made = 0 /* a model of its own */; draw::Obj more[2]; phys::Joint hold[2]; Id tied[2]; f32 leak = 0 /* litres a second */, burnt = 0 /* share */, still = 0, cut = 0 /* share sawn or shot through */, cutAt = 0; f64 born = 0; V3 last; i32 next = -1; u32 cell = NONE; i32 fire = -1; u64 litter = 0; bool dropWhenCut = false; f32 slim = 1 /* its solid is so much smaller than its box: a stone with corners off */; u16 lost = 0 /* a chair without a leg: which of the solids of its kind are gone */; bool ghost = false /* somebody else draws it */; u32 mark = 0; Id mover; f64 movedAt = -99; /* who walked into it last: what it knocks over now is his noise */ };
extern std::vector<Thing> T; extern std::vector<Extra> X;
inline Thing* th(u32 i) { return i < T.size() && X[i].is != Is::Free ? &T[i] : nullptr; } i32 idxOf(Id i);
void rehash(u32 i); template <class F> void nearThings(V3 p, f32 r, F&& f);   // f(index, distance squared)
extern std::array<i32, 2048> buckets; inline u32 cellOf(V3 p) { return hash32((i32)std::floor(p.x * .5f), (i32)std::floor(p.z * .5f)) & 2047; }
template <class F> void nearThings(V3 p, f32 r, F&& f) { i32 x0 = (i32)std::floor((p.x - r) * .5f), x1 = (i32)std::floor((p.x + r) * .5f), z0 = (i32)std::floor((p.z - r) * .5f), z1 = (i32)std::floor((p.z + r) * .5f); f32 r2 = r * r; if ((i64)(x1 - x0 + 1) * (z1 - z0 + 1) > 400) { for (u32 i = 0; i < T.size(); i++) if (X[i].is != Is::Free && X[i].is != Is::Pocket) if (f32 d = dist2(T[i].at.p, p); d < r2) f(i, d); return; } for (i32 z = z0; z <= z1; z++) for (i32 x = x0; x <= x1; x++) { u32 c = hash32(x, z) & 2047; for (i32 i = buckets[c], n; i >= 0; i = n) { n = X[i].next; V3 q = T[i].at.p; if ((i32)std::floor(q.x * .5f) != x || (i32)std::floor(q.z * .5f) != z) continue; if (f32 d = dist2(q, p); d < r2) f((u32)i, d); } } }
// things.cpp
Thing* make(u32 row, const Pose& at, V3 vel, V3 size /* 0 = as in the list */, u32 model /* 0 = as in the list */, bool body = true); void giveBody(u32 i, V3 vel, V3 spin = {}); void takeBody(u32 i); void loose(u32 i, V3 vel = {}); void hide(u32 i); void unhide(u32 i); void drawAt(u32 i, bool jump); f32 surface(const Thing& t); void hurtThing(u32 i, V3 at, V3 dir, f32 joule, Id by, bool bullet); void letGo(u32 i); bool longWood(const Thing& t); Pose heldPose(u32 i); bool moving(u32 i, f32 speed); V3 longAxis(V3 size, int& axis); void wetten(u32 i, f32 litresPerM2); bool reachable(V3 p); void offers(); void tellAll(std::string s);
// shapes.cpp: pictures made here
u32 matNamed(const char* n); u32 stuffLook(Mat m); void buildKinds(); u32 board(V3 size, int axis, f32 jag0, f32 jag1, u32 seed0, u32 seed1, u32 material); u32 shard(V3 size, u32 seed, u32 material); u32 lump(V3 size, u32 seed, u32 material); u32 boxModel(V3 half, u32 material); u32 sheetModel(u32 farmPart, V3 half, u32 look, V3 at /* of the blow, own frame */, f32 bend /* metres */, u32 seed) /* the sheet as it hung, but bent */; u32 madeModels(); u32 builtNow() /* pictures made in this step */; void builtReset(); void dropMade(u32 model); u32 rodModel(f32 length, f32 d, u32 material, u32 seed); u32 chunkModel(std::span<const std::pair<V3, Pose>> parts, u32 material, Mat mat = Mat::Cloth /* how its pieces look: boards torn, tin in waves */);
// fire.cpp
void fireStart(); void fireStep(); void fireShow(f32 part); void lightThing(u32 i, f32 strength); void lightPart(u32 i, f32 strength); void lightGround(V3 p, f32 strength); void fireOut(i32 f); void spill(V3 p, Liquid l, f32 litres); f32 heatAt(V3 p) /* W/m2 */; bool underRoof(V3 p); u32 burning(); void fireSave(Out&); void fireLoad(In&); bool burns(const Thing& t); f32 puddleAt(V3 p, Liquid l);
extern bool withFarm;                                                  // tests of single things switch the farm off
void farmPlace();                                                      // what lies about in the camps and sheds
// frame.cpp: buildings
u32 nodeOf(Id on, V3 at) /* also for the farm's bodies, which carry many boards */; Id boardOf(Id on, V3 at); void frameTouch(phys::Body mover, phys::Body struck, V3 at, V3 dir, f32 impulse, Id on, Id by);
void frameStart(); void frameStep(); void frameShow(f32 part); void frameBlast(V3 at, f32 kg, f32 fire, Id by); void hitPart(u32 i, V3 at, V3 dir, f32 joule, Id by, bool bullet); void burnPart(u32 i, f32 share); void partsNearList(V3 p, f32 r, std::vector<u32>& out); f32 partMass(u32 i); Mat partMat(u32 i); bool partThere(u32 i); bool partBurns(u32 i); f32 partArea(u32 i); void partLinks(u32 i, std::vector<u32>& out); void frameSave(Out&); void frameLoad(In&); bool dirtyFrames(); Id partId(u32 i); u32 partOfId(Id i);
// ruin.cpp: the voice of what gives way (event Wreck for the others, sounds at once), and what a part leaves behind when it breaks
void wreck(const Wreck& w); void ruinStart(); void ruinStep(); bool falls(Id who, V3 at, V3 dir, f32 mass, f32 v, f32 impulse, Id by) /* something heavy strikes a man, a machine, a car */; void shake(V3 at, f32 kg, f32 speed) /* the ground under his feet */;
void kickOffer();                                                      // farmlink.cpp: a boot against a locked door
// leaks.cpp: what runs out of holes
void leaksStart(); void leaksStep(); bool leakAt(Id on, V3 at, V3 normal, f32 r); f32 leakFlow(f32 r, f32 head) /* litres a second */; f32 leakLitres(Id on, V3 at);
// bottles.cpp: gas bottles that fly on their jet; furniture that loses a leg
void bottlesStart(); void bottlesStep(); bool losesPart(u32 i, V3 at, V3 dir, f32 joule); inline bool roomForMade() { return madeModels() + 30 < MaxMade && loose() + 40 < MaxLoose; }
// machines.cpp: what a struck machine loses
void machinesStart(); void machinesStep(); f32 plateChance(f32 joule);
// joins.cpp
void joinStart(); void joinStep(); void joinSave(Out&); void joinLoad(In&); void cordShow();
// ask*.cpp
void askStart(); void askStep(); void askTests();
struct Heard { std::vector<std::string> words; std::vector<u16> has /* concepts */; std::vector<std::pair<std::string, f32>> open /* words nobody knows, weight */; f32 known = 0; bool is(std::string_view concept_) const; bool any(std::initializer_list<const char*> l) const { for (auto c : l) if (is(c)) return true; return false; } bool all(std::initializer_list<const char*> l) const { for (auto c : l) if (!is(c)) return false; return true; } };
Heard hear(std::string_view text); u32 wordCount(); u32 conceptCount(); bool distress(std::string_view text); std::string plainWords(std::string_view s); Answer think(const std::string& wish, const struct Seen& world);
// what the asking part knows of the world: copied when the question is put, so a worker can think about it in peace
struct Known { Id id; u16 row; f32 dist, wet, mass; V3 at, size; u32 able; f32 litres, room; Liquid liquid; f32 length, holds, fine; Mat mat; bool his, burning; };
struct Seen { std::vector<Known> things; V3 p; f32 yaw = 0; f32 hour = 0, rain = 0, wet = 0, tempC = 0, cloud = 0, fog = 0, warmth = 1, strength = 100; Alarm alarm = Alarm::Calm; bool roof = false, bleeding = false, deck = false, wood = false, leaves = false, gun = false; f32 treeDist = 1e9f, treeR = 0, treeH = 0; bool treeDead = false; Id treeId; V3 treeAt; f32 waterDist = 1e9f; V3 waterAt; f32 carDist = 1e9f; Id car; V3 carAt; bool carFuel = false; f32 slope = 0; f32 fenceDist = 1e9f; u32 menKnown = 0, menUp = 0; f32 manDist = 1e9f; V3 manAt; f32 gap = 0; const char* farThing(u32 able, f32& metres) const; bool dark() const { return hour > 17.6f || hour < 6.6f; } };
Seen look();
extern Answer Ans; extern Rng R;
}
