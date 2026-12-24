// What stands in the world and is drawn by the common path: add it once, move it when it moves, drop it. The renderer culls it on the chip, picks the level of detail and throws its shadow.
// Land, forest, sky, effects and the interface draw themselves (render/passes.h). Main thread only, except move() and skin(), which jobs may call for different things at once.
#pragma once
#include "res.h"
namespace draw {
struct Obj { u32 id = 0; explicit operator bool() const { return id != 0; } };
enum Flag : u32 { NoShadow = 1, Hands = 2 /* the player's hands and what they hold: own near plane, never clipped by walls */, ShadowOnly = 4 /* the player's body in first person */, Still = 8 /* never moves: kept in the cached shadows */, NoCull = 16, Outline = 32, Torn = 64 /* has holes: drawn by a shader of its own (fx/wounds.h). Only torn() sets it */ };
Obj add(res::ModelId m, const Pose& at, V3 scale = {1, 1, 1}, u32 flags = 0);
void move(Obj o, const Pose& at); void move(Obj o, const Pose& at, V3 scale); void jump(Obj o, const Pose& at);   // jump: no motion blur between the places
void drop(Obj o); void show(Obj o, bool on); void flags(Obj o, u32 f); void model(Obj o, res::ModelId m);
void skin(Obj o, std::span<const M34> bones);                         // model space, one per bone, rest included (= bone pose x toBone)
void piece(Obj o, u32 piece, const Pose& at);                         // moving parts, model space
void look(Obj o, V4 tint /* rgb multiplies, a = how much */, f32 wet = 0, f32 mud = 0, f32 heat = 0 /* 0..1 for thermal sights: 0 = as cold as the air, 1 = skin */, f32 burnt = 0);
void torn(Obj o, bool on); void tornTable(gpu::Buf b); Pose pieceAt(Obj o, u32 piece);   // for fx/wounds.cpp: the table of its shader; where a moving part is, model space
void swapMaterial(Obj o, u32 partOfLod0, u32 material);
struct Light { V3 p; f32 range = 10; V3 color /* candela, so a 60 W lamp is about 65 */; f32 radius = .03f; V3 dir{0, -1, 0}; f32 cosIn = -1, cosOut = -1 /* below -.99 = shines all round */; bool shadow = false; f32 fog = 1 /* how much it lights the haze */; enum Shape : u8 { Cone, Torch /* hot middle, corona, spill with a soft rim */, Head /* headlight, dipped: wide, cut off under the horizon */ }; u8 shape = Cone; f32 hot = 0 /* Torch: cosine of the half width of the hot middle. Only for the picture: eyes in the game go by cosIn and cosOut */; };
struct Lamp { u32 id = 0; explicit operator bool() const { return id != 0; } };
void lampOfPlayer(V3 p);                                              // the lamp he holds: what is close before it (his hand, gun, body) throws no shadow of it
Lamp lamp(const Light& l); void set(Lamp h, const Light& l); void drop(Lamp h);
void lampsAt(V3 p, f32 lux, std::vector<Light>& out);              // the lamps (no flashes) that give at least so many lux at p, walls not asked: for eyes (sky::lightAt adds the walls). Same in every run
void flash(const Light& l, f32 seconds);                             // a light that dies by itself: shots, blasts, sparks
bool flashed();                                                       // one burned in this picture or in the last one: what POST remembers may be wrong by a hundred times
struct Camera { Pose at; f32 fovY = 1.0f, near_ = .05f; f32 handsFov = .9f; bool cut = false /* jumped: forget the last picture */; };
void camera(const Camera& c); const Camera& camera();
void line(V3 a, V3 b, V4 color, f32 seconds = 0); void ball(V3 p, f32 r, V4 color, f32 seconds = 0); void text(V3 p, const char* s, V4 color);   // for us, --debug
u32 count(); struct Stats { u32 objects, drawn, triangles, lamps; }; const Stats& stats();
}
