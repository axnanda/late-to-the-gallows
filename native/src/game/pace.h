// How the steps of the game (60 a second) are laid under the pictures. The game always runs a little ahead of the picture, never behind it: what the stick says now is in this very picture. At even 60 or 30 pictures a second the picture shows the newest step itself; at uneven rates a mixture of the last two.
#pragma once
#include "../core/math.h"
#include <algorithm>
namespace game {
struct Pace {
    f64 owed = 0;   // seconds the picture is ahead of the game: after steps() between -1/60 and 0
    template <class F> int steps(f64 dt, F&& step) { owed = std::min(owed + dt, 4. / 60); int n = 0; while (owed > 1e-4 && n < 4) { owed -= 1. / 60; n++; step(); } return n; }
    f32 part() const { return clampf(f32(1 + owed * 60)); }   // where the picture lies between the last two steps: 1 = the newest one
};
}
