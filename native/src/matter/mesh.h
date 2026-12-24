// Points and triangles of what is made while playing: boards, stones, shards, torn ends. shapes.cpp makes the things as they are new, shatter.cpp what is left of them. Main thread only.
#pragma once
#include "inner.h"
#include <cstring>
namespace matter {
using res::Vtx;
// What the inside of a broken thing looks like. Written into the lightness of a point (1 to 9 of 255, nothing whole is that dark); shaders/scene_surf.hlsli gives such a face the look of a fresh break instead of the paint, the weather and the picture of the skin
enum Core : u32 { CoreNone = 0, CoreWood = 1, CoreClay = 2, CoreLime = 3 /* plaster, concrete */, CoreSteel = 4 /* bright tear */, CoreRust = 5 /* bars in concrete */, CoreWool = 6 /* what fills a wall */, CoreStone = 7, CoreHay = 8, CoreDark = 9 };
inline Core coreOf(Mat m) { switch (m) { case Mat::Wood: case Mat::Board: case Mat::WoodLive: case Mat::Paper: return CoreWood; case Mat::Brick: return CoreClay; case Mat::Concrete: return CoreLime; case Mat::Rock: return CoreStone; case Mat::Sheet: case Mat::Metal: return CoreSteel; case Mat::Hay: return CoreHay; default: return CoreNone; } }
inline V2 octOf(V3 n) { n = n / (std::fabs(n.x) + std::fabs(n.y) + std::fabs(n.z) + 1e-12f); if (n.z >= 0) return {n.x, n.y}; return {(1 - std::fabs(n.y)) * (n.x >= 0 ? 1.f : -1.f), (1 - std::fabs(n.x)) * (n.y >= 0 ? 1.f : -1.f)}; }
inline u32 packN(V3 n) { V2 o = octOf(n); return (u32)(u16)(i16)std::lround(o.x * 32767) | (u32)(u16)(i16)std::lround(o.y * 32767) << 16; }
inline u32 packT(V3 t, bool minus) { V2 o = octOf(t); return (u32)std::lround((o.x * .5f + .5f) * 32767) | (u32)std::lround((o.y * .5f + .5f) * 32767) << 15 | (minus ? 1u << 31 : 0); }
struct Mesh { std::vector<Vtx> v; std::vector<u32> i; f32 uv = 1; u32 core = 0 /* what the next faces are the inside of */;
    u32 vert(V3 p, V3 n, V3 t, V2 u, f32 occ = 1, f32 wear = 0) { v.push_back({p, packN(n), packT(t, false), (u32)toHalf(u.x) | (u32)toHalf(u.y) << 16, (u32)(clampf(occ) * 255) | (u32)(clampf(wear) * 255) << 8 | (core ? 0xff0000u | core << 24 : 0xff000000u)}); return (u32)v.size() - 1; }
    void quad(V3 a, V3 b, V3 c, V3 d, V3 n, V3 t, V2 at = {}, f32 occ = 1, f32 wear = 0) { V3 s = cross(n, t); auto uvOf = [&](V3 p) { return V2{at.x + dot(p, t) / uv, at.y + dot(p, s) / uv}; }; u32 k = vert(a, n, t, uvOf(a), occ, wear); vert(b, n, t, uvOf(b), occ, wear); vert(c, n, t, uvOf(c), occ, wear); vert(d, n, t, uvOf(d), occ, wear); bool flip = dot(cross(b - a, c - a), n) < 0; if (flip) for (u32 q : {0u, 2u, 1u, 0u, 3u, 2u}) i.push_back(k + q); else for (u32 q : {0u, 1u, 2u, 0u, 2u, 3u}) i.push_back(k + q); }
    // one flat triangle; `out` says roughly where outside is
    void tri(V3 a, V3 b, V3 c, V3 out, V3 grain, V2 at = {}, f32 occ = 1, f32 wear = 0) { V3 n = norm(cross(b - a, c - a), out); if (dot(n, out) < 0) { n = -n; std::swap(b, c); } V3 t = norm(grain - n * dot(grain, n), norm(b - a, {1, 0, 0})), s = cross(n, t); u32 k = (u32)v.size(); for (V3 p : {a, b, c}) vert(p, n, t, {at.x + dot(p, t) / uv, at.y + dot(p, s) / uv}, occ, wear); for (u32 q : {0u, 1u, 2u}) i.push_back(k + q); }
    void clear(f32 scale) { v.clear(); i.clear(); uv = scale; core = 0; }
};
extern Mesh M; u32 finish(u32 material, bool count = true);           // shapes.cpp: the one mesh that is being made, and its way to the chip
void boxInto(V3 half, const Pose& at, V2 uvAt); void lumpInto(V3 h, Pose at, u32 seed, f32 rough);
// ---- shatter.cpp
// a board: broken ends (jag metres, 0 = sawn), long slivers standing out of them, bent (bow metres towards `way`, most at `bowAt` -1..1 of its length). skin: a Core for all its faces (wool, laths) or 0 = its material
struct Plank { V3 size; int axis = 2; f32 jag[2] = {0, 0}; u32 seed[2] = {1, 2}; u32 look = 0; f32 bow = 0; V3 way{0, -1, 0}; f32 bowAt = 0, kink = 0 /* 0 round, 1 cracked there */; u32 core = CoreWood, skin = 0; };
void plankInto(const Plank& d, const Pose& at = {}); u32 plank(const Plank& d);
// stone, plaster, glass, sheets of wood: cut into cells that fit each other. The cells keep the skin of the whole and show its inside where they broke
struct Crumb { V3 mid, half; u32 model = 0; V3 pts[24]; u32 points = 0; f32 share = 0 /* of the volume */; };
constexpr u32 MostCells = 14;
u32 fracture(V3 size, std::span<const V3> seeds, V3 stretch /* 1 = round cells, .25 along the grain = long ones */, u32 look, u32 core, f32 rough, bool bars, Crumb* out /* MostCells */, u32 seed);
u32 crackedPane(V3 half, V3 at /* of the blow */, u32 look);           // still in its frame, rays and rings round the hole
u32 laths(f32 wide, f32 high, V2 hole, f32 r, u32 look, u32 seed);    // the strips behind plaster, broken off round a hole. x along them, y up, about 6 mm thick
void corrugatedInto(V3 half, const Pose& at, u32 seed);               // a roofing sheet, seen from both sides
u32 torn(V3 size, u32 seed, u32 look, u32 core);                      // a thin tongue of sheet, curled
}
