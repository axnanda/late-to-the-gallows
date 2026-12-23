// Small, quick, repeatable random numbers. Give every system its own; never use rand(). Same seed, same game: tests depend on it.
#pragma once
#include "types.h"
#include <cmath>
struct Rng {
    u64 s = 0x9e3779b97f4a7c15ull;
    Rng() = default; explicit Rng(u64 seed) : s(seed * 0x9e3779b97f4a7c15ull ^ 0xd1b54a32d192ed03ull) { u(); }
    u32 u() { u64 x = s; s = x * 6364136223846793005ull + 1442695040888963407ull; u32 r = u32(((x >> 18) ^ x) >> 27), k = u32(x >> 59); return (r >> k) | (r << ((32 - k) & 31)); }
    u32 below(u32 n) { return n ? u32((u64(u()) * n) >> 32) : 0; }
    f32 f() { return (u() >> 8) * (1.f / 16777216.f); }                 // 0 <= x < 1
    f32 range(f32 a, f32 b) { return a + (b - a) * f(); }
    bool chance(f32 p) { return f() < p; }
    f32 gauss() { f32 a = f() + 1e-7f, b = f(); return std::sqrt(-2 * std::log(a)) * std::cos(6.2831853f * b); }
};
// the same number for the same place, without a state
constexpr u32 hash32(u32 x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
constexpr u32 hash32(i32 x, i32 y, u32 k = 0) { return hash32(u32(x) * 73856093u ^ hash32(u32(y) * 19349663u ^ k)); }
