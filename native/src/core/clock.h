#pragma once
#include "types.h"
#include <chrono>
namespace clk { // seconds since the program started
inline const auto t0 = std::chrono::steady_clock::now();
inline f64 now() { return std::chrono::duration<f64>(std::chrono::steady_clock::now() - t0).count(); }
}
// Measures its own scope into a float (milliseconds, smoothed): { CpuTimer t(stats.ai); ... }
struct CpuTimer : NoCopy { f32& out; f64 a = clk::now(); explicit CpuTimer(f32& o) : out(o) {} ~CpuTimer() { f32 ms = f32((clk::now() - a) * 1e3); out += (ms - out) * .1f; } };
