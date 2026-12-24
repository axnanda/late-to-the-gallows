// Holes, craters, dents and tears in everything that is drawn as an object: walls, sheets, boards, cars, things. Not a picture laid over it: the shader (shaders/wounds.hlsli) cuts the hole out, bends the rim,
// flakes the paint and looks down the channel of the round, so one sees through and light falls through. Kept for the evening; the oldest goes when all places are taken.
#pragma once
#include "../game/game.h"
#include "../render/draw.h"
#include "../rhi/gpu.h"
namespace fx {
enum class Into : u8 { Sheet /* thin steel */, Wood, Stone /* brick, concrete, rock */, Plate /* thick steel: a crater, bright, no hole */, Soft /* rubber, plastic, cloth, hay */, Glass, Blood /* soaks into cloth, see soak() */ };
// What carries it. Farm: number of a part of farm::parts(); Thing and Car by Id; Obj: any drawn object that stands still
struct Host { enum Of : u8 { None, Farm, Node /* a board of matter's: own frame of the board, wherever it hangs, falls or lies in a heap */, Thing, Car, Robot /* n: its piece + 1, holes go with the limb */, Person /* n: people::Who */ } of = None; u32 n = 0; ::Id id; bool operator==(const Host&) const = default; };
struct Cut { Into in = Into::Sheet; V3 at, dir /* the way the round went */, normal; f32 r = .006f /* of the hole, metres */, thick = .003f /* way through the stuff */; bool through = true; V3 grain{} /* wood: along the fibres */; };
bool woundRobot(::Id who, Cut c);                                     // finds the piece that was struck
bool soak(::Id man, V3 at, V3 dir, f32 much /* 0..1.3 */);           // blood spreads in his clothes for half a minute and runs down
bool wound(const Host& h, const Cut& c);                              // false: nobody drawn there, the old marks are for that. Tears towards a hole near by come by themselves (sheets)
u32 woundsOn(const Host& h); f32 torn(const Host& h, V3& at) /* metres of tears and holes in it, and their middle */; f32 nearestHole(const Host& h, V3 at);
void moved(const Host& from, const Host& to, const Pose& turn /* frame of the old host -> frame of the new one */, V3 cutAt = {}, V3 cutDir = {} /* only what lies before this plane (old frame); 0 = all */);   // the part has become something else: its holes go with it
void healed(const Host& h);                                           // it is gone
void woundsStart(); void woundsStep(); u32 wounds(); u32 woundRows();
void ripple(V3 at, f32 strength);                                     // sheet metal rings: the light on it trembles for a moment (at most four at once)
void woundsDraw(gpu::Cmd& c);                                         // before the g-buffer: what is new goes to the chip
constexpr u32 MostWounds = 3072;
}
