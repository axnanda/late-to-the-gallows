// Models, pictures and materials. Files are made by tools/cook.py and lie in the packs as model/<name>.lfm and tex/<name>.lft.
// All vertices lie in ONE buffer and all indices in ONE other; shaders fetch vertices themselves (shaders/mesh.hlsli). So one indirect draw can hold any mix of models.
#pragma once
#include "../rhi/gpu.h"
#include <string>
#include <vector>
namespace res {
struct Vtx { V3 p; u32 nrm /* octahedral, 16+16 signed */, tan /* octahedral 15+15, bit 31 = side of the bitangent */, uv /* two halves */, col /* rgba8: r baked occlusion, g wear/edge, b free (leaf: sway), a free */; };   // 28 bytes
struct Skin { u8 bone[4], weight[4]; };                              // 8 bytes, a second buffer, only for models with bones
enum MatFlag : u32 { MatCut = 1 /* holes: alpha test */, MatTwoSided = 2, MatLeaf = 4 /* light shines through */, MatSkin = 8, MatHair = 16, MatCloth = 32, MatGlass = 64 /* drawn after the lit picture */, MatGlow = 128, MatDecal = 256, MatDetail = 512, MatWater = 1024 };
struct Material { u32 color, normal, surf /* r occlusion, g roughness, b metal, a thickness or height */, glow; /* table numbers, 0 = none */ u32 tint /* rgba8 */; f32 rough, metal, spec; u32 flags; f32 detailScale; u32 detail /* normal in rg, roughness b, colour a */; f32 bump, glowPower, uvScale, cut, wrap; };  // 64 bytes, on the chip in materials()
struct Part { u32 firstIndex, indexCount, material; };
struct Lod { u32 firstPart, partCount; f32 error /* metres that this step is off by: the picture decides when it is small enough */; };
struct Bone { std::string name; i32 parent; Pose rest; M34 toBone /* from model space at rest into the bone */; };
struct Point { std::string name; i32 bone; Pose at; };              // "muzzle", "eye", "grip.r", "grip.l", "sight", "mag", "seat"...
struct Clip { std::string name; f32 seconds, fps; bool loop; u32 frames; std::vector<Pose> keys /* frames x bones, parent space */; };
struct Piece { std::string name; Pose rest; Box box; u32 firstPart, partCount; i32 parent; };   // moving parts of a model without skin: wheels, bolts, doors, rotors. Drawn with draw::part()
struct Model { std::string name; std::vector<Lod> lods; std::vector<Part> parts; std::vector<Bone> bones; std::vector<Point> points; std::vector<Clip> clips; std::vector<Piece> pieces; std::vector<u32> pieceOf /* for each part: number of its piece, NONE = none. Empty without pieces */; Box box; Sphere ball; u32 firstVertex = 0, vertexCount = 0, skinAt = NONE; const Point* point(std::string_view n) const { for (auto& p : points) if (p.name == n) return &p; return nullptr; } i32 bone(std::string_view n) const { for (u32 i = 0; i < bones.size(); i++) if (bones[i].name == n) return (i32)i; return -1; } const Clip* clip(std::string_view n) const { for (auto& c : clips) if (c.name == n) return &c; return nullptr; } i32 piece(std::string_view n) const { for (u32 i = 0; i < pieces.size(); i++) if (pieces[i].name == n) return (i32)i; return -1; } };
using ModelId = u32;                                                  // 0 = a grey box that says "missing"
void start(); f32 progress(); bool ready();                           // start() orders everything in the packs in the background; progress 0..1 counts bytes
ModelId model(std::string_view name); const Model& get(ModelId id);   // known at once when start() has read the heads (it does that before it returns)
gpu::Tex tex(std::string_view name); u32 texNumber(std::string_view name);   // white, grey or flat until it has arrived
u32 material(const Material& m); u32 materialNamed(std::string_view name); void setMaterial(u32 id, const Material& m); Material materialOf(u32 id);
Vtx vtx(V3 p, V3 n, V2 uv = {}, V3 t = {1, 0, 0}, bool left = false, u32 col = 0xffffffffu);   // packs one point; col white = nothing. r baked occlusion, g wear, b clean (1) .. dirty and mossy (0), a lightness of this board
ModelId build(const char* name, std::span<const Vtx> v, std::span<const u32> idx, u32 material);   // made while playing: broken pieces, sticks, cut planks
void rebuild(ModelId id, std::span<const Vtx> v, std::span<const u32> idx); void drop(ModelId id);
gpu::Buf vertices(); gpu::Buf skins(); gpu::Buf indices(); gpu::Buf materials();
}
