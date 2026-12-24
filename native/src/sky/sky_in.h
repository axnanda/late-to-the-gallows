// Shared between the files of this folder only.
#pragma once
#include "air.h"
#include "sky.h"
struct SkyInfo; namespace gpu { struct Cmd; }
namespace sky {
constexpr u32 COVER = 512; constexpr f32 COVER_M = 14000;              // the cloud map: side in texels, side in metres; it repeats
constexpr f32 CLOUD_LOW = 1400, CLOUD_HIGH = 2800;                    // metres above the valley
constexpr u32 ICE = 1024; constexpr f32 ICE_M = 44000;
constexpr u32 LOW = 256; constexpr f32 LOW_M = 8, LAND_CORNER = -1024; // the coarse ground: height and how much mist gathers
constexpr f32 MOON_CLOUDS = .13f;                                     // clouds in the moon are shown darker than counted, as the sky by night is: brighter than the ground they drew the eye, and the ground went black
constexpr f32 MOON_SOFT = .6f;                                        // share of the moon's straight light that the picture shows: shadows of the moon are seen, but dim ones
struct State {
    Weather goal; f32 rate = 0;                                       // per second towards the goal
    V2 drift; f32 gustAt = 0, puddles = 0;                            // metres the clouds have moved; way of the gusts
    air::Bodies b; V3 sunLux, moonLux, mainLux; V3 mainDir{0, 1, 0}; air::Sh clear, all; f32 night = 0; V3 up, down;   // lux at the ground without clouds; clear: blue sky only, all: with the clouds
    V3 cloudWay{0, 1, 0}, cloudSun[3]; bool cloudMoon = false;         // what shines on the clouds at 1.9, 4 and 8.5 km, and from where
    u32 wait = 0;
};
extern State S; extern std::vector<u8> coverMap, deckMap /* like coverMap, small heaps at 4 km */, iceMap /* ICE x ICE x 2: threads, where they lie */; extern std::vector<V2> lowMap;
f32 coverAt(f32 x, f32 z); void makeCover(); void makeLow(); void updateLight();
f32 cloudThick(f32 cover, f32 map);                                   // 0..1 how thick the cloud is there
void fillNumbers(FrameCB& f); f32 mistNow();
void gridStart(); void gridStep(); void gridReset(); void gridSend(); void gridInfo(SkyInfo& i); void gridRun(gpu::Cmd& c); void gridNumbers(FrameCB& f);
}
