// How people look for somebody: with method. An area has places that could hide a man (trunks, stacks, hedges, cars, closets, culverts). They take them one after another, walk to the side from which one sees BEHIND it,
// look there for a second and a half, and say so; nobody looks where a friend has just looked. With the mast everybody knows what everybody has checked; without it only those who stand within calling distance.
// Nothing here knows where the player is: the areas come from WARDEN's guess, the places from the world.
#include "crew.h"
#include "../cars/cars.h"
#include "../farm/farm.h"
#include "../forest/forest.h"
#include "../land/land.h"
namespace mind {
namespace {
enum HoleKind : u8 { Tree, Stack, Indoors, Under, Brush, Pipe, Car, Kinds };
struct Checked { V3 at; f64 t = -999; u32 who = 0; };   // who: one bit for each man that knows it
struct SearchState { Checked done[256]; u32 n = 0, behind = 0; f64 listenTill = -99, listenAt = -999; u8 vanished[Kinds] = {}; u8 likes = Kinds /* the kind he takes every time */; } S;
std::vector<forest::Tree> wood;
const char* const WORD[Kinds] = {"chk.tree", "chk.stack", "chk.room", "chk.under", "chk.brush", "chk.pipe", "chk.car"};
const char* const LIKES[Kinds] = {"likes.tree", "likes.stack", "likes.room", "likes.under", "likes.brush", "likes.pipe", "likes.car"};
u32 bitOf(const Man& m) { return 1u << (indexOf(m.id) - 1 & 31); }
u8 kindNamed(const std::string& k) { return k == "brush" ? Brush : k == "culvert" || k == "cellar" ? Pipe : k == "under" || k == "vehicle" ? Under : k == "hay" ? Stack : Indoors; }
bool known(V3 at, u32 bit) { for (auto& c : S.done) if (W.time - c.t < 420 && (c.who & bit) && close(flat(c.at), flat(at), 1.2f)) return true; return false; }
bool taken(const Man& m, V3 at) { for (auto& o : crew()) if (&o != &m && fit(o) && brainOf(o).hasHole && o.doing == Do::Search && close(flat(brainOf(o).hole.at), flat(at), 1.6f)) return true; return false; }

// the next place to look behind, within R of the middle of his area
bool pick(Man& m, Brain& b, V3 mid, f32 R) {
    f32 best = -1e9f; Hole out; u32 bit = bitOf(m);
    auto offer = [&](V3 at, f32 r, u8 kind) {
        f32 d = dist(flat(m.p), flat(at)); if (dist2(flat(at), flat(mid)) > R * R || known(at, bit) || taken(m, at)) return;
        f32 s = 14 * belief(at.x, at.z) - .17f * d - .03f * dist(flat(at), flat(mid)) + (kind == Tree ? 0 : .9f) + (kind == S.likes ? 1.6f : 0); if (s <= best) return;
        V3 u = norm(flat(at - m.p), {0, 0, -1}), side{-u.z, 0, u.x}; f32 a = r + 1.35f; V3 p; bool ok = false;
        for (f32 q : {1.f, -1.f}) { p = at + side * (a * q) + u * (r * .4f); if (stands(p.x, p.z) && openLine(p, p + u * .6f, .25f)) { ok = true; break; } }
        if (!ok) { p = at - u * a; if (!stands(p.x, p.z)) return; } best = s; out = {at + u * (r * .7f), p, r, kind}; };
    for (auto& h : farm::hides()) offer(h.p, h.r, kindNamed(h.kind));
    if (close(flat(mid), {-80, 0, 400}, 120)) for (auto& c : covers()) offer({c.x, m.p.y, c.z}, std::min(c.r, 1.6f), Stack);
    for (auto& c : cars::all()) if (len(flat(phys::vel(c.body))) < .5f) offer(c.at.p, 1.9f, Car);
    wood.clear(); forest::near(mid, R, wood); u32 n = 0; for (auto& t : wood) if (t.radius > .16f && ++n < 80) offer(t.p, t.radius, Tree);
    if (best < -1e8f) return false; out.stand.y = floorAt(out.stand.x, out.stand.z); b.hole = out; b.hasHole = true; b.holeT = 0; return true;
}
void checked(const Man& m, V3 at) { auto& c = S.done[S.n++ % 256]; c = {at, W.time, mast() ? ~0u : bitOf(m)}; S.behind++; }
void share(const Man& m) { // two who can hear each other tell what they have seen to
    u32 a = bitOf(m); for (auto& o : crew()) if (&o != &m && fit(o) && close(o.p, m.p, 18)) for (auto& c : S.done) if (c.who & a) c.who |= bitOf(o);
}
}

void searchStart() { S = {}; wood.clear(); wood.reserve(512); }
u32 lookedBehind() { return S.behind; }
bool listening() { return W.time < S.listenTill; }
void listenNow() { if (W.time - S.listenAt < 75 || !mast()) return; S.listenAt = W.time; S.listenTill = W.time + 9.5; wardenSays("listen", 5); }
void searchDone(V3) { for (auto& m : crew()) brainOf(m).hasHole = false; }

// He was lost here. What did he use? The second time it is a habit, and it is said aloud, so he can do something else.
void hidLike(V3 at) {
    u8 k = Tree; bool any = true; if (farm::room(at + V3{0, 1, 0})) k = Indoors; else if (forest::bush(at) > .35f) k = Brush; else { any = false; for (auto& h : farm::hides()) if (close(h.p, at, h.r + 3)) k = kindNamed(h.kind), any = true; if (!any) for (auto& c : cars::all()) if (close(c.at.p, at, 5)) k = Car, any = true; if (!any) any = forest::roof(at) > .3f; }
    if (!any || k >= Kinds) return; if (S.vanished[k] < 255) S.vanished[k]++; if (S.vanished[k] == 2 && mast()) { S.likes = k; wardenSays(LIKES[k], 1); }
}

void searchStep(Man& m, Brain& b, u32 k) {
    m.lamp = W.sunLux < 200; m.aim = toward(m.aim, .5f, W.dt * 2); b.bob += W.dt; if (u32(W.time * 60) % 60 == k) share(m);
    if (listening()) { // everybody stands, holds his breath and turns his ears: he hears nearly twice as well, and you hear nothing of them
        m.v = ease(m.v, {}, 8, W.dt); m.stance = toward(m.stance, .35f, W.dt * 2); m.head = 1.0f * std::sin(b.bob * .5f + f32(k)); return; }
    m.stance = toward(m.stance, 0, W.dt * 2); u32 far_ = u32(dist(flat(m.p), flat(b.spot)));
    if (!b.hasHole && far_ > 16) { // on his way there
        goTo(m, b, b.spot, far_ > 40 ? 3.2f : 2.0f, 13); if (len(m.v) > .1f) faceWay(m, 4); m.head = .6f * std::sin(b.bob * 1.3f); return; }
    // two in one area: the one with the higher number stays a few steps off and watches the other way
    const Man* lead = nullptr; for (auto& o : crew()) { if (&o == &m) break; if (fit(o) && o.doing == Do::Search && brainOf(o).team == b.team && b.team >= 0 && close(o.p, b.spot, 24)) lead = lead ? nullptr : &o; }   // the first looks, the second watches, the third looks...
    if (lead && brainOf(*lead).hasHole && close(lead->p, m.p, 22)) {
        V3 h = brainOf(*lead).hole.at, u = norm(flat(lead->p - h), {1, 0, 0}); V3 w = standAt(h + u * 5.5f + V3{-u.z, 0, u.x} * 3.f, .3f); b.hasHole = false;
        if (goTo(m, b, w, 1.8f, 1.6f)) { bool his = std::fmod(b.bob, 9.f) < 4; turnTo(m, his ? yawTo(m.p, h) : yawTo(h, m.p), 2.2f); m.head = .7f * std::sin(b.bob * .9f); } else { faceWay(m, 4); m.head = .5f * std::sin(b.bob * 1.4f); } return; }
    static const u8 most[] = {4, 6, 8, 9}; if (b.atSpot) { m.v = ease(m.v, {}, 5, W.dt); m.head = .8f * std::sin(b.bob * .8f); return; }
    if (!b.hasHole) { m.v = ease(m.v, {}, 6, W.dt); m.head = .9f * std::sin(b.bob * 1.1f); if ((b.wait += W.dt) < .5f) return; b.wait = 0; if (b.looked >= most[(int)W.hard & 3] || !pick(m, b, b.spot, 17)) { b.looked = 0; b.atSpot = true; say(m.id, m.p, "chk.clear", 9, 18); return; } if (b.looked == 0 || (b.hole.kind != Tree && b.looked % 2 == 0)) say(m.id, m.p, WORD[b.hole.kind], 14, 18); }
    if (b.holeT <= 0) { bool there = goTo(m, b, b.hole.stand, 1.55f, .45f); if (!there) { b.holeT -= W.dt; faceWay(m, 4); f32 e = wrapAngle(yawTo(m.p, b.hole.at) - m.yaw); m.head = ease(m.head, clampf(e, -1.1f, 1.1f), 5, W.dt); if (b.holeT < -14) { checked(m, b.hole.at); b.hasHole = false; } return; } b.holeT = .001f; }
    m.v = ease(m.v, {}, 8, W.dt); turnTo(m, yawTo(m.p, b.hole.at), 4.5f); m.head = ease(m.head, 0, 6, W.dt); m.stance = toward(m.stance, b.hole.kind == Under || b.hole.kind == Pipe ? .8f : 0, W.dt * 4); m.aim = toward(m.aim, .85f, W.dt * 3); b.holeT += W.dt;
    if (b.holeT > 1.6f) { clearView(m.p, m.yaw, 9, 1.2f); checked(m, b.hole.at); b.hasHole = false; b.holeT = 0; b.looked++; }
}
// In the line: his own lane, as far as the line has come (b.dAt); what could hide a man right and left of it he looks behind, and catches up
void sweepStep(Man& m, Brain& b, u32 k) {
    m.lamp = W.sunLux < 200; b.bob += W.dt; if (u32(W.time * 60) % 60 == k) share(m); if (listening()) { m.v = ease(m.v, {}, 8, W.dt); m.stance = toward(m.stance, .35f, W.dt * 2); m.head = std::sin(b.bob * .5f + f32(k)); return; }
    f32 far_ = dist(flat(m.p), flat(b.dAt)); m.stance = toward(m.stance, 0, W.dt * 2); m.aim = toward(m.aim, .6f, W.dt * 2); bool runs = far_ > 40;
    if (!b.hasHole && far_ < 12 && (b.wait += W.dt) > 1.1f) { b.wait = 0; V3 on = norm(flat(b.dFace - b.dAt), ahead(m.yaw)); if (pick(m, b, b.dAt + on * 5.f, 7)) { if (b.looked++ % 3 == 0) say(m.id, m.p, WORD[b.hole.kind], 16, 18); } }
    if (b.hasHole && far_ < 22) {
        if (b.holeT <= 0) { if (!goTo(m, b, b.hole.stand, 1.7f, .5f)) { b.holeT -= W.dt; faceWay(m, 4); m.head = ease(m.head, clampf(wrapAngle(yawTo(m.p, b.hole.at) - m.yaw), -1.1f, 1.1f), 5, W.dt); if (b.holeT < -8) { checked(m, b.hole.at); b.hasHole = false; } return; } b.holeT = .001f; }
        m.v = ease(m.v, {}, 8, W.dt); turnTo(m, yawTo(m.p, b.hole.at), 5); m.head = ease(m.head, 0, 6, W.dt); m.aim = toward(m.aim, .9f, W.dt * 3); if ((b.holeT += W.dt) > 1.1f) { clearView(m.p, m.yaw, 9, 1.2f); checked(m, b.hole.at); b.hasHole = false; b.holeT = 0; } return; }
    b.hasHole = false; if (goTo(m, b, b.dAt, runs ? 4.2f : far_ > 7 ? 2.1f : 1.2f, 1.4f)) turnTo(m, yawTo(b.dAt, b.dFace), 2.5f); else faceWay(m, 4); m.head = .85f * std::sin(b.bob * 1.1f + f32(k));
}
void searchSave(Out& o) { o.put((u32)sizeof S); o.put(S); } void searchLoad(In& i) { if (i.bad || i.get<u32>() != sizeof S) { i.bad = true; return; } S = i.get<SearchState>(); }
}
