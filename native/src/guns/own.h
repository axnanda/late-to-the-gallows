// Inside of guns/: what its files share. Nobody else includes this.
#pragma once
#include "guns.h"
#include "../cars/cars.h"
#include "../forest/forest.h"
#include "../fx/fx.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
// player/ and matter/ get new doors in these hours. As long as one is missing the simple answer here is taken (a plain function wins over a template of the same name).
namespace guns_else {
struct Cord { int trigger; V3 a, b; bool armed; }; template <class = void> const std::vector<Cord>& traps() { static const std::vector<Cord> none; return none; } template <class = void> void spring(u32) {}
template <class = void> Pose gun() { Pose e = player::eyes(); return {e.p + rot(e.q, {.05f, -.07f, -.24f}), e.q}; } template <class = void> V3 muzzle() { Pose e = player::eyes(); return e.p + rot(e.q, {.03f, -.045f, -.55f}); } template <class = void> f32 reloadRate() { return std::max(.3f, 1 - .25f * player::me().shake); }
template <class = void> bool behind() { return player::me().third; } template <class = void> void piece(std::string_view, const Pose&) {}
}
namespace guns_ask { using namespace player; using namespace guns_else; inline Pose gunNow() { return gun(); } inline V3 muzzleNow() { return muzzle(); } inline f32 rateNow() { return reloadRate(); } inline bool behindNow() { return behind(); } inline void pieceNow(std::string_view n, const Pose& p) { piece(n, p); } }
namespace guns_cords { using namespace matter; using namespace guns_else; template <class F> void each(F f) { auto& all = traps(); for (u32 i = 0; i < all.size(); i++) f(i, all[i]); } inline void cut(u32 i) { spring(i); } }
namespace guns {
inline void piece_(std::string_view n, const Pose& p) { guns_ask::pieceNow(n, p); } void gasStart(); void gasStep(f32 dt); f32 barrelHeat(); f32 blow(const Spec& s, bool soft) /* how hard a shot pushes gun and picture, gas.cpp */; void partsStart(); void partsStep(f32 dt, f32 sinceShot);
constexpr u32 MostBullets = 256, MostArrows = 48, MostCharges = 24;
enum class Fly : u8 { Bullet, Arrow, Net, Forty, Rocket, Thrown, Stone, Splinter };
struct Bullet { V3 p, v; f32 k = 0 /* drag, 1/m */, gram = 0, bore = 0 /* mm */, way = 0, age = 0, wound = 1, hard = 0, fuse = 1e9f, blast = 0, fire = 0, smoke = 0, star = 0, punch = 0, spin = 0; Id by, last; u32 gun = 0, warned = 0; u16 many = 1 /* so many pellets fly together */; u8 hops = 0, holes = 0, load = 0, what = 0 /* Thrown */; Fly fly = Fly::Bullet; bool crack = false, live = true, tracer = false, fresh = true; };
struct Arrow { V3 p, dir; Id on; V3 local, turn; u32 gun; f32 age; i32 bone = -1; bool stone = false, rides = false; };
bool carrier(Id on, i32 bone, Pose& at) /* where the thing that carries it is now; false = it does not move, or is gone */;
// the world as a bullet asks for it: the real one, or a small one in the tests
struct Ask { phys::RayHit (*ray)(V3 a, V3 b, u32 layers, Id skip); bool (*ground)(V3 a, V3 b, V3& at, V3& n, phys::Mat& mat); f32 (*water)(V3 p) /* height of the surface, under -1e8 = none */; void (*trees)(V3 p, f32 r, std::vector<forest::Tree>& out); V3 (*wind)(V3 p); bool woods = false /* the ray knows the trunks itself */; }; extern Ask ask, real; constexpr bool machineKind(Kind k) { return k == Kind::Robot || k == Kind::Drone || k == Kind::Dog; }
struct Meets { f32 t = 1e9f; enum What : u8 { Nothing, Solid, Ground, Water, Trunk, Body } what = Nothing; V3 at, n; Id on; phys::Body body; phys::Mat mat = phys::Mat::None; u32 part = 0, tree = 0; i32 bone = -1; f32 thick = 0 /* of flesh */, slip = 0 /* how far beside the middle */; };
struct Figure { V3 feet; f32 yaw = 0, tall = 1.78f, stance = 0; }; bool figure(const Figure& f, V3 a, V3 d, f32 len, f32 r, Meets& m); // a ray against a standing, crouched or lying person
f32 toughness(phys::Mat m) /* J a metre for a thumb-thick .30 bullet */; f32 costOf(phys::Mat m, f32 bore, f32 hard); f32 skips(phys::Mat m, f32 graze, f32 dice); bool through(const Meets& m, V3 dir, f32 most, f32& thick, V3& out);
extern Bullet bullets[MostBullets]; extern u32 bulletCount; extern Rng rng; extern Rig rig; extern std::vector<Charge> charge; extern Arrow arrows[MostArrows]; extern u32 arrowCount; extern std::vector<Spec> specs;
Bullet* launch(); void flightStart(); void flightStep(f32 dt); void give(const Meets& m, V3 dir, f32 joule, f32 depth, const Bullet& b, bool cut = false); f32 holeOf(phys::Mat m, f32 bore, f32 joule) /* radius, metres */; void fireLoad(Id by, V3 from, V3 dir, const Spec& s, const Load* l, const Muzzle* m, f32 spread, bool quiet);
void casesStart(); void casesStep(f32 dt); void casesShow(f32 part); u32 casesLying(); u32 casesMoving(); f32 caseBounce(phys::Mat m) /* share of its speed a case keeps when it falls on this */; void eject(const Spec& s, V3 at, Quat gun, V3 with, u32 n = 1) /* empty cases fly out */; void showStart(); void shed(const Spec& s, const Pose& from, V3 v) /* the empty tube falls out of his hands and stays there */; void shedStep(f32 dt); u32 shedLying(); void handsStart(); void handsSave(Out& o); void handsLoad(In& i); void handsStep(f32 dt); f32 sinceLast(); void blastStart(); void blastStep(f32 dt); void blastSave(Out& o); void blastLoad(In& i); void burst(Bullet& b, V3 at, V3 n) /* a round that does something where it ends */; void vent(V3 from, V3 dir, f32 far_, Id by);
f32 toolStep(const Spec& s, bool on, V3 from, V3 dir, f32 dt, Id by) /* returns seconds of fuel used */; f32 blow(const Spec& s, V3 from, V3 dir, Id by) /* returns how hard it was, 0 = nothing there */; void beam(V3 from, V3 dir, f32 dt, Id by); void solve(f32 dt); void makeSpecs();
bool sawTree(u32 id, f32 share, V3 dir, f32 height, Id by); struct Flare { V3 p, v; f32 t; }; extern std::vector<Flare> flares;
void scripted() /* --do=... for pictures: script.cpp */; u32 wanted() /* the slot he has asked for */; void wheelStart(); void noise(V3 at, f32 loud, Noise::What w, Id by); void sound(std::string_view name, V3 at, f32 gain = 1, f32 pitch = 1, bool head = false);
inline V3 bent(V3 d, f32 sx, f32 sy) { V3 r = norm(cross(d, {0, 1, 0}), {1, 0, 0}), u = cross(r, d); return norm(d + r * sx + u * sy); }
f32 riseFor(const Spec& s, f32 speed, f32 drag, f32 zero);
}
