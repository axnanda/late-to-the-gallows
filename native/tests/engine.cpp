#include "test.h"
#include <cstdio>
#include "../src/core/math.h"
#include "../src/core/rng.h"
#include "../src/render/size.h"
// The chip answers two pictures late. `full` = ms at 1440 lines
static u32 play(render::SizeChooser& s, f32 full, u32 pictures, Rng& r, u32& lateOnes, f32 fixed = .2f) { u32 was = s.changes, a = s.step, b = s.step; for (u32 i = 0; i < pictures; i++) { f32 ms = full * (fixed + (1 - fixed) * s.pixels(b)) * r.range(.96f, 1.04f); if (r.chance(.002f)) ms += 9; lateOnes += ms > 16.6f; b = a; a = s.step; s.choose(ms, 14.5f); } return s.changes - was; }
TEST("engine: the inner size settles and does not swing") {
    for (u32 k = 0; k < 60; k++) for (f32 fixed : {.05f, .2f, .5f}) { Rng r(k + 1); render::SizeChooser s; f32 full = 9 + f32(k) * .35f; u32 late = 0; play(s, full, 1200, r, late, fixed); late = 0; u32 n = play(s, full, 18000, r, late, fixed); f32 now = full * (fixed + (1 - fixed) * s.pixels(s.step)); EXPECT(n <= 6); if (n > 6) printf("  full %.2f fixed %.2f: %u changes in five minutes, step %u\n", full, fixed, n, s.step); EXPECT(now < 14.6f || s.step + 1 == s.STEPS); EXPECT(late < 180 || s.step + 1 == s.STEPS); if (s.step > s.top) { f32 up = full * (fixed + (1 - fixed) * s.pixels(s.step - 1)); EXPECT(up > 14.5f * .87f); } }
}
TEST("engine: the inner size gives way at once when it gets heavy, and comes back") {
    Rng r(3); render::SizeChooser s; u32 late = 0; play(s, 12, 2000, r, late); EXPECT(s.step == s.top); late = 0; play(s, 21, 60, r, late); EXPECT(late < 16); EXPECT(s.step >= s.top + 2); play(s, 12, 3000, r, late); EXPECT(s.step == s.top);
}
TEST("engine: something is left out only when the smallest size is not enough") {
    Rng r(5); for (f32 full : {20.f, 30.f, 50.f}) { render::SizeChooser s; u32 asked = 0, late = 0; f32 b = 0; for (u32 i = 0; i < 1500; i++) { b = full * (.2f + .8f * s.pixels(s.step)) * r.range(.97f, 1.03f); s.choose(b, 14.5f); asked += s.tooMuch(14.5f); } (void)late; if (full < 25) EXPECT(asked == 0); if (full > 40) { EXPECT(asked >= 3); EXPECT(asked <= 6); } }
}
TEST("engine: Ultra goes above 1440 lines when there is time, gives its distances back when there is not, and Full never goes there") {
    Rng r(9); u32 late = 0; { render::SizeChooser s; s.setTop(0); EXPECT(s.LINES[s.step] <= 1440); play(s, 7, 3000, r, late); EXPECT(s.step == 0); s.setTop(s.FULL); EXPECT(s.step == s.FULL); play(s, 5, 3000, r, late); EXPECT(s.step == s.FULL); }
    { render::SizeChooser s; s.setTop(0); u32 asked = 0; for (u32 i = 0; i < 1500; i++) { s.choose(24 * (.2f + .8f * s.pixels(s.step)) * r.range(.97f, 1.03f), 14.5f); asked += s.tooFar(); } EXPECT(asked >= 1); EXPECT(asked <= 5); }
    { render::SizeChooser s; s.setTop(0); u32 asked = 0; for (u32 i = 0; i < 1500; i++) { s.choose(13.5f * (.2f + .8f * s.pixels(s.step)) * r.range(.97f, 1.03f), 14.5f); asked += s.tooFar(); } EXPECT(asked == 0); }
}
