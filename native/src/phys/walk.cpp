// Those who walk. The player always walks through Jolt's virtual character. Everybody else takes the short way over open ground (heights and round trunks only) and changes to the character as soon as something is near.
// Each one has an upright body that others see and bump into; it is moved in the step, so walkers may walk on several threads and still give the same game every time.
#include "inside.h"
#include <Jolt/Physics/Character/CharacterVirtual.h>
#include <Jolt/Physics/Collision/CollideShape.h>
#include <Jolt/Physics/Collision/Shape/CapsuleShape.h>
#include <Jolt/Physics/Collision/Shape/RotatedTranslatedShape.h>
#include <Jolt/Physics/Collision/Shape/SphereShape.h>
#include "../land/land.h"
#include "../deep/deep.h"
namespace phys {
struct Walking { bool used = false, player = false; u16 life = 0; Id owner; f32 h = 1.8f, r = .3f, mass = 80; J::Ref<J::CharacterVirtual> ch; Body body; WalkState s; i32 closeFor = 0, fine = 0; u32 toldAt = 0; bool synced = false; f32 bodyH = 0; };
static Walking wk[MaxWalkers]; static u32 top;
static Walking* wof(Walker w) { u32 i = w.v & 0xffff; return w && i < MaxWalkers && wk[i].used && wk[i].life == w.v >> 16 ? &wk[i] : nullptr; }
static constexpr u32 Solid = 1u << LWorld | 1u << LMoving | 1u << LPeople | 1u << LPlayer | 1u << LTrunk, SolidB = 1u << BStill | 1u << BMoving | 1u << BTrunk, CloseB = 1u << BStill | 1u << BMoving;
static J::Ref<J::Shape> postShape(f32 h, f32 r) { // feet at zero. The same few sizes again and again
    struct K { i32 h, r; J::Ref<J::Shape> s; }; static std::vector<K> all; static std::atomic_flag lock = ATOMIC_FLAG_INIT; i32 a = (i32)std::lround(h * 40), b = (i32)std::lround(r * 100); while (lock.test_and_set(std::memory_order_acquire)) {} J::Ref<J::Shape> o; for (auto& k : all) if (k.h == a && k.r == b) { o = k.s; break; }
    if (!o) { h = a / 40.f; r = std::min(b / 100.f, h * .5f - .001f); f32 half = h * .5f - r; J::Ref<J::Shape> c = half > .01f ? (J::Shape*)new J::CapsuleShape(half, r) : new J::SphereShape(h * .5f); J::RotatedTranslatedShapeSettings t(J::Vec3(0, h * .5f, 0), J::Quat::sIdentity(), c); t.SetEmbedded(); o = const_cast<J::Shape*>(t.Create().Get().GetPtr()); all.push_back({a, b, o}); } lock.clear(std::memory_order_release); return o;
}
struct WalkRules final : J::CharacterContactListener {
    void OnContactPersisted(const J::CharacterVirtual* c, const J::CharacterContact& k, J::CharacterContactSettings& s) override { OnContactAdded(c, k, s); }
    void OnContactAdded(const J::CharacterVirtual* c, const J::CharacterContact& k, J::CharacterContactSettings& s) override { const Info& i = S.info[k.mBodyB.GetIndex()]; bool light = !(i.flags & FDriven) && (i.flags & FMoves) && i.mass < 18; s.mCanPushCharacter = !light && !(i.flags & FWalker); s.mCanReceiveImpulses = c->GetUserData() == 1; }   // only the player shoves by hand; the bodies of the others do it in the step
};
static WalkRules rules;
Walker walker(V3 feet, f32 height, f32 radius, f32 mass, Id owner, bool player) {
    if (!S.ps) return {}; for (u32 i = 0; i < MaxWalkers; i++) if (!wk[i].used) {
        Walking& w = wk[i]; u16 life = w.life; w = {}; w.life = life; w.used = true; w.player = player; w.owner = owner; w.h = height; w.r = radius; w.mass = mass; w.s.p = feet; w.s.ground = false; top = std::max(top, i + 1);
        J::CharacterVirtualSettings c; c.SetEmbedded(); c.mID = J::CharacterID(i + 1); c.mShape = postShape(height, radius); c.mMass = mass; c.mMaxStrength = player ? 260.f : 100.f; c.mMaxSlopeAngle = 50 * PI / 180; c.mSupportingVolume = J::Plane(J::Vec3::sAxisY(), -radius * .8f); c.mPredictiveContactDistance = .08f; c.mMaxNumHits = 64; c.mMaxCollisionIterations = player ? 5 : 3; c.mPenetrationRecoverySpeed = .7f;
        w.ch = new J::CharacterVirtual(&c, to(feet), J::Quat::sIdentity(), player ? 1 : 0, S.ps); w.ch->SetListener(&rules);
        Def d; Shape s; s.t = Shape::Capsule; s.r = radius; s.half.y = std::max(0.f, height * .5f - radius); s.at.p.y = height * .5f; d.shapes = {s}; d.driven = true; d.moves = false; d.mass = mass; d.mat = Mat::Flesh; d.owner = owner; d.at.p = feet; w.body = addTo(d, player ? LPlayer : LPeople, FWalker, (u16)i); w.bodyH = height;
        for (u32 k = 0; k < MaxBodies; k++) { const Info& f = S.info[k]; if (f.id != NONE && f.owner == owner && owner && !(f.flags & FWalker) && bi().GetObjectLayer(bodyId(f.id)) == LPeople) w.fine++; } if (w.fine) infoOf(w.body.v)->flags |= FHidden; return {i | u32(life) << 16};
    } WARN("physics: more than %u walkers", MaxWalkers); return {};
}
void preciseBody(Id owner, i32 d) { if (!owner) return; for (u32 i = 0; i < top; i++) if (wk[i].used && wk[i].owner == owner) { wk[i].fine += d; if (Info* f = infoOf(wk[i].body.v)) f->flags = wk[i].fine > 0 ? f->flags | FHidden : f->flags & u8(~FHidden); } }
void drop(Walker w) { Walking* k = wof(w); if (!k) return; drop(k->body); k->ch = nullptr; k->used = false; k->life = u16((k->life + 1) & 0x7fff); }
void walkersStart() { for (auto& k : wk) { k.ch = nullptr; k.used = false; k.life = u16((k.life + 1) & 0x7fff); } top = 0; }
const WalkState& state(Walker w) { static const WalkState none; Walking* k = wof(w); return k ? k->s : none; }
void place(Walker w, V3 feet) { Walking* k = wof(w); if (!k || !isNumber(feet.x + feet.y + feet.z)) return; k->s.p = feet; k->s.v = {}; k->s.ground = false; k->synced = false; k->closeFor = 0; setPose(k->body, {feet, {}}); }
static bool roomFor(Walking& k, const J::Shape* s) { Temp t; J::AnyHitCollisionCollector<J::CollideShapeCollector> c; J::CollideShapeSettings o; o.mBackFaceMode = J::EBackFaceMode::CollideWithBackFaces; J::Vec3 up(0, .06f, 0); J::RMat44 m = J::RMat44::sTranslation(to(k.s.p) + up + s->GetCenterOfMass()); S.ps->GetNarrowPhaseQuery().CollideShape(s, J::Vec3::sReplicate(.96f), m, o, J::Vec3::sZero(), c, BAsk(SolidB), OAsk(1u << LWorld | 1u << LMoving), NotMine(k.owner, {}, true)); return !c.HadHit(); }
bool fits(Walker w, f32 height) { Walking* k = wof(w); if (!k) return true; if (height <= k->h + .01f) return true; J::Ref<J::Shape> s = postShape(height, k->r); return roomFor(*k, s); }
void size(Walker w, f32 height) { Walking* k = wof(w); if (!k || std::abs(height - k->h) < .02f) return; J::Ref<J::Shape> s = postShape(height, k->r); if (height > k->h && !roomFor(*k, s)) return; { Temp t; k->ch->SetShape(s, 1e9f, BAsk(SolidB), OAsk(Solid), NotMine(k->owner, {}, true), {}, t); } k->h = height; k->ch->SetSupportingVolume(J::Plane(J::Vec3::sAxisY(), -std::min(k->r, height * .5f) * .8f)); }
struct Close final : J::CollideShapeBodyCollector { u32 mine; Id me; bool got = false; void AddHit(const J::BodyID& b) override { const Info& i = S.info[b.GetIndex()]; if (i.id == mine || (i.flags & (FGround | FWalker)) || (i.owner && i.owner == me)) return; got = true; ForceEarlyOut(); } };
// walkers do not block each other: who stands in somebody is moved out of him over some steps, the lighter one more. Reads only places of the last step
static V3 apart(const Walking& k) { V3 o; for (u32 i = 0; i < top; i++) { const Walking& q = wk[i]; if (!q.used || &q == &k) continue; const Info& f = S.info[bodyId(q.body.v).GetIndex()]; V3 d = k.s.p - f.now.p; f32 m = k.r + q.r; if (std::abs(d.x) >= m || std::abs(d.z) >= m || d.y > q.h || d.y < -k.h) continue; f32 l = std::sqrt(d.x * d.x + d.z * d.z); if (l >= m) continue; V3 n = l > 1e-3f ? V3{d.x / l, 0, d.z / l} : (i < u32(&k - wk) ? V3{1, 0, 0} : V3{-1, 0, 0}); o += n * ((m - l) * .5f * q.mass / (q.mass + k.mass)); } return o; }
static void land_(Walking& k) { f32 w = deep::water(k.s.p.x, k.s.p.z, k.s.p.y); k.s.water = std::max(0.f, w - k.s.p.y); }
WalkState walk(Walker wh, V3 want, bool jump, f32 dt) {
    Walking* kp = wof(wh); if (!kp || !S.ps) return {}; Walking& k = *kp; WalkState& s = k.s; dt = clampf(dt, 1e-4f, 1 / 20.f); if (!isNumber(want.x + want.y + want.z)) want = {}; f32 up_ = jump ? (want.y > 0 ? std::min(want.y, 12.f) : 3.2f) : 0; want = {want.x, 0, want.z}; f32 speed = len(want); if (speed > 20) want *= 20 / speed; V3 extra = apart(k); want += extra / dt;
    if (!k.player) { // is anything but the ground near?
        f32 m = k.r + .15f; V3 st = want * dt; J::AABox box(to(s.p + min3(st, {}) - V3{m, .45f, m}), to(s.p + max3(st, {}) + V3{m, k.h + .15f, m})); Close c; c.mine = k.body.v; c.me = k.owner; S.ps->GetBroadPhaseQuery().CollideAABox(box, c, BAsk(CloseB), OAsk(Solid)); if (c.got) k.closeFor = 12; else if (k.closeFor > 0) k.closeFor--;
        if (k.closeFor <= 0 && !deep::under(s.p + V3{0, .2f, 0})) {
            V3 from = s.p; k.synced = false; f32 g0 = groundY(s.p.x, s.p.z);
            if (s.ground && !jump) {
                V3 go = want; V3 n = groundN(s.p.x + go.x * .05f, s.p.z + go.z * .05f); if (n.y < .643f) { V3 down = norm(flat(n)); f32 up = -dot(go, down); if (up > 0) go += down * up; go += down * 2.2f; }   // steeper than 50 degrees: nobody climbs that
                s.p += go * dt; f32 y = groundY(s.p.x, s.p.z); stonesWalk(s.p, k.r, k.h, &go, y); y = std::max(y, groundY(s.p.x, s.p.z)); if (y < from.y - .45f) { s.ground = false; s.v = go; } else { s.p.y = y; s.v = {go.x, clampf((y - from.y) / dt, -8, 8), go.z}; } s.groundN = groundN(s.p.x, s.p.z);
            } else {
                if (jump && s.ground) { s.v.y = up_; s.p.y = std::max(s.p.y, g0); } s.ground = false; s.v.y -= 9.81f * dt; s.v.x = want.x; s.v.z = want.z; s.p += s.v * dt; f32 y = groundY(s.p.x, s.p.z); stonesWalk(s.p, k.r, k.h, &s.v, y); if (s.p.y <= y) { s.p.y = y; s.ground = true; s.groundN = groundN(s.p.x, s.p.z); s.v.y = 0; } }
            s.on = Mat::Earth; s.stands = {}; land_(k); drive(k.body, {s.p, {}}); return s;
        }
    }
    J::CharacterVirtual& c = *k.ch; BAsk bf(SolidB); OAsk of(Solid); NotMine nf(k.owner, {}, true); Temp t;
    if (!k.synced) { c.SetPosition(to(s.p)); c.SetLinearVelocity(to(s.v)); c.RefreshContacts(bf, of, nf, {}, t); k.synced = true; }
    c.UpdateGroundVelocity(); V3 gv = to(c.GetGroundVelocity()), v = to(c.GetLinearVelocity()); if (len2(gv) > 0) { J::BodyID b = c.GetGroundBodyID(); if (b.IsInvalid() || (S.info[b.GetIndex()].mass < 40 && bi().GetMotionType(b) == J::EMotionType::Dynamic)) gv = {}; /* a splinter that jumps under the sole carries nobody: it threw people four metres up */ gv.y = clampf(gv.y, -6, 3); } bool on = c.GetGroundState() == J::CharacterBase::EGroundState::OnGround; bool settled = v.y - gv.y < .1f; V3 nv;
    if (on && settled) { nv = gv + want; V3 n = to(c.GetGroundNormal()); if (n.y > .64f && n.y < .999f) { V3 u = norm(flat(n)); f32 up = dot(want, u); if (up < 0) nv += u * (up * (std::min(1 / (n.y * n.y), 1.6f) - 1)); } /* uphill as quick over ground as asked */ if (jump) nv.y = std::max(gv.y, 0.f) + up_; } else { nv = {want.x, v.y, want.z}; if (jump && s.ground) nv.y = up_; if (c.GetGroundState() == J::CharacterBase::EGroundState::OnSteepGround) { V3 n = to(c.GetGroundNormal()); nv.x += n.x * 4 * dt; nv.z += n.z * 4 * dt; } } nv.y -= 9.81f * dt;
    c.SetLinearVelocity(to(nv)); J::CharacterVirtual::ExtendedUpdateSettings e; e.mStickToFloorStepDown = {0, jump ? 0.f : -.42f, 0}; e.mWalkStairsStepUp = {0, k.h < 1.f ? .25f : .42f, 0}; e.mWalkStairsMinStepForward = .03f; e.mWalkStairsStepForwardTest = k.r * .5f;
    V3 from = s.p, was = s.v; c.ExtendedUpdate(dt, J::Vec3(0, -9.81f, 0), e, bf, of, nf, {}, t); V3 p = to(c.GetPosition()); if (!isNumber(p.x + p.y + p.z)) { p = from; c.SetPosition(to(p)); c.SetLinearVelocity(J::Vec3::sZero()); }
    if (S.stepNo - k.toldAt > 20 || !k.toldAt) for (auto& a : c.GetActiveContacts()) if (a.mHadCollision && a.mMotionTypeB == J::EMotionType::Dynamic && !a.mBodyB.IsInvalid()) { const Info& i = S.info[a.mBodyB.GetIndex()]; V3 n = to(a.mContactNormal); f32 in = dot(to(a.mLinearVelocity) - was, n); if (in > 1.2f && std::abs(n.y) < .8f) { k.toldAt = S.stepNo; tellTouch(std::min(i.id, k.body.v), std::max(i.id, k.body.v), to(a.mPosition), i.id < k.body.v ? n : -n, in / (1 / std::max(i.mass, .01f) + 1 / k.mass)); break; } }   // hit by something that moves
    V3 vv = to(c.GetLinearVelocity()); bool moved = trunkPush(p, k.r, k.h, &vv); f32 g = groundY(p.x, p.z); if (p.y < g - .6f && !deep::below(p) && (p.y > g - 3.f || deep::any())) { p.y = g; moved = true; vv.y = 0; }   // fell through a crack of the world
    if (moved) { c.SetPosition(to(p)); c.SetLinearVelocity(to(vv)); } s.p = p; auto gs = c.GetGroundState(); s.ground = gs == J::CharacterBase::EGroundState::OnGround; V3 real = (p - from) / dt; s.v = {real.x, s.ground ? clampf(real.y, -8, 8) : vv.y, real.z};
    s.groundN = s.ground ? to(c.GetGroundNormal()) : V3{0, 1, 0}; s.stands = {}; s.on = Mat::Earth; if (s.ground) { J::BodyID b = c.GetGroundBodyID(); if (!b.IsInvalid()) { const Info& i = S.info[b.GetIndex()]; if (i.flags & FGround) s.on = groundMat(p.x, p.z); else { s.stands = {i.id}; Mat m = Mat(bi().GetShape(b)->GetSubShapeUserData(c.GetGroundSubShapeID()) >> 32); s.on = m == Mat::None ? i.mat : m; if (i.flags & FTrunk) s.on = i.mat; } } }
    land_(k); drive(k.body, {s.p, {}}); return s;
}
void walkersBefore() { for (u32 i = 0; i < top; i++) if (wk[i].used && (wk[i].player || wk[i].closeFor > 0)) needAround(wk[i].s.p, wk[i].s.v);
    for (u32 i = 0; i < top; i++) if (wk[i].used && std::abs(wk[i].bodyH - wk[i].h) > .04f) { bi().SetShape(bodyId(wk[i].body.v), postShape(wk[i].h, wk[i].r), false, J::EActivation::DontActivate); wk[i].bodyH = wk[i].h; } }
void walkersAfter() {}
}
