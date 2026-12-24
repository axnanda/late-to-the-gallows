// A person on a sofa with a pad, not a good driver: a fifth of a second late, the trigger flat or not at all, the stick in jerks to a quarter, a half, all of it; he goes into bends too fast and stands on the brake in them.
// For tests and for --drive=van,20,person : what he does must stay harmless.
#include "dyn.h"
namespace cars::dyn {
using std::abs; using std::min; using std::max;
void person(Person& m, Route& r, const State& S, f32 dt) {
    m.gas = m.brake = 0; if (r.over) { m.stick = 0; m.brake = 1; return; }
    V3 o = flat(S.pose().p); f32 sp = max(0.f, S.speed); u32 last = (u32)r.P.size() - 1; auto seg = [&](u32 k) { return max(r.at[k + 1] - r.at[k], 1e-3f); };
    while (r.i + 1 < last) { V3 d = r.P[r.i + 1] - r.P[r.i]; if (dot(o - r.P[r.i], d) / len2(d) > 1) r.i++; else break; }
    V3 d = r.P[r.i + 1] - r.P[r.i]; f32 L = seg(r.i), t = clampf(dot(o - r.P[r.i], d) / (L * L)); m.here = r.at[r.i] + t * L; m.off = dist(o, mix(r.P[r.i], r.P[r.i + 1], t)); if (r.at.back() - m.here < 25) { r.over = true; return; }
    f32 u = m.here + 5 + sp * .85f; u32 k = r.i; while (k + 1 < last && u > r.at[k + 1]) k++; V3 to = mix(r.P[k], r.P[k + 1], clampf((u - r.at[k]) / seg(k))) - o, f = norm(flat(-S.Z), {0, 0, -1}), rt{-f.z, 0, f.x};
    // what he sees he does 0.18 s later
    constexpr u32 LATE = 11; f32 seen = m.late[m.n % LATE]; m.late[m.n++ % LATE] = std::atan2(-dot(to, rt), dot(to, f)); if (m.n <= LATE) seen = 0;
    if ((m.wait -= dt) <= 0) { f32 g = clampf(seen * m.hasty, -1, 1); g = std::round(g * 4) / 4; if (g != m.goal) { m.goal = g; m.wait = .10f; } } m.stick += clampf(m.goal - m.stick, -dt * 12, dt * 12);
    // he brakes for a bend when he sees it, hard, and is on the gas again before it ends
    f32 want = r.speed; i32 n = (i32)r.bend.size(); for (i32 j = max(0, i32(m.here / 2)), e = min(n - 1, j + 2 + i32(sp * sp / (4 * 4.f))); j <= e; j++) want = min(want, std::sqrt(m.brave * G / max(r.bend[j], .002f) + 2 * 4.f * max(0.f, j * 2 - m.here)));
    if (m.foot == 0) m.foot = sp < want - .5f ? 1 : sp > want + 1.5f ? -1 : 0; else if (m.foot > 0 ? sp > want : sp < want) m.foot = 0; m.gas = m.foot > 0; m.brake = m.foot < 0;
}
}
