// Scripted players that play the whole mission through the same Controls as a person, without pictures:  livefree --nogpu --bot=quiet|dark|digital|loud|fail [--seed=N] [--hard=0..3] [--minutes=45] [--dt=0.0667]
// They print a protocol (hour, place, what happened) and end with WON or LOST. The measure of "playable" for the whole team. Development tool: it never runs unless asked for.
#pragma once
#include "game.h"
namespace bot {
bool wanted(); void begin() /* starts the mission with its own load */; void steer() /* once a step after readControls: overwrites C */; void after() /* once a step after game::step: watches, writes, ends */;
}
