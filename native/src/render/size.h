// How many lines are drawn inside, from the time the chip took. Goes down quickly, up only when the larger picture will fit too, and learns from a step up that failed: so it does not swing between two sizes.
#pragma once
#include "../core/types.h"
#include <algorithm>
namespace render {
struct SizeChooser {
    static constexpr u32 LINES[] = {1440, 1332, 1224, 1080, 900}, STEPS = 5;   // at a screen of 2160 lines; the first is the size of the targets
    u32 step = 2; f32 fast = 0, slow = 0 /* two running means */; u32 over = 0, under = 0, rest = 0 /* pictures until times count again: the chip answers two pictures late */, patience = 150, held = 0; bool wentUp = false; u32 changes = 0; f32 before = 0, sum = 0; u32 came = 2; f32 growth[STEPS - 1] = {} /* how much longer step i takes than step i + 1, as seen here; 0 = not seen yet */;
    static f32 pixels(u32 a) { f32 l = f32(LINES[a]) / f32(LINES[0]); return l * l; }
    // Part of the time that grows with the pixels: about four fifths. Sun maps, culling and what is done at full size stay the same.
    f32 guess(f32 ms, u32 from, u32 to) const { for (; to < from; from--) ms *= growth[from - 1] > 0 ? growth[from - 1] : .2f + .8f * pixels(from - 1) / pixels(from); for (; to > from; from++) ms /= growth[from] > 0 ? growth[from] : .2f + .8f * pixels(from) / pixels(from + 1); return ms; }
    void learn(f32 ms) { if (held < 8 || came == step || before <= 0) return; sum += ms; if (held < 31) return; f32 now = sum / 24; u32 lo = std::min(came, step), hi = std::max(came, step); f32 g = came > step ? now / before : before / now, most = pixels(lo) / pixels(hi); if (hi == lo + 1 && g > 1 && g < most * 1.1f) growth[lo] = growth[lo] > 0 ? (growth[lo] + g) * .5f : g; before = 0; }
    void go(u32 to) { wentUp = to < step; before = slow; came = step; sum = 0; f32 k = guess(1, step, to); fast *= k; slow *= k; step = to; over = under = held = 0; rest = 4; changes++; }
    // The smallest size has not been enough for four seconds: something must be left out. True once, then it looks again for four seconds.
    u32 full = 0; bool tooMuch(f32 goal) { full = step + 1 == STEPS && !rest && slow > goal * 1.08f && fast > goal ? full + 1 : 0; if (full < 240) return false; full = 0; fast = slow = goal; return true; }
    u32 choose(f32 ms, f32 goal) {
        if (ms < .1f) return LINES[step]; if (rest) { rest--; return LINES[step]; } if (fast <= 0) fast = slow = ms;
        f32 m = std::min(ms, goal * 3); fast += (m - fast) * .3f; slow += (m - slow) * .03f; held++; learn(m); over = ms > goal ? over + 1 : 0;   // one long picture (a load, a flash) counts for little
        if ((over >= 4 || (fast > goal && slow > goal * .97f)) && step + 1 < STEPS) {
            if (wentUp && held < 600) patience = std::min(patience * 3, 5400u);   // the last step up did not hold: ask again much later (at most a minute and a half)
            u32 to = step + 1; if (guess(fast, step, to) > goal && to + 1 < STEPS) to++; go(to); return LINES[step];
        }
        if (held > 3600) patience = std::max(patience / 2, 150u), held = 1200;       // a quiet minute: the old failure is forgotten little by little
        bool fits = step > 0 && guess(std::max(fast, slow), step, step - 1) < goal * .95f; under = fits ? under + 1 : under > 4 ? under - 4 : 0; if (fits && under >= patience) go(step - 1);
        return LINES[step];
    }
};
}
