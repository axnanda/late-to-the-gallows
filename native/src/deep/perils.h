// Gas, live water, finds and the oddness of the halls: src/deep/perils.cpp. Called by game.cpp of this folder.
#pragma once
#include "../game/game.h"
namespace deep {
void perilsStart(); void perilsStep(bool in); void perilsSave(Out&); void perilsLoad(In&);
u32 carried(), toCarry() /* finds of the halls: taken, of how many */; bool proof() /* names, voice, film and deed are all in his coat */;
f32 badAir(V3 p) /* 0..1 at this place: a shot there sets it off */; void poolLive(f32 seconds) /* the black water under current, whatever the breakers say: the core does that */; f32 poolNow(); bool live(V3 p, f32 e = 0) /* water here has current in it: whoever plans a way may go round */;
}
