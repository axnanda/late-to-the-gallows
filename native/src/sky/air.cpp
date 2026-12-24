#include "air.h"
#include "../core/jobs.h"
namespace air {
static std::vector<V3> trans, many;
constexpr V3 RAY{.0068f, .0136f, .0296f}, OZONE{.0030f, .0019f, .0004f} /* the published numbers are for 680, 550 and 440 nm; red, green and blue of a screen sit nearer to 610, 550 and 465: more of the red goes in the ozone, so dusk turns blue as it should, not purple */; constexpr f32 MIE_S = .003996f, MIE_E = .00444f, G = .8f;
static V3 ex(V3 a) { return {std::exp(a.x), std::exp(a.y), std::exp(a.z)}; }
static void medium(f32 h, f32& ray, f32& mie, V3& ext) { ray = std::exp(-h / 8); mie = std::exp(-h / 1.2f); f32 oz = std::max(0.f, h < 25 ? h / 15 - 2.f / 3 : 8.f / 3 - h / 15); ext = RAY * ray + V3{MIE_E, MIE_E, MIE_E} * mie + OZONE * oz; }
static f32 toSphere(f32 r, f32 mu, f32 R) { f32 d = r * r * (mu * mu - 1) + R * R; if (d < 0) return -1; d = std::sqrt(d); f32 a = -r * mu - d, b = -r * mu + d; return a > 0 ? a : b > 0 ? b : -1; }
static f32 toTop(f32 r, f32 mu) { return std::max(0.f, -r * mu + std::sqrt(std::max(0.f, r * r * (mu * mu - 1) + TOP * TOP))); }
static f32 along(f32 r, f32 mu) { f32 g = toSphere(r, mu, BOTTOM); return g > 0 ? g : toTop(r, mu); }
static const f32 H = std::sqrt(TOP * TOP - BOTTOM * BOTTOM);
static void uvToRMu(f32 u, f32 v, f32& r, f32& mu) { f32 rho = H * v; r = std::sqrt(rho * rho + BOTTOM * BOTTOM); f32 lo = TOP - r, hi = rho + H, d = lo + u * (hi - lo); mu = d == 0 ? 1 : clampf((H * H - rho * rho - d * d) / (2 * r * d), -1, 1); }
V3 through(f32 r, f32 mu) {
    if (toSphere(r, mu, BOTTOM) > 0) return {}; f32 rho = std::sqrt(std::max(0.f, r * r - BOTTOM * BOTTOM)), d = toTop(r, mu), lo = TOP - r, hi = rho + H;
    f32 u = clampf((d - lo) / (hi - lo)) * (TW - 1), v = clampf(rho / H) * (TH - 1); u32 x = std::min(u32(u), TW - 2), y = std::min(u32(v), TH - 2); u -= x; v -= y; const V3* t = &trans[y * TW + x]; return mix(mix(t[0], t[1], u), mix(t[TW], t[TW + 1], u), v);
}
static V3 manyAt(f32 r, f32 mu) { f32 u = clampf(mu * .5f + .5f) * (MS - 1), v = clampf((r - BOTTOM) / (TOP - BOTTOM)) * (MS - 1); u32 x = std::min(u32(u), MS - 2), y = std::min(u32(v), MS - 2); u -= x; v -= y; const V3* t = &many[y * MS + x]; return mix(mix(t[0], t[1], u), mix(t[MS], t[MS + 1], u), v); }
static f32 phaseRay(f32 c) { return 3 / (16 * PI) * (1 + c * c); }
static f32 phaseMie(f32 c) { f32 k = 3 / (8 * PI) * (1 - G * G) / (2 + G * G); return k * (1 + c * c) / std::pow(1 + G * G - 2 * G * c, 1.5f); }
void makeTables() {
    if (!many.empty()) return; trans.resize(TW * TH); many.assign(MS * MS, {});
    jobs::each(TH, 4, [&](u32 a, u32 b) { for (u32 y = a; y < b; y++) for (u32 x = 0; x < TW; x++) { f32 r, mu; uvToRMu(f32(x) / (TW - 1), f32(y) / (TH - 1), r, mu); f32 len = toTop(r, mu), dt = len / 40; V3 od{}; for (u32 i = 0; i < 40; i++) { f32 t = (i + .5f) * dt, h = std::sqrt(r * r + t * t + 2 * r * t * mu) - BOTTOM, ra, mi; V3 e; medium(std::max(h, 0.f), ra, mi, e); od += e * dt; } trans[y * TW + x] = ex(-od); } });
    std::vector<V3> m(MS * MS);
    jobs::each(MS, 2, [&](u32 a, u32 b) { for (u32 y = a; y < b; y++) for (u32 x = 0; x < MS; x++) {
        f32 cosSun = f32(x) / (MS - 1) * 2 - 1, r = BOTTOM + .01f + f32(y) / (MS - 1) * (TOP - BOTTOM - .02f); V3 sun{std::sqrt(std::max(0.f, 1 - cosSun * cosSun)), cosSun, 0}, L{}, F{};
        for (u32 i = 0; i < 64; i++) { f32 cy = 1 - (i + .5f) / 32, phi = i * 2.39996323f, s = std::sqrt(1 - cy * cy); V3 d{s * std::cos(phi), cy, s * std::sin(phi)}; f32 len = along(r, d.y), dt = len / 20; V3 T{1, 1, 1}; bool ground = toSphere(r, d.y, BOTTOM) > 0;
            for (u32 k = 0; k < 20; k++) { f32 t = (k + .3f) * dt; V3 p = V3{0, r, 0} + d * t; f32 q = ::len(p), ra, mi; V3 e; medium(std::max(q - BOTTOM, 0.f), ra, mi, e); V3 sc = RAY * ra + V3{MIE_S, MIE_S, MIE_S} * mi, st = ex(-e * dt), w{(1 - st.x) / std::max(e.x, 1e-9f), (1 - st.y) / std::max(e.y, 1e-9f), (1 - st.z) / std::max(e.z, 1e-9f)}; L += T * sc * through(q, dot(p, sun) / q) * w * (1 / (4 * PI)); F += T * sc * w; T = T * st; }
            if (ground) { V3 p = V3{0, r, 0} + d * len; f32 q = ::len(p); f32 c = dot(p, sun) / q; L += T * through(BOTTOM + .001f, c) * (std::max(0.f, c) * .2f / PI); } }
        L = L * (1.f / 64); F = F * (1.f / 64); m[y * MS + x] = {L.x / (1 - F.x), L.y / (1 - F.y), L.z / (1 - F.z)}; } });
    many = std::move(m);
}
const std::vector<V3>& transTable() { return trans; } const std::vector<V3>& manyTable() { return many; }
V3 skyLight(V3 dir, V3 light, u32 steps) {
    f32 r = EYE, len = along(r, dir.y), c = dot(dir, light), pr = phaseRay(c), pm = phaseMie(c); V3 T{1, 1, 1}, L{}; f32 before = 0;
    for (u32 i = 0; i < steps; i++) { f32 k = f32(i + 1) / steps, end = k * k * len, t = before + (end - before) * .4f, dt = end - before; before = end; V3 p = V3{0, r, 0} + dir * t; f32 q = ::len(p), mu = dot(p, light) / q, ra, mi; V3 e; medium(std::max(q - BOTTOM, 0.f), ra, mi, e);
        V3 s = (RAY * (ra * pr) + V3{MIE_S, MIE_S, MIE_S} * (mi * pm)) * through(q, mu) + (RAY * ra + V3{MIE_S, MIE_S, MIE_S} * mi) * manyAt(q, mu), st = ex(-e * dt), w{(1 - st.x) / std::max(e.x, 1e-9f), (1 - st.y) / std::max(e.y, 1e-9f), (1 - st.z) / std::max(e.z, 1e-9f)}; L += T * s * w; T = T * st; }
    return L;
}
V3 trueColor(V3 c) {
    if (!(std::min(c.x, std::min(c.y, c.z)) > 0)) return c; f32 x = std::log2(c.x / c.z), y = std::log2(c.y / c.z), most = (x > 0 ? x * (.47f + .21f * x / (x + 1.5f)) : x * .52f) + .04f, over = y - most; if (over <= 0) return c; f32 k = std::exp2(-.85f * over * (1 - .75f * smooth(2.5f, 5.5f, x)) /* what is deep red already must not become blood */), l = c.x * .2126f + c.y * .7152f + c.z * .0722f; c.y *= k; return c * (l / (c.x * .2126f + c.y * .7152f + c.z * .0722f));
}
V3 irradiance(const Sh& s, V3 n) { const V3* c = s.c; V3 e = c[0] * .886227f + (c[1] * n.y + c[2] * n.z + c[3] * n.x) * 1.023328f + (c[4] * (n.x * n.y) + c[5] * (n.y * n.z) + c[7] * (n.x * n.z)) * .858086f + c[6] * (.743125f * n.z * n.z - .247708f) + c[8] * (.429043f * (n.x * n.x - n.y * n.y)); return max3(e, {}); }
Bodies bodies(f32 hour) {
    constexpr f64 D = 3.14159265358979 / 180; f64 h = hour; while (h >= 24) h -= 24; if (h < 10) h += 24;
    f64 d = 11618.5 + (h + 4) / 24, T = d / 36525;                    // days since noon of 1 January 2000, universal time; 24 October 2031, 0 h is 11618.5
    auto s = [&](f64 a) { return std::sin(a * D); }; f64 eps = 23.439 * D, lst = (18.697374558 + 24.06570982441908 * d) * 15 * D - 71.5 * D, lat = 43.9 * D;
    f64 g = 357.528 + .9856003 * d, ls = (280.460 + .9856474 * d + 1.915 * s(g) + .02 * s(2 * g)) * D;
    f64 lm = (218.32 + 481267.881 * T + 6.29 * s(135.0 + 477198.87 * T) - 1.27 * s(259.3 - 413335.36 * T) + .66 * s(235.7 + 890534.22 * T) + .21 * s(269.9 + 954397.74 * T) - .19 * s(357.5 + 35999.05 * T) - .11 * s(186.5 + 966404.03 * T)) * D, bm = (5.13 * s(93.3 + 483202.02 * T) + .28 * s(228.2 + 960400.89 * T) - .28 * s(318.3 + 6003.15 * T) - .17 * s(217.6 - 407332.21 * T)) * D;
    f64 cl = std::cos(lst), sl = std::sin(lst), sp = std::sin(lat), cp = std::cos(lat); Bodies b;
    b.skyRow[0] = {f32(-sl), f32(cp * cl), f32(sp * cl)}; b.skyRow[1] = {f32(cl), f32(cp * sl), f32(sp * sl)}; b.skyRow[2] = {0, f32(sp), f32(-cp)};   // east = x, up = y, south = z
    auto world = [&](f64 lon, f64 bt) { f64 x = std::cos(bt) * std::cos(lon), y = std::cos(eps) * std::cos(bt) * std::sin(lon) - std::sin(eps) * std::sin(bt), z = std::sin(eps) * std::cos(bt) * std::sin(lon) + std::cos(eps) * std::sin(bt); return norm(b.skyRow[0] * f32(x) + b.skyRow[1] * f32(y) + b.skyRow[2] * f32(z)); };
    b.sun = world(ls, 0); b.moon = world(lm, bm); b.moonFull = .5f - .5f * f32(std::cos(lm - ls) * std::cos(bm)); return b;
}
}
