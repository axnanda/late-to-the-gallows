// The part as the game sees it: start, step, picture, save. The work is in hands.cpp (the gun as a machine), flight.cpp (bullets), blast.cpp (what goes off, tools), specs.cpp (numbers).
#include "own.h"
#include "../render/draw.h"
namespace guns {
void start() { all(); rng = Rng(u64(W.seed) * 77 + 13); flightStart(); blastStart(); handsStart(); wheelStart(); casesStart(); partsStart(); gasStart(); showStart(); }
void step() { f32 dt = std::min(W.dt, 1 / 30.f); if (dt <= 0) return; handsStep(dt); partsStep(dt, sinceLast()); gasStep(dt); flightStep(dt); blastStep(dt); casesStep(dt); shedStep(dt); }
void save(Out& o) { o.put(u32(5)); o.put(rng); handsSave(o); o.put(arrowCount); for (u32 i = 0; i < arrowCount; i++) o.put(arrows[i]); o.put(bulletCount); for (u32 i = 0; i < bulletCount; i++) o.put(bullets[i]); blastSave(o); }
void load(In& i) { if (i.get<u32>() != 5) return; rng = i.get<Rng>(); handsLoad(i); arrowCount = std::min(i.get<u32>(), MostArrows); for (u32 k = 0; k < arrowCount; k++) arrows[k] = i.get<Arrow>(); bulletCount = std::min(i.get<u32>(), MostBullets); for (u32 k = 0; k < bulletCount; k++) bullets[k] = i.get<Bullet>(); blastLoad(i); if (i.bad) { bulletCount = arrowCount = 0; charge.clear(); } }
}
