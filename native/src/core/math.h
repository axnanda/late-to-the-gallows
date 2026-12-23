// Vectors, quaternions, matrices. Metres, seconds, kilograms, radians. Right-handed, Y up, a camera looks along its -Z (as in the first version of the game, so all its data fits).
// Matrices are stored column by column and used with column vectors: p' = M * p. HLSL reads them unchanged with mul(M, p).
#pragma once
#include "types.h"
#include <cmath>
#include <cstring>
#include <algorithm>
constexpr f32 PI = 3.14159265358979f, TAU = 6.28318530717959f;
struct V2 { f32 x = 0, y = 0; };
struct V3 { f32 x = 0, y = 0, z = 0; f32& operator[](int i) { return (&x)[i]; } f32 operator[](int i) const { return (&x)[i]; } };
struct V4 { f32 x = 0, y = 0, z = 0, w = 0; constexpr V3 xyz() const { return {x, y, z}; } };
struct Quat { f32 x = 0, y = 0, z = 0, w = 1; };
struct M4 { V4 c[4] = {{1, 0, 0, 0}, {0, 1, 0, 0}, {0, 0, 1, 0}, {0, 0, 0, 1}}; };
struct M34 { V4 r[3] = {{1, 0, 0, 0}, {0, 1, 0, 0}, {0, 0, 1, 0}}; }; // three ROWS: what instances carry to the graphics chip (48 bytes)
struct U2 { u32 x = 0, y = 0; }; struct U4 { u32 x = 0, y = 0, z = 0, w = 0; };

