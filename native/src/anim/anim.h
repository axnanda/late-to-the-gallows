// Moving skeletons: clips, blending by layers, limbs that reach (IK), looking, feet on the ground. No drawing here. Works on arrays, runs on jobs.
#pragma once
#include "../core/math.h"
#include "../render/res.h"
#include "rig.h"
#include <memory>
namespace anim {
struct Pose2 { std::vector<Pose> b; };                                 // parent space, one per bone
void rest(const res::Model& m, Pose2& out); void sample(const res::Model& m, const res::Clip& c, f32 t, Pose2& out); void blend(Pose2& a, const Pose2& b, f32 w, std::span<const f32> mask = {}); void add(Pose2& a, const Pose2& b, const Pose2& ref, f32 w, std::span<const f32> mask = {});
void toModel(const res::Model& m, const Pose2& local, std::span<Pose> out); void toSkin(const res::Model& m, std::span<const Pose> model, std::span<M34> out);
void reach(const res::Model& m, std::span<Pose> model, i32 upper, i32 lower, i32 end, const Pose& goal, V3 pole, f32 weight = 1);   // two bones: arms, legs. Children follow
void lookAt(const res::Model& m, std::span<Pose> model, i32 bone, V3 at, f32 weight, f32 maxAngle);
struct Spring { V3 x, v; void step(V3 goal, f32 hz, f32 damp, f32 dt) { f32 w = TAU * hz; V3 a = (goal - x) * (w * w) - v * (2 * damp * w); v += a * dt; x += v * dt; } };
std::vector<f32> maskFrom(const res::Model& m, std::string_view bone, f32 soft = 0);   // 1 for this bone and all below
// Somebody on two legs: give speed and stance, get a pose. People, the player's body, two-legged robots.
struct Walk { f32 phase = 0, crouch = 0, lie = 0, lean = 0, aim = 0, hurtL = 0, hurtR = 0, tired = 0, cold = 0; V3 vel /* in body space */; f32 turn = 0; f32 aimYaw = 0, aimPitch = 0; u8 hold = 0 /* 0 nothing, 1 pistol, 2 rifle, 3 radio at the mouth, 4 hands up, 5 carrying, 6 sitting, 7 driving */; };
struct Body { std::shared_ptr<Rig> rig /* people: 57 bones; none for other models */; std::shared_ptr<Frame> frame; u32 model = 0; Walk w, shown; Pose2 local; std::vector<Pose> bones /* model space */; std::vector<M34> skin; V3 footL, footR; bool footLDown = false, footRDown = false /* true in the step it lands: sound, print */; };
void init(Body& b, u32 model); void step(Body& b, const Pose& root, f32 dt, bool cheap); void act(Body& b, std::string_view clip, f32 fade = .15f, f32 speed = 1); bool acting(const Body& b); void hold(Body& b, const Pose& gripR, const Pose& gripL, f32 weight);
}
