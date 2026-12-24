// Sun, moon, clouds, weather, haze, light from all sides. Drawing: render/passes.h. Shaders of others include shaders/ambient.hlsli.
#pragma once
#include "../game/game.h"
struct FrameCB;
namespace sky {
void start(); void step(); void save(Out&); void load(In&);
void ahead();                                                         // while loading, on a worker, once land and forest are loaded: gathers the trees for the light grid (.2 s). Left out, the first step does it
f32 lightAt(V3 p);                                                     // lux on somebody standing there: sun or moon through the wood and clouds, sky, indoors less, lamps that reach him (torches, lamps of cars and yard; not flashes)
f32 fogBetween(V3 a, V3 b);                                           // 0..1 swallowed by haze, mist in hollows and rain (smoke: fx::smokeBetween)
void setWeather(const Weather& w, f32 seconds);
f32 cloudShadow(V3 p);                                                // 0..1 of the sun that the clouds let through there now
f32 gust(V3 p);                                                       // strength of the gust at a place: 1 = the mean wind, .4 lull .. 2 gust. gust(p - direction * speed * 1.5) is what arrives in 1.5 s
void fill(FrameCB& f);                                                // render/frame.cpp calls it before it sends the constants: sun, sky, wind, wet, fog, light grid, table numbers
}