inline constexpr f32 sq(f32 x) { return x * x; }
inline constexpr f32 clampf(f32 x, f32 a = 0, f32 b = 1) { return x < a ? a : x > b ? b : x; }
inline constexpr f32 mix(f32 a, f32 b, f32 t) { return a + (b - a) * t; }
inline bool isNumber(f32 x) { u32 b; memcpy(&b, &x, 4); return (b & 0x7f800000u) != 0x7f800000u; }   // by its bits: with /fp:fast the usual question may be answered "yes" without looking
inline f32 smooth(f32 a, f32 b, f32 x) { f32 t = clampf((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline f32 remap(f32 x, f32 a, f32 b, f32 c, f32 d) { return c + (d - c) * clampf((x - a) / (b - a)); }
inline f32 toward(f32 x, f32 goal, f32 step) { return x < goal ? std::min(x + step, goal) : std::max(x - step, goal); }
inline f32 ease(f32 x, f32 goal, f32 rate, f32 dt) { return goal + (x - goal) * std::exp(-rate * dt); } // the same at every frame rate
inline f32 wrapAngle(f32 a) { a = std::fmod(a + PI, TAU); return a < 0 ? a + PI : a - PI; }

inline constexpr V2 operator+(V2 a, V2 b) { return {a.x + b.x, a.y + b.y}; }
inline constexpr V2 operator-(V2 a, V2 b) { return {a.x - b.x, a.y - b.y}; }
inline constexpr V2 operator*(V2 a, f32 s) { return {a.x * s, a.y * s}; }
inline constexpr f32 dot(V2 a, V2 b) { return a.x * b.x + a.y * b.y; }
inline f32 len(V2 a) { return std::sqrt(dot(a, a)); }
inline constexpr V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline constexpr V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline constexpr V3 operator-(V3 a) { return {-a.x, -a.y, -a.z}; }
inline constexpr V3 operator*(V3 a, f32 s) { return {a.x * s, a.y * s, a.z * s}; }
inline constexpr V3 operator*(f32 s, V3 a) { return a * s; }
inline constexpr V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline constexpr V3 operator/(V3 a, f32 s) { return a * (1 / s); }
inline V3& operator+=(V3& a, V3 b) { return a = a + b; } inline V3& operator-=(V3& a, V3 b) { return a = a - b; } inline V3& operator*=(V3& a, f32 s) { return a = a * s; }
inline constexpr bool operator==(V3 a, V3 b) { return a.x == b.x && a.y == b.y && a.z == b.z; }
inline constexpr f32 dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline constexpr V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline constexpr f32 len2(V3 a) { return dot(a, a); }
inline f32 len(V3 a) { return std::sqrt(dot(a, a)); }
inline f32 dist(V3 a, V3 b) { return len(a - b); } inline constexpr f32 dist2(V3 a, V3 b) { return len2(a - b); }
inline V3 norm(V3 a, V3 other = {0, 1, 0}) { f32 l = len(a); return l > 1e-9f ? a * (1 / l) : other; }
inline constexpr V3 mix(V3 a, V3 b, f32 t) { return a + (b - a) * t; }
inline V3 min3(V3 a, V3 b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
inline V3 max3(V3 a, V3 b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }
inline constexpr V3 flat(V3 a) { return {a.x, 0, a.z}; }
inline V3 ease(V3 x, V3 goal, f32 rate, f32 dt) { return goal + (x - goal) * std::exp(-rate * dt); }
inline constexpr V4 v4(V3 a, f32 w) { return {a.x, a.y, a.z, w}; }
inline constexpr V4 operator+(V4 a, V4 b) { return {a.x + b.x, a.y + b.y, a.z + b.z, a.w + b.w}; }
inline constexpr V4 operator-(V4 a, V4 b) { return {a.x - b.x, a.y - b.y, a.z - b.z, a.w - b.w}; }
inline constexpr V4 operator*(V4 a, f32 s) { return {a.x * s, a.y * s, a.z * s, a.w * s}; }
inline constexpr f32 dot(V4 a, V4 b) { return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; }
// any two directions square to n
inline void frameOf(V3 n, V3& t, V3& b) { f32 s = n.z >= 0 ? 1.f : -1.f, a = -1 / (s + n.z), c = n.x * n.y * a; t = {1 + s * n.x * n.x * a, s * c, -s * n.x}; b = {c, s + n.y * n.y * a, -n.y}; }

inline constexpr Quat operator*(Quat a, Quat b) { return {a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z}; }
inline constexpr Quat conj(Quat q) { return {-q.x, -q.y, -q.z, q.w}; }
inline constexpr V3 rot(Quat q, V3 v) { V3 u{q.x, q.y, q.z}, t = cross(u, v) * 2; return v + t * q.w + cross(u, t); }
inline constexpr f32 dot(Quat a, Quat b) { return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; }
inline Quat norm(Quat q) { f32 l = std::sqrt(dot(q, q)); if (l < 1e-9f) return {}; l = 1 / l; return {q.x * l, q.y * l, q.z * l, q.w * l}; }
inline Quat axisAngle(V3 axis, f32 a) { f32 s = std::sin(a * .5f); return {axis.x * s, axis.y * s, axis.z * s, std::cos(a * .5f)}; }
inline Quat yawPitchRoll(f32 yaw, f32 pitch, f32 roll = 0) { return axisAngle({0, 1, 0}, yaw) * axisAngle({1, 0, 0}, pitch) * axisAngle({0, 0, 1}, roll); }
inline Quat nlerp(Quat a, Quat b, f32 t) { f32 s = dot(a, b) < 0 ? -t : t, k = 1 - t; return norm(Quat{a.x * k + b.x * s, a.y * k + b.y * s, a.z * k + b.z * s, a.w * k + b.w * s}); }
inline Quat slerp(Quat a, Quat b, f32 t) { f32 d = dot(a, b); if (d < 0) { b = {-b.x, -b.y, -b.z, -b.w}; d = -d; } if (d > .9995f) return nlerp(a, b, t); f32 o = std::acos(d), s = 1 / std::sin(o), p = std::sin((1 - t) * o) * s, q = std::sin(t * o) * s; return {a.x * p + b.x * q, a.y * p + b.y * q, a.z * p + b.z * q, a.w * p + b.w * q}; }
inline Quat fromTo(V3 a, V3 b) { f32 d = dot(a, b); if (d < -.99999f) { V3 t, s; frameOf(a, t, s); return {t.x, t.y, t.z, 0}; } V3 c = cross(a, b); return norm(Quat{c.x, c.y, c.z, 1 + d}); }
inline Quat fromAxes(V3 x, V3 y, V3 z) { // columns of a turning matrix
    f32 t = x.x + y.y + z.z; if (t > 0) { f32 s = std::sqrt(t + 1) * 2; return {(y.z - z.y) / s, (z.x - x.z) / s, (x.y - y.x) / s, .25f * s}; }
    if (x.x > y.y && x.x > z.z) { f32 s = std::sqrt(1 + x.x - y.y - z.z) * 2; return {.25f * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s}; }
    if (y.y > z.z) { f32 s = std::sqrt(1 + y.y - x.x - z.z) * 2; return {(y.x + x.y) / s, .25f * s, (z.y + y.z) / s, (z.x - x.z) / s}; }
    f32 s = std::sqrt(1 + z.z - x.x - y.y) * 2; return {(z.x + x.z) / s, (z.y + y.z) / s, .25f * s, (x.y - y.x) / s};
}
inline Quat lookAlong(V3 dir, V3 up = {0, 1, 0}) { V3 z = norm(-dir), x = norm(cross(up, z), {1, 0, 0}); return fromAxes(x, cross(z, x), z); } // -Z points along dir

struct Pose { V3 p; Quat q; };                                   // place and turn, no size
inline V3 operator*(const Pose& a, V3 v) { return a.p + rot(a.q, v); }
inline Pose operator*(const Pose& a, const Pose& b) { return {a * b.p, a.q * b.q}; }
inline Pose inverse(const Pose& a) { Quat q = conj(a.q); return {rot(q, -a.p), q}; }
inline Pose mix(const Pose& a, const Pose& b, f32 t) { return {mix(a.p, b.p, t), nlerp(a.q, b.q, t)}; }

inline constexpr V4 operator*(const M4& m, V4 v) { return m.c[0] * v.x + m.c[1] * v.y + m.c[2] * v.z + m.c[3] * v.w; }
inline constexpr M4 operator*(const M4& a, const M4& b) { M4 r; for (int i = 0; i < 4; i++) r.c[i] = a * b.c[i]; return r; }
inline constexpr V3 point(const M4& m, V3 p) { return (m * v4(p, 1)).xyz(); }
inline M4 toM4(const Pose& a, V3 s = {1, 1, 1}) { return {{v4(rot(a.q, {1, 0, 0}) * s.x, 0), v4(rot(a.q, {0, 1, 0}) * s.y, 0), v4(rot(a.q, {0, 0, 1}) * s.z, 0), v4(a.p, 1)}}; }
inline M34 toM34(const M4& m) { M34 r; r.r[0] = {m.c[0].x, m.c[1].x, m.c[2].x, m.c[3].x}; r.r[1] = {m.c[0].y, m.c[1].y, m.c[2].y, m.c[3].y}; r.r[2] = {m.c[0].z, m.c[1].z, m.c[2].z, m.c[3].z}; return r; }
inline M34 toM34(const Pose& a, V3 s = {1, 1, 1}) { return toM34(toM4(a, s)); }
inline M4 transpose(const M4& m) { return {{{m.c[0].x, m.c[1].x, m.c[2].x, m.c[3].x}, {m.c[0].y, m.c[1].y, m.c[2].y, m.c[3].y}, {m.c[0].z, m.c[1].z, m.c[2].z, m.c[3].z}, {m.c[0].w, m.c[1].w, m.c[2].w, m.c[3].w}}}; }
M4 inverse(const M4& m);                                         // any matrix that has one
inline M4 viewOf(const Pose& cam) { return toM4(inverse(cam)); }
// Depth is REVERSED everywhere: 1 at the near plane, 0 at infinity (and at the far plane of the boxed one). Clear to 0, test GREATER_EQUAL.
inline M4 perspective(f32 fovY, f32 aspect, f32 zNear) { f32 f = 1 / std::tan(fovY * .5f); return {{{f / aspect, 0, 0, 0}, {0, f, 0, 0}, {0, 0, 0, -1}, {0, 0, zNear, 0}}}; }
inline M4 ortho(f32 halfW, f32 halfH, f32 zNear, f32 zFar) { f32 d = 1 / (zFar - zNear); return {{{1 / halfW, 0, 0, 0}, {0, 1 / halfH, 0, 0}, {0, 0, d, 0}, {0, 0, zFar * d, 1}}}; }

struct Box { V3 lo{1e30f, 1e30f, 1e30f}, hi{-1e30f, -1e30f, -1e30f}; void add(V3 p) { lo = min3(lo, p); hi = max3(hi, p); } V3 mid() const { return (lo + hi) * .5f; } V3 half() const { return (hi - lo) * .5f; } bool has(V3 p) const { return p.x >= lo.x && p.y >= lo.y && p.z >= lo.z && p.x <= hi.x && p.y <= hi.y && p.z <= hi.z; } };
struct Sphere { V3 p; f32 r = 0; };
// Six planes, inside where dot(n, p) + w >= 0. The far plane of an endless view never cuts.
struct Frustum { V4 p[6]; bool sees(const Sphere& s) const { for (auto& q : p) if (dot(q.xyz(), s.p) + q.w < -s.r) return false; return true; } };
Frustum frustumOf(const M4& viewProj);
// nearest point of a segment to a point, 0..1
inline bool isPlace(V3 p) { return isNumber(p.x) && isNumber(p.y) && isNumber(p.z); }
inline f32 alongSegment(V3 p, V3 a, V3 b) { V3 d = b - a; f32 l = len2(d); return l > 1e-12f ? clampf(dot(p - a, d) / l) : 0; }
u16 toHalf(f32 x); f32 fromHalf(u16 h);
