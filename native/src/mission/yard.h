// The compound round the farm: what one finds there and what it is good for, the papers people left lying, the switches, warm air over the cold house. Where everything lies: tools/farm_yard.py (spots "find.*", "read.*", "yard.*" in data/world.lfw).
#pragma once
#include "../game/game.h"
namespace yard {
void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
enum Has : u32 { CodeA = 1 /* first half of the machines' off code */, CodeB = 2, Words = 4 /* the radio code book */, Fuses = 8, SiloKey = 16, ColdKey = 32, StoreKey = 64, BoxKey = 128, DogRemote = 256, DroneCards = 512, Map = 1024, RacksOut = 1 << 16 /* the drones' racks have no current */, ColdOut = 1 << 17 /* the cold house stands still */, Stood = 1 << 18 /* the machines were told to stop */, Drill = 1 << 19 /* the false order was sent */, TowerDark = 1 << 20 };
bool has(Has h); u32 found() /* things taken tonight */; u32 read(); u32 finds(), papers();   // of how many
}
