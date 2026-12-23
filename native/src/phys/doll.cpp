// Bodies without a will: a skeleton becomes ten to fifteen posts with joints that bend as far as real ones do. All limits come from the skeleton at REST, so somebody who falls in mid-stride has the same joints as somebody who stands.
#include "inside.h"
#include "../render/res.h"
#include <Jolt/Physics/Collision/GroupFilter.h>
#include <Jolt/Physics/Constraints/HingeConstraint.h>
#include <Jolt/Physics/Constraints/SwingTwistConstraint.h>
#include <Jolt/Physics/Collision/Shape/Shape.h>
namespace phys {
static constexpr u32 MaxParts = 20, MaxBones = 200;
struct DPart { Body body; i32 bone = -1, parent = -1; Pose boneInBody; };
struct DollX { bool used = false; u16 life = 0; Id owner; u32 parts = 0, bones = 0; DPart part[MaxParts]; i16 of[MaxBones]; Pose rel[MaxBones] /* bone in the frame of its part's bone */; Pose rootInHip; J::Ref<J::TwoBodyConstraint> joint[MaxParts]; u32 apart[MaxParts] /* bits: these never touch each other */; };
static DollX dl[MaxDolls]; static u32 nextDoll;
struct Selves final : J::GroupFilter { bool CanCollide(const J::CollisionGroup& a, const J::CollisionGroup& b) const override { if (a.GetGroupID() != b.GetGroupID()) return true; u32 d = a.GetGroupID() % MaxDolls, i = a.GetSubGroupID(), k = b.GetSubGroupID(); return i < MaxParts && k < MaxParts && !(dl[d].apart[i] >> k & 1); } };
static J::Ref<Selves> selves;
static DollX* dof(Doll d) { u32 i = d.v & 0xffff; return d && i < MaxDolls && dl[i].used && dl[i].life == d.v >> 16 ? &dl[i] : nullptr; }
enum Sort : u8 { None_, Hip, Spine, Head, UpperArm, LowerArm, Hand, Thigh, Shin, Foot, Other };
static bool has(std::string_view s, std::initializer_list<const char*> w) { for (auto* x : w) if (s.find(x) != s.npos) return true; return false; }
static Sort sortOf(std::string_view name) {
    std::string s; for (char c : name) s += (char)tolower((unsigned char)c);
    if (has(s, {"finger", "thumb", "index", "middle", "ring", "pinky", "eye", "jaw", "toe", "ball", "twist", "roll", "end", "tip", "weapon", "ik", "pole", "lip", "brow", "tongue"})) return None_;
    if (has(s, {"fore", "lowerarm", "lower_arm", "elbow"})) return LowerArm; if (has(s, {"upperarm", "upper_arm", "uparm"})) return UpperArm; if (has(s, {"shoulder", "clav", "collar"})) return None_; if (has(s, {"hand", "wrist"})) return Hand; if (has(s, {"arm"})) return UpperArm;
    if (has(s, {"upleg", "upperleg", "upper_leg", "thigh"})) return Thigh; if (has(s, {"shin", "calf", "lowerleg", "lower_leg", "knee"})) return Shin; if (has(s, {"foot", "ankle"})) return Foot; if (has(s, {"leg"})) return Shin;
    if (has(s, {"pelvis", "hips", "hip"})) return Hip; if (has(s, {"head", "skull"})) return Head; if (has(s, {"spine", "chest", "torso", "abdomen", "trunk"})) return Spine; return None_;
}
static f32 segGap(V3 a, V3 b, V3 c, V3 d) { f32 m = 1e9f; for (int i = 0; i <= 6; i++) { V3 p = mix(a, b, i / 6.f); m = std::min(m, dist(p, mix(c, d, alongSegment(p, c, d)))); p = mix(c, d, i / 6.f); m = std::min(m, dist(p, mix(a, b, alongSegment(p, a, b)))); } return m; }
Doll doll(std::span<const DollBone> sk, const Pose& root, std::span<const Pose> bones, V3 vel, Id owner, f32 mass) {
    u32 n = (u32)std::min<size_t>({sk.size(), bones.size(), MaxBones}); if (!S.ps || n < 2) return {}; if (!selves) selves = new Selves;
    u32 at = NONE; for (u32 k = 0; k < MaxDolls; k++) { u32 i = (nextDoll + k) % MaxDolls; if (!dl[i].used) { at = i; break; } } if (at == NONE) { at = nextDoll % MaxDolls; drop(Doll{at | u32(dl[at].life) << 16}); } nextDoll = at + 1;
    DollX& d = dl[at]; u16 life = d.life; d = {}; d.life = life; d.used = true; d.owner = owner; d.bones = n; for (auto& x : d.of) x = -1;
    // the skeleton at rest, in model space
    static thread_local Pose rest[MaxBones]; static thread_local Sort so[MaxBones]; for (u32 i = 0; i < n; i++) { i32 p = sk[i].parent; rest[i] = p >= 0 && p < (i32)i ? rest[p] * sk[i].rest : sk[i].rest; so[i] = sortOf(sk[i].name); }
    bool named = false; { u32 c = 0; for (u32 i = 0; i < n; i++) c += so[i] == Thigh || so[i] == Shin || so[i] == UpperArm; named = c >= 3; }
    auto childOf = [&](u32 b, f32& l) { i32 best = -1; l = 0; for (u32 i = b + 1; i < n; i++) if (sk[i].parent == (i32)b) { f32 q = dist(rest[i].p, rest[b].p) + (so[i] != None_ && so[i] != Other ? 1.f : 0.f); if (q > l) { l = q; best = (i32)i; } } if (best >= 0) l = dist(rest[best].p, rest[b].p); return best; };
    if (!named) for (u32 i = 0; i < n; i++) { f32 l; childOf(i, l); so[i] = l > .09f ? Other : None_; }
    // which bones become posts
    i32 hip = -1; for (u32 i = 0; i < n && hip < 0; i++) if (so[i] == Hip) hip = (i32)i; if (hip < 0) hip = 0; so[hip] = Hip; i32 chest = -1; for (u32 i = 0; i < n; i++) if (so[i] == Spine) { if (chest < 0) chest = (i32)i; }
    // of the spine take one bone: the one the arms hang on is reached through it; halfway up is best
    { std::vector<u32>* none = nullptr; (void)none; u32 c = 0; for (u32 i = 0; i < n; i++) c += so[i] == Spine; u32 want = c > 1 ? 1 : 0, k = 0; for (u32 i = 0; i < n; i++) if (so[i] == Spine) { if (k++ != want) so[i] = None_; else chest = (i32)i; } }
    V3 right{1, 0, 0}, fwd{0, 0, -1}; { V3 l{}, r{}; int a = 0, b = 0; for (u32 i = 0; i < n; i++) if (so[i] == Thigh || so[i] == UpperArm) { std::string_view s = sk[i].name; bool R = s.find("ight") != s.npos || s.find("RIGHT") != s.npos || s.ends_with("R") || s.ends_with("_r") || s.ends_with(".r") || s.starts_with("R_") || s.starts_with("r_"); if (R) r += rest[i].p, a++; else l += rest[i].p, b++; } if (a && b) { V3 q = flat(r / f32(a) - l / f32(b)); if (len(q) > .02f) right = norm(q), fwd = cross({0, 1, 0}, right); } }
    static thread_local V3 A[MaxParts], Bq[MaxParts]; static thread_local f32 rad[MaxParts]; f32 height = 0; { f32 lo = 1e9f, hi = -1e9f; for (u32 i = 0; i < n; i++) lo = std::min(lo, rest[i].p.y), hi = std::max(hi, rest[i].p.y); height = std::max(.3f, hi - lo); } f32 k = height / 1.7f;
    J::CollisionGroup g(selves, at + MaxDolls * (life % 1000u), 0); f32 sum = 0; static constexpr f32 share[] = {0, .2f, .3f, .08f, .028f, .022f, 0, .1f, .05f, .015f, .06f}, width[] = {0, .13f, .14f, .1f, .05f, .042f, .04f, .075f, .055f, .045f, .05f};
    static thread_local Def defs[MaxParts]; static thread_local Quat turn[MaxParts];
    for (u32 i = 0; i < n && d.parts < MaxParts; i++) {
        if (so[i] == None_ || so[i] == Hand) continue; i32 up = sk[i].parent; while (up >= 0 && d.of[up] < 0) up = sk[up].parent; if (d.parts == 0 && (i32)i != hip && (i32)i > hip) continue; if ((i32)i < hip) continue; if (d.parts && up < 0) continue;
        u32 p = d.parts++; DPart& x = d.part[p]; x.bone = (i32)i; x.parent = up >= 0 ? d.of[up] : -1; d.of[i] = (i16)p; f32 r = width[so[i]] * k; f32 l; i32 c = childOf(i, l); V3 a = rest[i].p, b = c >= 0 ? rest[c].p : a;
        switch (so[i]) {
        case Hip: { a = rest[i].p - right * (.07f * k); b = rest[i].p + right * (.07f * k); break; }
        case Spine: { V3 topmost = a + V3{0, .38f * k, 0}; for (u32 j = 0; j < n; j++) if (so[j] == UpperArm) topmost.y = std::max(topmost.y, rest[j].p.y - .02f * k); b = V3{a.x, topmost.y - r * .8f, a.z}; a.y += r * .3f; break; }
        case Head: { a = rest[i].p + V3{0, .04f * k, 0}; b = rest[i].p + V3{0, .13f * k, 0}; break; }
        case LowerArm: { if (c >= 0) b = b + norm(b - a) * (.09f * k); else b = a + V3{0, -.3f * k, 0}; break; }
        case Foot: { b = a + fwd * (.13f * k) + V3{0, -.035f * k, 0}; a = a - fwd * (.03f * k) + V3{0, -.03f * k, 0}; break; }
        default: if (c < 0 || l < .04f) b = a + V3{0, -.12f * k, 0}; }
        A[p] = a; Bq[p] = b; rad[p] = r; V3 mid = (a + b) * .5f; f32 h = dist(a, b) * .5f; Quat q = fromTo({0, 1, 0}, norm(b - a)); Pose inBone = inverse(rest[i]) * Pose{mid, q}; Def& f = defs[p]; f = {}; Shape s; s.t = Shape::Capsule; s.r = r; s.half.y = std::max(.01f, h - (so[i] == Hip || so[i] == Spine || so[i] == Head ? 0 : r * .5f)); f.shapes = {s}; f.at = root * (bones[i] * inBone); f.mass = share[so[i]]; sum += f.mass; f.mat = Mat::Flesh; f.owner = owner; f.vel = vel; f.friction = .75f; f.damp = .08f; x.boneInBody = inverse(inBone); turn[p] = {};
    }
    if (d.parts < 2) { d.used = false; return {}; }
    for (u32 p = 0; p < d.parts; p++) { d.apart[p] = 1u << p; } for (u32 p = 0; p < d.parts; p++) for (u32 q = 0; q < p; q++) { bool kin = d.part[p].parent == (i32)q || (d.part[p].parent >= 0 && d.part[p].parent == d.part[q].parent); V3 a0 = defs[p].at * V3{0, defs[p].shapes[0].half.y, 0}, a1 = defs[p].at * V3{0, -defs[p].shapes[0].half.y, 0}, b0 = defs[q].at * V3{0, defs[q].shapes[0].half.y, 0}, b1 = defs[q].at * V3{0, -defs[q].shapes[0].half.y, 0}; if (kin || segGap(a0, a1, b0, b1) < (rad[p] + rad[q]) * 1.02f) d.apart[p] |= 1u << q, d.apart[q] |= 1u << p; }
    for (u32 p = 0; p < d.parts; p++) { defs[p].mass *= mass / sum; g.SetSubGroupID(p); defs[p].shapes[0].at = {}; d.part[p].body = addTo(defs[p], LDoll, FDoll, u16(at), &g); if (Info* f = infoOf(d.part[p].body.v)) f->bone = (u32)d.part[p].bone; }
    // joints: frames taken at rest, written down in each body's own space
    for (u32 p = 1; p < d.parts; p++) {
        i32 up = d.part[p].parent; if (up < 0 || !d.part[p].body || !d.part[up].body) continue; u32 b = (u32)d.part[p].bone; Sort s = so[b]; auto inBody = [&](u32 part) { return inverse(rest[d.part[part].bone] * inverse(d.part[part].boneInBody)); }; Pose ia = inBody((u32)up), ib = inBody(p); V3 pin = rest[b].p; V3 dir = norm(Bq[p] - A[p], {0, -1, 0});
        J::BodyID ids[2] = {J::BodyID(d.part[up].body.v), J::BodyID(d.part[p].body.v)}; J::BodyLockMultiWrite l(S.ps->GetBodyLockInterface(), ids, 2); J::TwoBodyConstraint* c;
        if (s == Shin || s == LowerArm) { V3 updir = norm(Bq[up] - A[up], {0, -1, 0}); V3 bendTo = s == Shin ? -fwd : fwd; V3 ax = norm(cross(updir, bendTo), right); f32 bent = std::asin(clampf(dot(cross(updir, dir), ax), -1, 1)); V3 nn = norm(cross(ax, V3{.37f, .61f, .23f}));
            J::HingeConstraintSettings h; h.SetEmbedded(); h.mSpace = J::EConstraintSpace::LocalToBodyCOM; h.mPoint1 = to(ia * pin); h.mPoint2 = to(ib * pin); h.mHingeAxis1 = to(rot(ia.q, ax)); h.mHingeAxis2 = to(rot(ib.q, ax)); h.mNormalAxis1 = to(rot(ia.q, nn)); h.mNormalAxis2 = to(rot(ib.q, nn)); h.mLimitsMin = clampf(-bent - .02f, -PI, 0); h.mLimitsMax = clampf((s == Shin ? 2.4f : 2.5f) - bent, 0, PI); h.mMaxFrictionTorque = 3 * k * k; c = h.Create(*l.GetBody(0), *l.GetBody(1));
        } else {
            V3 mid = dir; f32 wide = .35f, side = .35f, tw = .3f; switch (s) { case UpperArm: { V3 out = norm(flat(rest[b].p - rest[hip].p), right); mid = norm(V3{0, -.75f, 0} + out * .55f + fwd * .45f); wide = 1.45f; side = 1.45f; tw = .9f; break; } case Thigh: mid = norm(V3{0, -1, 0} + fwd * .55f); wide = 1.05f; side = .6f; tw = .45f; break; case Head: wide = .7f; side = .6f; tw = .9f; break; case Spine: wide = .55f; side = .4f; tw = .5f; break; case Foot: wide = .55f; side = .3f; tw = .25f; break; default: wide = side = .8f; tw = .6f; }
            // the twist axis of the upper body points to the middle of the cone, that of the lower one along the limb
            V3 pl = norm(cross(mid, std::abs(dot(mid, fwd)) > .85f ? V3{0, 1, 0} : fwd)); Quat q = fromTo(mid, dir); V3 pl2 = rot(q, pl); J::SwingTwistConstraintSettings t; t.SetEmbedded(); t.mSpace = J::EConstraintSpace::LocalToBodyCOM; t.mPosition1 = to(ia * pin); t.mPosition2 = to(ib * pin); t.mTwistAxis1 = to(rot(ia.q, mid)); t.mTwistAxis2 = to(rot(ib.q, dir)); t.mPlaneAxis1 = to(rot(ia.q, pl)); t.mPlaneAxis2 = to(rot(ib.q, pl2)); t.mPlaneHalfConeAngle = side; t.mNormalHalfConeAngle = wide; t.mTwistMinAngle = -tw; t.mTwistMaxAngle = tw; t.mMaxFrictionTorque = (s == Spine ? 8.f : 3.f) * k * k; c = t.Create(*l.GetBody(0), *l.GetBody(1)); }
        d.joint[p] = c; S.ps->AddConstraint(c);
    }
    // every other bone goes with its nearest post
    for (u32 i = 0; i < n; i++) { i32 a = (i32)i; while (a >= 0 && d.of[a] < 0) a = sk[a].parent; if (a < 0) a = d.part[0].bone; i16 p = d.of[a]; if (d.of[i] < 0) d.rel[i] = inverse(bones[a]) * bones[i], d.of[i] = i16(-2 - p); else d.rel[i] = {}; } d.rootInHip = inverse(bones[d.part[0].bone]);
    return {at | u32(life) << 16};
}
Doll doll(u32 model, const Pose& root, std::span<const Pose> bones, V3 vel, Id owner) { const res::Model& m = res::get(model); static thread_local std::vector<DollBone> s; s.clear(); for (auto& b : m.bones) s.push_back({b.name, b.parent, b.rest}); return doll(s, root, bones, vel, owner, 80); }
void drop(Doll h) { DollX* d = dof(h); if (!d) return; for (u32 p = 0; p < d->parts; p++) if (d->joint[p]) { S.ps->RemoveConstraint(d->joint[p]); d->joint[p] = nullptr; } for (u32 p = 0; p < d->parts; p++) if (d->part[p].body) drop(d->part[p].body); d->used = false; d->life = u16((d->life + 1) & 0x7fff); }
void read(Doll h, Pose& root, std::span<Pose> bones) { DollX* d = dof(h); if (!d) return; static thread_local Pose w[MaxParts]; for (u32 p = 0; p < d->parts; p++) w[p] = shown(d->part[p].body) * d->part[p].boneInBody; root = w[0] * d->rootInHip; Pose in = inverse(root); u32 n = (u32)std::min<size_t>(bones.size(), d->bones); for (u32 i = 0; i < n; i++) { i32 p = d->of[i] >= 0 ? d->of[i] : -2 - d->of[i]; bones[i] = in * w[p] * d->rel[i]; } }
static u32 partAt(const DollX& d, i32 bone) { if (bone < 0 || bone >= (i32)d.bones) return 0; i32 p = d.of[bone]; return (u32)(p >= 0 ? p : -2 - p); }
void push(Doll h, i32 bone, V3 j, V3 at) { if (DollX* d = dof(h)) push(d->part[partAt(*d, bone)].body, j, at); } Body part(Doll h, i32 bone) { DollX* d = dof(h); return d ? d->part[partAt(*d, bone)].body : Body{}; }
void dollsStart() { for (auto& d : dl) { for (auto& j : d.joint) if (j && S.ps) { S.ps->RemoveConstraint(j); j = nullptr; } d.used = false; d.life = u16((d.life + 1) & 0x7fff); } nextDoll = 0; } void dollsAfter() {}
}
