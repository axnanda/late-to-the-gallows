// Inside of the physics: only the files of this folder include it.
#pragma once
#include <Jolt/Jolt.h>
#include <Jolt/Core/TempAllocator.h>
#include <Jolt/Physics/Body/BodyCreationSettings.h>
#include <Jolt/Physics/Body/BodyLock.h>
#include <Jolt/Physics/Body/BodyLockMulti.h>
#include <Jolt/Physics/Collision/CastResult.h>
#include <Jolt/Physics/Collision/CollisionCollectorImpl.h>
#include <Jolt/Physics/Collision/RayCast.h>
#include <Jolt/Physics/Collision/Shape/Shape.h>
#include <Jolt/Physics/PhysicsSystem.h>
#include "phys.h"
#include <atomic>
namespace J = JPH;
namespace phys {
constexpr u32 MaxBodies = 16384, MaxPairs = 16384, MaxContacts = 8192, MaxJoints = 8192, MaxWalkers = 96, MaxDolls = 40, MaxCars = 24;
constexpr f32 Dt = 1.f / 60;
// who meets whom: LWorld never moves, LSmall meets only the world, LDoll is a body without a will, LTyre is what wheels feel for
enum OLayer : u16 { LWorld, LMoving, LPeople, LSmall, LPlayer, LSensor, LDoll, LTrunk, LTyre, LCount };
enum BLayer : u8 { BStill, BMoving, BSmall, BTrunk, BCount };
enum InfoFlag : u8 { FMoves = 1, FDriven = 2, FWalker = 4, FHidden = 8 /* rays pass: its owner has finer bodies */, FDoll = 16, FCar = 32, FGround = 64, FTrunk = 128 };
struct Info { u32 id = NONE; Id owner; Mat mat = Mat::None; u8 flags = 0; u16 extra = 0 /* walker, doll or car number */; f32 mass = 0; i32 joint = -1; Pose prev, now, goal; u32 drivenAt = 0, bone = 0; };
inline J::Vec3 to(V3 v) { return {v.x, v.y, v.z}; } inline V3 to(J::Vec3Arg v) { return {v.GetX(), v.GetY(), v.GetZ()}; } inline J::Quat to(Quat q) { return {q.x, q.y, q.z, q.w}; } inline Quat to(J::QuatArg q) { return {q.GetX(), q.GetY(), q.GetZ(), q.GetW()}; }
struct Trunk { V3 p; f32 r, h; u32 id; bool stone = false, stump = false /* cut: h is what still stands */; };   // an upright round post: a tree, or a boulder one can climb
struct Sys { J::PhysicsSystem* ps = nullptr; std::vector<Info> info; u32 stepNo = 1; f32 part = 1; u32 helpers = 64 /* tests: 0 = the main thread alone */; std::vector<Touch> touches; };
extern Sys S; extern u32 systemMemoryAsked;   // how often Jolt's blocks had to come from the system
struct Stage { bool on = false; u32 n = 0; f32 cell = 1; V3 corner; std::vector<f32> h; std::vector<Trunk> trees; }; extern Stage stage;   // tests: a ground of their own instead of land and forest
inline J::BodyInterface& bi() { return S.ps->GetBodyInterface(); }
// our number of a body = Jolt's, and in bits 16 to 22 (no index is that high) the run it was born in
constexpr u32 RunOne = 1u << 16, RunMask = 127u << 16; static_assert(MaxBodies <= RunOne); extern u32 runBits;
inline J::BodyID bodyId(u32 v) { return v == NONE ? J::BodyID() : J::BodyID(v & ~RunMask); } inline u32 hid(J::BodyID b) { return b.IsInvalid() ? NONE : b.GetIndexAndSequenceNumber() | runBits; }
inline Info* infoOf(u32 v) { if (v == NONE || S.info.empty()) return nullptr; Info& i = S.info[bodyId(v).GetIndex()]; return i.id == v ? &i : nullptr; }
Body addTo(const Def& d, OLayer layer, u8 flags, u16 extra, const J::CollisionGroup* group = nullptr);   // phys.cpp
J::ShapeRefC shapeOf(const Def& d, bool still);
struct Temp { J::TempAllocator* t; u32 i; Temp(); ~Temp(); operator J::TempAllocator&() const { return *t; } };   // a small stack for this thread, from a pool
void unlink(u32 joint); void tellTouch(u32 a, u32 b, V3 at, V3 n, f32 impulse);
// filters for questions: which layers, without whom
struct OAsk final : J::ObjectLayerFilter { u32 bits; explicit OAsk(u32 b) : bits(b) {} bool ShouldCollide(J::ObjectLayer l) const override { return bits >> l & 1; } };
struct BAsk final : J::BroadPhaseLayerFilter { u32 bits; explicit BAsk(u32 b) : bits(b) {} bool ShouldCollide(J::BroadPhaseLayer l) const override { return bits >> (u8)l & 1; } };
struct NotMine final : J::BodyFilter { Id a, b; bool hidden /* a walker asks: other walkers do not stop him, he is pushed apart from them softly */; NotMine(Id x, Id y = {}, bool h = false) : a(x), b(y), hidden(h) {} bool ShouldCollide(const J::BodyID& id) const override { const Info& i = S.info[id.GetIndex()]; if (hidden && ((i.flags & FWalker) || ((i.flags & FTrunk) && kindOf(i.owner) == Kind::Tree))) return false; if (!hidden && (i.flags & FHidden)) return false; return !i.owner || (i.owner != a && i.owner != b); } bool ShouldCollideLocked(const J::Body&) const override { return true; } };
u32 objectBits(u32 layers); u32 broadBits(u32 layers);
Mat groundMat(f32 x, f32 z); f32 groundY(f32 x, f32 z); V3 groundN(f32 x, f32 z); extern u32 groundBody;
// trunks and boulders: a grid of upright round posts, asked without Jolt; bodies of them only near what moves
bool trunkRay(V3 a, V3 b, f32 r, f32& t, V3& n, u32& which); bool trunkPush(V3& p, f32 r, f32 h, V3* v); bool trunkNear(V3 p, f32 r); void stonesWalk(V3& p, f32 r, f32 h, V3* v, f32& floor); void needAround(V3 p, V3 v);
void walkersStart(); void walkersBefore(); void walkersAfter(); void preciseBody(Id owner, i32 d);   // walk.cpp
void carsStart(); void carsBefore(); void carsAfter(); void dropCarOf(u32 i);                        // car.cpp
void dollsStart(); void dollsAfter();                                                                // doll.cpp
}
