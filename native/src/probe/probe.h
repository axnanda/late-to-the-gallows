// Measures the machine instead of playing: hold View while the game starts, or option probe=1. The first numbers from the real console; writes <write>/probe.json.
#pragma once
#include "../platform/platform.h"
namespace probe { void start(); bool frame(const Input& in, f64 dt); }     // frame() draws one picture; false when it is over
