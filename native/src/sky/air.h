// The air over New Hampshire on the processor: where sun and moon stand, how much light they send through the air, how bright the clear sky is in every direction.
// The same numbers as shaders/sky_air.hlsli. Method: S. Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique", 2020; constants from its published code (MIT, Epic Games) and E. Bruneton's.
#pragma once
#include "../core/math.h"
#include <vector>
namespace air {
constexpr f32 BOTTOM = 6360, TOP = 6460, EYE = 6360.35f;               // km; the farm lies about 350 m above the sea
constexpr u32 TW = 256, TH = 64, MS = 32;                             // sizes of the two tables
constexpr V3 SUN_LUX{128000, 125000, 121000};                         // outside the air
struct Bodies { V3 sun, moon; f32 moonFull; V3 skyRow[3]; };          // towards them in world directions; lit part of the moon 0..1; skyRow * world = direction among the stars
Bodies bodies(f32 hour);                                              // local daylight time on the evening of 24 October 2031 (hours before 10 belong to the 25th)
void makeTables(); const std::vector<V3>& transTable(); const std::vector<V3>& manyTable();
V3 through(f32 r, f32 mu);                                            // share of light that comes down to height r (km from the middle of the earth) from a direction with cosine mu; 0 behind the earth
V3 skyLight(V3 dir, V3 light, u32 steps = 16);                        // brightness of the clear sky per unit of light outside the air
V3 trueColor(V3 light);                                              // three wavelengths stand for the whole rainbow, and that makes low sun khaki and the strip over the evening horizon yellow-green: green is pulled back to where daylight and glowing things lie (black body, + .04 stops; blue sky is left as it is). Brightness stays. The same in shaders/sky_air.hlsli
struct Sh { V3 c[9]; };                                               // light from the upper half, nine numbers per colour
V3 irradiance(const Sh& s, V3 n);
}
