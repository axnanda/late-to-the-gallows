// The player's two hands on what he holds: where each palm lies on each gun, how far the fingers close (grips.inc, worked out from the models by tools/guns/fit_hands.py), and what the hands do while a gun is worked: the bolt, the slide, the magazine, a shell out of the pouch, the crank. They hold on to the moving parts, whatever those do. Gun space, for a right-handed man; the left-handed one is his mirror picture (anim/rig.cpp).
#include "parts.h"
#include "../anim/people.h"
#include "../guns/guns.h"
#include <cstring>
namespace player {
namespace {
using Given = anim::Held::Given; using guns::Doing;
struct Spot { const char *gun, *name, *part; V3 p, d, n; f32 along, out; anim::Fingers f; };
const Spot spots[] = {
#include "grips.inc"
};
struct Key { f32 u; const char* at; };
struct Prog { const char* work; int hand /* 0 left, 1 right */; int count; Key key[9]; };
// what each hand does while the work runs from 0 to 1. A place the gun has not is left out
const Prog progs[] = {
    {"bolt_cycle", 1, 4, {{0, "R"}, {.13f, "bolt"}, {.80f, "bolt"}, {1, "R"}}}, {"big_cycle", 1, 4, {{0, "R"}, {.15f, "bolt"}, {.81f, "bolt"}, {1, "R"}}}, {"lever_cycle", 1, 4, {{0, "R"}, {.05f, "lever"}, {.84f, "lever"}, {.95f, "R"}}},
    {"clear", 0, 4, {{0, "L"}, {.26f, "charge"}, {.62f, "charge"}, {.92f, "L"}}}, {"clear", 0, 4, {{0, "L"}, {.26f, "slide"}, {.62f, "slide"}, {.92f, "L"}}}, {"clear", 1, 4, {{0, "R"}, {.22f, "bolt"}, {.76f, "bolt"}, {.96f, "R"}}},
    {"mag", 0, 7, {{0, "L"}, {.05f, "L"}, {.16f, "mag"}, {.65f, "mag"}, {.72f, "slap"}, {.78f, "slap"}, {.95f, "L"}}}, {"mag_empty", 0, 7, {{0, "L"}, {.05f, "L"}, {.16f, "mag"}, {.645f, "mag"}, {.775f, "charge"}, {.88f, "charge"}, {.99f, "L"}}},
    {"mag_empty", 0, 7, {{0, "L"}, {.05f, "L"}, {.16f, "mag"}, {.645f, "mag"}, {.72f, "slap"}, {.78f, "slap"}, {.95f, "L"}}}, {"mag_empty", 1, 5, {{0, "R"}, {.68f, "R"}, {.775f, "rack"}, {.89f, "rack"}, {1, "R"}}}, {"clear", 1, 4, {{0, "R"}, {.22f, "rack"}, {.70f, "rack"}, {.96f, "R"}}},
    {"bigmag", 0, 5, {{0, "L"}, {.05f, "L"}, {.18f, "mag"}, {.67f, "mag"}, {.80f, "L"}}}, {"bigmag", 1, 5, {{0, "R"}, {.70f, "R"}, {.76f, "bolt"}, {.94f, "bolt"}, {1, "R"}}},
    {"pistol", 0, 5, {{0, "L"}, {.02f, "L"}, {.10f, "mag"}, {.66f, "mag"}, {.80f, "L"}}}, {"pistol_empty", 0, 6, {{0, "L"}, {.02f, "L"}, {.09f, "mag"}, {.59f, "mag"}, {.72f, "slide"}, {.80f, "slide"}}},
    {"clip", 1, 8, {{0, "R"}, {.08f, "bolt"}, {.20f, "bolt"}, {.30f, "R"}, {.70f, "R"}, {.77f, "bolt"}, {.90f, "bolt"}, {1, "R"}}}, {"clip", 0, 6, {{0, "L"}, {.12f, "L"}, {.28f, "pouch"}, {.42f, "feed"}, {.64f, "feed"}, {.76f, "L"}}},
    {"one", 0, 5, {{0, "pouch"}, {.08f, "pouch"}, {.42f, "gate"}, {.72f, "gate"}, {1, "pouch"}}}, {"one", 0, 5, {{0, "pouch"}, {.08f, "pouch"}, {.42f, "feed"}, {.72f, "feed"}, {1, "pouch"}}},
    {"crank", 1, 5, {{0, "R"}, {.07f, "crank"}, {.615f, "crank"}, {.72f, "R"}, {1, "R"}}}, {"crank", 0, 5, {{0, "L"}, {.60f, "L"}, {.72f, "pouch"}, {.86f, "feed"}, {.98f, "L"}}},
    {"break", 0, 7, {{0, "L"}, {.25f, "L"}, {.40f, "pouch"}, {.56f, "feed"}, {.64f, "feed"}, {.74f, "L"}, {1, "L"}}},
    {"cylinder", 0, 7, {{0, "L"}, {.08f, "cyl"}, {.22f, "cyl"}, {.38f, "pouch"}, {.52f, "cyl"}, {.85f, "cyl"}, {.98f, "L"}}},
};
struct Moved { char name[12] = ""; Pose off; }; Moved moved[10]; u32 movedN = 0, model = 0; const Spot* mine_[12]; u32 mineN = 0;
Given now[2]; Given join[2]; f32 joinT[2] = {}; const Prog* was[2] = {}; const Spot* rest_[2] = {}; f64 last = 0; bool known = false; f32 pinch = 0; V3 load; draw::Obj thing; u32 thingIs = 0;
const Spot* spotOf(const char* n) { for (u32 i = 0; i < mineN; i++) if (!strcmp(mine_[i]->name, n)) return mine_[i]; return nullptr; }
// a place that lies on a moving part goes along with it: the palm all the way, the wrist turns a third of it
Given at(const Spot& s) {
    Given g; g.k = 1; g.p = s.p; g.d = s.d; g.n = s.n; g.along = s.along; g.out = s.out; memcpy(g.f, s.f, sizeof g.f); g.slip = !strcmp(s.name, "L") && !*s.part ? .16f : 0; if (!*s.part || !model) return g;
    const auto& m = res::get(model); i32 i = m.piece(s.part); if (i < 0) return g; const Pose r = m.pieces[(size_t)i].rest; for (u32 k = 0; k < movedN; k++) if (!strncmp(moved[k].name, s.part, 11)) { Pose t = r * moved[k].off * inverse(r); g.p = t * g.p; const f32 share = !strcmp(s.part, "crank") ? 0.f : !strcmp(s.part, "lever") ? 1.f : .35f; Quat q = nlerp(Quat{}, t.q, share); g.d = rot(q, g.d); g.n = rot(q, g.n); } return g;
}
Given pouch() { Quat q = conj(W_.in.q); Given g = rest_[0] ? at(*rest_[0]) : Given{}; g.k = 1; g.slip = 0; g.p = inverse(W_.in) * V3{-.17f, -.40f, -.24f}; g.d = rot(q, norm(V3{.25f, -.85f, -.45f})); g.n = rot(q, norm(V3{.75f, .1f, .6f})); if (auto* s = spotOf("gate") ? spotOf("gate") : spotOf("feed")) { memcpy(g.f, s->f, sizeof g.f); g.along = s->along; g.out = s->out; } return g; }
Given blend(const Given& a, const Given& b, f32 k) { Given g = b; g.p = mix(a.p, b.p, k); g.d = norm(mix(a.d, b.d, k), b.d); g.n = norm(mix(a.n, b.n, k), b.n); g.along = mix(a.along, b.along, k); g.out = mix(a.out, b.out, k); g.slip = mix(a.slip, b.slip, k); for (int i = 0; i < 5; i++) for (int j = 0; j < 5; j++) g.f[i][j] = mix(a.f[i][j], b.f[i][j], k); return g; }
// Hands on a gun are never quite still. The first finger lies along the frame until he aims, then settles on the trigger and pulls with the shot; the others give a little and close again with every knock; now and then a hand opens and takes a better hold
struct Life { f32 finger = 0, pull = 0, squeeze = 0, next = 6, t = 9; int hand = 0; f32 slide = 0; f32 wait = 0; } life; Rng dice{77};
void alive(Given* g, const guns::Spec& s, bool idle, f32 dt) {
    const auto& r = guns::mine(); const f32 t = f32(std::fmod(W.time, 600.0)); const bool trigger = s.tool == guns::Tool::None && rest_[1] && rest_[1]->f[1][0] + rest_[1]->f[1][1] < rest_[1]->f[2][0] + rest_[1]->f[2][1] - .35f, shot = r.wait > life.wait + .01f; life.wait = r.wait; if (shot) { life.pull = 1; life.squeeze = 1; }
    life.finger = ease(life.finger, S.aiming > .12f || r.wait > 0 || C.fireA.down ? 1.f : 0.f, S.aiming > .12f || r.wait > 0 ? 13.f : 3.5f, dt); life.pull = std::max(C.fireA.down && S.aiming > .1f ? std::min(life.pull, .55f) : 0.f, life.pull - dt * 7); life.squeeze = ease(life.squeeze, S.aiming * .25f + (L.run ? .35f : 0.f), 6, dt);
    if (idle && trigger) { auto* f = g[1].f[1]; const f32 k = 1 - smooth(0, 1, life.finger); f[0] = mix(f[0], -.10f, k); f[1] = mix(f[1], .16f, k); f[2] = mix(f[2], .10f, k); f[1] += .16f * life.pull; f[2] += .10f * life.pull; }
    life.t += dt / .75f; if (life.t > 1 && (life.next -= dt * (S.aiming > .3f ? .35f : 1)) <= 0) { life.next = 5 + dice.f() * 11; life.t = 0; life.hand = dice.f() < .72f ? 0 : 1; life.slide = dice.range(-.014f, .014f); }
    for (int h = 0; h < 2; h++) {
        const f32 open = idle && life.t < 1 && life.hand == h ? std::sin(life.t * PI) : 0.f, tired = 1 - W_.arms;
        for (int i = 0; i < 5; i++) { if (h && i == 1 && trigger) continue; const f32 o = f32(h * 5 + i) * 1.93f, drift = (std::sin(t * .37f + o) * std::sin(t * .23f + o * 2.1f)) * .045f + std::sin(t * 9.1f + o) * .012f * (tired + S.shake * 1.5f), ripple = open * clampf(1.2f - .16f * std::abs(f32(i) - 2.f)); for (int j = 0; j < 3; j++) g[h].f[i][j] += (drift + .05f * life.squeeze) * (j == 1 ? 1.f : .6f) - (i ? .34f : .20f) * ripple * (j == 2 ? .5f : 1.f); }
        if (!h && idle && !*rest_[0]->part) { const f32 k = life.t < 1 && life.hand == 0 ? std::sin(life.t * PI) : 0.f; g[0].p.z += life.slide * k; g[0].out += .007f * k; } else if (h) g[1].out += .002f * open;
    }
}
bool has(const Prog& p) { for (int i = 0; i < p.count; i++) if (strcmp(p.key[i].at, "pouch") && !spotOf(p.key[i].at) && strcmp(p.key[i].at, "slap")) return false; return true; }
Given placeOf(const char* n, int h) { if (!strcmp(n, "pouch")) return pouch(); auto* s = spotOf(n); if (!s) s = rest_[h]; return at(*s); }
}
void partShown(const char* n, const Pose& off) { for (u32 i = 0; i < movedN; i++) if (!strncmp(moved[i].name, n, 11)) { moved[i].off = off; return; } if (movedN < std::size(moved)) { auto& m = moved[movedN++]; size_t k = std::min<size_t>(strlen(n), 11); memcpy(m.name, n, k); m.name[k] = 0; m.off = off; } }
bool partAt(u32 i, const char*& part, Pose& off) { if (i >= movedN) return false; part = moved[i].name; off = moved[i].off; return true; }
bool handsKnown() { return known; }
void handsStart() { touchStart(); model = 0; mineN = movedN = 0; known = false; was[0] = was[1] = nullptr; joinT[0] = joinT[1] = 0; life = {}; last = 0; if (thing) draw::drop(thing); thing = {}; thingIs = 0; }
// once a picture, after the gun and its parts have their places
void handsShow(u32 who_, const guns::Spec* s, u32 m, const Pose& gun, bool seen) {
    if (m != model) { model = m; mineN = movedN = 0; was[0] = was[1] = nullptr; joinT[0] = joinT[1] = 0; if (s) for (auto& x : spots) if (s->key == x.gun && mineN < std::size(mine_)) mine_[mineN++] = &x; rest_[0] = spotOf("L"); rest_[1] = spotOf("R"); known = rest_[0] && rest_[1] && m; }
    f32 dt = clampf(f32(W.time - last), 0, .1f); last = W.time; if (!known || !s) { people::hands(who_, {}, {}); if (thing) draw::show(thing, false); return; }
    const auto& r = guns::mine(); const std::string_view w = guns::work(); const f32 u = r.done;
    for (int h = 0; h < 2; h++) {
        const Prog* p = nullptr; if (!w.empty()) for (auto& q : progs) if (!p && q.hand == h && w == q.work && has(q)) p = &q;
        Given g; if (!p) g = at(*rest_[h]); else { int i = 0; while (i + 1 < p->count && u >= p->key[i + 1].u) i++; const Key &a = p->key[i], &b = p->key[std::min(i + 1, p->count - 1)]; f32 k = b.u > a.u ? smooth(0, 1, (u - a.u) / (b.u - a.u)) : 1; if (!strcmp(a.at, b.at)) g = placeOf(a.at, h); else { g = blend(placeOf(a.at, h), placeOf(b.at, h), k); g.out += .030f * std::sin(k * PI); /* it lifts off, and does not go through the gun */ } }
        if (s->tool == guns::Tool::Swing) g.d = norm(g.d + rot(conj(W_.in.q), {h ? -.10f : .10f, .15f, -1.f}) * .85f, g.d);   // round a haft the wrist gives way: the forearm comes from behind, wherever the head of the tool is
        if (p != was[h]) { join[h] = now[h]; joinT[h] = now[h].k > 0 ? 1.f : 0.f; was[h] = p; } if (joinT[h] > 0) { joinT[h] = std::max(0.f, joinT[h] - dt / .16f); g = blend(g, join[h], smooth(0, 1, joinT[h])); } now[h] = g;
    }
    Given out[2] = {now[0], now[1]}; alive(out, *s, w.empty(), dt); people::hands(who_, out[0], out[1]);
    // what he takes out of the pouch: seen between his fingers until it is in
    u32 want = 0; const bool single = w == "one" || w == "clip" || (w == "cylinder" && u > .36f); if (single && u > .06f && u < (w == "one" ? .66f : w == "clip" ? .58f : .62f)) want = guns::roundModel(*s); if (want != thingIs) { if (thing) draw::drop(thing); thing = want ? draw::add(want, gun) : draw::Obj{}; thingIs = want; }
    if (thing) { const Given& g = now[0]; bool on = seen; Quat q = s->hands == 1 ? axisAngle({1, 0, 0}, -.5f) : Quat{}; draw::show(thing, on); if (on) draw::move(thing, gun * Pose{g.p + V3{0, .004f, 0}, q}); }
}
V3 handGoes(int h) { return now[h].p; }
}
