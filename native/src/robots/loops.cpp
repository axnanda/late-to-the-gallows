// Loops: who walks where in a calm evening. Laid once by the seed; after that a function of time and nothing else, so it can be learned from a hill, from the rut, or with a pencil.
#include "unit.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
namespace robots {
static f32 yawTo(V3 a, V3 b) { return std::atan2(-(b.x - a.x), -(b.z - a.z)); }
constexpr f32 TURN = 1.4f, RAMP = .6f;
void Loop::close() {
    f32 t = 0; for (u32 i = 0; i < n; i++) { Corner& a = c[i]; const Corner &b = c[(i + 1) % n], &z = c[(i + n - 1) % n]; a.d = len(flat(b.p - a.p)); a.yaw = a.d > .01f ? yawTo(a.p, b.p) : a.face; a.back = len(flat(a.p - z.p)) > .01f ? yawTo(z.p, a.p) : a.face; }
    for (u32 i = 0; i < n; i++) { Corner& a = c[i]; if (n > 1 && c[(i + n - 1) % n].d < .01f) a.back = c[(i + n - 1) % n].face; if (!a.faces) a.face = a.back; a.wait = std::max(a.wait, (std::abs(wrapAngle(a.face - a.back)) + std::abs(wrapAngle(a.yaw - a.face))) / TURN + .1f); a.t = t; t += a.wait + (a.d > .01f ? a.d / pace + RAMP : 0); } T = std::max(1.f, t);
}
void Loop::at(f32 ph, V3& p, f32& yaw, f32& v, f32& head) const {
    ph = std::fmod(ph, T); if (ph < 0) ph += T; u32 i = 0; while (i + 1u < n && c[i + 1].t <= ph) i++; const Corner &a = c[i], &b = c[(i + 1) % n]; f32 w = ph - a.t;
    if (w < a.wait || a.d <= .01f) { f32 in = wrapAngle(a.face - a.back), out = wrapAngle(a.yaw - a.face), ti = std::abs(in) / TURN, left = a.wait - w, to = std::abs(out) / TURN; p = a.p; v = 0; yaw = w < ti ? a.back + (in < 0 ? -1 : 1) * TURN * w : left < to ? a.yaw - (out < 0 ? -1 : 1) * TURN * std::max(0.f, left) : a.face; head = w < ti || left < to ? 0 : a.behind ? std::sin(clampf(w / a.wait) * PI) * 1.7f : std::sin(w * TAU / 4) * .9f; return; }
    f32 s = w - a.wait, D = a.d / pace + RAMP, acc = pace / RAMP, x = s < RAMP ? .5f * acc * s * s : s < D - RAMP ? pace * (s - RAMP * .5f) : a.d - .5f * acc * sq(std::max(0.f, D - s)); if (D < 2 * RAMP) x = a.d * smooth(0, D, s); f32 k = clampf(x / a.d); p = {mix(a.p.x, b.p.x, k), 0, mix(a.p.z, b.p.z, k)}; v = std::min({pace, acc * s, acc * std::max(0.f, D - s)}); yaw = a.yaw; head = std::sin(ph * TAU / 4) * .4f;
}
f32 Loop::nearest(V3 p, f32 from) const {
    f32 best = 1e9f, ph = from; for (u32 i = 0; i < n; i++) { const Corner &a = c[i], &b = c[(i + 1) % n]; if (a.d < .01f) { f32 q = dist2(flat(a.p), flat(p)); if (q < best) { best = q; ph = a.t; } continue; } f32 k = alongSegment(flat(p), flat(a.p), flat(b.p)); V3 q = mix(flat(a.p), flat(b.p), k); f32 e = dist2(q, flat(p)); if (e < best - .01f) { best = e; ph = a.t + a.wait + RAMP * .5f + k * a.d / pace; } } return ph;
}

// ---- where a machine can walk
static std::vector<forest::Tree> trees;
static bool blocked(V3 p, f32 r) { land::Spot s = land::spot(p.x, p.z); if (s.water > .2f || land::normal(p.x, p.z).y < .80f) return true; p.y = land::height(p.x, p.z); trees.clear(); forest::near(p, r + .8f, trees); for (auto& t : trees) if (len(flat(t.p - p)) < t.radius + r + .15f) return true; return (bool)phys::sweep(p + V3{0, 1.7f, 0}, p + V3{0, r + .35f, 0}, r, phys::World); }
static bool clearWay(V3 a, V3 b, f32 r) {
    f32 d = len(flat(b - a)); u32 n = std::max(1u, (u32)std::ceil(d / 4)); V3 q = a; q.y = land::height(a.x, a.z) + r + .4f; for (u32 i = 1; i <= n; i++) { V3 p = mix(a, b, f32(i) / f32(n)); if (land::spot(p.x, p.z).water > .2f || land::normal(p.x, p.z).y < .78f) return false; p.y = land::height(p.x, p.z) + r + .4f; if (phys::sweep(q, p, r, phys::World)) return false; trees.clear(); forest::near((p + q) * .5f, 2.6f + r, trees); for (auto& t : trees) { f32 k = alongSegment(flat(t.p), flat(q), flat(p)); if (len(flat(t.p) - mix(flat(q), flat(p), k)) < t.radius + r + .05f) return false; } q = p; } return true;
}
static bool roam(Rng& R, Loop& L, V3 mid, f32 inner, f32 rad, f32 r, f32 pace, bool free, f32 legs) {   // 3 to 5 corners that see each other, walked there and back
    for (u32 tries = 0; tries < 60; tries++) {
        f32 a = R.f() * TAU, d = std::sqrt(mix(sq(inner / rad), 1, R.f())) * rad; V3 p = mid + V3{std::cos(a) * d, 0, std::sin(a) * d}; if (!free && blocked(p, r)) continue; Corner c[5]; u32 n = 1, want = 3 + R.below(3); c[0].p = p;
        for (u32 g = 0; g < 40 && n < want; g++) { f32 b = R.f() * TAU, l = legs * (.4f + R.f()); V3 q = c[n - 1].p + V3{std::cos(b) * l, 0, std::sin(b) * l}; f32 D = len(flat(q - mid)); if (D > rad || D < inner || (!free && (blocked(q, r) || !clearWay(c[n - 1].p, q, r)))) continue; c[n++].p = q; }
        if (n < 3) continue; L.n = 0; L.pace = pace; for (u32 i = 0; i < n; i++) L.c[L.n++] = c[i]; for (u32 i = n - 2; i >= 1; i--) L.c[L.n++] = c[i]; for (u32 i = 0; i < L.n; i++) { L.c[i].wait = 2 + f32(R.below(6)); L.c[i].behind = i % 3 == 1; } L.close(); return true;
    }
    L.n = 0; return false;
}
struct P3 { f32 a, b, wait; };
static bool route(Loop& L, std::span<const P3> pts, f32 pace, f32 r) { L.n = 0; L.pace = pace; for (auto& p : pts) if (L.n < 12) { V3 q = yard(p.a, p.b); if (blocked(q, r)) continue; if (L.n && !clearWay(L.c[L.n - 1].p, q, r)) return false; Corner& c = L.c[L.n++]; c = {}; c.p = q; c.wait = p.wait; } if (L.n < 3 || !clearWay(L.c[L.n - 1].p, L.c[0].p, r)) return false; L.close(); return true; }
static bool ring(Rng& R, Loop& L, V3 mid, f32 rad, f32 pace, f32 r) { L.n = 0; L.pace = pace; f32 a0 = R.f() * TAU; for (u32 i = 0; i < 6; i++) { f32 a = a0 + f32(i) * TAU / 6; for (f32 k : {1.f, 1.25f, .8f, 1.5f}) { V3 q = mid + V3{std::cos(a) * rad * k, 0, std::sin(a) * rad * k}; if (blocked(q, r) || (L.n && !clearWay(L.c[L.n - 1].p, q, r))) continue; Corner& c = L.c[L.n++]; c = {}; c.p = q; c.wait = i & 1 ? 5.f : 1.f; c.behind = i == 3; break; } } if (L.n < 3 || !clearWay(L.c[L.n - 1].p, L.c[0].p, r)) return false; L.close(); return true; }
static bool post(Loop& L, V3 p, f32 yaw) { L = {}; L.pace = 1; L.n = 3; for (u32 i = 0; i < 3; i++) { L.c[i].p = p; L.c[i].faces = true; L.c[i].face = yaw + (i == 1 ? .8f : i == 2 ? -.8f : 0); L.c[i].wait = i ? 14.f : 30.f; } L.close(); return true; }
static V3 placeOr(const char* key, V3 other) { const mission::Place* p = mission::place(key); return p ? p->at : other; }
void layLoops(Rng& R, std::vector<u8>&) {
    static const P3 YARD[] = {{-8, 6, 3}, {-16, 14, 0}, {-16, 34, 4}, {-6.5f, 45.6f, 3}, {8, 45.4f, 0}, {12, 20, 0}, {10, 7, 4}}, ROAD[] = {{40, 5, 5}, {24, 4, 0}, {2, 3, 0}, {-22, 6, 6}, {-44, 11, 5}, {-22, -4, 0}, {4, -5, 0}, {28, -4, 0}}, SOUTH[] = {{-4, -13, 3}, {-10, -31, 5}, {-28, -38, 4}, {-34, -22, 0}, {-22, -13, 0}, {2, -12, 0}}, HOUSE[] = {{21, -12, 3}, {20.9f, -21.5f, 4}, {12, -29.5f, 4}, {1, -29.5f, 3}, {-7.6f, -27.6f, 2}, {-.4f, -29, 0}, {9.8f, -28.6f, 0}, {20.6f, -21, 0}, {8, -12, 0}}, WIRE[] = {{-28, 12.8f, 4}, {-18, 17, 0}, {-17.5f, 39, 0}, {-32, 43, 4}, {-50, 40, 3}, {-50, 20, 0}};
    static const P3 LANE[4][3] = {{{-42, 9, 3}, {-4, 2, 0}, {38, 3, 3}}, {{-20, -8, 3}, {2, -9, 0}, {26, -8, 3}}, {{-18, 18, 3}, {-18, 30, 0}, {-17, 42, 3}}, {{14, 10, 3}, {13, 24, 0}, {11, 40, 3}}};
    trees.reserve(256); loops.assign(ms.size(), {}); u32 nth[7] = {}, set = W.seed % 3; V3 mast = flat(placeOr("mast", MAST)), barn = flat(placeOr("barn", BARN)), trailer = flat(placeOr("trailer", TRAILER)), landing = flat(placeOr("landing", LANDING));
    for (u32 i = 0; i < ms.size(); i++) {
        Type t = ms[i].type; const Spec& S = specOf(t); Loop& L = loops[i]; u32 k = nth[(u32)t]++; us[i].loop = (u16)i; bool ok = false; f32 r = S.radius;
        if (t == Type::Hand) {   // the important rounds first: Fair has nine
            switch ((k + (k >= 3 ? set : 0)) % 12) { case 0: ok = ring(R, L, mast, 11, S.walk, r); break; case 1: ok = ring(R, L, barn, 13, S.walk, r); break; case 2: ok = route(L, ROAD, S.walk, r); break; case 3: ok = route(L, YARD, S.walk, r); break; case 4: ok = route(L, SOUTH, S.walk, r); break; case 5: ok = route(L, WIRE, S.walk, r); break; case 6: ok = route(L, HOUSE, S.walk, r); break; case 7: ok = ring(R, L, trailer, 12, S.walk, r); break; default: break; }
            if (!ok) ok = roam(R, L, FARM, 8, 74, r, S.walk, false, 24);
        } else if (t == Type::Dog) ok = k % 3 == 0 ? roam(R, L, FARM + V3{50, 0, -110}, 20, 130, r, S.walk, false, 34) : roam(R, L, FARM, k % 3 == 1 ? 70 : 20, k % 3 == 1 ? 150 : 90, r, S.walk, false, 30);
        else if (t == Type::Mule) { P3 q[4]; for (u32 j = 0; j < 3; j++) q[j] = LANE[(k + set) % 4][j]; q[3] = q[1]; ok = route(L, q, S.walk, r); if (!ok) ok = roam(R, L, FARM, 5, 60, r, S.walk, false, 20); }
        else if (t == Type::Sentry) { static const V3 at[5] = {{-131, 0, 403}, {-95, 0, 385}, {-48, 0, 365}, {-60, 0, 436}, {160, 0, 250}}; V3 c = k == 0 ? mast : k == 1 ? barn : k == 4 ? landing : at[k % 5]; for (u32 g = 0; g < 80 && !ok; g++) { f32 a = R.f() * TAU, d = 5 + R.f() * (4 + f32(g) * .25f); V3 p = c + V3{std::cos(a) * d, 0, std::sin(a) * d}; if (!blocked(p, r)) ok = post(L, p, yawTo(FARM, p) + (R.f() - .5f)); } if (!ok) ok = post(L, c, 0); }
        else if (t == Type::Hunter) { V3 mid = k % 3 == 0 ? FARM : k % 3 == 1 ? V3{-20, 0, 230} : V3{-190, 0, 330}; ok = roam(R, L, mid, k % 3 ? 10.f : 55.f, k % 3 ? 90.f : 100.f, r, S.walk, true, 60); }
        if (!ok) { V3 p = FARM + V3{f32(i % 8) * 4 - 14, 0, f32(i / 8) * 4 - 14}; post(L, p, 0); }
    }
}
}
