#include "math.h"
M4 inverse(const M4& q) {
    const f32* m = &q.c[0].x; f32 i[16];
    f32 a0 = m[0] * m[5] - m[1] * m[4], a1 = m[0] * m[6] - m[2] * m[4], a2 = m[0] * m[7] - m[3] * m[4], a3 = m[1] * m[6] - m[2] * m[5], a4 = m[1] * m[7] - m[3] * m[5], a5 = m[2] * m[7] - m[3] * m[6];
    f32 b0 = m[8] * m[13] - m[9] * m[12], b1 = m[8] * m[14] - m[10] * m[12], b2 = m[8] * m[15] - m[11] * m[12], b3 = m[9] * m[14] - m[10] * m[13], b4 = m[9] * m[15] - m[11] * m[13], b5 = m[10] * m[15] - m[11] * m[14];
    f32 d = a0 * b5 - a1 * b4 + a2 * b3 + a3 * b2 - a4 * b1 + a5 * b0; if (d == 0) return {}; d = 1 / d;
    i[0] = (m[5] * b5 - m[6] * b4 + m[7] * b3) * d; i[1] = (-m[1] * b5 + m[2] * b4 - m[3] * b3) * d; i[2] = (m[13] * a5 - m[14] * a4 + m[15] * a3) * d; i[3] = (-m[9] * a5 + m[10] * a4 - m[11] * a3) * d;
    i[4] = (-m[4] * b5 + m[6] * b2 - m[7] * b1) * d; i[5] = (m[0] * b5 - m[2] * b2 + m[3] * b1) * d; i[6] = (-m[12] * a5 + m[14] * a2 - m[15] * a1) * d; i[7] = (m[8] * a5 - m[10] * a2 + m[11] * a1) * d;
    i[8] = (m[4] * b4 - m[5] * b2 + m[7] * b0) * d; i[9] = (-m[0] * b4 + m[1] * b2 - m[3] * b0) * d; i[10] = (m[12] * a4 - m[13] * a2 + m[15] * a0) * d; i[11] = (-m[8] * a4 + m[9] * a2 - m[11] * a0) * d;
    i[12] = (-m[4] * b3 + m[5] * b1 - m[6] * b0) * d; i[13] = (m[0] * b3 - m[1] * b1 + m[2] * b0) * d; i[14] = (-m[12] * a3 + m[13] * a1 - m[14] * a0) * d; i[15] = (m[8] * a3 - m[9] * a1 + m[10] * a0) * d;
    M4 r; memcpy(&r, i, sizeof r); return r;
}
Frustum frustumOf(const M4& vp) {
    M4 t = transpose(vp); V4 r0 = t.c[0], r1 = t.c[1], r2 = t.c[2], r3 = t.c[3]; Frustum f{{r3 + r0, r3 - r0, r3 + r1, r3 - r1, r3 - r2, r2}}; // near: z <= w; far: z >= 0 (endless view: a plane without a normal, never cuts)
    for (auto& p : f.p) { f32 l = len(p.xyz()); if (l > 1e-9f) p = p * (1 / l); else p = {0, 0, 0, 1e30f}; } return f;
}
u16 toHalf(f32 x) { u32 v; memcpy(&v, &x, 4); u32 s = (v >> 16) & 0x8000; i32 e = i32((v >> 23) & 255) - 112; u32 m = v & 0x7fffff; if (e >= 31) return u16(s | 0x7c00 | (e == 143 && m ? 512 : 0)); if (e <= 0) { if (e < -10) return u16(s); m |= 0x800000; u32 k = u32(14 - e); return u16(s | ((m + (1u << (k - 1))) >> k)); } return u16((s | (u32(e) << 10) | (m >> 13)) + ((m >> 12) & 1)); }
f32 fromHalf(u16 h) { u32 s = u32(h & 0x8000) << 16, e = (h >> 10) & 31, m = h & 1023; if (!e) { f32 f = m * (1.f / 16777216.f); return s ? -f : f; } u32 v = s | ((e == 31 ? 255 : e + 112) << 23) | (m << 13); f32 f; memcpy(&f, &v, 4); return f; }
