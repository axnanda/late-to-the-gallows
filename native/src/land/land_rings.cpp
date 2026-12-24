// Rings on standing water from steps, wheels and bullets: the last eight, drawn by land.ps.hlsl where a puddle stands. (Rings of rain drops are made in the shader alone.)
#include "land.h"
#include "land_draw.h"
#include <cmath>
namespace land {
namespace { V4 last[8] = {}; f64 born[8] = {}; u32 next_ = 0; }
void ring(V3 p, f32 strength) { if (W.weather.wetness < .3f) return; for (u32 i = 0; i < 8; i++) if (W.time - born[i] < .12 && std::abs(last[i].x - p.x) + std::abs(last[i].y - p.z) < .2f) return; born[next_] = W.time; last[next_] = {p.x, p.z, f32(std::fmod(W.time, 3600.)), clampf(strength, .1f, 2)}; next_ = (next_ + 1) & 7; }
void ringsFor(V4 (&out)[8]) { for (u32 i = 0; i < 8; i++) { f64 age = W.time - born[i]; out[i] = age >= 0 && age < 1.8 ? last[i] : V4{}; } }
void ringsStep() { ev::each<Hit>([](const Hit& h) { if (h.at.y - height(h.at.x, h.at.z) < .15f) ring(h.at, .6f + h.joule * .0002f); }); }
}
