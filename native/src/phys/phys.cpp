// The heart: the Jolt system, its layers, bodies, rays, joints, blasts and the step.
#include "inside.h"
#include "../deep/deep.h"
#include <Jolt/Core/Factory.h>
#include <Jolt/Core/FixedSizeFreeList.h>
#include <Jolt/Core/JobSystemWithBarrier.h>
#include <Jolt/Physics/Body/BodyActivationListener.h>
#include <Jolt/Physics/Collision/CollideShape.h>
#include <Jolt/Physics/Collision/ShapeCast.h>
#include <Jolt/Physics/Collision/Shape/BoxShape.h>
#include <Jolt/Physics/Collision/Shape/CapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/ConvexHullShape.h>
#include <Jolt/Physics/Collision/Shape/CylinderShape.h>
#include <Jolt/Physics/Collision/Shape/HeightFieldShape.h>
#include <Jolt/Physics/Collision/Shape/MeshShape.h>
#include <Jolt/Physics/Collision/Shape/OffsetCenterOfMassShape.h>
#include <Jolt/Physics/Collision/Shape/RotatedTranslatedShape.h>
#include <Jolt/Physics/Collision/Shape/SphereShape.h>
#include <Jolt/Physics/Collision/Shape/StaticCompoundShape.h>
#include <Jolt/Physics/Constraints/ConeConstraint.h>
#include <Jolt/Physics/Constraints/DistanceConstraint.h>
#include <Jolt/Physics/Constraints/FixedConstraint.h>
#include <Jolt/Physics/Constraints/HingeConstraint.h>
#include <Jolt/Physics/Constraints/PointConstraint.h>
#include <Jolt/Physics/Constraints/SliderConstraint.h>
#include <Jolt/Physics/SoftBody/SoftBodyMotionProperties.h>
#include <Jolt/RegisterTypes.h>
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include <cstdarg>
#include <thread>
#include <unordered_map>
#include <immintrin.h>
namespace phys {
Sys S; Stage stage; u32 groundBody = NONE; static f32 ms;
// ---- what things are made of: density of the real material, the strength that breaks it (abstract), grip, bounce
static const MatInfo infos[(int)Mat::Count] = {
    {"nothing", 1000, 1, .6f, .1f, 1, false, 0}, {"earth", 1600, .05f, .8f, .03f, .9f, false, .2f}, {"rock", 2700, 100, .7f, .15f, .25f, false, .7f}, {"wood", 520, 40, .55f, .2f, .9f, true, .6f}, {"live wood", 850, 50, .6f, .1f, .7f, false, .3f},
    {"board", 620, 12, .5f, .12f, 1.2f, true, .7f}, {"steel", 7850, 300, .42f, .2f, .012f, false, 1.2f}, {"sheet metal", 7850, 200, .4f, .15f, .02f, false, 1.6f}, {"glass", 2500, 35, .4f, .1f, .15f, false, 1.3f}, {"brick", 1900, 15, .7f, .1f, .35f, false, .5f},
    {"concrete", 2400, 30, .72f, .1f, .2f, false, .5f}, {"flesh", 1010, .6f, .7f, .02f, .6f, false, .2f}, {"cloth", 300, 10, .8f, 0, 3, true, .05f}, {"rubber", 1150, 15, .95f, .5f, .5f, true, .1f}, {"plastic", 1000, 45, .4f, .3f, .8f, true, .6f},
    {"hay", 110, .02f, .85f, .02f, 2.5f, true, .08f}, {"water", 1000, 0, .1f, 0, 1, false, .3f}, {"ice", 917, 1.5f, .06f, .1f, .8f, false, .6f}, {"paper", 700, 8, .5f, .02f, 1.2f, true, .1f}, {"chain link", 7850, 250, .5f, .25f, 9, false, 1.1f}};
const MatInfo& mat(Mat m) { return infos[(int)m < (int)Mat::Count ? (int)m : 0]; }
// ---- layers
static constexpr u16 meets[LCount] = {
    /* World  */ 1 << LMoving | 1 << LPeople | 1 << LSmall | 1 << LPlayer | 1 << LDoll | 1 << LTyre,
    /* Moving */ 1 << LWorld | 1 << LMoving | 1 << LPeople | 1 << LPlayer | 1 << LDoll | 1 << LTrunk | 1 << LSensor | 1 << LTyre,
    /* People */ 1 << LWorld | 1 << LMoving | 1 << LPeople | 1 << LPlayer | 1 << LTrunk | 1 << LSensor,
    /* Small  */ 1 << LWorld,
    /* Player */ 1 << LWorld | 1 << LMoving | 1 << LPeople | 1 << LSensor,
    /* Sensor */ 1 << LMoving | 1 << LPeople | 1 << LPlayer | 1 << LDoll,
    /* Doll   */ 1 << LWorld | 1 << LMoving | 1 << LDoll | 1 << LTrunk | 1 << LSensor,
    /* Trunk  */ 1 << LMoving | 1 << LPeople | 1 << LDoll | 1 << LTyre,
    /* Tyre   */ 1 << LWorld | 1 << LMoving | 1 << LTrunk};
static constexpr u8 broadOf[LCount] = {BStill, BMoving, BMoving, BSmall, BMoving, BMoving, BMoving, BTrunk, BMoving};
struct BP final : J::BroadPhaseLayerInterface { u32 GetNumBroadPhaseLayers() const override { return BCount; } J::BroadPhaseLayer GetBroadPhaseLayer(J::ObjectLayer l) const override { return J::BroadPhaseLayer(broadOf[l]); }
#if defined(JPH_EXTERNAL_PROFILE) || defined(JPH_PROFILE_ENABLED)
    const char* GetBroadPhaseLayerName(J::BroadPhaseLayer) const override { return ""; }
#endif
};
struct OvB final : J::ObjectVsBroadPhaseLayerFilter { bool ShouldCollide(J::ObjectLayer a, J::BroadPhaseLayer b) const override { u16 m = meets[a]; for (u32 i = 0; i < LCount; i++) if ((m >> i & 1) && broadOf[i] == (u8)b) return true; return false; } };
struct OvO final : J::ObjectLayerPairFilter { bool ShouldCollide(J::ObjectLayer a, J::ObjectLayer b) const override { return meets[a] >> b & 1; } };
static BP bp; static OvB ovb; static OvO ovo;
u32 objectBits(u32 l) { return (l & World ? 1u << LWorld : 0) | (l & Moving ? 1u << LMoving : 0) | (l & People ? 1u << LPeople | 1u << LDoll : 0) | (l & Small ? 1u << LSmall : 0) | (l & Player ? 1u << LPlayer : 0); }
u32 broadBits(u32 l) { return (l & World ? 1u << BStill : 0) | (l & (Moving | People | Player) ? 1u << BMoving : 0) | (l & Small ? 1u << BSmall : 0); }
// ---- Jolt's jobs on our threads. During the step every worker helps until the step is done; a quiet world is done by the main thread alone
class Jobs final : public J::JobSystemWithBarrier {
    using Avail = J::FixedSizeFreeList<Job>; Avail jobs_; static constexpr u32 N = 4096; Job* ring[N]; u32 head = 0, tail = 0; std::atomic_flag lock_ = ATOMIC_FLAG_INIT; std::atomic<u32> count{0}; std::atomic<bool> going{false}; jobs::Group helpers; u32 threads = 1;
    void in() { while (lock_.test_and_set(std::memory_order_acquire)) _mm_pause(); } void out() { lock_.clear(std::memory_order_release); }
    Job* pop() { if (!count.load(std::memory_order_relaxed)) return nullptr; in(); Job* j = nullptr; if (head != tail) { j = ring[head++ & (N - 1)]; count.store(tail - head, std::memory_order_relaxed); } out(); return j; }
    void help() { u32 idle = 0; while (going.load(std::memory_order_acquire)) if (Job* j = pop()) { j->Execute(); j->Release(); idle = 0; } else if (++idle < 400) _mm_pause(); else std::this_thread::yield(); }
public:
    Jobs() { Init(8); jobs_.Init(N, N); }
    void begin(u32 helpersWanted) { threads = 1 + std::min(helpersWanted, jobs::workers()); if (threads < 2) return; going.store(true, std::memory_order_release); for (u32 i = 1; i < threads; i++) helpers.run([this] { help(); }); }
    void end() { going.store(false, std::memory_order_release); helpers.wait(); while (Job* j = pop()) { j->Execute(); j->Release(); } threads = 1; }
    int GetMaxConcurrency() const override { return (int)threads; }
    JobHandle CreateJob(const char* name, J::ColorArg c, const JobFunction& f, J::uint32 deps) override { u32 i; while ((i = jobs_.ConstructObject(name, c, this, f, deps)) == Avail::cInvalidObjectIndex) std::this_thread::yield(); Job* j = &jobs_.Get(i); JobHandle h(j); if (!deps) QueueJob(j); return h; }
    void CreateJobs(const char* name, J::ColorArg c, const JobFunction& f, JobHandle* o, J::uint32 n, J::uint32 deps) override { for (u32 i = 0; i < n; i++) o[i] = CreateJob(name, c, f, deps); }
    void QueueJob(Job* j) override { if (!going.load(std::memory_order_relaxed)) return; j->AddRef(); in(); ring[tail++ & (N - 1)] = j; count.store(tail - head, std::memory_order_relaxed); out(); }
    void QueueJobs(Job** j, u32 n) override { for (u32 i = 0; i < n; i++) QueueJob(j[i]); }
    void FreeJob(Job* j) override { jobs_.DestructObject(j); }
};
static Jobs* js; static J::TempAllocatorImplWithMallocFallback* temp;
static constexpr u32 Stacks = 12; static J::TempAllocatorImplWithMallocFallback* stack[Stacks]; static std::atomic<bool> taken[Stacks];
Temp::Temp() { for (i = 0;; i = (i + 1) % Stacks) if (!taken[i].load(std::memory_order_relaxed) && !taken[i].exchange(true, std::memory_order_acquire)) break; t = stack[i]; } Temp::~Temp() { taken[i].store(false, std::memory_order_release); }
// ---- hard touches: written from all threads, sorted afterwards so that they are the same every time
static constexpr u32 MaxTouch = 4096; static Touch raw[MaxTouch]; static std::atomic<u32> rawN; static std::atomic<f32> came[MaxBodies]; /* of what is loose, before the solver stops it */
void tellTouch(u32 a, u32 b, V3 at, V3 n, f32 impulse) { if (impulse < 20) return; u32 i = rawN.fetch_add(1, std::memory_order_relaxed); if (i < MaxTouch) raw[i] = {{a}, {b}, at, n, impulse}; }
static void touch(const J::Body& a, const J::Body& b, V3 at, V3 n, f32 impulse) { if (impulse < 20) return; u32 i = rawN.fetch_add(1, std::memory_order_relaxed); if (i < MaxTouch) raw[i] = {{hid(a.GetID())}, {hid(b.GetID())}, at, n, impulse, a.IsDynamic() ? came[a.GetID().GetIndex()].load(std::memory_order_relaxed) : 0, b.IsDynamic() ? came[b.GetID().GetIndex()].load(std::memory_order_relaxed) : 0}; }
struct Listen final : J::ContactListener {
    static void rules(const J::Body& a, const J::Body& b, const J::ContactManifold& m, J::ContactSettings& s, bool fresh) {
        const Info &ia = S.info[a.GetID().GetIndex()], &ib = S.info[b.GetID().GetIndex()]; bool wa = ia.flags & FWalker, wb = ib.flags & FWalker, soft = false;
        if ((wa || wb) && !(wa && wb)) { const Info& o = wa ? ib : ia; if (!(o.flags & FDriven) && o.mass > 35) s.mIsSensor = soft = true; }   // a heavy thing does not stop at a man: the walker is pushed instead
        V3 at = to(J::Vec3(m.GetWorldSpaceContactPointOn1(0))), n = to(m.mWorldSpaceNormal); V3 dv = to(b.GetPointVelocity(to(at)) - a.GetPointVelocity(to(at))); f32 in = -dot(dv, n); if (in < .6f || (s.mIsSensor && !soft)) return; for (auto* q : {&a, &b}) if (q->IsDynamic()) came[q->GetID().GetIndex()].store(len(to(q->GetLinearVelocity())), std::memory_order_relaxed);
        f32 ima = wa ? 1 / 80.f : a.IsDynamic() ? a.GetMotionProperties()->GetInverseMass() : 0, imb = wb ? 1 / 80.f : b.IsDynamic() ? b.GetMotionProperties()->GetInverseMass() : 0; if (ima + imb <= 0) return;
        if (soft) { if (fresh) touch(a, b, at, n, in / (ima + imb)); } else if (in / (ima + imb) > 10) s.mReportContactSolved = true;
    }
    void OnContactAdded(const J::Body& a, const J::Body& b, const J::ContactManifold& m, J::ContactSettings& s) override { rules(a, b, m, s, true); }
    void OnContactPersisted(const J::Body& a, const J::Body& b, const J::ContactManifold& m, J::ContactSettings& s) override { rules(a, b, m, s, false); }
    void OnContactSolved(const J::Body& a, const J::Body& b, const J::SolvedContactManifold& m) override { touch(a, b, to(J::Vec3(m.mFrictionPoint)), to(m.mWorldSpaceNormal), m.mLinearImpulse.Length()); }
};
static Listen listen;
// Everybody keeps handles over a restart and drops them in his own start(), after ours: such a handle must never name a new body. So our numbers carry the run (bodyId and hid in inside.h); Jolt itself gets the same numbers in every run, because their hash is the order in which its solver goes through the contacts: the same seed, the same evening.
u32 runBits;
static J::Body* born(const J::BodyCreationSettings& b) { return bi().CreateBody(b); }
// ---- the ground
static std::vector<f32> gh; static u32 gn; static f32 gcell = 1, gInv = 1; static V3 gcorner; static J::Ref<J::HeightFieldShape> gshape; static constexpr u32 GBlock = 4;
static bool gcell_(f32 x, f32 z, u32& i, u32& k, f32& fx, f32& fz) { if (!gn) return false; f32 u = (x - gcorner.x) * gInv, w = (z - gcorner.z) * gInv; u = clampf(u, 0, gn - 1.001f); w = clampf(w, 0, gn - 1.001f); i = (u32)u; k = (u32)w; fx = u - i; fz = w - k; return true; }
f32 groundY(f32 x, f32 z) { u32 i, k; f32 u, w; if (!gcell_(x, z, i, k, u, w)) return 0; const f32* h = &gh[size_t(k) * gn + i]; f32 a = h[0], b = h[1], c = h[gn], d = h[gn + 1]; return w > u ? a + w * (c - a) + u * (d - c) : a + u * (b - a) + w * (d - b); }   // the same two triangles as Jolt's
V3 groundN(f32 x, f32 z) { u32 i, k; f32 u, w; if (!gcell_(x, z, i, k, u, w)) return {0, 1, 0}; const f32* h = &gh[size_t(k) * gn + i]; f32 a = h[0], b = h[1], c = h[gn], d = h[gn + 1]; return norm(w > u ? V3{c - d, gcell, a - c} : V3{a - b, gcell, b - d}); }
Mat groundMat(f32 x, f32 z) { switch (land::spot(x, z).kind) { case land::Rock: return Mat::Rock; case land::Asphalt: return Mat::Concrete; case land::Boards: return Mat::Wood; case land::Hay: return Mat::Hay; case land::Snow: return Mat::Ice; default: return Mat::Earth; } }
static void makeGround() {
    std::vector<f32> h; u32 n = 0; f32 cell = 1; V3 corner; if (stage.on) { h = stage.h; n = stage.n; cell = stage.cell; corner = stage.corner; } else land::heights(h, n, cell, corner); if (n < 2 || h.size() < size_t(n) * n) { WARN("physics: no ground from land, flat at 0"); n = 2; cell = 2048; corner = {-1024, 0, -1024}; h.assign(4, 0.f); }
    if (n < 65) { u32 m = 129; std::vector<f32> o(size_t(m) * m); f32 k = f32(n - 1) / (m - 1); for (u32 y = 0; y < m; y++) for (u32 x = 0; x < m; x++) { f32 u = x * k, w = y * k; u32 i = std::min(n - 2, (u32)u), j = std::min(n - 2, (u32)w); u -= i; w -= j; o[y * m + x] = mix(mix(h[j * n + i], h[j * n + i + 1], u), mix(h[(j + 1) * n + i], h[(j + 1) * n + i + 1], u), w); } cell *= k; n = m; h.swap(o); }
    bool same = gshape && n == gn && cell == gcell && corner == gcorner && h == gh; if (!same) {
        gh.swap(h); gn = n; gcell = cell; gInv = 1 / cell; gcorner = corner; f32 lo = 1e30f, hi = -1e30f; for (f32 v : gh) { lo = std::min(lo, v); hi = std::max(hi, v); }
        J::HeightFieldShapeSettings s; s.mSampleCount = n; s.mOffset = {corner.x, corner.y, corner.z}; s.mScale = {cell, 1, cell}; s.mHeightSamples.assign(gh.begin(), gh.end()); if (!stage.on) for (auto& q : deep::holes()) for (i32 z = i32(std::floor((q.z - 6 - corner.z) * gInv)); z <= i32((q.z + 6 - corner.z) * gInv); z++) for (i32 x = i32(std::floor((q.x - 6 - corner.x) * gInv)); x <= i32((q.x + 6 - corner.x) * gInv); x++) if (x >= 0 && z >= 0 && u32(x) < n && u32(z) < n && deep::hole(corner.x + x * cell, corner.z + z * cell, gh[size_t(z) * n + x])) s.mHeightSamples[size_t(z) * n + x] = J::HeightFieldShapeConstants::cNoCollisionValue; s.mMinHeightValue = lo - 8; s.mMaxHeightValue = hi + 8; s.mBlockSize = GBlock; s.mBitsPerSample = 10; s.mUserData = u64(Mat::Earth) << 32; s.SetEmbedded();
        auto r = s.Create(); CHECK(r.IsValid(), "height field"); gshape = const_cast<J::HeightFieldShape*>(static_cast<const J::HeightFieldShape*>(r.Get().GetPtr()));
    }
    J::BodyCreationSettings b(gshape, J::Vec3::sZero(), J::Quat::sIdentity(), J::EMotionType::Static, LWorld); b.mFriction = infos[(int)Mat::Earth].friction; b.mRestitution = .03f; J::Body* g = born(b); CHECK(g); bi().AddBody(g->GetID(), J::EActivation::DontActivate);
    groundBody = hid(g->GetID()); Info& i = S.info[g->GetID().GetIndex()]; i = {}; i.id = groundBody; i.mat = Mat::Earth; i.flags = FGround;
}
static void dugIn(f32 ax, f32 az, f32 bx, f32 bz) {
    if (!gshape || !gn) return; auto down = [&](f32 v) { return (i32)std::floor(v * gInv / GBlock) * (i32)GBlock; }; i32 top = i32(gshape->GetSampleCount()); i32 x0 = std::max(0, down(ax - gcell - gcorner.x)), z0 = std::max(0, down(az - gcell - gcorner.z)), x1 = std::min(top, down(bx + gcell - gcorner.x) + (i32)GBlock), z1 = std::min(top, down(bz + gcell - gcorner.z) + (i32)GBlock); if (x1 <= x0 || z1 <= z0) return;
    static std::vector<f32> part; u32 w = x1 - x0, d = z1 - z0; part.resize(size_t(w) * d); f32 deep = 0;
    for (u32 k = 0; k < d; k++) for (u32 i = 0; i < w; i++) { u32 x = x0 + i, z = z0 + k; if (x >= gn || z >= gn) { part[k * w + i] = J::HeightFieldShapeConstants::cNoCollisionValue; continue; } f32 h = stage.on ? stage.h[size_t(z) * gn + x] : land::bed(gcorner.x + x * gcell, gcorner.z + z * gcell); f32& o = gh[size_t(z) * gn + x]; deep = std::max(deep, std::abs(o - h)); o = h; part[k * w + i] = !stage.on && deep::hole(gcorner.x + x * gcell, gcorner.z + z * gcell, h) ? J::HeightFieldShapeConstants::cNoCollisionValue : h - gcorner.y; }
    { Temp t; J::Vec3 com = gshape->GetCenterOfMass(); gshape->SetHeights(x0, z0, w, d, part.data(), w, t); bi().NotifyShapeChanged(bodyId(groundBody), com, false, J::EActivation::DontActivate); } if (deep > .03f) { f32 y = groundY((ax + bx) * .5f, (az + bz) * .5f); bi().ActivateBodiesInAABox(J::AABox(J::Vec3(ax - 1, y - 12, az - 1), J::Vec3(bx + 1, y + 12, bz + 1)), {}, OAsk(1 << LMoving | 1 << LDoll)); }
}
void dug(V3 p, f32 r) { dugIn(p.x - r, p.z - r, p.x + r, p.z + r); }
// ---- trunks: all of them in a grid that rays and walkers ask directly; bodies in Jolt only near what moves
static constexpr f32 TCell = 8; static constexpr i32 TN = 256; static std::vector<Trunk> trunks; static std::vector<u32> tfirst; static std::vector<u8> tgone;
static i32 tcell(f32 v) { return (i32)std::floor((v + 1024) / TCell); }
struct PoolTrunk { u32 id = NONE; }; static constexpr u32 PoolN = 768; static u32 pool[PoolN]; static u32 poolFree; struct NearCell { u32 cell; u32 seen; u32 first, count; }; static std::vector<NearCell> cells; static std::vector<u32> cellBodies /* PoolN: bodies by cell, 0 = free */; static constexpr u32 Radii = 32; static J::RefConst<J::Shape> tshape[Radii];
static f32 tradius(u32 i) { return .03f * std::pow(1.18f, (f32)i); }
void treesAgain() {
    trunks.clear(); tfirst.assign(TN * TN + 1, 0); std::vector<Trunk> all; u32 top = 0;
    if (stage.on) all = stage.trees; else { std::vector<forest::Tree> t; forest::near({0, 0, 0}, 1500, t); all.reserve(t.size() + land::solids().size()); for (auto& q : t) if (q.standing && q.radius >= .025f) all.push_back({q.p, q.radius, q.height, q.id, false}); u32 k = 0; for (auto& o : land::solids()) { if (o.r > .12f && o.top > o.bottom + .12f) all.push_back({{o.x, o.bottom, o.z}, o.r, o.top - o.bottom, k, true}); k++; } }
    std::vector<std::pair<u32, u32>> put; put.reserve(all.size() * 5 / 4); for (u32 i = 0; i < all.size(); i++) { auto& t = all[i]; if (!t.stone) top = std::max(top, t.id + 1); i32 x0 = tcell(t.p.x - t.r), x1 = tcell(t.p.x + t.r), z0 = tcell(t.p.z - t.r), z1 = tcell(t.p.z + t.r); for (i32 z = z0; z <= z1; z++) for (i32 x = x0; x <= x1; x++) if (x >= 0 && z >= 0 && x < TN && z < TN) put.push_back({u32(z * TN + x), i}); }
    std::stable_sort(put.begin(), put.end(), [](auto& a, auto& b) { return a.first < b.first; }); trunks.reserve(put.size()); for (auto& [c, i] : put) { tfirst[c + 1]++; trunks.push_back(all[i]); } for (u32 i = 0; i < TN * TN; i++) tfirst[i + 1] += tfirst[i]; tgone.assign(top, 0); if (!stage.on) LOG("physics: %u trunks and boulders", (u32)all.size());
}
static bool isGone(const Trunk& t) { return !t.stone && tgone[t.id]; }
void treeGone(u32 id) { if (id < tgone.size()) tgone[id] = 1; if (!S.ps) return; for (auto& c : cells) for (u32 i = 0; i < c.count; i++) { u32 b = cellBodies[c.first + i]; if (Info* f = infoOf(b); f && f->owner == makeId(Kind::Tree, id, id >> 16)) bi().RemoveBody(bodyId(b)), f->flags |= FHidden; } }
static f32 thick(const Trunk& t, f32 y) { return t.stone ? t.r : t.r * (1 - .8f * clampf((y - t.p.y - 1.3f) / std::max(1.f, t.h))); }
static f32 stumpTop(const Trunk& t) { return t.h - std::min(.6f * t.r, t.h * .3f); }   // its body ends a little lower: what lay on it does not jump
void treeCut(u32 id, f32 height, bool body) {
    if (trunks.empty()) return; V3 p{}; f32 r = 0; if (!stage.on) { auto& t = forest::tree(id); p = t.p; r = t.radius; } const Trunk* cut = nullptr; auto mark = [&](Trunk& t) { if (!t.stone && t.id == id) t.h = height, t.stump = true, cut = &t; };
    if (stage.on) for (auto& t : trunks) mark(t); else { i32 a = std::max(0, tcell(p.x - r - .1f)), b = std::min(TN - 1, tcell(p.x + r + .1f)), c = std::max(0, tcell(p.z - r - .1f)), d = std::min(TN - 1, tcell(p.z + r + .1f)); for (i32 z = c; z <= d; z++) for (i32 x = a; x <= b; x++) for (u32 i = tfirst[z * TN + x], e = tfirst[z * TN + x + 1]; i < e; i++) mark(trunks[i]); }
    if (!cut || !S.ps) return; for (auto& c : cells) for (u32 i = 0; i < c.count; i++) { u32 b = cellBodies[c.first + i]; Info* f = infoOf(b); if (!f || f->owner != makeId(Kind::Tree, id, id >> 16)) continue; J::BodyID n = bodyId(b); if (bi().IsAdded(n)) bi().RemoveBody(n); f->flags |= FHidden; if (!body) continue; V3 mid = cut->p + V3{0, stumpTop(*cut) - 5, 0}; bi().SetPositionAndRotation(n, to(mid), J::Quat::sIdentity(), J::EActivation::DontActivate); f->now = f->prev = {mid, {}}; f->flags &= u8(~FHidden); bi().AddBody(n, J::EActivation::DontActivate); }
}
template <class F> static void trunksIn(f32 x0, f32 z0, f32 x1, f32 z1, F&& f) { if (trunks.empty()) return; i32 a = std::max(0, tcell(x0)), b = std::min(TN - 1, tcell(x1)), c = std::max(0, tcell(z0)), d = std::min(TN - 1, tcell(z1)); for (i32 z = c; z <= d; z++) for (i32 x = a; x <= b; x++) for (u32 i = tfirst[z * TN + x], e = tfirst[z * TN + x + 1]; i < e; i++) if (!isGone(trunks[i])) f(trunks[i]); }
bool trunkNear(V3 p, f32 r) { bool y = false; trunksIn(p.x - r, p.z - r, p.x + r, p.z + r, [&](const Trunk& t) { y |= sq(t.p.x - p.x) + sq(t.p.z - p.z) < sq(r + t.r); }); return y; }
bool trunkPush(V3& p, f32 r, f32 h, V3* v) { bool y = false; for (int k = 0; k < 2; k++) { bool any = false; trunksIn(p.x - r, p.z - r, p.x + r, p.z + r, [&](const Trunk& t) { if (t.stone || p.y > t.p.y + t.h || p.y + h < t.p.y - .5f) return; f32 dx = p.x - t.p.x, dz = p.z - t.p.z, m = r + thick(t, p.y + .5f), d = dx * dx + dz * dz; if (d >= m * m) return; d = std::sqrt(d); V3 n = d > 1e-4f ? V3{dx / d, 0, dz / d} : V3{1, 0, 0}; p += n * (m - d); any = true; if (v) if (f32 in = dot(*v, n); in < 0) *v -= n * in; }); y |= any; if (!any) break; } return y; }
// for those who take the short way: trunks and high boulders push aside, low ones are stepped on
void stonesWalk(V3& p, f32 r, f32 h, V3* v, f32& floor) { trunkPush(p, r, h, v); trunksIn(p.x - r, p.z - r, p.x + r, p.z + r, [&](const Trunk& t) { if (!t.stone) return; f32 dx = p.x - t.p.x, dz = p.z - t.p.z, d = dx * dx + dz * dz, y = t.p.y + t.h; if (y <= p.y + .42f) { if (d < t.r * t.r) floor = std::max(floor, y); return; } f32 m = r + t.r; if (d >= m * m || p.y + h < t.p.y) return; d = std::sqrt(d); V3 n = d > 1e-4f ? V3{dx / d, 0, dz / d} : V3{1, 0, 0}; p += n * (m - d); if (v) if (f32 in = dot(*v, n); in < 0) *v -= n * in; }); }
bool trunkRay(V3 a, V3 b, f32 r, f32& best, V3& n, u32& id) {
    if (trunks.empty()) return false; V3 d = b - a; f32 l2 = d.x * d.x + d.z * d.z; bool y = false; f32 dn = std::abs(d.y) > 1e-9f ? 1 / d.y : 0;
    auto test = [&](const Trunk& t) { if (isGone(t)) return; if ((t.stone || t.stump) && d.y < 0) { f32 s = (t.p.y + t.h + r - a.y) * dn; if (s >= 0 && s < best && sq(a.x + d.x * s - t.p.x) + sq(a.z + d.z * s - t.p.z) < t.r * t.r) { best = s; id = u32(&t - trunks.data()); n = {0, 1, 0}; y = true; return; } } if (l2 < 1e-8f) return; f32 ox = a.x - t.p.x, oz = a.z - t.p.z, bb = ox * d.x + oz * d.z, c0 = ox * ox + oz * oz, R = t.r + r; f32 q = bb * bb - l2 * (c0 - R * R); if (q <= 0) return; f32 s = (-bb - std::sqrt(q)) / l2; R = r + thick(t, a.y + d.y * clampf(s)); q = bb * bb - l2 * (c0 - R * R); if (q <= 0) return; s = (-bb - std::sqrt(q)) / l2; if (s < 0 && c0 < R * R && r > 0) s = 0; if (s < 0 || s >= best) return; f32 h = a.y + d.y * s; if (h > t.p.y + t.h + r || h < t.p.y - 1 - r) return; best = s; id = u32(&t - trunks.data()); n = norm(V3{ox + d.x * s, 0, oz + d.z * s}, {0, 1, 0}); y = true; };
    if (r > 0) { V3 lo = min3(a, b), hi = max3(a, b); trunksIn(lo.x - r, lo.z - r, hi.x + r, hi.z + r, test); return y; }
    i32 x = tcell(a.x), z = tcell(a.z), ex = tcell(b.x), ez = tcell(b.z), sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1; f32 tx = std::abs(d.x) > 1e-9f ? ((x + (sx > 0)) * TCell - 1024 - a.x) / d.x : 1e30f, tz = std::abs(d.z) > 1e-9f ? ((z + (sz > 0)) * TCell - 1024 - a.z) / d.z : 1e30f, dx = std::abs(d.x) > 1e-9f ? TCell / std::abs(d.x) : 1e30f, dz = std::abs(d.z) > 1e-9f ? TCell / std::abs(d.z) : 1e30f; f32 at = 0;
    for (int k = 0; k < 800; k++) { if (x >= 0 && z >= 0 && x < TN && z < TN) for (u32 i = tfirst[z * TN + x], e = tfirst[z * TN + x + 1]; i < e; i++) test(trunks[i]); if (at > best || (x == ex && z == ez)) break; if (tx < tz) { at = tx; x += sx; tx += dx; } else { at = tz; z += sz; tz += dz; } if (at > 1) break; } return y;
}
static void poolStart() {
    for (u32 i = 0; i < Radii; i++) { J::CylinderShapeSettings c(5, tradius(i), .01f); c.SetEmbedded(); tshape[i] = c.Create().Get(); }
    cells.clear(); cells.reserve(512); cellBodies.assign(PoolN, 0); poolFree = 0; if (trunks.empty()) return;
    for (u32 i = 0; i < PoolN; i++) { J::BodyCreationSettings b(tshape[0], J::Vec3::sZero(), J::Quat::sIdentity(), J::EMotionType::Static, LTrunk); b.mFriction = .6f; J::Body* x = born(b); if (!x) break; pool[poolFree++] = hid(x->GetID()); Info& f = S.info[x->GetID().GetIndex()]; f = {}; f.id = pool[i]; f.mat = Mat::WoodLive; f.flags = FTrunk; }
}
static void needCell(i32 x, i32 z) {
    if (x < 0 || z < 0 || x >= TN || z >= TN) return; u32 c = u32(z * TN + x); u32 n = tfirst[c + 1] - tfirst[c]; if (!n) return; for (auto& k : cells) if (k.cell == c) { k.seen = S.stepNo; return; } if (n > poolFree || cells.size() == cells.capacity()) return;
    u32 first = 0; { u32 run = 0; bool ok = false; for (u32 i = 0; i < PoolN; i++) { run = cellBodies[i] ? 0 : run + 1; if (run == n) { first = i + 1 - n; ok = true; break; } } if (!ok) return; }
    for (u32 i = 0; i < n; i++) { const Trunk& t = trunks[tfirst[c] + i]; u32 b = pool[--poolFree]; cellBodies[first + i] = b; Info* f = infoOf(b); f->owner = t.stone ? Id{} : makeId(Kind::Tree, t.id, t.id >> 16); f->mat = t.stone ? Mat::Rock : Mat::WoodLive; f->flags = FTrunk; V3 mid = t.p + V3{0, t.stone ? t.h - 5 : t.stump ? stumpTop(t) - 5 : 4.5f, 0}; J::BodyID id = bodyId(b); u32 k = (u32)clampf(std::round(std::log(std::max(t.r, .03f) / .03f) / std::log(1.18f)), 0, Radii - 1); bi().SetShape(id, tshape[k], false, J::EActivation::DontActivate); bi().SetPositionAndRotation(id, to(mid), J::Quat::sIdentity(), J::EActivation::DontActivate); f->now = f->prev = {mid, {}}; if (!isGone(t)) bi().AddBody(id, J::EActivation::DontActivate); else f->flags |= FHidden; }
    cells.push_back({c, S.stepNo, first, n});
}
void needAround(V3 p, V3 v) { if (trunks.empty()) return; V3 q = p + v * .4f; f32 r = 2.5f; i32 x0 = tcell(std::min(p.x, q.x) - r), x1 = tcell(std::max(p.x, q.x) + r), z0 = tcell(std::min(p.z, q.z) - r), z1 = tcell(std::max(p.z, q.z) + r); if ((x1 - x0) * (z1 - z0) > 30) return; for (i32 z = z0; z <= z1; z++) for (i32 x = x0; x <= x1; x++) needCell(x, z); }
void trunksNear(V3 a, V3 b) { if (!S.ps || trunks.empty()) return; f32 l = len(flat(b - a)); u32 n = std::min(16u, 1 + u32(l / 5)); for (u32 i = 0; i <= n; i++) needAround(mix(a, b, f32(i) / f32(n)), {}); }
static void dropCells() { for (u32 i = 0; i < cells.size();) { auto& c = cells[i]; if (S.stepNo - c.seen < 90) { i++; continue; } for (u32 k = 0; k < c.count; k++) { u32 b = cellBodies[c.first + k]; cellBodies[c.first + k] = 0; if (bi().IsAdded(bodyId(b))) bi().RemoveBody(bodyId(b)); infoOf(b)->owner = {}; pool[poolFree++] = b; } c = cells.back(); cells.pop_back(); } }
// ---- shapes
static u64 leaf(u32 part, Mat m) { return u64(m) << 32 | part; }
static J::ShapeRefC oneShape(const Shape& s, u32 part, Mat m, bool still) {
    f32 dens = infos[(int)m].density; auto done = [&](J::ShapeSettings& x) -> J::ShapeRefC { x.mUserData = leaf(part, m); x.SetEmbedded(); auto r = x.Create(); if (!r.IsValid()) { WARN("physics: shape: %s", r.GetError().c_str()); return nullptr; } return r.Get(); };
    auto edge = [](f32 a) { return std::min(.02f, a * .25f); }; J::ShapeRefC o;
    switch (s.t) {
    case Shape::Box: { V3 h = max3(s.half, {.002f, .002f, .002f}); J::BoxShapeSettings x(to(h), edge(std::min({h.x, h.y, h.z}))); x.mDensity = dens; o = done(x); break; }
    case Shape::Ball: { J::SphereShapeSettings x(std::max(s.r, .003f)); x.mDensity = dens; o = done(x); break; }
    case Shape::Capsule: { if (s.half.y < .001f) { J::SphereShapeSettings x(std::max(s.r, .003f)); x.mDensity = dens; o = done(x); } else { J::CapsuleShapeSettings x(s.half.y, std::max(s.r, .003f)); x.mDensity = dens; o = done(x); } break; }
    case Shape::Cylinder: { f32 h = std::max(s.half.y, .002f), r = std::max(s.r, .002f); J::CylinderShapeSettings x(h, r, edge(std::min(h, r))); x.mDensity = dens; o = done(x); break; }
    case Shape::Mesh: if (still) { J::TriangleList t; t.reserve(s.idx.size() / 3); for (size_t i = 0; i + 2 < s.idx.size(); i += 3) if (s.idx[i] < s.pts.size() && s.idx[i + 1] < s.pts.size() && s.idx[i + 2] < s.pts.size()) t.push_back(J::Triangle(to(s.pts[s.idx[i]]), to(s.pts[s.idx[i + 1]]), to(s.pts[s.idx[i + 2]]))); if (t.empty()) break; J::MeshShapeSettings x(t); x.Sanitize(); o = done(x); break; } [[fallthrough]];
    case Shape::Hull: { J::Array<J::Vec3> p; p.reserve(s.pts.size()); Box b; for (V3 v : s.pts) p.push_back(to(v)), b.add(v); if (p.size() >= 4) { V3 h = b.half(); J::ConvexHullShapeSettings x(p, edge(std::min({h.x, h.y, h.z}))); x.mDensity = dens; o = done(x); } if (!o && !s.pts.empty()) { Shape q; q.half = max3(b.half(), {.005f, .005f, .005f}); q.at = {b.mid(), {}}; o = oneShape(q, part, m, still); } break; }
    case Shape::Heights: { J::HeightFieldShapeSettings x; u32 n = (u32)std::sqrt((f64)s.pts.size()); if (n < 4) break; x.mSampleCount = n; x.mOffset = to(V3{s.pts[0].x, 0, s.pts[0].z}); x.mScale = {s.pts[1].x - s.pts[0].x, 1, s.pts[n].z - s.pts[0].z}; for (u32 i = 0; i < n * n; i++) x.mHeightSamples.push_back(s.pts[i].y); o = done(x); break; }
    }
    if (!o) { WARN("physics: a shape without form becomes a small box"); J::BoxShapeSettings x(J::Vec3::sReplicate(.05f), .01f); x.mDensity = dens; return done(x); }
    if (s.at.p == V3{} && std::abs(s.at.q.w) > .999999f) return o; J::RotatedTranslatedShapeSettings x(to(s.at.p), to(norm(s.at.q)), o); return done(x);
}
struct Key { u32 k[14]; bool operator==(const Key&) const = default; }; struct KeyHash { size_t operator()(const Key& k) const { return (size_t)nameOf({(const char*)&k, sizeof k}); } }; static std::unordered_map<Key, J::ShapeRefC, KeyHash>* known;   // the same splinter a hundred times is one shape
static J::ShapeRefC cached(const Shape& s, u32 part, Mat m, bool still) { if (s.t > Shape::Cylinder || part > 63) return oneShape(s, part, m, still); Key k{}; f32 f[12] = {s.half.x, s.half.y, s.half.z, s.r, s.at.p.x, s.at.p.y, s.at.p.z, s.at.q.x, s.at.q.y, s.at.q.z, s.at.q.w, 0}; for (int i = 0; i < 12; i++) f[i] = std::round(f[i] * 2048) / 2048 + 0.f; memcpy(k.k, f, sizeof f); k.k[12] = u32(s.t) | u32(m) << 8; k.k[13] = part; if (known->size() > 6000) known->clear(); auto& o = (*known)[k]; if (!o) o = oneShape(s, part, m, still); return o; }
J::ShapeRefC shapeOf(const Def& d, bool still) {
    J::ShapeRefC o; auto mt = [&](const Shape& s) { Mat m = s.mat == Mat::None ? d.mat : s.mat; return m == Mat::None ? Mat::Wood : m; };
    if (d.shapes.size() == 1) o = cached(d.shapes[0], 0, mt(d.shapes[0]), still);
    else if (d.shapes.empty()) o = cached(Shape{}, 0, mt(Shape{}), still);
    else { J::StaticCompoundShapeSettings c; c.SetEmbedded(); u32 i = 0; for (auto& s : d.shapes) { Shape q = s; q.at = {}; c.AddShape(to(s.at.p), to(norm(s.at.q)), cached(q, i, mt(s), still)); i++; } Temp t; auto r = c.Create(t); if (r.IsValid()) o = r.Get(); else { WARN("physics: compound: %s", r.GetError().c_str()); o = cached(d.shapes[0], 0, mt(d.shapes[0]), still); } }
    if (d.ownCom && !still) { J::OffsetCenterOfMassShapeSettings x(to(d.com) - o->GetCenterOfMass(), o); x.SetEmbedded(); auto r = x.Create(); if (r.IsValid()) o = r.Get(); } return o;
}
// ---- bodies
static OLayer layerOf(const Def& d) { if (d.sensor) return LSensor; if (d.small) return LSmall; if (!d.moves && !d.driven) return LWorld; switch (kindOf(d.owner)) { case Kind::Player: return LPlayer; case Kind::Person: case Kind::Robot: case Kind::Dog: case Kind::Drone: return LPeople; default: return LMoving; } }
Body addTo(const Def& d, OLayer layer, u8 flags, u16 extra, const J::CollisionGroup* group) {
    if (!S.ps) { WARN("physics: a body before start()"); return {}; } bool still = !d.moves && !d.driven; bool mesh = false; for (auto& s : d.shapes) mesh |= s.t == Shape::Mesh || s.t == Shape::Heights; still &= true; J::ShapeRefC sh = shapeOf(d, still); if (!sh) return {};
    V3 p = d.at.p; if (!isNumber(p.x + p.y + p.z)) { WARN("physics: a body at no place"); return {}; } Mat m = d.mat == Mat::None ? Mat::Wood : d.mat; const MatInfo& mi = infos[(int)m];
    J::BodyCreationSettings b(sh, to(p), to(norm(d.at.q)), still ? J::EMotionType::Static : d.driven ? J::EMotionType::Kinematic : J::EMotionType::Dynamic, layer);
    b.mAllowDynamicOrKinematic = !(still && mesh); b.mFriction = d.friction >= 0 ? d.friction : mi.friction; b.mRestitution = mi.bounce; b.mLinearDamping = d.damp; b.mAngularDamping = std::max(d.damp, .08f); b.mLinearVelocity = to(isPlace(d.vel) ? d.vel : V3{}); b.mAngularVelocity = to(isPlace(d.spin) ? d.spin : V3{}); b.mIsSensor = d.sensor; b.mAllowSleeping = d.sleeps; b.mMaxLinearVelocity = 180; b.mMaxAngularVelocity = 60; if (group) b.mCollisionGroup = *group;
    if (b.mAllowDynamicOrKinematic) { J::MassProperties mp = sh->GetMassProperties(); if (!(mp.mMass > 1e-4f)) { mp.mMass = 1; mp.mInertia = J::Mat44::sScale(.1f); } f32 want = d.mass > 0 ? d.mass : std::max(mp.mMass, .003f); mp.ScaleToMass(want); if (d.inertia.x > 0) { mp.mInertia = J::Mat44::sScale(to(d.inertia)); } b.mOverrideMassProperties = J::EOverrideMassProperties::MassAndInertiaProvided; b.mMassPropertiesOverride = mp; }
    if (!d.driven && !(flags & FDoll)) b.mMotionQuality = J::EMotionQuality::LinearCast;
    J::Body* x = born(b); if (!x) { WARN("physics: no room for one more body (%u)", MaxBodies); return {}; } u32 v = hid(x->GetID()); Info& i = S.info[x->GetID().GetIndex()]; i = {}; i.id = v; i.owner = d.owner; i.mat = m; i.mass = b.mAllowDynamicOrKinematic ? b.mMassPropertiesOverride.mMass : 0; i.flags = u8(flags | (still ? 0 : FMoves) | (d.driven ? FDriven : 0)); i.extra = extra; i.prev = i.now = i.goal = d.at;
    bi().AddBody(x->GetID(), still ? J::EActivation::DontActivate : J::EActivation::Activate); if (layer == LPeople && !(flags & FWalker)) preciseBody(d.owner, 1); return {v};
}
Body add(const Def& d) { return addTo(d, layerOf(d), 0, 0); }
static void wakeRound(u32 v) { J::AABox b = bi().GetTransformedShape(bodyId(v)).GetWorldSpaceBounds(); b.ExpandBy(J::Vec3::sReplicate(.08f)); if (b.GetExtent().ReduceMax() < 60) bi().ActivateBodiesInAABox(b, BAsk(1 << BMoving | 1 << BSmall), OAsk(1 << LMoving | 1 << LDoll | 1 << LSmall)); }
void drop(Body b) { Info* i = infoOf(b.v); if (!i || (i->flags & (FGround | FTrunk))) return; if (i->flags & FCar) dropCarOf(i->extra); while (i->joint >= 0) unlink((u32)i->joint); J::BodyID id = bodyId(b.v); if (bi().GetObjectLayer(id) == LPeople && !(i->flags & FWalker)) preciseBody(i->owner, -1); bool wakes = !(i->flags & (FWalker | FDriven)) && bi().GetObjectLayer(id) != LSmall; if (wakes) wakeRound(b.v); i->id = NONE; bi().RemoveBody(id); bi().DestroyBody(id); }
bool alive(Body b) { return infoOf(b.v) != nullptr; }
Pose pose(Body b) { Info* i = infoOf(b.v); return i ? i->now : Pose{}; }
Pose shown(Body b) { Info* i = infoOf(b.v); return i ? mix(i->prev, i->now, S.part) : Pose{}; } void show(f32 part) { S.part = part; }
V3 vel(Body b) { return infoOf(b.v) ? to(bi().GetLinearVelocity(bodyId(b.v))) : V3{}; } V3 spin(Body b) { return infoOf(b.v) ? to(bi().GetAngularVelocity(bodyId(b.v))) : V3{}; }
f32 mass(Body b) { Info* i = infoOf(b.v); return i ? i->mass : 0; } Mat matOf(Body b) { Info* i = infoOf(b.v); return i ? i->mat : Mat::None; } Id owner(Body b) { Info* i = infoOf(b.v); return i ? i->owner : Id{}; }
void setOwner(Body b, Id o) { Info* i = infoOf(b.v); if (!i) return; bool people = bi().GetObjectLayer(bodyId(b.v)) == LPeople && !(i->flags & FWalker); if (people) preciseBody(i->owner, -1); i->owner = o; if (people) preciseBody(o, 1); }
void setPose(Body b, const Pose& p) { Info* i = infoOf(b.v); if (!i || !isNumber(p.p.x + p.p.y + p.p.z)) return; i->prev = i->now = i->goal = p; i->drivenAt = 0; bi().SetPositionAndRotation(bodyId(b.v), to(p.p), to(norm(p.q)), i->flags & FMoves ? J::EActivation::Activate : J::EActivation::DontActivate); }
static std::vector<u32> wantDrive(4096); static std::atomic<u32> wantN; static std::vector<u32> wasDriven, moved, lastMoved;
void drive(Body b, const Pose& p) { Info* i = infoOf(b.v); if (!i || !(i->flags & FDriven) || !isNumber(p.p.x + p.p.y + p.p.z)) return; i->goal = p; if (i->drivenAt == S.stepNo) return; i->drivenAt = S.stepNo; u32 k = wantN.fetch_add(1, std::memory_order_relaxed); if (k < wantDrive.size()) wantDrive[k] = b.v; }
void setVel(Body b, V3 v, V3 w) { if (infoOf(b.v) && isNumber(v.x + v.y + v.z + w.x + w.y + w.z)) bi().SetLinearAndAngularVelocity(bodyId(b.v), to(v), to(w)); }
void push(Body b, V3 j, V3 at) { Info* i = infoOf(b.v); if (i && (i->flags & FMoves) && !(i->flags & FDriven) && isNumber(j.x + j.y + j.z + at.x + at.y + at.z)) bi().AddImpulse(bodyId(b.v), to(j), to(at)); }
void rest(Body b) { Info* i = infoOf(b.v); if (!i || !(i->flags & FMoves)) return; auto id = bodyId(b.v); bi().SetLinearAndAngularVelocity(id, J::Vec3::sZero(), J::Vec3::sZero()); bi().DeactivateBody(id); }
void wake(Body b) { Info* i = infoOf(b.v); if (i && (i->flags & FMoves)) bi().ActivateBody(bodyId(b.v)); }
void moves(Body b, bool on) { Info* i = infoOf(b.v); if (!i || !!(i->flags & FMoves) == on || i->mass <= 0) return; J::BodyID id = bodyId(b.v); if (on) { i->flags |= FMoves; bi().SetObjectLayer(id, LMoving); bi().SetMotionType(id, J::EMotionType::Dynamic, J::EActivation::Activate); wakeRound(b.v); } else { i->flags &= u8(~FMoves); bi().SetLinearAndAngularVelocity(id, J::Vec3::sZero(), J::Vec3::sZero()); bi().SetMotionType(id, J::EMotionType::Static, J::EActivation::DontActivate); bi().SetObjectLayer(id, LWorld); } }
void passTrunks(Body b) { Info* i = infoOf(b.v); if (i && (i->flags & FMoves)) bi().SetObjectLayer(bodyId(b.v), LSmall); }
void grip(Body b, f32 friction) { if (infoOf(b.v)) bi().SetFriction(bodyId(b.v), friction); }
// ---- questions
static bool seeThrough(Mat m) { return m == Mat::Mesh; }
struct RayBest final : J::CastRayCollector { J::RayCastResult hit; J::BodyID body; u64 data = 0; bool got = false; bool sight; explicit RayBest(bool s) : sight(s) {} void AddHit(const J::RayCastResult& r) override { if (got && r.mFraction >= hit.mFraction) return; const J::TransformedShape* t = GetContext(); u64 u = t->GetSubShapeUserData(r.mSubShapeID2); Mat m = Mat(u >> 32); if (seeThrough(m) || (sight && m == Mat::Glass)) return; hit = r; body = t->mBodyID; data = u; got = true; if (sight) ForceEarlyOut(); else UpdateEarlyOutFraction(r.mFraction); } };
static void postHit(u32 i, RayHit& o) { const Trunk& t = trunks[i]; o.mat = t.stone ? Mat::Rock : Mat::WoodLive; if (!t.stone) o.owner = makeId(Kind::Tree, t.id, t.id >> 16); }
RayHit ray(V3 a, V3 b, u32 layers, Id skip) {
    RayHit o; if (!S.ps) return o; V3 d = b - a; f32 l = len(d); if (!(l > 1e-6f) || !isNumber(l)) return o; RayBest c(false); f32 t = 1; V3 n; u32 tree = 0; bool wood = (layers & World) && trunkRay(a, b, 0, t, n, tree); if (wood) c.UpdateEarlyOutFraction(t);
    S.ps->GetNarrowPhaseQuery().CastRay({to(a), to(d)}, {}, c, BAsk(broadBits(layers)), OAsk(objectBits(layers)), NotMine(skip));
    if (c.got && !(wood && t <= c.hit.mFraction)) { o.dist = c.hit.mFraction * l; o.at = a + d * c.hit.mFraction; o.part = u32(c.data); o.mat = Mat(c.data >> 32); o.body = {hid(c.body)}; J::BodyLockRead k(S.ps->GetBodyLockInterface(), c.body); if (k.Succeeded()) o.normal = to(k.GetBody().GetWorldSpaceSurfaceNormal(c.hit.mSubShapeID2, to(o.at))); const Info& i = S.info[c.body.GetIndex()]; o.owner = i.owner; if (i.flags & FGround) { o.part = 0; o.mat = groundMat(o.at.x, o.at.z); } else if (i.flags & FDoll) o.part = i.bone; if (dot(o.normal, d) > 0) o.normal = -o.normal; return o; }
    if (wood) { o.at = a + d * t; o.dist = t * l; o.normal = n; postHit(tree, o); } return o;
}
bool clear(V3 a, V3 b, Id s1, Id s2) { if (!S.ps) return true; V3 d = b - a; if (len2(d) < 1e-10f) return true; f32 t = 1; V3 n; u32 id; if (trunkRay(a, b, 0, t, n, id)) return false; RayBest c(true); u32 l = World | Moving | People | Player; J::RayCastSettings rs; S.ps->GetNarrowPhaseQuery().CastRay({to(a), to(d)}, rs, c, BAsk(broadBits(l)), OAsk(objectBits(l)), NotMine(s1, s2)); return !c.got; }
struct SweepBest final : J::CastShapeCollector { J::ShapeCastResult hit; J::BodyID body; u64 data = 0; bool got = false; void AddHit(const J::ShapeCastResult& r) override { if (got && r.GetEarlyOutFraction() >= hit.GetEarlyOutFraction()) return; const J::TransformedShape* t = GetContext(); data = t->GetSubShapeUserData(r.mSubShapeID2); hit = r; body = t->mBodyID; got = true; UpdateEarlyOutFraction(r.GetEarlyOutFraction()); } };
RayHit sweep(V3 a, V3 b, f32 r, u32 layers, Id skip) {
    RayHit o; if (!S.ps) return o; V3 d = b - a; f32 l = len(d); if (!(l > 1e-6f) || !isNumber(l)) return o; J::SphereShape ball(r); ball.SetEmbedded(); SweepBest c; f32 t = 1; V3 n; u32 tree = 0; bool wood = (layers & World) && trunkRay(a, b, r, t, n, tree);
    J::ShapeCastSettings s; s.mBackFaceModeTriangles = J::EBackFaceMode::IgnoreBackFaces; S.ps->GetNarrowPhaseQuery().CastShape(J::RShapeCast(&ball, J::Vec3::sReplicate(1), J::RMat44::sTranslation(to(a)), to(d)), s, J::Vec3::sZero(), c, BAsk(broadBits(layers)), OAsk(objectBits(layers)), NotMine(skip));
    if (c.got && !(wood && t <= c.hit.mFraction)) { f32 f = c.hit.mFraction; o.dist = f * l; o.at = to(c.hit.mContactPointOn2); o.normal = norm(-to(c.hit.mPenetrationAxis)); o.part = u32(c.data); o.mat = Mat(c.data >> 32); o.body = {hid(c.body)}; const Info& i = S.info[c.body.GetIndex()]; o.owner = i.owner; if (i.flags & FGround) { o.part = 0; o.mat = groundMat(o.at.x, o.at.z); } else if (i.flags & FDoll) o.part = i.bone; return o; }
    if (wood) { V3 m = a + d * t; o.normal = n; o.at = m - n * r; o.dist = t * l; postHit(tree, o); } return o;
}
struct Gather final : J::CollideShapeBodyCollector { std::vector<Body>* o; void AddHit(const J::BodyID& b) override { const Info& i = S.info[b.GetIndex()]; if (!(i.flags & (FGround | FTrunk))) o->push_back({hid(b)}); } };
void around(V3 p, f32 r, std::vector<Body>& out, u32 layers) { out.clear(); if (!S.ps) return; Gather g; g.o = &out; S.ps->GetBroadPhaseQuery().CollideSphere(to(p), r, g, BAsk(broadBits(layers)), OAsk(objectBits(layers))); std::sort(out.begin(), out.end(), [](Body a, Body b) { return a.v < b.v; }); }
// ---- joints
struct Jnt { J::Ref<J::TwoBodyConstraint> c; u32 a = NONE, b = NONE; i32 nextA = -1, nextB = -1; f32 breakAt = 0, now = 0; u16 life = 0; u8 kind = 0; bool used = false; }; enum { JFix, JHinge, JBall, JCone, JRope, JSlide }; static std::vector<Jnt> jn; static std::vector<u32> jfree, jlive; static std::vector<u32> jat;
static Joint jid(u32 i) { return {i | u32(jn[i].life) << 16}; } static Jnt* jof(Joint j) { if (!j) return nullptr; u32 i = j.v & 0xffff; return i < jn.size() && jn[i].used && jn[i].life == j.v >> 16 ? &jn[i] : nullptr; }
template <class F> static Joint make(Body a, Body b, f32 breakAt, u8 kind, F&& set) {
    Info *x = infoOf(a.v), *y = infoOf(b.v); if (!S.ps || jfree.empty() || (!x && !y) || a == b || (a && !x) || (b && !y)) return {}; J::BodyID ids[2] = {x ? bodyId(a.v) : J::BodyID(), y ? bodyId(b.v) : J::BodyID()}; J::TwoBodyConstraint* c; { J::BodyLockMultiWrite l(S.ps->GetBodyLockInterface(), ids, 2); J::Body *p = x ? l.GetBody(0) : &J::Body::sFixedToWorld, *q = y ? l.GetBody(1) : &J::Body::sFixedToWorld; c = set(*p, *q); } if (!c) return {};
    u32 i = jfree.back(); jfree.pop_back(); Jnt& j = jn[i]; j.c = c; j.a = a.v; j.b = b.v; j.breakAt = breakAt; j.now = 0; j.kind = kind; j.used = true; j.nextA = j.nextB = -1; if (x) { j.nextA = x->joint; x->joint = (i32)i; } if (y) { j.nextB = y->joint; y->joint = (i32)i; } jat[i] = (u32)jlive.size(); jlive.push_back(i); S.ps->AddConstraint(c); if (x && (x->flags & FMoves)) wake(a); if (y && (y->flags & FMoves)) wake(b); return jid(i);
}
static void cut(u32 body, u32 j) { Info* i = infoOf(body); if (!i) return; i32* p = &i->joint; while (*p >= 0 && *p != (i32)j) { Jnt& k = jn[*p]; p = k.a == body ? &k.nextA : &k.nextB; } if (*p >= 0) *p = jn[j].a == body ? jn[j].nextA : jn[j].nextB; }
void unlink(u32 i) { Jnt& j = jn[i]; if (!j.used) return; cut(j.a, i); cut(j.b, i); wake({j.a}); wake({j.b}); S.ps->RemoveConstraint(j.c); j.c = nullptr; j.used = false; j.life = u16((j.life + 1) & 0x7fff); u32 at = jat[i]; jlive[at] = jlive.back(); jat[jlive[at]] = at; jlive.pop_back(); jfree.push_back(i); }
static V3 square(V3 n) { V3 t, s; frameOf(n, t, s); return t; }
Joint fix(Body a, Body b, V3 at, f32 br) { return make(a, b, br, JFix, [&](J::Body& p, J::Body& q) { J::FixedConstraintSettings s; s.SetEmbedded(); s.mPoint1 = s.mPoint2 = to(at); return s.Create(p, q); }); }
Joint hinge(Body a, Body b, V3 at, V3 axis, f32 lo, f32 hi, f32 fr, f32 br) { axis = norm(axis); return make(a, b, br, JHinge, [&](J::Body& p, J::Body& q) { J::HingeConstraintSettings s; s.SetEmbedded(); s.mPoint1 = s.mPoint2 = to(at); s.mHingeAxis1 = s.mHingeAxis2 = to(axis); s.mNormalAxis1 = s.mNormalAxis2 = to(square(axis)); s.mLimitsMin = clampf(lo, -PI, 0); s.mLimitsMax = clampf(hi, 0, PI); s.mMaxFrictionTorque = fr; return s.Create(p, q); }); }
Joint ball(Body a, Body b, V3 at, f32 cone, f32 br) { if (cone > PI - .02f) return make(a, b, br, JBall, [&](J::Body& p, J::Body& q) { J::PointConstraintSettings s; s.SetEmbedded(); s.mPoint1 = s.mPoint2 = to(at); return s.Create(p, q); }); V3 ax = norm((b ? pose(b).p : at) - at, {0, -1, 0}); return make(a, b, br, JCone, [&](J::Body& p, J::Body& q) { J::ConeConstraintSettings s; s.SetEmbedded(); s.mPoint1 = s.mPoint2 = to(at); s.mTwistAxis1 = s.mTwistAxis2 = to(ax); s.mHalfConeAngle = cone; return s.Create(p, q); }); }
Joint rope(Body a, V3 onA, Body b, V3 onB, f32 length, f32 br) { return make(a, b, br, JRope, [&](J::Body& p, J::Body& q) { J::DistanceConstraintSettings s; s.SetEmbedded(); s.mPoint1 = to(onA); s.mPoint2 = to(onB); s.mMinDistance = 0; s.mMaxDistance = std::max(.01f, length); return s.Create(p, q); }); }
Joint slide(Body a, Body b, V3 at, V3 axis, f32 lo, f32 hi) { axis = norm(axis); return make(a, b, 0, JSlide, [&](J::Body& p, J::Body& q) { J::SliderConstraintSettings s; s.SetEmbedded(); s.mPoint1 = s.mPoint2 = to(at); s.SetSliderAxis(to(axis)); s.mLimitsMin = std::min(lo, 0.f); s.mLimitsMax = std::max(hi, 0.f); return s.Create(p, q); }); }
void drop(Joint j) { if (jof(j)) unlink(j.v & 0xffff); } bool alive(Joint j) { return jof(j) != nullptr; } f32 load(Joint j) { Jnt* k = jof(j); return k ? k->now : 0; }
void motor(Joint h, f32 speed, f32 force) { Jnt* j = jof(h); if (!j) return; auto st = force > 0 ? J::EMotorState::Velocity : J::EMotorState::Off; if (j->kind == JHinge) { auto* c = static_cast<J::HingeConstraint*>(j->c.GetPtr()); c->GetMotorSettings().SetTorqueLimit(force); c->SetTargetAngularVelocity(speed); c->SetMotorState(st); } else if (j->kind == JSlide) { auto* c = static_cast<J::SliderConstraint*>(j->c.GetPtr()); c->GetMotorSettings().SetForceLimit(force); c->SetTargetVelocity(speed); c->SetMotorState(st); } wake({j->a}); wake({j->b}); }
static f32 newtons(const Jnt& j) { const J::TwoBodyConstraint* c = j.c; f32 p = 0, r = 0; switch (j.kind) { case JFix: { auto* k = static_cast<const J::FixedConstraint*>(c); p = k->GetTotalLambdaPosition().Length(); r = k->GetTotalLambdaRotation().Length(); break; } case JHinge: p = static_cast<const J::HingeConstraint*>(c)->GetTotalLambdaPosition().Length(); break; case JBall: p = static_cast<const J::PointConstraint*>(c)->GetTotalLambdaPosition().Length(); break; case JCone: p = static_cast<const J::ConeConstraint*>(c)->GetTotalLambdaPosition().Length(); break; case JRope: p = std::abs(static_cast<const J::DistanceConstraint*>(c)->GetTotalLambdaPosition()); break; case JSlide: { auto v = static_cast<const J::SliderConstraint*>(c)->GetTotalLambdaPosition(); p = std::sqrt(v[0] * v[0] + v[1] * v[1]); break; } } return std::sqrt(p * p + sq(r / .3f)) / Dt; }   // turning counts as if it pulled 30 cm away
static void jointsAfter() { static std::vector<u32> gone; gone.clear(); for (u32 i : jlive) { Jnt& j = jn[i]; if (!j.c->IsActive()) continue; f32 f = newtons(j); j.now = j.now * .4f + f * .6f; if (j.breakAt > 0 && j.now > j.breakAt) gone.push_back(i); } std::sort(gone.begin(), gone.end()); for (u32 i : gone) unlink(i); }
// ---- a blast pushes: the wave weakens with distance, walls between take most of it
void blast(V3 p, f32 kg, Id) {
    if (!S.ps || kg <= 0) return; f32 c = std::cbrt(kg), R = 16 * c; static std::vector<Body> near_; around(p, R, near_, Moving | People | Small);
    for (Body b : near_) { Info* i = infoOf(b.v); if (!i || !(i->flags & FMoves) || (i->flags & (FDriven | FWalker))) continue; J::AABox bx = bi().GetTransformedShape(bodyId(b.v)).GetWorldSpaceBounds(); V3 half = to(bx.GetExtent()), m = to(bx.GetCenter()), d = m - p; f32 l = std::max(len(d) - .5f * std::min({half.x, half.y, half.z}), .35f * c); if (l > R) continue; V3 n = norm(d); V3 an{std::abs(n.x), std::abs(n.y), std::abs(n.z)}; f32 area = 4 * (an.x * half.y * half.z + an.y * half.x * half.z + an.z * half.x * half.y); f32 per = 420 * c * c / l * sq(1 - l / R) + 0; if (ray(p, m, World)) per *= .2f; f32 v = std::min(per * area / i->mass, 34.f); if (v < .15f) continue; n = norm(n + V3{0, .35f, 0}); Rng q(hash32(b.v & ~RunMask, (i32)S.stepNo)); V3 off = V3{q.range(-.4f, .4f), q.range(-.4f, .4f), q.range(-.4f, .4f)} * half; push(b, n * (v * i->mass), m + off); }
}
const std::vector<Touch>& touches() { return S.touches; }
// ---- memory for Jolt: blocks by size that are kept and used again, so that a running game asks the system for nothing
u32 systemMemoryAsked; static std::atomic<u32> asked;
struct Pool { struct Node { Node* next; }; struct Bin { std::atomic_flag l = ATOMIC_FLAG_INIT; Node* free = nullptr; }; static constexpr u32 Bins = 13 /* 32 bytes .. 128 KB */; Bin bin[Bins];
    void* get(size_t n) { n += 16; u32 c = 0; size_t z = 32; while (z < n && c < Bins) z <<= 1, c++; if (c >= Bins) { asked++; u8* p = (u8*)malloc(n); CHECK(p, "memory"); *(u32*)p = 255; return p + 16; }
        Bin& b = bin[c]; while (b.l.test_and_set(std::memory_order_acquire)) _mm_pause(); if (!b.free) { asked++; size_t many = std::max<size_t>(1, 65536 / z); u8* p = (u8*)malloc(z * many); CHECK(p, "memory"); for (size_t i = 0; i < many; i++) { Node* o = (Node*)(p + i * z); o->next = b.free; b.free = o; } } Node* o = b.free; b.free = o->next; b.l.clear(std::memory_order_release); *(u32*)o = c; return (u8*)o + 16; }
    void put(void* v) { if (!v) return; u8* p = (u8*)v - 16; u32 c = *(u32*)p; if (c >= Bins) { free(p); return; } Bin& b = bin[c]; while (b.l.test_and_set(std::memory_order_acquire)) _mm_pause(); ((Node*)p)->next = b.free; b.free = (Node*)p; b.l.clear(std::memory_order_release); } };
static Pool pool_;
static void* jGet(size_t n) { return pool_.get(n); } static void jPut(void* p) { pool_.put(p); } static void* jMore(void* p, size_t was, size_t n) { void* o = pool_.get(n); if (p) { memcpy(o, p, std::min(was, n)); pool_.put(p); } return o; }
static void* jGetAt(size_t n, size_t al) { u8* raw = (u8*)pool_.get(n + al + 16); u8* q = (u8*)(((uintptr_t)raw + 8 + al - 1) / al * al); ((void**)q)[-1] = raw; return q; } static void jPutAt(void* p) { if (p) pool_.put(((void**)p)[-1]); }
// ---- the step
static void trace(const char* f, ...) { char t[500]; va_list a; va_start(a, f); vsnprintf(t, sizeof t, f, a); va_end(a); LOG("jolt: %s", t); }
void load() { static bool once; if (once) return; once = true; J::Allocate = jGet; J::Free = jPut; J::Reallocate = jMore; J::AlignedAllocate = jGetAt; J::AlignedFree = jPutAt; J::Trace = trace; J::Factory::sInstance = new J::Factory; J::RegisterTypes(); js = new Jobs; temp = new J::TempAllocatorImplWithMallocFallback(24 << 20); for (auto& s : stack) s = new J::TempAllocatorImplWithMallocFallback(1 << 20); known = new std::unordered_map<Key, J::ShapeRefC, KeyHash>; known->reserve(8192); }
void start() {
    load(); if (S.ps) { carsStart(); dollsStart(); walkersStart(); for (auto& j : jn) if (j.used) S.ps->RemoveConstraint(j.c), j.c = nullptr; J::BodyIDVector all; S.ps->GetBodies(all); runBits = (runBits + RunOne) & RunMask; for (auto& b : all) { if (bi().IsAdded(b)) bi().RemoveBody(b); bi().DestroyBody(b); } delete S.ps; }
    S.ps = new J::PhysicsSystem; S.ps->Init(MaxBodies, 0, MaxPairs, MaxContacts, bp, ovb, ovo); S.ps->SetGravity({0, -9.81f, 0}); S.ps->SetContactListener(&listen); S.info.assign(MaxBodies, {}); S.stepNo = 1; S.touches.clear(); S.touches.reserve(MaxTouch); rawN = 0; wantN = 0; wasDriven.clear(); wasDriven.reserve(4096); moved.clear(); moved.reserve(MaxBodies); lastMoved.clear(); lastMoved.reserve(MaxBodies);
    J::PhysicsSettings s; s.mNumVelocitySteps = 8; s.mNumPositionSteps = 2; s.mPenetrationSlop = .01f; S.ps->SetPhysicsSettings(s); jn.resize(MaxJoints); for (auto& j : jn) { u16 life = u16((j.life + 1) & 0x7fff); j = {}; j.life = life; } jfree.clear(); jat.assign(MaxJoints, 0); jlive.clear(); jlive.reserve(MaxJoints); for (u32 i = MaxJoints; i-- > 0;) jfree.push_back(i);
    makeGround(); treesAgain(); poolStart(); carsStart(); dollsStart(); walkersStart(); S.ps->OptimizeBroadPhase();
}
static void place(u32 v) { J::BodyID id = bodyId(v); Info& i = S.info[id.GetIndex()]; if (i.id != v) return; J::Vec3 p; J::Quat q; S.ps->GetBodyInterfaceNoLock().GetPositionAndRotation(id, p, q); i.prev = i.now; i.now = {to(p), to(q)}; }
f32 stepMs() { return ms; }
// A body that is nowhere (a number that is none) touches the whole ground: one step then took 20 seconds. It goes back to where it was last and stands still from now on
static void cure(const char* when) {
    auto& nb = S.ps->GetBodyInterfaceNoLock(); J::uint32 n = S.ps->GetNumActiveBodies(J::EBodyType::RigidBody); const J::BodyID* a = S.ps->GetActiveBodiesUnsafe(J::EBodyType::RigidBody); static std::vector<J::BodyID> ill; ill.clear();
    for (u32 k = 0; k < n; k++) { J::Vec3 p, v, w; J::Quat q; nb.GetPositionAndRotation(a[k], p, q); nb.GetLinearAndAngularVelocity(a[k], v, w); if (!isNumber(p.GetX() + p.GetY() + p.GetZ()) || !isNumber(q.GetX() + q.GetY() + q.GetZ() + q.GetW()) || !isNumber(v.GetX() + v.GetY() + v.GetZ() + w.GetX() + w.GetY() + w.GetZ())) ill.push_back(a[k]); }
    for (J::BodyID id : ill) { Info& i = S.info[id.GetIndex()]; static u32 said; if (said++ < 8) WARN("physics: a body of kind %u (%.2f kg, material %u, flags %u, %.1f %.1f %.1f) was nowhere %s", (u32)kindOf(i.owner), i.mass, (u32)i.mat, (u32)i.flags, i.now.p.x, i.now.p.y, i.now.p.z, when);
        Pose g = isPlace(i.now.p) ? i.now : isPlace(i.prev.p) ? i.prev : Pose{}; i.now = i.prev = g; nb.SetLinearAndAngularVelocity(id, J::Vec3::sZero(), J::Vec3::sZero()); nb.SetPositionAndRotation(id, to(g.p), to(norm(g.q)), J::EActivation::DontActivate); nb.DeactivateBody(id); if (!(i.flags & (FCar | FWalker | FDriven))) nb.SetMotionType(id, J::EMotionType::Static, J::EActivation::DontActivate); }
}
void step() {
    if (!S.ps) return; f64 t0 = clk::now(); auto& nb = S.ps->GetBodyInterfaceNoLock();
    ev::each<Blast>([](const Blast& b) { blast(b.at, b.kg, b.by); });
    if (!stage.on) for (auto& c : land::changed()) dugIn(c.x0, c.z0, c.x1, c.z1);
    if (S.stepNo == 1) S.ps->OptimizeBroadPhase();   // everything of the mission has been put up by now
    if (S.stepNo == 1 && !stage.on) for (auto& t : trunks) if (!t.stone && !t.stump && !forest::tree(t.id).standing) treeGone(t.id);   // after a saved game
    walkersBefore(); carsBefore();
    // driven bodies: in the order of their numbers, whoever asked first; those that nobody drove stand still
    u32 n = std::min<u32>(wantN.exchange(0), (u32)wantDrive.size()); std::sort(wantDrive.begin(), wantDrive.begin() + n);
    for (u32 v : wasDriven) if (Info* i = infoOf(v); i && i->drivenAt != S.stepNo) nb.SetLinearAndAngularVelocity(bodyId(v), J::Vec3::sZero(), J::Vec3::sZero()); wasDriven.clear();
    for (u32 k = 0; k < n; k++) if (Info* i = infoOf(wantDrive[k])) { J::BodyID id = bodyId(i->id); if (dist2(i->goal.p, i->now.p) > 9) { Pose g = i->goal; setPose({i->id}, g); } else nb.MoveKinematic(id, to(i->goal.p), to(norm(i->goal.q)), Dt); wasDriven.push_back(i->id); }
    // what is awake: trunks near it, water under it, and nothing falls out of the world
    J::uint32 an = S.ps->GetNumActiveBodies(J::EBodyType::RigidBody); const J::BodyID* act = S.ps->GetActiveBodiesUnsafe(J::EBodyType::RigidBody); moved.clear(); for (u32 k = 0; k < an; k++) moved.push_back(hid(act[k])); bool woods = !trunks.empty();
    for (u32 v : moved) { J::BodyID id = bodyId(v); Info& i = S.info[id.GetIndex()]; if (i.id != v || (i.flags & FDriven)) continue; V3 p = i.now.p; auto ol = nb.GetObjectLayer(id); if (woods && ol != LSmall) needAround(p, to(nb.GetLinearVelocity(id)));
        f32 w = deep::water(p.x, p.z, p.y); if (w > p.y - 2) { J::BodyLockWrite l(S.ps->GetBodyLockInterfaceNoLock(), id); if (l.Succeeded() && l.GetBody().IsDynamic()) { f32 vol = l.GetBody().GetShape()->GetVolume(), buoy = i.mass > 0 ? clampf(vol * 1000 / i.mass, 0, 4) : 1; if (i.flags & FCar) buoy = .8f; l.GetBody().ApplyBuoyancyImpulse({p.x, w, p.z}, J::Vec3::sAxisY(), buoy, .6f, .15f, J::Vec3::sZero(), S.ps->GetGravity(), Dt); } }
        if (gn) { f32 g = groundY(p.x, p.z); if (p.y < g - 7 && !deep::below(p)) { Pose q = i.now; q.p.y = g + .4f; setPose({v}, q); nb.SetLinearAndAngularVelocity(id, J::Vec3::sZero(), J::Vec3::sZero()); } } }
    dropCells();
    u32 work = an + (u32)jlive.size() / 4; js->begin(std::min(S.helpers, work < 24 ? 0u : work < 60 ? 1u : 64u)); cure("before a step"); auto err = S.ps->Update(Dt, 1, temp, js); js->end(); cure("after a step"); if (err != J::EPhysicsUpdateError::None) { static u32 said; if (said++ < 5) WARN("physics: too much at once (%u)", (u32)err); }
    for (u32 v : lastMoved) { Info& i = S.info[bodyId(v).GetIndex()]; if (i.id == v) i.prev = i.now; }
    an = S.ps->GetNumActiveBodies(J::EBodyType::RigidBody); act = S.ps->GetActiveBodiesUnsafe(J::EBodyType::RigidBody); lastMoved.clear(); for (u32 v : moved) if (!nb.IsActive(bodyId(v))) lastMoved.push_back(v); for (u32 k = 0; k < an; k++) lastMoved.push_back(hid(act[k])); for (u32 v : lastMoved) place(v);
    jointsAfter(); carsAfter(); walkersAfter(); dollsAfter();
    u32 tn = std::min<u32>(rawN.exchange(0), MaxTouch); std::sort(raw, raw + tn, [](const Touch& a, const Touch& b) { return a.a.v != b.a.v ? a.a.v < b.a.v : a.b.v != b.b.v ? a.b.v < b.b.v : a.impulse != b.impulse ? a.impulse > b.impulse : a.at.x < b.at.x; }); S.touches.clear(); for (u32 k = 0; k < tn; k++) if (!k || raw[k].a.v != raw[k - 1].a.v || raw[k].b.v != raw[k - 1].b.v) S.touches.push_back(raw[k]);
    systemMemoryAsked = asked; S.stepNo++; f32 now = f32((clk::now() - t0) * 1e3); ms += (now - ms) * .1f;
}
}
