// Sounds that are made while they sound: engines, rotors, small motors. Written so that 20 of them cost a tenth of a millisecond.
#include "mixer.h"
#include "../core/math.h"
namespace snd::mixer {
static inline f32 noise(u32& s) { s = s * 1664525u + 1013904223u; return f32(i32(s)) * (1.f / 2147483648.f); }
struct Reso { f32 b, c, g; void set(f32 hz, f32 q) { f32 w = TAU * std::min(hz, 20000.f) / 48000, r = std::exp(-w / (2 * q)); b = 2 * r * std::cos(w); c = -r * r; g = (1 - r * r) * .5f; } f32 run(f32 x, f32& y1, f32& y2) const { f32 y = g * x + b * y1 + c * y2; y2 = y1; y1 = y; return y; } };
// An engine is a row of explosions into a pipe: no two cylinders are alike, the pipe rings at its own notes, load opens the throat, a diesel knocks, a turbo whistles
struct MakeOf { int cyl; bool twoStroke; f32 pipe, ring2, ring3, q, decayMs, knock, whistle, rough, level; f32 amp[8]; };
static const MakeOf MAKES[Makes] = {
    {8, false, 92, 205, 640, 2.2f, 2.6f, .05f, 0, .10f, 1.05f, {1, .78f, 1.12f, .92f, .70f, 1.05f, .88f, 1.2f}}, {1, false, 128, 330, 1150, 2.6f, 2.0f, .10f, 0, .12f, 1.75f, {1, 1, 1, 1, 1, 1, 1, 1}}, {3, false, 74, 190, 520, 2.4f, 3.2f, .55f, 0, .09f, 1.45f, {1, .86f, 1.1f, 1, 1, 1, 1, 1}}, {6, false, 62, 150, 430, 2.0f, 3.0f, .42f, .05f, .07f, 1.15f, {1, .93f, 1.06f, .9f, 1.08f, .97f, 1, 1}}, {1, true, 210, 620, 2100, 1.8f, .9f, .16f, 0, .16f, 1.15f, {1, 1, 1, 1, 1, 1, 1, 1}}};
static void engine(const Where& a, const Where& b, f32* s, u32& seed, f32* out, u32 n) {
    const MakeOf& m = MAKES[std::clamp(int(b.c + .5f), 0, int(Makes) - 1)]; const f32 inv = 1 / f32(n); f32 rpm = std::max(a.a, 1.f), dr = (std::max(b.a, 1.f) - rpm) * inv, ld = clampf(a.b), dl = (clampf(b.b) - ld) * inv, L = clampf(b.b), rate = f32(m.cyl) / (60.f * (m.twoStroke ? 1.f : 2.f) * 48000);
    Reso r1, r2, r3, kn; r1.set(m.pipe * (1 + .12f * L), m.q); r2.set(m.ring2 * (1 + .10f * L), m.q); r3.set(m.ring3 * (1 + .2f * L), 1.6f); kn.set(m.twoStroke ? 3400.f : 1900.f, 5); f32 fall = std::exp(-1 / (48 * m.decayMs * (1 - .35f * L))), kfall = std::exp(-1 / (48 * .5f)), lp = 1 - std::exp(-TAU * (900 + 5200 * L) / 48000), whHz = b.a * 3.1f + 900 * L;
    f32 ph = s[0], env = s[1], k = s[2], z = s[3], amp = s[13], wh = s[14], mean = s[12]; const f32 c = 1 - std::exp(-TAU * 22 / 48000.f); u32 cyl = (u32)s[15]; for (u32 i = 0; i < n; i++, rpm += dr, ld += dl) {
        ph += rpm * rate; if (ph >= 1) { ph -= 1; cyl = (cyl + 1) % (u32)m.cyl; amp = m.amp[cyl & 7] * (1 + m.rough * noise(seed)); env = amp; k = amp * (1.15f - .5f * ld); } f32 w = noise(seed), x = env * (.55f + .6f * ld); mean += (x - mean) * c; x += env * w * (.12f + .5f * ld) - mean; env *= fall; k *= kfall;
        z += (w - z) * lp; f32 sn = x + k * (2.2f + 2.5f * ld), y = x * .16f + r1.run(x, s[4], s[5]) * 1.7f + r2.run(sn, s[6], s[7]) * (2.0f + 1.8f * ld) + r3.run(sn, s[8], s[9]) * (3.0f + 5.0f * ld) + kn.run(k * w * 2, s[10], s[11]) * m.knock * 26 + z * (.10f + .55f * ld) * (.35f + env); if (m.whistle > 0) { wh += whHz / 48000; if (wh >= 1) wh -= 1; y += m.whistle * ld * (wh * 2 - 1) * (1 - std::fabs(wh * 2 - 1)) * 9; }
        y *= m.level * (.032f + .03f * ld); out[i] = y / (1 + .8f * std::fabs(y)); // the throat closes a little when it shouts
    }
    s[12] = mean; s[0] = ph; s[1] = env; s[2] = k; s[3] = z; s[13] = amp; s[14] = wh; s[15] = f32(cyl);
}
void synth(u32 kind, const Where& a, const Where& b, f32* st, u32& seed, f32* out, u32 n) {
    const f32 inv = 1 / f32(n), R = 48000; f32 A = a.a, B = clampf(a.b), dA = (b.a - a.a) * inv, dB = (clampf(b.b) - B) * inv; if (kind == SynthEngine) return engine(a, b, st, seed, out, n);
    if (kind == SynthRotor) { // blades cut the air: a buzz at the blade rate, and noise that swells with every blade
        f32 p = st[0], z1 = st[1], z2 = st[2], q = st[3]; for (u32 i = 0; i < n; i++, A += dA, B += dB) { p += A * 2 / R; if (p >= 1) p -= 1; q += A * 2.03f / R; if (q >= 1) q -= 1; f32 x = p * 2 - 1, y = q * 2 - 1, saw = x * (1 - x * x) + .8f * y * (1 - y * y), w = noise(seed); z1 += (w - z1) * .45f; z2 += (z1 - z2) * .06f; out[i] = (saw * .5f + (z1 - z2) * (.35f + .5f * (1 - std::fabs(x)))) * (.4f + .6f * B); } st[0] = p; st[1] = z1; st[2] = z2; st[3] = q; return; }
    if (kind == SynthMotor) { f32 p = st[0], q = st[1], z = st[2]; for (u32 i = 0; i < n; i++, A += dA, B += dB) { p += A / R; if (p >= 1) p -= 1; q += A * 3.01f / R; if (q >= 1) q -= 1; f32 x = p * 2 - 1, y = q * 2 - 1, w = noise(seed); z += (w - z) * .2f; out[i] = (x * (1 - std::fabs(x)) * 1.6f + y * (1 - std::fabs(y)) * .7f + z * .3f) * (.3f + .7f * B) * .5f; } st[0] = p; st[1] = q; st[2] = z; return; }
    memset(out, 0, n * 4);
}
}
