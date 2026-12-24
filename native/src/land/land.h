// The ground: 2 km x 2 km at x,z = -1024..1024, metres, y up, plus the far hills to 14 km. Heights, what lies on top, water, roads. Drawing: render/passes.h.
#pragma once
#include "../game/game.h"
namespace land {
enum Kind : u8 { Leaves, Needles, Grass, Field, Moss, Mud, Gravel, Asphalt, Rock, Water, Snow, Boards, Hay, Kinds };
struct Spot { Kind kind; f32 wet; f32 water /* depth of water above the ground, 0 = dry */; f32 loud /* 1 = dry oak leaves */; f32 soft; f32 road /* 0..1 */; f32 warmthC; };
void load();                                                          // once, at program start, from the packs (before any mission)
void start(); void step(); void save(Out&); void load(In&);
f32 height(f32 x, f32 z); V3 normal(f32 x, f32 z); Spot spot(f32 x, f32 z); f32 waterLevel(f32 x, f32 z) /* -1e9 = none */;
bool ray(V3 a, V3 b, V3& hit);                                        // against the ground only; quick enough for hundreds per step
void dig(V3 p, f32 radius, f32 depth);                                // craters, ruts; changes height, picture and physics
void stain(V3 p, f32 radius, u32 what /* 0 blood, 1 oil, 2 soot, 3 tyre, 4 foot */, f32 turn = 0);
struct Road { std::vector<V3> line; f32 width; Kind kind; }; const std::vector<Road>& roads();     // the town road and its branch to the farm, then the old tracks through the wood
void heights(std::vector<f32>& out, u32& n, f32& cell, V3& corner);   // for physics
// ---- more, for whoever needs it
f32 bed(f32 x, f32 z);                                                // the ground itself; height() is what one stands on (the floor of the covered bridge)
f32 roadDist(f32 x, f32 z) /* metres from the middle of the road, 32 at most */; f32 open(f32 x, f32 z) /* 0 deep wood .. 1 open field */; V3 rocky(f32 x, f32 z) /* coarse: x rocky, y wet, z hemlocks */;
struct Changed { f32 x0, z0, x1, z1; }; const std::vector<Changed>& changed();                       // squares dug since the last step: physics and paths look here
struct Bridge { V3 p; f32 yaw, length, width, y, under; u32 kind /* 0 stone culvert, 1 pipe, 2 covered bridge */; }; const std::vector<Bridge>& bridges();
struct Brook { struct P { f32 x, z, level, half, depth, speed, white, nx, nz; }; std::vector<P> line; }; const std::vector<Brook>& brooks();   // a point every half metre, downstream
struct Pond { f32 level; f32 x, z, x0, z0, x1, z1; }; const std::vector<Pond>& ponds();
struct Line { u32 kind /* 0 road 1 track 2 trail 3 field wall 4 neat wall */; f32 width; std::vector<V2> p; }; const std::vector<Line>& lines();     // for the map
struct Solid { f32 x, z, r, top, bottom; i32 stone; }; const std::vector<Solid>& solids();            // boulders, walls, ledges as upright cylinders: cover, paths, a cheap collision
void solidsNear(V3 p, f32 r, std::vector<u32>& out);                  // numbers in solids()
struct Stone { u32 shape; V3 p; Quat q; V3 s; f32 r, moss, tone, water, top; }; const std::vector<Stone>& stones();   // 47,785 of them, sorted by nothing
void ring(V3 p, f32 strength /* 1 = a foot */);                        // rings on a puddle, if one stands there (land_rings.cpp); bullets make theirs by themselves
void ringsFor(V4 (&out)[8]); void ringsStep();                        // for the drawing and the step of the land
}
