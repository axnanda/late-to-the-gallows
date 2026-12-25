// The player's two hands on what he holds: where each palm lies on each gun, how far the fingers close (grips.inc, worked out from the models by tools/guns/fit_hands.py), and what the hands do while a gun is worked: the bolt, the slide, the magazine, a shell out of the pouch, the crank. They hold on to the moving parts, whatever those do. Gun space, for a right-handed man; the left-handed one is his mirror picture (anim/rig.cpp).
#include "motion.h"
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
struct Key { f32 u; const char* at; bool hit = false; };
struct Prog { const char* work; int hand /* 0 left, 1 right */; int count; Key key[9]; };
// what each hand does while the work runs from 0 to 1. A place the gun has not is left out. The hand goes through them in one curve; at a hit it comes fast and stops there. magp: at the pouch, where the magazine will be
const Prog progs[] = {
    {"bolt_cycle", 1, 4, {{0, "R"}, {.13f, "bolt", true}, {.80f, "bolt"}, {1, "R"}}}, {"big_cycle", 1, 4, {{0, "R"}, {.15f, "bolt", true}, {.81f, "bolt"}, {1, "R"}}}, {"lever_cycle", 1, 4, {{0, "R"}, {.05f, "lever"}, {.84f, "lever"}, {.95f, "R"}}},
    {"clear", 0, 7, {{0, "L"}, {.10f, "slap", true}, {.15f, "slap"}, {.28f, "charge", true}, {.62f, "charge"}, {.92f, "L"}, {1, "L"}}}, {"clear", 0, 4, {{0, "L"}, {.26f, "slide", true}, {.62f, "slide"}, {.92f, "L"}}}, {"clear", 1, 4, {{0, "R"}, {.22f, "bolt", true}, {.76f, "bolt"}, {.96f, "R"}}},
    {"mag", 0, 8, {{0, "L"}, {.03f, "L"}, {.145f, "mag"}, {.645f, "mag"}, {.70f, "under"}, {.755f, "slap", true}, {.80f, "slap"}, {.95f, "L"}}},
    {"mag_empty", 0, 9, {{0, "L"}, {.02f, "L"}, {.13f, "under"}, {.31f, "magp"}, {.40f, "mag"}, {.645f, "mag"}, {.775f, "charge", true}, {.885f, "charge"}, {.99f, "L"}}},
    {"mag_empty", 0, 9, {{0, "L"}, {.02f, "L"}, {.13f, "under"}, {.31f, "magp"}, {.40f, "mag"}, {.645f, "mag"}, {.73f, "slap", true}, {.78f, "slap"}, {.95f, "L"}}}, {"mag_empty", 1, 5, {{0, "R"}, {.68f, "R"}, {.775f, "rack", true}, {.89f, "rack"}, {1, "R"}}}, {"clear", 1, 4, {{0, "R"}, {.22f, "rack", true}, {.70f, "rack"}, {.96f, "R"}}},
    {"bigmag", 0, 5, {{0, "L"}, {.05f, "L"}, {.18f, "mag"}, {.67f, "mag"}, {.80f, "L"}}}, {"bigmag", 1, 5, {{0, "R"}, {.70f, "R"}, {.76f, "bolt", true}, {.94f, "bolt"}, {1, "R"}}},
    {"pistol", 0, 5, {{0, "L"}, {.01f, "L"}, {.095f, "mag"}, {.65f, "mag"}, {.80f, "L"}}}, {"pistol_empty", 0, 7, {{0, "L"}, {.01f, "L"}, {.24f, "magp"}, {.36f, "mag"}, {.585f, "mag"}, {.72f, "slide", true}, {.80f, "slide"}}},
    {"clip", 1, 8, {{0, "R"}, {.08f, "bolt", true}, {.20f, "bolt"}, {.30f, "R"}, {.70f, "R"}, {.77f, "bolt", true}, {.90f, "bolt"}, {1, "R"}}}, {"clip", 0, 7, {{0, "L"}, {.08f, "L"}, {.26f, "pouch"}, {.42f, "feed", true}, {.64f, "feed"}, {.76f, "L"}, {1, "L"}}},
    {"one", 0, 5, {{0, "pouch"}, {.08f, "pouch"}, {.42f, "gate", true}, {.70f, "gate"}, {1, "pouch"}}}, {"one", 0, 5, {{0, "pouch"}, {.08f, "pouch"}, {.42f, "feed", true}, {.70f, "feed"}, {1, "pouch"}}},
    {"one_open", 1, 4, {{0, "R"}, {.10f, "bolt", true}, {.24f, "bolt"}, {.36f, "R"}}}, {"one_open", 0, 6, {{0, "L"}, {.20f, "L"}, {.36f, "pouch"}, {.58f, "feed", true}, {.76f, "feed"}, {1, "pouch"}}},
    {"one_both", 1, 6, {{0, "R"}, {.10f, "bolt", true}, {.24f, "bolt"}, {.34f, "R"}, {.83f, "bolt", true}, {.95f, "bolt"}}}, {"one_both", 0, 6, {{0, "L"}, {.20f, "L"}, {.36f, "pouch"}, {.54f, "feed", true}, {.68f, "feed"}, {.82f, "L"}}},
    {"one_shut", 1, 4, {{0, "R"}, {.66f, "R"}, {.83f, "bolt", true}, {.95f, "bolt"}}}, {"one_shut", 0, 4, {{0, "pouch"}, {.32f, "feed", true}, {.56f, "feed"}, {.80f, "L"}}},
    {"crank", 1, 5, {{0, "R"}, {.07f, "crank"}, {.615f, "crank"}, {.72f, "R"}, {1, "R"}}}, {"crank", 0, 6, {{0, "L"}, {.58f, "L"}, {.72f, "pouch"}, {.86f, "feed", true}, {.90f, "feed"}, {.99f, "L"}}},
    {"break", 0, 8, {{0, "L"}, {.20f, "L"}, {.38f, "pouch"}, {.56f, "feed", true}, {.64f, "feed"}, {.76f, "L"}, {.82f, "L"}, {1, "L"}}},
    {"cylinder", 0, 8, {{0, "L"}, {.07f, "cyl", true}, {.20f, "cyl"}, {.36f, "pouch"}, {.52f, "cyl", true}, {.62f, "cyl"}, {.85f, "cyl"}, {.98f, "L"}}},
    {"check", 0, 8, {{0, "L"}, {.03f, "L"}, {.17f, "mag"}, {.62f, "mag"}, {.69f, "under"}, {.76f, "slap", true}, {.80f, "slap"}, {.97f, "L"}}},
};
struct Moved { char name[12] = ""; Pose off; }; Moved moved[10]; u32 movedN = 0, model = 0; const Spot* mine_[12]; u32 mineN = 0;
Given now[2]; Flow flow[2]; bool away = true; f32 ready = 1; Pose magAtPouch; bool magPouch = false; const Prog* was[2] = {}; const Spot* rest_[2] = {}; f64 last = 0; bool known = false; f32 pinch = 0; V3 load; draw::Obj thing; u32 thingIs = 0;
const Spot* spotOf(const char* n) { for (u32 i = 0; i < mineN; i++) if (!strcmp(mine_[i]->name, n)) return mine_[i]; return nullptr; }
static Pose eyeGun() { return canon(inverse(Vw.seen) * W_.shown); }   // the gun before his eyes, as a right-handed man has it
// a place that lies on a moving part goes along with it: the palm all the way, the wrist turns a third of it
Given at(const Spot& s) {
    Given g; g.k = 1; g.p = s.p; g.d = s.d; g.n = s.n; g.along = s.along; g.out = s.out; memcpy(g.f, s.f, sizeof g.f); g.slip = !strcmp(s.name, "L") && !*s.part ? .16f : 0; if (!*s.part || !model) return g;
    const auto& m = res::get(model); i32 i = m.piece(s.part); if (i < 0) return g; const Pose r = m.pieces[(size_t)i].rest; for (u32 k = 0; k < movedN; k++) if (!strncmp(moved[k].name, s.part, 11)) { Pose t = r * moved[k].off * inverse(r); g.p = t * g.p; const f32 share = !strcmp(s.part, "crank") ? 0.f : !strcmp(s.part, "lever") || !strcmp(s.part, "mag") ? 1.f : .35f; Quat q = nlerp(Quat{}, t.q, share); g.d = rot(q, g.d); g.n = rot(q, g.n); } return g;
}
Given pouch() { const Pose G = eyeGun(); Quat q = conj(G.q); Given g = rest_[0] ? at(*rest_[0]) : Given{}; g.k = 1; g.slip = 0; g.p = inverse(G) * V3{-.17f, -.40f, -.24f}; g.d = rot(q, norm(V3{.25f, -.85f, -.45f})); g.n = rot(q, norm(V3{.75f, .1f, .6f})); if (auto* s = spotOf("gate") ? spotOf("gate") : spotOf("feed")) { memcpy(g.f, s->f, sizeof g.f); g.along = s->along; g.out = s->out; } return g; }
Palm palmOf(const Given& g) { Palm p; p.p = g.p; p.d = g.d; p.n = g.n; p.along = g.along; p.out = g.out; memcpy(p.f, g.f, sizeof p.f); return p; }
Given givenOf(const Palm& p, f32 slip) { Given g; g.k = 1; g.p = p.p; g.d = p.d; g.n = p.n; g.along = p.along; g.out = p.out; g.slip = slip; memcpy(g.f, p.f, sizeof g.f); return g; }
Palm laidOn(const Pose& t, Palm p) { p.p = t * p.p; p.d = rot(t.q, p.d); p.n = rot(t.q, p.n); return p; }
// Hands on a gun are never quite still. The first finger lies along the frame until he aims, then settles on the trigger and pulls with the shot; the others give a little and close again with every knock; now and then a hand opens and takes a better hold
struct Life { f32 finger = 0, pull = 0, squeeze = 0, next = 6, t = 9; int hand = 0; f32 slide = 0; f32 wait = 0; } life; Rng dice{77};
void alive(Given* g, const guns::Spec& s, bool idle, f32 dt) {
    const auto& r = guns::mine(); const f32 t = f32(std::fmod(W.time, 600.0)); const bool trigger = s.tool == guns::Tool::None && rest_[1] && rest_[1]->f[1][0] + rest_[1]->f[1][1] < rest_[1]->f[2][0] + rest_[1]->f[2][1] - .35f, shot = r.wait > life.wait + .01f; life.wait = r.wait; if (shot) { life.pull = 1; life.squeeze = 1; }
    life.finger = ease(life.finger, S.aiming > .12f || r.wait > 0 || C.fireA.down ? 1.f : 0.f, S.aiming > .12f || r.wait > 0 ? 13.f : 3.5f, dt); life.pull = std::max(C.fireA.down && S.aiming > .1f ? std::min(life.pull, .55f) : 0.f, life.pull - dt * 7); life.squeeze = ease(life.squeeze, S.aiming * .25f + (L.run ? .35f : 0.f), 6, dt);
    if (idle && trigger) { auto* f = g[1].f[1]; const f32 k = 1 - smooth(0, 1, life.finger); f[0] = mix(f[0], -.10f, k); f[1] = mix(f[1], .16f, k); f[2] = mix(f[2], .10f, k); f[1] += .16f * life.pull; f[2] += .10f * life.pull; }
    if (idle && S.aiming > .02f && (s.key == "pump" || s.key == "bolt" || s.key == "lever")) { auto* f = g[1].f[0]; const f32 k = smooth(.1f, .8f, S.aiming), to[5] = {-.10f, .12f, .10f, -.52f, .10f}; for (int j = 0; j < 5; j++) f[j] = mix(f[j], to[j], k); }   // over the wrist of a straight stock the thumb stood before his eye like a post: while he aims it lies down along the side
    life.t += dt / .75f; if (life.t > 1 && (life.next -= dt * (S.aiming > .3f ? .35f : 1)) <= 0) { life.next = 5 + dice.f() * 11; life.t = 0; life.hand = dice.f() < .72f ? 0 : 1; life.slide = dice.range(-.014f, .014f); }
    for (int h = 0; h < 2; h++) {
        const f32 open = idle && life.t < 1 && life.hand == h ? std::sin(life.t * PI) : 0.f, tired = 1 - W_.arms;
        for (int i = 0; i < 5; i++) { if (h && i == 1 && trigger) continue; const f32 o = f32(h * 5 + i) * 1.93f, drift = (std::sin(t * .37f + o) * std::sin(t * .23f + o * 2.1f)) * .045f + std::sin(t * 9.1f + o) * .012f * (tired + S.shake * 1.5f), ripple = open * clampf(1.2f - .16f * std::abs(f32(i) - 2.f)); for (int j = 0; j < 3; j++) g[h].f[i][j] += (drift + .05f * life.squeeze) * (j == 1 ? 1.f : .6f) - (i ? .34f : .20f) * ripple * (j == 2 ? .5f : 1.f); }
        if (!h && idle && !*rest_[0]->part) { const f32 k = life.t < 1 && life.hand == 0 ? std::sin(life.t * PI) : 0.f; g[0].p.z += life.slide * k; g[0].out += .007f * k; } else if (h) g[1].out += .002f * open;
    }
}
bool has(const Prog& p) { for (int i = 0; i < p.count; i++) { const char* a = p.key[i].at; if (strcmp(a, "pouch") && !spotOf(a) && strcmp(a, "slap") && strcmp(a, "under") && !(!strcmp(a, "magp") && spotOf("mag"))) return false; } return true; }
Given placeOf(const char* n, int h) {
    if (!strcmp(n, "pouch")) return pouch();
    if (!strcmp(n, "under")) { auto* a = spotOf("slap"); if (!a) a = spotOf("mag"); if (!a) a = rest_[h]; Given g = at(*a); g.p += V3{-.030f, -.075f, .015f}; Palm q = palmOf(g); fingers(q, anim::Grip::Open, .7f); return givenOf(q, 0); }   // clear of it, open: from here he slaps
    if (!strcmp(n, "magp")) { auto* a = spotOf("mag"); const auto& m = res::get(model); const i32 i = m.piece("mag"); Given g = at(*a); if (i < 0 || !magPouch) return pouch(); const Pose r = m.pieces[(size_t)i].rest, t = r * magAtPouch * inverse(r); g.p = t * a->p; g.d = rot(t.q, a->d); g.n = rot(t.q, a->n); return g; }
    auto* s = spotOf(n); if (!s) s = rest_[h]; return at(*s); }
}
void partShown(const char* n, const Pose& off) { for (u32 i = 0; i < movedN; i++) if (!strncmp(moved[i].name, n, 11)) { moved[i].off = off; return; } if (movedN < std::size(moved)) { auto& m = moved[movedN++]; size_t k = std::min<size_t>(strlen(n), 11); memcpy(m.name, n, k); m.name[k] = 0; m.off = off; } }
bool partAt(u32 i, const char*& part, Pose& off) { if (i >= movedN) return false; part = moved[i].name; off = moved[i].off; return true; }
bool handsKnown() { return known; }
void handsStart() { touchStart(); life = {}; model = 0; mineN = movedN = 0; known = false; was[0] = was[1] = nullptr; for (auto& f : flow) f.forget(); away = true; ready = 1; actsStart(); last = 0; if (thing) draw::drop(thing); thing = {}; thingIs = 0; }
// no gun in this picture: what is laid next starts from where the empty hands are
void handsRest() { away = true; if (thing) draw::show(thing, false); }
// The magazine goes with the hand: out of its well, in a bow down to the pouch and back, home with a knock. Empty, it is let go and falls while the hand fetches the next one already. Offsets from its place, in its own frame
bool magWay(const guns::Spec& s, std::string_view w, f32 u, f32 secs, u32 m, Pose& off) {
    static const struct { const char* w; f32 t[6]; bool drop; } ways[] = {{"mag", {.165f, .24f, .355f, .425f, .56f, .635f}, false}, {"mag_empty", {.15f, .21f, .33f, .39f, .56f, .635f}, true}, {"bigmag", {.19f, .28f, .385f, .435f, .56f, .655f}, false}, {"pistol", {.10f, .17f, .28f, .38f, .53f, .63f}, false}, {"pistol_empty", {.05f, .10f, .24f, .35f, .48f, .57f}, true}};
    magPouch = false; const auto* q = &ways[0]; for (auto& x : ways) if (w == x.w) { q = &x; magPouch = true; } if (!magPouch) return false; const auto& md = res::get(m); const i32 i = md.piece("mag"); if (i < 0) { magPouch = false; return false; }
    const Pose R = md.pieces[(size_t)i].rest, G = inverse(Vw.seen) * W_.shown, back = inverse(R); const bool small = s.hands == 1; const V3 way = small ? V3{0, -.15f, .052f} : V3{0, -.19f, .01f}, forth = small ? V3{0, -.12f, .042f} : V3{.0f, -.125f, .035f};
    const Pose P = inverse(G) * canon(Pose{{-.140f, -.300f, -.270f}, yawPitchRoll(.35f, small ? .9f : .45f, .30f)}) * Pose{{}, R.q}; const Pose O{R.p + way, R.q}, I{R.p + forth, axisAngle({1, 0, 0}, small ? .10f : -.13f) * R.q}; magAtPouch = back * P; const f32* t = q->t; Pose T = R;
    auto k = [&](int a) { return clampf((u - t[a]) / std::max(.001f, t[a + 1] - t[a])); };
    if (u <= t[0] || u >= t[5]) T = R; else if (u < t[1]) { const f32 x = k(0); T = mix(R, O, x * x); } else if (u < t[2]) { if (q->drop) { const f32 s_ = (u - t[1]) * secs; const V3 down = rot(conj(W_.shown.q), {0, -1, 0}); T = O; T.p += norm(way) * (.9f * s_) + down * (4.9f * s_ * s_); T.q = axisAngle({1, 0, 0}, 2.6f * s_) * axisAngle({0, 0, 1}, 1.5f * s_) * R.q; } else { const f32 x = k(1), y = smooth(0, 1, x); T = mix(O, P, y); T.p += rot(conj(G.q), canon(V3{-.05f, .02f, .04f})) * std::sin(x * PI); } }
    else if (u < t[3]) T = P; else if (u < t[4]) { const f32 x = k(3), y = smooth(0, 1, x); T = {mix(P.p, I.p, y), nlerp(P.q, I.q, smooth(0, .8f, x))}; T.p += rot(conj(G.q), canon(V3{-.045f, -.015f, .02f})) * std::sin(x * PI); } else { const f32 x = k(4); T = mix(I, R, x * x * (2.f - x)); }
    off = back * T; return true;
}
// once a picture, after the gun and its parts have their places
void handsShow(u32 who_, const guns::Spec* s, u32 m, const Pose& gun, bool seen) {
    if (m != model) { model = m; mineN = movedN = 0; was[0] = was[1] = nullptr; if (s) for (auto& x : spots) if (s->key == x.gun && mineN < std::size(mine_)) mine_[mineN++] = &x; rest_[0] = spotOf("L"); rest_[1] = spotOf("R"); known = rest_[0] && rest_[1] && m; }
    f32 dt = clampf(f32(W.time - last), 0, .1f); last = W.time; if (!known || !s) { people::hands(who_, {}, {}); for (auto& f : flow) f.forget(); if (thing) draw::show(thing, false); return; }
    const auto& r = guns::mine(); const bool checks = W_.check > 0; const std::string_view w = checks ? std::string_view("check") : guns::work(); const f32 u = checks ? W_.check : r.done; const Pose G = eyeGun(), in = inverse(G);
    if (away) { away = false; for (int h = 0; h < 2; h++) { flow[h].on = true; flow[h].last = laidPalm(h); flow[h].v = {}; flow[h].what = 0; } }
    const bool small = s->hands == 1, late = r.raise < (small ? .62f : s->tool != guns::Tool::None ? .55f : .34f); if (r.raise > .9f) ready = ease(ready, 0, 10, dt); else ready = 1;
    for (int h = 0; h < 2; h++) {
        const Prog* p = nullptr; if (!w.empty()) for (auto& q : progs) if (!p && q.hand == h && w == q.work && has(q)) p = &q;
        Palm g; f32 slip = 0; if (!p) { const Given x = at(*rest_[h]); g = palmOf(x); slip = x.slip; } else {
            int i = 0; while (i + 1 < p->count && u >= p->key[i + 1].u) i++; const int n = p->count, id[4] = {std::max(i - 1, 0), i, std::min(i + 1, n - 1), std::min(i + 2, n - 1)}; const Key &a = p->key[i], &b = p->key[id[2]];
            if (id[1] == id[2] || !strcmp(a.at, b.at)) g = palmOf(placeOf(a.at, h)); else { Palm P[4]; f32 U[4]; for (int q = 0; q < 4; q++) { P[q] = palmOf(placeOf(p->key[id[q]].at, h)); U[q] = p->key[id[q]].u; } g = through(P, U, a.hit, b.hit, u); g.out += .026f * std::sin(clampf((u - a.u) / std::max(1e-4f, b.u - a.u)) * PI); /* it lifts off, and does not go through the gun */ } }
        if (s->tool == guns::Tool::Swing) g.d = norm(g.d + rot(in.q, {h ? -.10f : .10f, .15f, -1.f}) * .85f, g.d);   // round a haft the wrist gives way: the forearm comes from behind, wherever the head of the tool is
        u32 id = 1 + (p ? u32(p - progs) + 1 : 0); f32 secs = .20f; Palm e = laidOn(G, g), t;
        if (W_.jolt > .01f) { const f32 j = std::min(W_.jolt, 1.4f); if (h) e.d = norm(e.d + V3{0, -.10f * j, 0}); else e.p += rot(G.q, {0, .002f * j, -.010f * j}); for (int f = 1; f < 5; f++) for (int q = 0; q < 3; q++) e.f[f][q] *= 1 + .07f * j; }   // the gun jumps in the hands before the hands go with it
        if (actPalm(h, e, true, t)) { e = t; id = 100 + actNumber(); secs = .22f; slip = 0; }
        else if (!h && !p && late) { e.p = small ? V3{-.075f, -.235f, -.235f} : V3{-.135f, -.250f, -.300f}; e.d = norm(small ? V3{.70f, .45f, -.55f} : V3{.35f, .30f, -.90f}); e.n = norm(small ? V3{.45f, -.25f, .85f} : V3{.55f, .80f, -.05f}); fingers(e, anim::Grip::Open); id = 60; secs = .26f; slip = 0; }   // it waits before his chest until the gun is there
        else if (!h && !p && small && armsWork() > .35f && S.aiming < .1f) { e = hangingPalm(0); id = 61; secs = .30f; slip = 0; }
        e = flow[h].go(e, id, dt, secs * (r.raise < 1 ? .8f : 1.f)); actNow(h, e); now[h] = givenOf(laidOn(in, e), slip);
    }
    Given out[2] = {now[0], now[1]}; alive(out, *s, w.empty() && !acting() && !late && armsWork() < .35f, dt); people::hands(who_, out[0], out[1]);
    // what he takes out of the pouch: seen between his fingers until it is in
    u32 want = 0; const bool one_ = w.starts_with("one"); const bool single = one_ || w == "clip" || (w == "cylinder" && u > .36f); if (single && u > (w == "one_open" || w == "one_both" ? .34f : .06f) && u < (w == "one_open" ? .72f : w == "one_shut" ? .52f : one_ ? .66f : w == "clip" ? .58f : .62f)) want = guns::roundModel(*s); if (want != thingIs) { if (thing) draw::drop(thing); thing = want ? draw::add(want, gun) : draw::Obj{}; thingIs = want; }
    if (thing) { const Given& g = now[0]; bool on = seen; Quat q = s->hands == 1 ? axisAngle({1, 0, 0}, -.5f) : Quat{}; draw::show(thing, on); if (on) draw::move(thing, gun * Pose{g.p + V3{0, .004f, 0}, q}); }
}
V3 handGoes(int h) { return now[h].p; }
}
