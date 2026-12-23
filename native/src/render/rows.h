// What lies on the chip about models and objects, row by row. shaders/scene.hlsli reads the same bytes. Only res.cpp and draw.cpp use this file.
#pragma once
#include "draw.h"
namespace rows {
constexpr u32 MAX_MODELS = 12288, MAX_PARTS = 32768, MAX_MATERIALS = 8192, MAX_OBJECTS = 32768, MAX_BONES = 65536, MAX_SWAPS = 2048, MAX_LODS = 8;
constexpr u32 MAX_LIST = 262144;                                       // places for (object, part) per view
enum Kind : u32 { Solid, TwoSided, Cut, Glass, KINDS };
struct Part { u32 first, count, material, piece; u32 instBase, skinDelta /* skin row = vertex number + this */, kind /* | 256 with bones, | 512 with pieces */, model; };   // 32 bytes
struct ModelRow { V4 ball; V3 lo; u32 lods; V3 hi; f32 grow /* how far moving parts can reach out of the box */; struct { u32 parts /* first | count << 20 */; f32 error; } lod[MAX_LODS]; u32 pad[4]; };   // 128 bytes
struct ObjRow { M34 now, prev; u32 model, flags, boneNow, bonePrev; u32 tint, look, swap, seed; };   // 128 bytes
struct SwapRow { u32 from[4], to[4]; };
static_assert(sizeof(Part) == 32 && sizeof(ModelRow) == 128 && sizeof(ObjRow) == 128 && sizeof(res::Material) == 64);
constexpr u32 LIVE = 1u << 31, SKINNED = 1u << 30, PIECES = 1u << 29;   // ObjRow.flags above draw::Flag
template <class T> struct Table { std::vector<T> v; std::vector<u32> dirty; std::vector<u8> is; void set(u32 i, const T& t) { if (i >= v.size()) { v.resize(i + 1); is.resize(i + 1); } v[i] = t; touch(i); } void touch(u32 i) { if (!is[i]) { is[i] = 1; dirty.push_back(i); } } };
extern Table<Part> parts; extern Table<ModelRow> models; extern Table<res::Material> materials;   // filled by res.cpp, sent by draw.cpp
extern std::vector<u32> partBase;                                       // number of a model's first part row
extern u32 kindCount[KINDS];                                           // living parts of each kind
void frameDone();                                                      // res: gives back what was dropped three pictures ago
}
