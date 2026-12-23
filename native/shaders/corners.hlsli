// Shared by light_corners and light_near: what lies round a point, as 32 bits of a half circle (O. Therrien, Y. Levesque, G. Gilet, "Screen Space Indirect Lighting with Visibility Bitmask", 2023, arXiv 2301.11376; our own code).
// A thing seen in the depth picture covers only the angle between its front and its back, one THICKNESS behind it: light passes behind a twig, a trunk or a rail, which two horizons can not say.
// The 32 parts are laid out so that each carries the same share of light: the integral of cos x |sin| that GTAO solves (J. Jimenez et al. 2016) is the scale.
#ifndef CORNERS_HLSLI
#define CORNERS_HLSLI
#include "frame.hlsli"
float acosQuick(float x) { x = clamp(x, -1, 1); float a = abs(x), r = (-.156583 * a + PI / 2) * sqrt(1 - a); return x >= 0 ? r : PI - r; }   // S. Lagarde 2014
float3 viewAt(float2 uv, float z) { return float3((uv.x * 2 - 1) * lens.y * lens.z, (1 - uv.y * 2) * lens.y, -1) * z; }
struct Slice { float3 v; float2 w; float a, cn, sn, ln, lo, all; };
float arc(float cn, float sn, float a, float t) { return (t < 0 ? -.25 : .25) * (cn + 2 * t * sn - cos(2 * t - a)); }                          // light from the angle 0 to t (measured from the eye's direction), t < 0: to the other side
Slice sliceOf(float3 n, float3 v, float phi) {
    Slice s; s.v = v; sincos(phi, s.w.y, s.w.x); float3 dir = float3(s.w, 0), ort = dir - dot(dir, v) * v, axis = normalize(cross(ort, v)), pn = n - axis * dot(n, axis); s.ln = length(pn);
    s.cn = saturate(dot(pn, v) / max(s.ln, 1e-5)); s.a = (dot(ort, pn) < 0 ? -1 : 1) * acosQuick(s.cn); s.sn = sin(s.a); s.lo = arc(s.cn, s.sn, s.a, s.a - PI / 2); s.all = arc(s.cn, s.sn, s.a, s.a + PI / 2) - s.lo; return s;
}
float placeOf(Slice s, float t) { return saturate((arc(s.cn, s.sn, s.a, clamp(t, s.a - PI / 2, s.a + PI / 2)) - s.lo) / max(s.all, 1e-4)); }
// bits covered by a thing at d (from the point, view space), one thickness deep. side +1 / -1; r: a number by chance, so that parts of a bit count right on average
uint coverOf(Slice s, float3 d, float side, float thick, float r) {
    float3 b = d - s.v * thick; float x0 = placeOf(s, side * acosQuick(dot(d, s.v) * rsqrt(max(dot(d, d), 1e-8)))), x1 = placeOf(s, side * acosQuick(dot(b, s.v) * rsqrt(max(dot(b, b), 1e-8))));
    uint i = uint(min(x0, x1) * 32 + r), j = min(uint(max(x0, x1) * 32 + r), 32u); if (j <= i) return 0; uint n = j - i; return (n >= 32 ? 0xffffffffu : (1u << n) - 1) << i;
}
#endif
