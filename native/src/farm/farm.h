// Everything people built: the farm, the camps, stands, tower, bridge, pole lines, field walls, what stands about in the yard. Made of PARTS (a board, a beam, a sheet, a pane) tied by BONDS;
// parts that stand together are drawn and collide as one CHUNK. Doors, lamps with their power, cables, rooms, cover, named spots. Data: data/world.lfw, made by tools/cook_farm.py.
#pragma once
#include "../game/game.h"
#include "../phys/phys.h"
#include "../render/draw.h"
namespace farm {
void load(); void start(); void step(); void show(f32 part); void save(Out&); void load(In&);

// ---- buildings and things, for MATTER. All places are in the world.
enum class Sort : u8 { House, Item, Yard, Fence, Wall, Rails, Place, Camera, Wire };
struct Structure { std::string name /* "barn", "mast", "y-crate3" */, title, place; Sort sort = Sort::Item; Pose at; Box box; u32 firstPart = 0, parts = 0, firstBond = 0, bonds = 0, firstChunk = 0, chunks = 0; bool loose = false /* moves as a whole when pushed: crates, drums */, down = false; u32 gone = 0 /* parts that are missing */; phys::Body body; /* only loose ones */ };
const std::vector<Structure>& structures(); i32 structure(std::string_view name);      // -1 = none
enum PartFlag : u16 { Foot = 1 /* stands on the ground: holds everything */, Holds = 2 /* post, beam, wall: carries others */, Leaf = 4 /* of a door */, Pane = 8, Glows = 16, Mesh = 32 /* chain link: stops bodies, not sight and shots */, Inside = 64, Heavy = 128, NoBody = 256 /* no collider: too small */, Gone = 512, Bedrock = 1024 /* the rock and the shell of the halls below: nothing takes it away */ };
enum class Form : u8 { Box, Cylinder /* along y of the part */, Ball, Hull };
struct Part { V3 at; Quat q; V3 half; f32 mass; f32 joule /* a blow that breaks it */; phys::Mat mat; Form form; u16 flags; u32 structure, chunk, firstBond /* into bondsOf() */, bonds; };
struct Bond { u32 a, b; V3 at; f32 newton /* breaks when pulled harder */, area; };
const std::vector<Part>& parts(); const std::vector<Bond>& bonds(); std::span<const u32> bondsOf(u32 part);   // numbers of bonds
u32 partOf(phys::Body b, u32 shape /* RayHit.part */); u32 partAt(V3 p, f32 r = .15f);              // NONE = not ours
void remove(u32 part);                                               // it is no longer there: picture, collider and lamp or cable that hung on it. Costs nothing now, the chunk is made again at the end of the step
bool gone(u32 part);
u32 look(u32 part);                                                  // the material most of this part is covered with, NONE = unknown. Cheap: for pieces made of it
Pose frameOf(u32 part) /* of the model that shows or showed it */; u32 drawn(u32 part, draw::Obj* out, u32 most, Pose& at);             // the objects that show this part now (one for a chunk, one per material when it was made anew) and the frame of their model: for bullet holes (fx/wounds.h)
struct Shape { std::vector<res::Vtx> v; std::vector<u32> i; u32 material; }; void shape(u32 part, Shape& out);   // the picture of one part in its own frame (middle at 0, not turned): for res::build of what flies about
bool standing(u32 structure);                                        // more than half of what holds it is there and it still hangs on its feet

// ---- doors, gates, hatches
struct Door { std::string name; u32 structure; V3 at /* middle of the leaf when shut */, hinge, out /* the side it opens to */; f32 width, height, open = 0 /* 0..1 */, goal = 0, speed = 1; bool slides, locked = false, wedged = false, gone = false; phys::Body body; draw::Obj obj; };
const std::vector<Door>& doors(); i32 door(std::string_view name); i32 doorNear(V3 p, f32 r = 1.6f); bool openDoor(u32 d, f32 goal /* 0 shut, 1 open */, Id by, f32 speed = 1 /* .4 = slowly, no creak */); void lockDoor(u32 d, bool on); void wedgeDoor(u32 d, bool on);

// ---- light and power
enum class Feed : u8 { None, Line /* the pole line from the west: fuse pole */, Generator, Battery, DeepA /* the shelter */, DeepB /* the works */, DeepC /* the quarry hall and the turbines */, DeepD /* ice, tunnels, way out */, Count };
struct Light { std::string name; V3 at, dir; V3 candela; f32 cosIn, cosOut, range; u32 structure, part; Feed feed; bool dusk /* only when it is dark */, on = true /* switch */, flood = false, dead = false; f32 lit = 0 /* 0..1 now */; V3 sway{} /* off its place now */; draw::Lamp lamp; };
const std::vector<Light>& lights(); void lightSwitch(u32 l, bool on); void lightDead(u32 l); void jolt(V3 at, V3 push /* m/s a bulb gets that hangs right there */, f32 reach); u32 swinging();   // lamps on a cord swing, and their light with them (at most 12)
 void power(Feed f, bool on); bool power(Feed f); bool powered(std::string_view structure);
struct Cable { u32 id; V3 a, b; f32 sag, r; bool data /* fibre or copper line; else power */, alive = true; u32 from, to /* structures */; draw::Obj obj; };
const std::vector<Cable>& cables(); i32 cableNear(V3 p, f32 r); void cutCable(u32 c, V3 at, Id by); V3 cableAt(const Cable& c, f32 t);

// ---- for minds, sounds, light, missions
struct Room { std::string name, sound /* barn house shed trailer steel cabin tower */; Pose at; V3 half; f32 sky /* 0..1: how much daylight gets in */; u32 structure; std::vector<u32> doors; }; const std::vector<Room>& rooms(); const Room* room(V3 p);   // null = outside
struct Cover { V3 p; f32 r; bool high; }; const std::vector<Cover>& cover();
struct Hide { V3 p; f32 r, dark; std::string kind; u32 bodies; }; const std::vector<Hide>& hides();
struct Climb { V3 a, b; f32 yaw, width; }; const std::vector<Climb>& climbs();                      // ladders
struct Spot { std::string name /* "mast.leg0" "fuse" "splice" "generator" "server.rack" "chair0".."chair2" "tackroom" "gate.road" "exit.north" "post.gate" "camera.cam1" "nest" "bed" */, kind; V3 at; f32 yaw; }; const std::vector<Spot>& spots(); const Spot* spot(std::string_view name);
struct Round { std::string name; bool pair; std::vector<V3> at; std::vector<V2> wait /* seconds, yaw or 99 */; }; const std::vector<Round>& rounds();   // the paths the guards walk
struct Loose { std::string kind; Pose at; std::string place; }; const std::vector<Loose>& loose();   // small things that lie about: mission or matter puts them there
struct Stats { u32 bodies, objects, dirty; f32 rebuildMs; }; const Stats& stats();
}
