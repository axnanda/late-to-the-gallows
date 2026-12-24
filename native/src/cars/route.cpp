// A driver who follows a line: looks ahead, slows for bends and for whoever is in front, backs out when stuck.
#include "dyn.h"
namespace cars::dyn {
using std::abs; using std::min; using std::max;
void route(Route& r, const State& S, std::span<const V3> path, f32 speed, bool stopAtEnd) {
    r.P.clear(); r.at.clear(); r.bend.clear(); r.q.clear(); for (auto& p : path) if (r.P.empty() || dist2(flat(p), flat(r.P.back())) > .0025f) r.P.push_back(flat(p)); r.speed = speed; r.stop = stopAtEnd; r.stuck = r.back = 0; r.over = r.P.size() < 2; r.i = 0; if (r.over) return;
    V3 o = flat(S.pose().p); f32 best = 1e18f; for (u32 k = 0; k < r.P.size(); k++) if (f32 d = dist2(r.P[k], o); d < best) { best = d; r.i = k; } r.i = min(r.i, (u32)r.P.size() - 2);
    // the line at every 2 m, and how sharply it bends there (measured over 14 m, so a corner in the drawing is a bend on the road)
    r.at.push_back(0); for (u32 k = 1; k < r.P.size(); k++) r.at.push_back(r.at.back() + dist(r.P[k - 1], r.P[k])); i32 n = max(2, i32(r.at.back() / 2) + 2); r.q.resize(n); r.bend.resize(n); for (i32 j = 0, k = 0; j < n; j++) { f32 d = min(r.at.back(), j * 2.f); while (k < (i32)r.P.size() - 2 && r.at[k + 1] < d) k++; V3 p = mix(r.P[k], r.P[k + 1], clampf((d - r.at[k]) / (r.at[k + 1] - r.at[k]))); r.q[j] = {p.x, p.z}; }
    for (i32 j = 0; j < n; j++) { i32 u = max(0, j - 4), w = min(n - 1, j + 4); if (u == j || w == j) { r.bend[j] = 0; continue; } V2 a = r.q[j] - r.q[u], b = r.q[w] - r.q[j]; r.bend[j] = abs(wrapAngle(std::atan2(b.x, b.y) - std::atan2(a.x, a.y))) / f32(w - u); }
}
void follow(Route& r, State& S, f32 dt, std::span<const Other> others) {
    if (r.over) return; const Spec& K = *S.K; auto& I = S.in; V3 o = flat(S.pose().p); f32 sp = max(0.f, S.speed); u32 last = (u32)r.P.size() - 1; auto seg = [&](u32 k) { return max(r.at[k + 1] - r.at[k], 1e-3f); };
    while (r.i + 1 < last) { V3 d = r.P[r.i + 1] - r.P[r.i]; if (dot(o - r.P[r.i], d) / len2(d) > 1) r.i++; else break; }
    V3 d = r.P[r.i + 1] - r.P[r.i]; f32 L = seg(r.i), t = clampf(dot(o - r.P[r.i], d) / (L * L)), here = r.at[r.i] + t * L; auto pointAt = [&](f32 ahead) { f32 u = here + ahead; u32 k = r.i; while (k + 1 < last && u > r.at[k + 1]) k++; return mix(r.P[k], r.P[k + 1], clampf((u - r.at[k]) / seg(k))); };
    V3 f = norm(flat(-S.Z), {0, 0, -1}), rt = {-f.z, 0, f.x}; auto loc = [&](V3 p) { p = flat(p) - o; return V2{dot(p, rt), dot(p, f)}; };
    V2 a = loc(pointAt(K.drive.diesel ? 3 + sp * .6f : 3.2f + sp * .52f)); f32 ang = std::atan2(-a.x, a.y), L0 = K.axleZ[1] - K.axleZ[0], base = std::atan(2 * L0 * (abs(ang) > 1.57f ? (ang > 0 ? 1.f : -1.f) : std::sin(ang)) / max(len(a), 2.f)); f32 mu = min(S.mu, .62f) /* a man at work, not a player in a hurry */; S.wanted = true; S.want = base * (1 + sp * sp / 1100) /* the turn the car's help aims at, see dyn.cpp */;
    // the speed the road ahead allows: bends at several distances, and the braking they need on this slope
    f32 want = r.speed, dec = max(.7f, mu * G * .42f - max(0.f, S.Z.y) * G); i32 n = (i32)r.bend.size(); for (i32 j = max(0, i32(here / 2) - 1), e = min(n - 1, j + 3 + i32(std::ceil(sp * sp / (4 * dec) + 4))); j <= e; j++) { f32 v2 = G * mu * .55f / max(r.bend[j], .002f); want = min(want, std::sqrt(v2 + 2 * dec * max(0.f, j * 2 - here - 2))); }
    f32 left = r.at.back() - here; if (r.stop) want = min(want, std::sqrt(max(0.f, left - 1.5f) * 2 * 1.6f)); if (abs(ang) > 1) want = min(want, 2.5f); f32 open = want;
    for (auto& q : others) { V2 b = loc(q.p); if (b.y > 0 && b.y < 7 + sp * 1.5f && abs(b.x) < (q.soft ? 1.5f : 2.4f)) { want = q.soft ? min(want, max(0.f, b.y - 5.0f) * .8f) : min(want, max(0.f, b.y - 7.5f) * .8f + max(0.f, q.speed) * .9f); if (b.y > 5.5f && b.y < 26 && q.speed < 1 && !q.soft) S.want += (b.x > 0 ? 1.f : -1.f) * .10f * clampf(1 - abs(b.x) / 2.4f); } }
    f32 e = want - sp; I.analog = true; I.hand = 0; I.steer = 0; I.brake = e < -.6f ? clampf((-e - .3f) * .22f) : 0; I.throttle = e > 0 ? clampf(e * .35f + .14f) * clampf(1.15f - S.spin * 1.1f - abs(S.sideR) * .12f, .12f, 1) : 0;
    if (r.back > 0) { r.back -= dt; I.throttle = -.6f; I.brake = 0; S.want *= -1; } else if ((want > .4f || (open > .4f && abs(ang) > .8f)) && sp < .35f && S.run) { r.stuck += dt; if (r.stuck > (want <= .4f ? .5f : 2.6f)) { r.stuck = 0; r.back = 2; } } else r.stuck = 0;
    if ((r.stop && (left < 2.4f || (left < 16 && (want < .3f || r.stuck > 1))) && sp < .8f) || (!r.stop && left < 6)) { r.over = true; S.wanted = false; I.throttle = I.steer = 0; I.brake = 1; I.hand = 1; }
}
}
