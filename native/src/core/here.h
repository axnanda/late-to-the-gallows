// Where we are, for the report when something stops: which part of the step runs, which pass is being recorded. Costs one store each; no clock, no lock.
#pragma once
#include "types.h"
#include <atomic>
namespace here {
inline std::atomic<const char*> part{"starting"}, pass{"-"};           // names are fixed texts, never freed
inline std::atomic<u32> scene{0};                                       // free for tests: which scene of the monkey
inline void set(const char* p) { part.store(p, std::memory_order_relaxed); }
inline f64 waited = 0;                                                  // ms that the main thread has waited for the chip or the screen, since the start. Main thread only
}
