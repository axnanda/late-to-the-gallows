// Ray tracing in hardware: shapes (a model's triangles sorted for rays), one world made of them for every picture, and compute shaders that ask it (RayQuery, "inline").
// Everything here may fail and says so: a machine without it, without room or with a driver that does not take a shader goes on without. Nothing is made before the option is switched on. Users: render/rays.cpp
#pragma once
#include "gpu.h"
namespace accel {
bool can();                                                            // the machine says it can: tier 1.1 and shaders of model 6.5
bool start(u32 poolMB);                                                // takes the memory; false: not enough of it, or the machine refuses
void stop();                                                           // gives it back (when the chip has finished)
struct Geo { u64 points; u32 stride, nPoints; u64 corners; u32 nCorners; u64 turn = 0 /* 3 rows of 4 numbers on the chip, 0 = none */; };   // 32-bit corners, counted from `points`
constexpr u32 NOTHING = ~0u;
u32 shape(gpu::Cmd& c, std::span<const Geo> g, const char* name);     // builds; NOTHING: no room, or enough work for this picture
bool again(gpu::Cmd& c, u32 id, std::span<const Geo> g);              // the same shape from changed triangles (never more than before); false: not in this picture
void drop(u32 id);
void newPicture();                                                     // before the first shape() of a picture: the work of a picture is bounded
struct Stand { f32 m[12]; u32 number /* what the shader gets back, 24 bits */, shape, mask; bool oneSided = false /* rays from behind go through: the ground, whose coarse shape may lie above a real floor */; };
bool world(gpu::Cmd& c, std::span<const Stand> s);                    // at most MOST of them; after all shapes of this picture
constexpr u32 MOST = 4096;
u64 used();                                                            // bytes of the pool in use
struct Shader { void* p = nullptr; explicit operator bool() const { return p != nullptr; } };
Shader shader(const char* name);                                       // "rays_hw.cs"; empty: refused, said in the log
void run(gpu::Cmd& c, Shader s, const void* numbers, u32 dwords, u64 frameVa, u32 x, u32 y);   // like use + push + dispatch, with the world bound as t0, space7
}
