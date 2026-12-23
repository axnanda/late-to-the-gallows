// The animals of the hill. They know more than you do: birds are silent where somebody has just walked, a jay scolds whatever moves fast, crows go up over a field and the whole farm looks.
// To a heat camera a deer is as good as a man, and a look that finds deer or hens ends there: a true reason is the best lie.
#pragma once
#include "../game/game.h"
namespace wild {
enum class Beast : u8 { Deer, Crow, Owl, Hen, Jay, Squirrel, Chickadee, Chipmunk, Grouse, Beasts };
struct Animal { Beast kind = Beast::Deer; V3 p; f32 yaw = 0, v = 0 /* m/s */; u8 mood = 0 /* 0 calm, 1 has noticed something, 2 flees */; bool gone = false; };
void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
const std::vector<Animal>& all();                                      // deer, crows, owl, hens: the ones that have a body
f32 silence(V3 p);                                                    // 0..1: how much the small birds there hold their breath (somebody walked by within 20 s, or a shot fell)
const char* reason(V3 p, f32 r);                                      // is there something innocent near p that explains a noise or a warm spot? "deer", "hens", "crows"; null = nothing
void warm(V3 p, f32 r, std::vector<V3>& out);                         // warm bodies that are nobody's: for heat eyes of machines and heat glasses
void scare(V3 p, f32 r);                                              // everything within r is off
bool drive(V3 to, V3 near_you, f32 r, V3& at);                         // the nearest calm herd within r of near_you runs, and it runs towards `to`; at = where it stood
bool openHens(bool open); bool hensOut();                             // the hen house by the barn
}
