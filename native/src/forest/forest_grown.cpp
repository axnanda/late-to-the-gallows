// Shapes that grow here, by number, while the wood is loaded: tufts of dead grass and goldenrod, turf, sedge, heaps of leaves, seedlings, branches on the ground. Not a byte in the packs: the pictures are those of data/forest and assets/tex/forest-ground3.
// A tuft is three to five cards that lean out of one foot, each bent and cut to its picture, so none is ever seen from its edge alone; a heap is a low dome with a cut out edge, so the floor has height; stems, blades and branches are cut from triangles.
#include "forest_small.h"
#include "../core/log.h"
#include "../core/rng.h"
#include <algorithm>
#include <cmath>
#include <cstring>
namespace forest {
namespace {
struct Corner { i16 p[3]; u16 rad; i8 n[2]; u8 ao, kind; u16 uv[2]; u8 bend, rnd, pad[2]; }; static_assert(sizeof(Corner) == 20);
struct Cut { f32 x0, y0, x1, y1, w, h; };                                                                    // a piece of a sheet: shares of its width and height, metres
struct Grower {
    std::vector<Kind>& kinds; std::vector<Corner> v; std::vector<u32>& ix; std::vector<u32> wood, leaf; Rng r{1};
    u32 corner(V3 p, V3 n, f32 u, f32 t, u32 kind, f32 bend, f32 rnd, f32 ao) {
        n = norm(n, {0, 1, 0}); f32 l = std::abs(n.x) + std::abs(n.y) + std::abs(n.z), x = n.x / l, y = n.y / l; if (n.z < 0) { f32 X = (1 - std::abs(y)) * (x >= 0 ? 1.f : -1.f), Y = (1 - std::abs(x)) * (y >= 0 ? 1.f : -1.f); x = X; y = Y; }
        auto s16 = [](f32 a) { return (i16)std::clamp(std::lround(a), -32767l, 32767l); }; auto s8 = [](f32 a) { return (u8)std::clamp(std::lround(a * 255), 0l, 255l); }; auto part = [](f32 a) { return (u16)std::clamp(std::lround(a * 65535), 0l, 65535l); }; bool bark = kind >= 1 && kind <= 8;
        Corner c{}; c.p[0] = s16(p.x * 2048); c.p[1] = s16(p.y * 1024); c.p[2] = s16(p.z * 2048); c.n[0] = (i8)std::lround(x * 127); c.n[1] = (i8)std::lround(y * 127); c.ao = s8(ao); c.kind = u8(kind | (kind == 0 ? 16 : 0)); c.uv[0] = bark ? part((u + 4) / 8) : part(u); c.uv[1] = bark ? part((t + 2) / 34) : part(1 - t); c.bend = s8(bend); c.rnd = s8(rnd); v.push_back(c); return u32(v.size() - 1);
    }
    static void quad(std::vector<u32>& o, u32 a, u32 b, u32 c, u32 d) { for (u32 i : {a, b, c, b, d, c}) o.push_back(i); }
    // a card that leaves the ground at `foot` towards `out`, first nearly upright, then bending over. n: what the light sees (mostly up: a tuft is a brush, not a board)
    void card(V3 foot, f32 a, f32 lean, f32 over, const Cut& c, f32 size, u32 rows, u32 kind, bool turned) {
        V3 out{std::cos(a), 0, std::sin(a)}, side{-out.z, 0, out.x}; f32 el = 1.5708f - lean, rnd = r.f(), step = c.h * size / f32(rows), half = c.w * size * .5f; V3 p = foot; u32 l0 = 0, r0 = 0;
        for (u32 k = 0; k <= rows; k++) { f32 t = f32(k) / f32(rows), up = c.y1 + (c.y0 - c.y1) * t, ul = turned ? c.x1 : c.x0, ur = turned ? c.x0 : c.x1; V3 n = V3{0, 1, 0} + out * (.35f + .25f * t); u32 l = corner(p - side * half, n - side * .25f, ul, up, kind, t, rnd, .42f + .58f * t), q = corner(p + side * half, n + side * .25f, ur, up, kind, t, rnd, .42f + .58f * t); if (k) quad(leaf, l0, r0, l, q); l0 = l; r0 = q; p = p + (out * std::cos(el) + V3{0, std::sin(el), 0}) * step; el -= over / f32(rows); }
    }
    void tuft(std::initializer_list<const Cut*> cuts, u32 cards, f32 spread, f32 size, u32 rows, u32 kind) { f32 a0 = r.f() * TAU; for (u32 i = 0; i < cards; i++) { f32 a = a0 + (f32(i) + r.range(-.25f, .25f)) * TAU / f32(cards) * (cards > 3 ? 1.f : .5f + .5f * f32(i & 1)), q = spread * r.range(.3f, 1.f); card({std::cos(a) * q, -.015f, std::sin(a) * q}, a, r.range(.05f, .22f), r.range(.10f, .50f), **(cuts.begin() + i % cuts.size()), size * r.range(.82f, 1.12f), rows, kind, r.chance(.5f)); } }
    // single blades that arch out of one foot
    void blades(u32 n, f32 h, f32 r0, f32 wide, u32 rows, f32 arch) {
        for (u32 i = 0; i < n; i++) { f32 a = r.f() * TAU, q = std::sqrt(r.f()) * r0, b = a + r.range(-.8f, .8f), len_ = h * r.range(.55f, 1.15f), el = r.range(1.15f, 1.52f), rnd = r.f(), w = wide * r.range(.7f, 1.2f), bow = arch * r.range(.5f, 1.3f); V3 out{std::cos(b), 0, std::sin(b)}, side{-out.z, 0, out.x}, p{std::cos(a) * q, -.02f, std::sin(a) * q}; u32 l0 = 0, q0 = 0;
            for (u32 k = 0; k <= rows; k++) { f32 t = f32(k) / f32(rows), ww = w * (1 - t * t * .85f); V3 nn = V3{0, 1, 0} + out * (.30f * std::sin(el)); if (k == rows) { u32 e = corner(p, nn, .5f, 1 - t, 10, t, rnd, 1); wood.push_back(l0); wood.push_back(q0); wood.push_back(e); break; } u32 l = corner(p - side * ww, nn, 0, 1 - t, 10, t, rnd, .45f + .55f * t), e = corner(p + side * ww, nn, 1, 1 - t, 10, t, rnd, .45f + .55f * t); if (k) quad(wood, l0, q0, l, e); l0 = l; q0 = e; p = p + (out * std::cos(el) + V3{0, std::sin(el), 0}) * (len_ / f32(rows)); el -= bow / f32(rows) * (.5f + t); } }
    }
    // a low dome with a picture seen from above; its rim lies on the ground and is cut out by the picture
    void heap(const Cut& c, f32 high, u32 sides, u32 rings, u32 kind) {
        f32 rnd = r.f(), turn = r.f() * TAU, ph = r.f() * TAU; auto at = [&](f32 q, f32 a) { f32 x = std::cos(a) * q, z = std::sin(a) * q, lump = .75f + .25f * std::sin(a * 2 + ph) + .2f * std::sin(a * 3 - ph * 2); f32 y = high * (1 - q * q) * lump - .006f * q * q; V3 n{x * high * 5 * lump, 1, z * high * 5 * lump}; return corner({x * c.w * .5f, y, z * c.h * .5f}, n, (c.x0 + c.x1) * .5f + (c.x1 - c.x0) * .5f * std::cos(a + turn) * q, (c.y0 + c.y1) * .5f + (c.y1 - c.y0) * .5f * std::sin(a + turn) * q, kind, 0, rnd, .72f + .28f * (1 - q)); };
        u32 mid = at(0, 0); std::vector<u32> last, now; for (u32 k = 1; k <= rings; k++) { now.clear(); for (u32 i = 0; i < sides; i++) now.push_back(at(f32(k) / f32(rings), f32(i) * TAU / f32(sides))); for (u32 i = 0; i < sides; i++) { u32 j = (i + 1) % sides; if (k == 1) { leaf.push_back(mid); leaf.push_back(now[j]); leaf.push_back(now[i]); } else quad(leaf, last[i], last[j], now[i], now[j]); } last = now; }
    }
    // a stem or a branch: a bent tube. kind 1..8 = bark of that layer
    void tube(const V3* p, u32 n, f32 r0, f32 r1, u32 sides, u32 kind, f32 bend0, f32 bend1, f32 rnd) {
        std::vector<u32> last, now; f32 along = 0; for (u32 k = 0; k < n; k++) { V3 d = norm(p[std::min(k + 1, n - 1)] - p[k ? k - 1 : 0], {0, 1, 0}), x = norm(cross(d, std::abs(d.y) > .9f ? V3{1, 0, 0} : V3{0, 1, 0})), y = cross(d, x); f32 t = f32(k) / f32(n - 1), q = mix(r0, r1, t); if (k) along += len(p[k] - p[k - 1]); now.clear(); for (u32 i = 0; i <= sides; i++) { f32 a = f32(i) * TAU / f32(sides); V3 o = x * std::cos(a) + y * std::sin(a); now.push_back(corner(p[k] + o * q, o, f32(i) / f32(sides), along * 1.4f, kind, mix(bend0, bend1, t), rnd, .9f)); } if (k) for (u32 i = 0; i < sides; i++) quad(wood, last[i], last[i + 1], now[i], now[i + 1]); last = now; }
    }
    void spray(V3 foot, f32 a, f32 el, f32 size, const Cut& c, f32 bend, f32 drop) { // a twig with its leaves, held flat to the light
        V3 out{std::cos(a), 0, std::sin(a)}, side{-out.z, 0, out.x}; f32 rnd = r.f(), half = size * .5f, tilt = r.range(-.35f, .35f); V3 p = foot; u32 l0 = 0, q0 = 0; side = norm(side + V3{0, tilt, 0}); bool turned = r.chance(.5f);
        for (u32 k = 0; k <= 2; k++) { f32 t = f32(k) * .5f, tv = c.y1 + (c.y0 - c.y1) * t; V3 n = norm(cross(side, out * std::cos(el) + V3{0, std::sin(el), 0})); if (n.y < 0) n = n * -1.f; n = n + V3{0, .5f, 0}; u32 l = corner(p - side * half, n, turned ? c.x1 : c.x0, tv, 0, bend + .3f * t, rnd, .85f + .15f * t), q = corner(p + side * half, n, turned ? c.x0 : c.x1, tv, 0, bend + .3f * t, rnd, .85f + .15f * t); if (k) quad(leaf, l0, q0, l, q); l0 = l; q0 = q; p = p + (out * std::cos(el) + V3{0, std::sin(el), 0}) * (size * .5f); el -= drop; }
    }
    void seedling(f32 high, u32 sprays, f32 size, std::initializer_list<const Cut*> cuts, u32 sides, bool stem) {
        V3 p[4]; f32 a = r.f() * TAU, lean = r.range(.05f, .25f); for (u32 k = 0; k < 4; k++) { f32 t = f32(k) / 3; p[k] = {std::cos(a) * lean * high * t * t, high * t - .02f, std::sin(a) * lean * high * t * t}; } if (stem) tube(p, 4, .005f * high + .002f, .0015f, sides, 5, 0, .8f, r.f());
        for (u32 i = 0; i < sprays; i++) { f32 t = .30f + .70f * (f32(i) + .5f) / f32(sprays), f = t * 3; u32 k = std::min(2u, (u32)f); spray(mix(p[k], p[k + 1], f - f32(k)), a + f32(i) * 2.4f + r.range(-.4f, .4f), r.range(.05f, .55f), size * r.range(.75f, 1.2f) * (1.15f - .4f * t), **(cuts.begin() + i % cuts.size()), .3f + .5f * t, r.range(.15f, .45f)); }
    }
    void branch(f32 l, f32 thick, u32 side_, u32 sides, u32 bark) { // dead wood that came down: it touches the ground here and there, side twigs hold it up
        f32 a = 0; V3 q{-l * .5f, .02f + thick, 0}, p[6]; for (u32 k = 0; k < 6; k++) { p[k] = q; a += r.range(-.22f, .22f); q = q + V3{std::cos(a), 0, std::sin(a)} * (l / 5); q.y = thick + r.range(.0f, .05f) * l * .5f; } f32 rnd = r.f(); tube(p, 6, thick, thick * .35f, sides, bark, 0, 0, rnd);
        for (u32 i = 0; i < side_; i++) { u32 k = 1 + i % 4; V3 s[4]; f32 b = (i & 1 ? 1.f : -1.f) * r.range(.5f, 1.0f), m = l * r.range(.14f, .34f), up = r.range(-.1f, .5f); s[0] = p[k]; for (u32 j = 1; j < 4; j++) { s[j] = s[j - 1] + V3{std::cos(b), up, std::sin(b)} * (m / 3); s[j].y = std::max(s[j].y, .004f); b += r.range(-.3f, .3f); up -= .15f; } tube(s, 4, thick * .42f, thick * .1f, std::max(3u, sides - 2), bark, 0, 0, rnd); }
    }
    void begin(u32 seed) { r = Rng(seed); wood.clear(); leaf.clear(); }
    void end(Kind& k, u32 level) { u32 a = (u32)ix.size(); ix.insert(ix.end(), wood.begin(), wood.end()); u32 b = (u32)ix.size(); ix.insert(ix.end(), leaf.begin(), leaf.end()); u32 q[4] = {a, (u32)wood.size(), b, (u32)leaf.size()}; for (u32 l = level; l < 3; l++) memcpy(k.lod[l], q, sizeof q); }
};
}
void grown(std::vector<Kind>& kinds, std::vector<u8>& vs, std::vector<u32>& ix) {
    Grower g{kinds, {}, ix, {}, {}}; g.v.resize(vs.size() / 20); memcpy(g.v.data(), vs.data(), g.v.size() * 20); size_t had = g.v.size(), corners = ix.size();
    auto G = [](f32 x0, f32 y0, f32 x1, f32 y1, f32 w) { return Cut{x0 / 2048, y0 / 2048, x1 / 2048, y1 / 2048, w, w * (y1 - y0) / (x1 - x0)}; }; auto L = [](u32 x, u32 y) { return Cut{(f32(x) * 512 + 6) / 2048, (f32(y) * 512 + 6) / 4096, (f32(x) * 512 + 506) / 2048, (f32(y) * 512 + 506) / 4096, 1, 1}; };
    const Cut hayA = G(4, 1122, 508, 1534, .62f), hayB = G(516, 1066, 1020, 1534, .70f), turf = G(1028, 1358, 1532, 1534, .60f), rod = G(1540, 1096, 2044, 1534, .80f), oldA = G(1345, 0, 1559, 227, .34f), oldB = G(848, 775, 1045, 979, .32f), oldC = G(224, 781, 428, 993, .33f), oldD = G(1094, 997, 1350, 1275, .42f), needles = G(1024, 1792, 1280, 2048, .36f), moss = G(1284, 1791, 1539, 2047, .30f);
    const Cut maple = L(0, 4), yellow = L(1, 4), beech = L(1, 5), beechB = L(2, 5), hobble = L(0, 7), striped = L(1, 7), bare = L(2, 6), oak = L(0, 5);
    auto add = [&](Grown what, f32 H, f32 R, auto&& near_, auto&& far_) { u32 i = FIRST_GROWN + what; if (kinds.size() <= i) kinds.resize(i + 1); Kind k{}; k.H = H; k.R = R; k.r = .01f; k.low = 5; g.begin(900 + what * 17); near_(); g.end(k, 0); g.begin(900 + what * 17); far_(); g.end(k, 1); kinds[i] = k; };
    add(HayTall, .7f, .5f, [&] { g.tuft({&hayA, &hayB, &hayA}, 5, .10f, 1, 3, 11); }, [&] { g.tuft({&hayA, &hayB}, 3, .08f, 1.08f, 2, 11); });
    add(HayLow, .5f, .5f, [&] { g.tuft({&hayB, &hayA, &turf}, 5, .14f, .74f, 3, 11); }, [&] { g.tuft({&hayB, &hayA}, 3, .10f, .80f, 1, 11); });
    add(Turf, .25f, .4f, [&] { g.tuft({&turf}, 6, .20f, 1, 2, 11); }, [&] { g.tuft({&turf}, 4, .18f, 1.1f, 1, 11); });
    add(Goldenrod, .8f, .5f, [&] { g.tuft({&rod}, 4, .12f, 1, 3, 11); }, [&] { g.tuft({&rod}, 3, .10f, 1.05f, 1, 11); });
    add(Sedge, .3f, .35f, [&] { g.blades(46, .36f, .07f, .0020f, 4, 2.3f); }, [&] { g.blades(18, .36f, .08f, .0042f, 2, 2.0f); });
    add(HeapA, .05f, .2f, [&] { g.heap(oldA, .045f, 12, 3, 12); }, [&] { g.heap(oldA, .035f, 7, 1, 12); });
    add(HeapB, .05f, .2f, [&] { g.heap(oldC, .055f, 12, 3, 12); }, [&] { g.heap(oldB, .040f, 7, 1, 12); });
    add(HeapC, .05f, .25f, [&] { g.heap(oldD, .040f, 12, 3, 12); }, [&] { g.heap(oldD, .030f, 7, 1, 12); });
    add(NeedleHeap, .03f, .2f, [&] { g.heap(needles, .022f, 10, 2, 12); }, [&] { g.heap(needles, .015f, 6, 1, 12); });
    add(MossHeap, .06f, .2f, [&] { g.heap(moss, .065f, 12, 3, 13); }, [&] { g.heap(moss, .050f, 7, 1, 13); });
    add(BeechSprout, .8f, .5f, [&] { g.seedling(.78f, 9, .34f, {&beech, &beechB, &beech}, 5, true); }, [&] { g.seedling(.78f, 6, .38f, {&beech, &beechB}, 3, true); });
    add(MapleSprout, .6f, .4f, [&] { g.seedling(.55f, 6, .32f, {&striped, &yellow, &maple}, 5, true); }, [&] { g.seedling(.55f, 4, .36f, {&striped, &maple}, 3, true); });
    add(OakSprout, .5f, .4f, [&] { g.seedling(.48f, 6, .34f, {&oak, &bare, &oak}, 5, true); }, [&] { g.seedling(.48f, 4, .38f, {&oak}, 3, true); });
    add(Hobble, .7f, .5f, [&] { g.seedling(.70f, 7, .40f, {&hobble}, 5, true); }, [&] { g.seedling(.70f, 5, .44f, {&hobble}, 3, true); });
    add(BranchA, .15f, .8f, [&] { g.branch(1.5f, .017f, 7, 6, 2); }, [&] { g.branch(1.5f, .018f, 4, 3, 2); });
    add(BranchB, .12f, .5f, [&] { g.branch(.85f, .010f, 6, 5, 5); }, [&] { g.branch(.85f, .011f, 3, 3, 5); });
    vs.resize(g.v.size() * 20); memcpy(vs.data(), g.v.data(), vs.size()); LOG("wood: %u shapes grown, %zu corners, %zu triangles", u32(GROWN), g.v.size() - had, (ix.size() - corners) / 3);
}
}
