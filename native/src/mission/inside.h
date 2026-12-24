// What the files of mission/ share. Nobody else includes this.
#pragma once
#include "mission.h"
#include "../guns/guns.h"
namespace mission {
constexpr f32 COUNT = 1000; constexpr V3 FARM{-80, 299, 400};
enum Tgt : u8 { TPole, TSplice, TGen, TNest, TMast, TGuy0, TGuy1, TGuy2, TShutter, TDam, TNarrows, TBridge, Tgts };
struct Target { V3 at; f32 reach, hitR, joule, kg /* a blast of so much, right at it */; f32 hurt = 0; bool dead = false, wreck = false /* no technician mends that */; };
struct Extra { // all that must be saved besides State
    Target t[Tgts]; u32 acts = 0, lastAct = 0 /* what hands did last, for bots and tests */; f64 began = 0; f32 up = 0 /* s an order still holds the shutter up */, genIn = -1, truckIn = -1, callIn = 20, tech = 0, techWait = 0, quiet = 0, grab = 0, lost = 0, water = 0, wingsIn = -1, flood = -1, heat = 0, rest = 0, calm = 0, pathIn = 0, dim = 0 /* s the wires still flicker */, nerveT = 0, hornsAt = 0, overIn = 0; i32 fixing = -1; u32 rack = 0, felt = 0, heldTimes = 0, pry = 0, loudDone = 0, said[4]{}, lies0 = 0, chairsStart = 3; bool key = false, geared = true, card = false, truckHere = false, local = false, stash = false, heardRadio = false, wasOut = false; V3 rackAt[3], gearAt, lastPath; u32 habit[5]{}; std::string how; f32 startHour = 16.33f; Id truck; f32 truckStood = 0 /* s it has not moved, not saved */; V3 truckAt; };
extern State S; extern Extra X; extern Rng rng;
V3 ground(f32 x, f32 z); V3 spotOr(const char* name, V3 mine, f32 most = 14) /* the farm's named point, or my number */; bool fallen(const char* structure) /* it no longer stands */; void feeds() /* tells the farm which wires carry current */; void farmStart(); void standStart(); void standStep(f32 shut); void standShow(f32 shut, u32 warm, bool power, bool gone); V3 standRack(u32 i); V3 standFront(f32 along, f32 off) /* where one stands before the cabinets */; V3 standShutter(); void placesStart(Rng& r, bool keepFound); void placesStep(V3 me); bool live(std::string_view k); u32 foundBits(); void foundBits(u32 b); const std::vector<V3>& westRoad(); void weatherStart(u32 seed); void weatherStep(); void weatherSave(Out& o); void weatherLoad(In& i);
void fillPockets(); std::span<u8> pocketCounts(); f32 stepsAt(const Loadout& l, const Mods& m);
void mark(Mark::What w, V3 at, const char* text); void say(const char* key, bool horns = false); void once(u32 n, const char* key, bool horns = false);
void nightStart(); void nightStep(); void nightSave(Out& o); void nightLoad(In& i); void held(); void lose(const char* how); void win(bool half); void keep(std::vector<u8> bytes, const char* why); void countStart();
bool unseen(); u32 riders(); void leg(u32 which, const char* how); void breakLoose(); void giveBack(); void benchSave(Out& o); void benchLoad(In& i);
void teach();
// arms.cpp: weapons in the van, on walls and beside the fallen
struct ArmsAt { const guns::Spec* s; V3 at; bool inVan; }; u32 armsLying(ArmsAt* out, u32 most); bool armsAct(const player::Offer& o) /* is it one of mine? */; void armsStart(); void armsOut() /* he leaves the van */; void armsStep(); void armsShow(); void armsSave(Out& o); void armsLoad(In& i); void armsChosen(bool back) /* false: remember what he chose for tonight; true: take it again */;
}
