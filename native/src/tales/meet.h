// Encounters of the evening, for tests, bots and --encounter=NAME. The game itself only calls tales::step().
#pragma once
#include "../game/game.h"
namespace meet {
constexpr u32 Meets = 13; enum class Beat : u8 { Quiet, Hint, Meet, Rest };
struct Look { Beat beat; i32 now /* -1 = nobody */; u32 done; f32 pulse; V3 at; u32 paid /* bit per thing that came back later */, owed; }; Look look();
const char* key(u32 i); bool wins(u32 i) /* it changes how the evening can be won */; bool collect(u32 o) /* tests: what he owes comes back now, if it can; 0 warrant 1 ridge 2 call 3 sworn 4 kids 5 word */; bool force(u32 i) /* now, whatever the director thinks; false = no place for it here */;
}
