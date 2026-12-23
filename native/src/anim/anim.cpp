#include "anim.h"
#include "../land/land.h"
#include "../core/log.h"
#include <algorithm>
namespace anim {
void rest(const res::Model& m, Pose2& o) { o.b.resize(m.bones.size()); for (size_t i = 0; i < o.b.size(); i++) o.b[i] = m.bones[i].rest; }
void sample(const res::Model& m, const res::Clip& c, f32 t, Pose2& o) {
    size_t n = m.bones.size(); o.b.resize(n); if (!c.frames || c.keys.size() < c.frames * n) { rest(m, o); return; } f32 f = t * c.fps; u32 last = c.frames - 1; if (c.loop) { f = std::fmod(f, (f32)c.frames); if (f < 0) f += (f32)c.frames; } else f = clampf(f, 0, (f32)last);
    u32 i = std::min((u32)f, last), j = c.loop ? (i + 1) % c.frames : std::min(i + 1, last); f32 u = f - (f32)i; const Pose *a = &c.keys[i * n], *b = &c.keys[j * n]; for (size_t k = 0; k < n; k++) o.b[k] = mix(a[k], b[k], u);
}
void blend(Pose2& a, const Pose2& b, f32 w, std::span<const f32> mask) { size_t n = std::min(a.b.size(), b.b.size()); for (size_t i = 0; i < n; i++) { f32 k = mask.empty() ? w : w * mask[i]; if (k > 0) a.b[i] = k >= 1 ? b.b[i] : mix(a.b[i], b.b[i], k); } }
void add(Pose2& a, const Pose2& b, const Pose2& ref, f32 w, std::span<const f32> mask) { size_t n = std::min({a.b.size(), b.b.size(), ref.b.size()}); for (size_t i = 0; i < n; i++) { f32 k = mask.empty() ? w : w * mask[i]; if (k == 0) continue; Quat d = b.b[i].q * conj(ref.b[i].q); a.b[i].q = nlerp({}, d, k) * a.b[i].q; a.b[i].p += (b.b[i].p - ref.b[i].p) * k; } }
void toModel(const res::Model& m, const Pose2& l, std::span<Pose> o) { size_t n = std::min({m.bones.size(), l.b.size(), o.size()}); for (size_t i = 0; i < n; i++) { i32 p = m.bones[i].parent; o[i] = p >= 0 && (size_t)p < i ? o[p] * l.b[i] : l.b[i]; } }
static M34 times(const Pose& a, const M34& b) { M34 q = toM34(a), r; for (int i = 0; i < 3; i++) { V4 x = q.r[i]; r.r[i] = b.r[0] * x.x + b.r[1] * x.y + b.r[2] * x.z; r.r[i].w += x.w; } return r; }
void toSkin(const res::Model& m, std::span<const Pose> model, std::span<M34> o) { size_t n = std::min({m.bones.size(), model.size(), o.size()}); for (size_t i = 0; i < n; i++) o[i] = times(model[i], m.bones[i].toBone); }
// turns bone b (and all below it) about its own place; to: its new model-space turn
static void turn(const res::Model& m, std::span<Pose> p, i32 b, Quat dq, V3 newPlace) { V3 old = p[b].p; size_t n = std::min(m.bones.size(), p.size()); bool below[256] = {}; below[b] = true; p[b] = {newPlace, dq * p[b].q}; for (size_t i = (size_t)b + 1; i < n && i < 256; i++) { i32 q = m.bones[i].parent; if (q >= 0 && below[q]) { below[i] = true; p[i] = {newPlace + rot(dq, p[i].p - old), dq * p[i].q}; } } }
void reach(const res::Model& m, std::span<Pose> p, i32 u, i32 l, i32 e, const Pose& goal, V3 pole, f32 w) {
    if (u < 0 || l < 0 || e < 0 || w <= 0) return; V3 A = p[u].p, B = p[l].p, C = p[e].p, T = mix(C, goal.p, w); f32 a = dist(A, B), b = dist(B, C); V3 X = T - A; f32 d = len(X); if (d < 1e-4f) return; X = X / d; d = clampf(d, std::abs(a - b) + 1e-3f, (a + b) * .9995f);
    V3 Y = pole - X * dot(pole, X); if (len2(Y) < 1e-6f) Y = (B - A) - X * dot(B - A, X); Y = norm(Y); f32 co = clampf((a * a + d * d - b * b) / (2 * a * d), -1, 1), si = std::sqrt(1 - co * co); V3 K = A + (X * co + Y * si) * a, E = A + X * d;
    turn(m, p, u, fromTo(norm(B - A), norm(K - A)), A); turn(m, p, l, fromTo(norm(p[e].p - p[l].p), norm(E - p[l].p)), p[l].p); Quat q = nlerp(p[e].q, goal.q, w); turn(m, p, e, q * conj(p[e].q), p[e].p);
}
void lookAt(const res::Model& m, std::span<Pose> p, i32 b, V3 at, f32 w, f32 maxA) { if (b < 0 || w <= 0) return; V3 f = rot(p[b].q, {0, 0, -1}), d = norm(at - p[b].p); f32 a = std::acos(clampf(dot(f, d), -1, 1)); if (a < 1e-4f) return; V3 x = cross(f, d); if (len2(x) < 1e-9f) x = {0, 1, 0}; turn(m, p, b, axisAngle(norm(x), std::min(a, maxA) * w), p[b].p); }
std::vector<f32> maskFrom(const res::Model& m, std::string_view bone, f32 soft) { std::vector<f32> r(m.bones.size(), 0); std::vector<int> deep(m.bones.size(), -1); i32 b = m.bone(bone); if (b < 0) return r; for (size_t i = (size_t)b; i < r.size(); i++) { i32 p = m.bones[i].parent; if ((i32)i == b) deep[i] = 0; else if (p >= 0 && deep[p] >= 0) deep[i] = deep[p] + 1; if (deep[i] >= 0) r[i] = soft > 0 ? clampf(f32(deep[i] + 1) / (soft + 1)) : 1; } return r; }
// ---- somebody on two legs by himself (people.cpp has its own, richer way to the same skeleton)
static f32 under(f32 x, f32 z, f32 y) { f32 g = land::height(x, z); return std::abs(g - y) < .9f ? g : y; }
void init(Body& b, u32 model) {
    const res::Model& m = res::get(model); b.model = model; rest(m, b.local); b.bones.assign(m.bones.size(), {}); b.skin.assign(m.bones.size(), {}); toModel(m, b.local, b.bones); toSkin(m, b.bones, b.skin); b.rig.reset(); b.frame = std::make_shared<Frame>(); static u32 seed; if (b.frame->makeFrom(m)) { b.rig = std::make_shared<Rig>(); b.rig->ground = under; b.rig->begin(*b.frame, ++seed); } else b.frame.reset();
}
void step(Body& b, const Pose& root, f32 dt, bool cheap) {
    if (!b.rig) return; Rig& r = *b.rig; const Walk& w = b.w; Ask& a = r.ask; V3 f = rot(root.q, {0, 0, -1}); f32 yaw = std::atan2(-f.x, -f.z); a.moveX = w.vel.x; a.moveZ = w.vel.z; a.crouch = w.crouch; a.prone = w.lie; a.lean = w.lean; a.aim = w.aim; a.hurt = std::max(w.hurtL, w.hurtR); a.badLeft = w.hurtL > w.hurtR; a.tired = w.tired; a.cold = w.cold; a.yaw = w.aimYaw; a.pitch = w.aimPitch;
    r.gun.on = w.hold == 1 || w.hold == 2; r.gun.pistol = w.hold == 1; a.sit = w.hold == 6 || w.hold == 7; a.seat = w.hold == 6 ? .46f : 0; r.act(Do::Radio, w.hold == 3, -1); r.act(Do::HandsUp, w.hold == 4); r.act(Do::Carry, w.hold == 5); r.update(dt, root.p, yaw, cheap ? 0 : 2); const res::Model& m = res::get(b.model);
    for (int i = 0; i < BONES; i++) b.bones[i] = {r.wp[i], r.wq[i]}; toSkin(m, b.bones, b.skin); b.shown = w; b.footL = r.wp[TOE_L]; b.footR = r.wp[TOE_R]; b.footLDown = r.landed[0]; b.footRDown = r.landed[1];
}
void act(Body& b, std::string_view what, f32, f32) { if (b.rig) b.rig->act(doOf(what), 1); } bool acting(const Body& b) { if (b.rig) for (auto& w : b.rig->work) if (w.what != Do::None) return true; return false; }
void hold(Body& b, const Pose& r, const Pose& l, f32 k) { if (!b.rig) return; const Pose* g[2] = {&l, &r}; for (int s = 0; s < 2; s++) { auto& f = b.rig->far[s]; f.on = k > 0 || f.on; f.to = k; f.w = g[s]->p; f.d = rot(g[s]->q, {0, 0, -1}); f.n = rot(g[s]->q, {0, -1, 0}); f.f = Grip::Grip; } }
}
