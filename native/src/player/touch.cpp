// What his hands touch while they do not lie on a gun: rungs, the edge he climbs over, a wall beside him, wet branches, a door, the thing he works on, his own wounds, the water he swims in. And what stays on them: earth, blood, wet, cold.
// It asks the world for at most three rays every tenth of a second, changes nothing in the world and hands its wishes to people::reach(). A hand never jumps: place, turn and weight each ease.
#include "acts.h"
#include "../anim/people.h"
#include "../farm/farm.h"
#include "../hack/hack.h"
#include <cstring>
namespace player {
using people::Stains;
namespace {
using Wish = Lay;
struct Side { f32 k = 0; V3 p /* before him: his own feet and yaw */, palm{0, -1, 0}, along{0, 0, -1}; anim::Grip grip = anim::Grip::Rest; V3 wall, wallN; f32 wallK = 0; bool wallOn = false; };
Side sd[2]; f32 rayT = 0, branch = 0, branchT = 0, trip = 0; f64 last = 0; Stains st; f32 handWet = 0;
const V3 UP{0, 1, 0};
f32 bell(f32 x) { x = clampf(x); return std::sin(x * PI); }
f32 frac(f32 x) { return x - std::floor(x); }
bool is(std::string_view v, std::initializer_list<const char*> l) { for (auto x : l) if (v == x) return true; return false; }

// ---- a ladder: one hand goes up while the other holds. Even rungs left, odd ones right; a tree is hugged instead
void onRungs(Wish* w) {
    const auto& c = L.climb; const V3 f = ahead(c.yaw), r = rightOf(c.yaw); const f32 rung = c.tree ? .36f : .3f, on = smooth(.05f, .35f, c.t);
    for (int h = 0; h < 2; h++) {
        const f32 m = h ? 1.f : -1.f, u = (c.y + (c.tree ? 1.74f : 1.60f) - c.y0 - f32(h) * rung) / (2 * rung), n = std::floor(u), q = u - n, go = smooth(.55f, 1.f, q); V3 a = c.at; a.y = c.y0 + (f32(h) + 2 * (n + go)) * rung; const f32 off = bell((q - .55f) / .45f);
        if (c.tree) { a += r * (m * (c.r * .86f + .012f)) - f * (c.r * .42f + .02f * off + .01f); a.y -= .08f; w[h] = {on, a, norm(f * .45f - r * (m * .9f)), norm(UP * .75f + f * .55f + r * (-m * .1f)), off > .4f ? anim::Grip::Open : anim::Grip::Hold, 22}; }
        else { a += r * (m * .155f) - f * (.02f + .055f * off) + UP * (.012f + .03f * off); w[h] = {on, a, norm(f * .75f - UP * .66f), norm(f * .55f + UP * .75f), off > .35f ? anim::Grip::Hold : anim::Grip::Grip, 24}; }
    }
}
// ---- over a wall or up on something: both palms on the edge, then the body goes past them
void onEdge(Wish* w) {
    if (layEdge(w)) return;   // the edge that is there (acts_body.cpp); without one, the place where it should be
    const Over& o = L.over; const V3 r = cross(o.dir, UP); const f32 span = dist(flat(o.from), flat(o.to)), in_ = std::min(o.up > 1.2f ? .42f : .5f, span * .5f), k = smooth(.02f, .14f, o.k) * (1 - smooth(o.hop ? .62f : .70f, o.hop ? .80f : .92f, o.k)); if (o.up < .35f) return;
    for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f; if (o.hop && o.up < 1.1f && h != (who.left ? 1 : 0)) { V3 a = L.p + UP * 1.15f + o.dir * .25f + r * (m * .38f); w[h] = {k * .7f, a, -UP, norm(o.dir + r * (m * .4f)), anim::Grip::Open, 10}; continue; }   // a low rail: one hand is enough, the other keeps the balance
        V3 a = o.from + o.dir * in_ + r * (m * .21f); a.y = o.top + .022f; w[h] = {k, a, norm(-UP + o.dir * .12f), norm(o.dir + r * (-m * .28f)), o.up > 1.2f && o.k < .35f ? anim::Grip::Claw : anim::Grip::Flat, 20}; }
}
void swims(Wish* w, f32 yaw) {   // both arms forward, out and back, thumbs down on the way out
    const V3 f = ahead(yaw), r = rightOf(yaw); const f32 u = frac(L.stroke), out = smooth(.10f, .55f, u) * (1 - smooth(.62f, .98f, u)), fwd = smooth(.62f, 1.f, u) + (1 - smooth(0.f, .42f, u)), still = 1 - clampf(L.speed * 2); const V3 c = eyes().p;
    for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f, a = std::sin(f32(W.time) * 2.1f + m) * .06f * still; V3 p = c - UP * (.17f + .06f * out - a - .02f * m * std::sin(L.stroke * PI)) + f * (.27f + .33f * clampf(fwd)) + r * (m * (.075f + .37f * out)); w[h] = {.95f, p, norm(r * (m * (.35f + .5f * out)) - UP * (.8f - .3f * out) - f * (.35f * out)), norm(f + r * (m * (.1f + .6f * out))), anim::Grip::Flat, 13}; }
}
// ---- his own wounds. First he presses, then he winds: the hand goes round and round the limb
void tends(Wish* w, f32 yaw) {
    const Zone z = (Zone)B.tendOn; const auto& o = B.hole[B.tendOn]; const V3 f = ahead(yaw), r = rightOf(yaw), at = bodyPoint(z) + f * .10f; const bool press = o.care == 0; const f32 t = f32(W.time);
    for (int h = 0; h < 2; h++) {
        if ((z == Zone::ArmL && !h) || (z == Zone::ArmR && h)) { const f32 m = h ? 1.f : -1.f; w[h] = {.9f, eyes().p + f * .36f - UP * .27f - r * (m * .02f), norm(-f + UP * .5f), norm(r * -m + f * .25f), anim::Grip::Limp, 8}; continue; }   // the hurt arm is held out before him
        const f32 m = h ? 1.f : -1.f, a = t * 5.4f + (h ? PI : 0.f); V3 p = at; V3 palm = norm(-f - r * (m * .45f)); if (z == Zone::ArmL || z == Zone::ArmR) p = eyes().p + f * .33f - UP * .25f + r * ((z == Zone::ArmL ? -1.f : 1.f) * .16f);
        if (press) { p += r * (m * .012f) + UP * (.004f * std::sin(t * 23) + (h ? .02f : 0.f)); w[h] = {1, p, palm, norm(-r * m + f * .2f - UP * .2f), anim::Grip::Flat, 11}; }
        else { p += r * (.075f * std::cos(a)) + f * (.05f * std::sin(a)) + UP * (.018f * std::sin(t * .7f)); w[h] = {1, p, norm(at - p - f * .6f, palm), norm(-r * m + UP * .35f), anim::Grip::Pinch, 15}; }
    }
}
// ---- what he does now: the place of the offer under his hands
void works(Wish* w, f32 yaw, bool gun) {
    Doing_ d; if (!workNow(d)) return; const V3 e = eyes().p, f = ahead(yaw), r = rightOf(yaw); V3 to = d.at - e; const f32 l = len(to); const std::string_view v = d.verb; const f32 t = f32(W.time), k = d.k;
    const int lead = who.left || gun ? 0 : 1; auto near_ = [&](V3 p) { V3 q = p - (e - UP * .28f); const f32 n = len(q); return n > .68f ? e - UP * .28f + q * (.68f / n) : p; };
    if (l > 2.6f && !is(v, {"Mud", "Drink"})) return; V3 p = near_(d.at), way = norm(p - (e - UP * .25f), f); const f32 in_ = smooth(0, .22f, k) * (1 - smooth(.90f, 1.f, k));
    if (v == "Mud" || v == "Smear") { for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f, u = frac(k * 2.4f), down = 1 - smooth(.30f, .5f, u) + smooth(.88f, 1.f, u), a = t * 9 + m; V3 low = L.p + f * .42f + UP * .06f + r * (m * .12f), up = e + f * .15f - UP * (.10f + .05f * std::sin(a)) + r * (m * (.09f + .03f * std::cos(a))); w[h] = {in_, mix(up, low, down), down > .5f ? -UP : norm(-f - r * (m * .5f)), down > .5f ? f : norm(UP + f * .1f), down > .5f ? anim::Grip::Claw : anim::Grip::Open, 12}; } return; }
    if (v == "Drink") { for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f, u = smooth(.25f, .45f, frac(k * 2)) * (1 - smooth(.85f, 1.f, frac(k * 2))); V3 low = L.p + f * .4f + UP * .05f, up = e + f * .13f - UP * .11f; w[h] = {in_, mix(low, up, u) + r * (m * .035f), norm(UP * .8f - r * (m * .55f)), norm(f - r * (m * .3f) + UP * .2f * u), anim::Grip::Slab, 10}; } return; }
    if (is(v, {"Press", "Red button", "Record"})) { p += way * (-.05f + .05f * bell(frac(k * 1.0f))); w[lead] = {smooth(0, .2f, k) * (1 - smooth(.92f, 1.f, k)), p - way * .06f, norm(-UP + way * .3f), way, anim::Grip::Point, 14}; return; }
    if (is(v, {"Cut", "Splice", "Wire"})) { for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f; if (gun && h != lead) continue; w[h] = {in_, p + r * (m * .05f) + way * (-.03f), norm(-r * m - UP * .3f), norm(way + UP * .1f), anim::Grip::Pinch, 12}; } return; }
    if (is(v, {"Break", "Pull", "Pull out", "Tip it over", "Force", "Pry"})) { const f32 jerk = std::pow(std::abs(std::sin(t * 4.2f)), 3.f); for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f; if (gun && h != lead) continue; w[h] = {in_, p + r * (m * .09f) - way * (.07f * jerk), norm(way - UP * .5f), norm(way * .5f + UP * .6f), anim::Grip::Grip, 16}; } return; }
    // take, pick up, open, set down, fill and whatever else: open on the way, closed when it is there
    const bool two = k > 0 && d.seconds > 1.5f && !gun; const f32 shut = smooth(.35f, .55f, k); const bool low = p.y < e.y - .6f; for (int h = 0; h < 2; h++) { if (!two && h != lead) continue; const f32 m = h ? 1.f : -1.f, fuss = two ? 1.f : 0.f; V3 q = p + r * (m * .055f * fuss) + UP * (.012f * std::sin(t * 6.3f + m) * fuss) - way * (.02f + .015f * std::sin(t * 4.1f + m * 2) * fuss); w[h] = {in_, q, low ? norm(-UP + r * (-m * .3f)) : norm(way * .5f - r * (m * .7f) - UP * .3f), low ? norm(way + f * .4f) : norm(way + UP * .15f), shut > .5f ? (two ? anim::Grip::Pinch : anim::Grip::Hold) : anim::Grip::Open, 12}; }
}
// ---- a wall within arm's reach: the palm lies on it and stays there while he passes, then takes the next place. No hand slides
void alongWalls(Wish* w, f32 yaw, bool gun, f32 dt, bool seek) {
    const V3 f = ahead(yaw), r = rightOf(yaw), sh = L.p + UP * std::max(.55f, L.eye - .25f); const f32 slow = 1 - smooth(1.6f, 2.8f, L.speed);
    for (int h = 0; h < 2; h++) {
        const f32 m = h ? 1.f : -1.f; Side& s = sd[h]; const bool may = slow > .1f && L.stance < 1.4f && !L.run && (!gun || (!h && L.lean * m > .45f)) && L.mode == Mode::Walk && L.ground;
        if (seek) { V3 a = sh + r * (m * .14f); phys::RayHit q; if (may) { q = world->ray(a, a + norm(f * .97f + r * (m * .20f)) * .66f); /* right before him: both hands in front */ if (!q || dot(q.normal, f) > -.55f) q = world->ray(a, a + norm(f * .83f + r * (m * .56f)) * .80f); } const bool good = q && std::abs(q.normal.y) < .35f && q.dist > .16f;
            if (s.wallOn && (!may || dist(s.wall, a) > .70f || dot(s.wall - a, f) < -.10f)) s.wallOn = false; if (!s.wallOn && good && s.wallK < .15f) { s.wallOn = true; s.wall = q.at + q.normal * .012f + UP * (m * .025f + .05f * (frac(q.at.x * 3.7f + q.at.z * 5.3f) - .5f)); s.wallN = q.normal; } }
        s.wallK = ease(s.wallK, s.wallOn ? 1.f : 0.f, s.wallOn ? 7.f : 11.f, dt); if (s.wallK < .01f) continue; V3 up = norm(UP * .8f + f * .45f + r * (m * .12f)); w[h] = {s.wallK * (s.wallOn ? 1 : slow), s.wall + s.wallN * (.05f * (1 - s.wallK)), -s.wallN, up, anim::Grip::Open, 14};
    }
}
// ---- branches: the free arm comes up before the face and pushes them outwards, one stroke after the other
void throughBrush(Wish* w, f32 yaw, bool gun, f32 dt) {
    const bool on = L.brush > .28f && L.speed > .35f && L.stance < 1.5f && L.mode == Mode::Walk && S.aiming < .15f && !L.run && (!gun || (guns::mine().reload <= 0 && !*guns::work())); branch = ease(branch, on ? clampf(.35f + L.brush) : 0, on ? 5.f : 4.f, dt); if (branch < .02f) { branchT = 0; return; } branchT += dt * (.55f + .35f * clampf(L.speed / 2));
    const Pose e = eyes(); const V3 f = ahead(yaw), r = rightOf(yaw);
    for (int h = 0; h < 2; h++) { if (gun && h) continue; const f32 m = h ? 1.f : -1.f, u = frac(branchT + (h ? .5f : 0.f)), in_ = smooth(0, .22f, u) * (1 - smooth(.80f, 1.f, u)), out = smooth(.22f, .78f, u); V3 p = e.p - UP * (.12f + .05f * out) + f * (.36f + .06f * bell(out)) + r * (m * (.02f + .36f * out)); w[h] = {branch * in_, p, norm(r * m + f * .45f), norm(UP * .75f + f * .25f - r * (m * .35f * (1 - out))), anim::Grip::Open, 10}; }
}
void catches(Wish* w, f32 yaw, f32 dt) {   // he stumbles: both hands go out before him
    trip = ease(trip, L.tripT > 0 ? clampf(.4f + L.tripK) : 0, L.tripT > 0 ? 14.f : 5.f, dt); if (trip < .03f) return; const V3 f = ahead(yaw), r = rightOf(yaw), e = eyes().p; for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f; w[h] = {trip, e - UP * (.36f + .1f * m * L.tripDir) + f * .44f + r * (m * .24f), norm(-UP * .8f + f * .6f), norm(f + UP * .5f + r * (m * .3f)), anim::Grip::Open, 13}; }
}
// ---- nothing to do for a while: he breathes on cold hands and rubs them, looks at dirty ones and wipes them on his jacket, or works his stiff fingers. Any step or look ends it
// Everything lies where his eyes, sunk a little to it, really see it (habitNod): before, all of it went on under the lower edge of the picture
struct Habit { f32 still = 0, t = 0, wait = 9; int what = 0; u32 n = 0; f32 yaw = 0; f32 nod = 0; f32 odd[4] = {}; } hb;
struct HabitLen { f32 secs, nod; }; const HabitLen habitLen[] = {{0, 0}, {6.4f, .20f} /* breathes on them and rubs */, {5.2f, .30f} /* looks and wipes */, {4.0f, .30f} /* works stiff fingers */, {4.6f, .28f} /* pulls the knitted cuffs up, one and then the other */, {3.0f, .06f} /* back of the hand under his nose */, {4.2f, .28f} /* presses the knuckles of one hand in the other */};
void habits(Wish* w, f32 yaw, f32 dt) {
    const bool calm = L.speed < .08f && L.ground && L.mode == Mode::Walk && L.stance < 1.4f && S.aiming < .1f && std::abs(wrapAngle(yaw - hb.yaw)) < 1.2f * dt + .002f; hb.yaw = yaw; hb.still = calm ? hb.still + dt : 0;
    if (!hb.what) { hb.nod = ease(hb.nod, 0, 4, dt); if (hb.still < hb.wait) return; hb.n++; hb.t = 0; const u32 dice = (hb.n * 2654435761u) >> 13; hb.what = std::max(st.mud, st.blood) > .3f || st.wet > .6f ? 2 : st.cold > .25f ? (dice & 3 ? 1 : 5) : 3 + int(dice % 4); if (hb.what > 6) hb.what = 3; hb.wait = 11 + f32(dice % 17); }
    if (hb.t <= 0) for (int i = 0; i < 4; i++) hb.odd[i] = f32(((hb.n * 7 + u32(i) * 31 + u32(W.time * 3)) * 2654435761u) >> 20) / 4096.f;   // no two times alike
    const HabitLen& H_ = habitLen[std::clamp(hb.what, 1, 6)]; const f32 all = H_.secs * (.9f + .25f * hb.odd[0]); hb.t += dt * (hb.still < .3f ? 5.f : 1.f); if (hb.t >= all) { hb.what = 0; hb.t = 0; hb.still = 0; return; }
    const V3 e = eyes().p, f = ahead(yaw), r = rightOf(yaw); const f32 t = hb.t, pace = .85f + .35f * hb.odd[1], k = smooth(0, .55f, t) * (1 - smooth(all - .7f, all, t)) * smooth(0, .2f, hb.still + (t < .1f ? 1.f : 0.f)); hb.nod = ease(hb.nod, H_.nod * k, 4.5f, dt); const int first_ = hb.odd[2] < .5f ? 0 : 1;
    auto Eye = [&](f32 x, f32 down, f32 fwd) { return e + r * x - UP * down + f * fwd; };
    for (int h = 0; h < 2; h++) { const f32 m = h ? 1.f : -1.f, breath = .004f * std::sin(t * 1.7f + m); const f32 late = h == first_ ? 0.f : .16f; const f32 kh = smooth(late, .6f + late, t) * (1 - smooth(all - .8f + late, all, t)) * std::min(1.f, k * 3);   // the second hand comes after the first
        if (hb.what == 1) {   // both hands a bowl before the mouth, two breaths, then palm on palm, the strokes slower and shorter towards the end
            const f32 rub = smooth(2.5f, 3.0f, t), puff = bell(frac(t * .9f)) * (1 - rub), stroke = std::sin(t * 11.5f * pace + .8f * std::sin(t * 2.1f)) * (1 - .45f * smooth(4.2f, all, t)); const V3 cup = Eye(m * .042f, .155f - .012f * puff, .20f), low = Eye(m * .016f, .235f + breath, .335f), way = norm(f * .75f + UP * .62f + r * (m * -.10f));
            w[h] = {kh, mix(cup, low + way * (m * .030f * stroke), rub), norm(mix(-f * .55f - r * (m * .75f), r * -m, rub)), norm(mix(UP * .9f + f * .35f + r * (m * -.35f), way, rub)), rub > .5f ? anim::Grip::Flat : anim::Grip::Cradle, 13}; }
        else if (hb.what == 2) {   // he turns them before his eyes, then wipes them down his jacket, twice
            const f32 wipe = smooth(2.4f, 2.8f, t), s_ = bell(frac((t - 2.8f) * 1.05f)), over = .5f - .5f * std::cos(clampf((t - .5f + late) / 1.7f) * 2 * PI); const V3 see_ = Eye(m * (.105f + .01f * over), .235f + breath - .012f * over, .36f + .015f * m * over), on_ = Eye(m * .12f, .33f + .14f * s_, .17f);
            w[h] = {kh, mix(see_, on_, wipe), norm(mix(UP * (1 - over * 1.9f) - f * (.45f + .2f * over) + r * (-m * .25f), -f, wipe), -f), norm(mix(f * .85f + UP * .42f - r * (m * .30f), r * -m - UP * .55f, wipe)), wipe > .5f ? anim::Grip::Flat : t < 1.4f ? anim::Grip::Open : anim::Grip::Rest, 10}; if (wipe > .9f) { st.mud = std::max(S.mud * .5f, st.mud - .05f * dt); st.blood = std::max(.12f * st.blood, st.blood - .05f * dt); handWet = std::max(0.f, handWet - .12f * dt); } }
        else if (hb.what == 3) {   // a fist and open again, the last time spread wide
            const f32 u = frac(t * .95f * pace + (h ? .13f : 0.f)), roll = .35f * std::sin(t * 1.9f + m); w[h] = {kh * .95f, Eye(m * (.105f + .008f * std::sin(t * 2.3f)), .235f + breath + .010f * bell(u), .37f), norm(-UP * .75f - r * (m * (.55f + roll)) + f * .1f), norm(f * .9f + UP * .38f - r * (m * .22f)), u < .48f ? anim::Grip::Fist : u < .60f ? anim::Grip::Rest : anim::Grip::Open, 12}; }
        else if (hb.what == 4) {   // one hand takes the cuff of the other and tugs it over the wrist; then they change
            const bool second = t > all * .5f; const int puller = second ? 1 - first_ : first_; const f32 q = second ? t - all * .5f : t, tug = bell((q - .75f) / .30f) + .8f * bell((q - 1.15f) / .28f), turn_ = smooth(all * .5f - .25f, all * .5f + .15f, t), mid = 1 - bell(turn_) * .5f; const f32 pm = puller ? 1.f : -1.f;
            const V3 held = Eye(-pm * .045f, .235f + breath, .37f); if (h != puller) w[h] = {kh, held + r * (-m * .012f * tug), norm(-UP * .8f - f * .2f), norm(r * -m * .72f + f * .62f + UP * .22f), tug > .3f ? anim::Grip::Fist : anim::Grip::Rest, 11}; else w[h] = {kh, held + r * (-m * -.092f) + f * -.055f - UP * .012f + r * (m * .026f * tug) - UP * ((1 - mid) * .08f), norm(r * -m * .65f + f * .45f - UP * .35f), norm(r * -m * .70f + f * .55f + UP * .35f), q > .35f && q < all * .5f - .25f ? anim::Grip::Pinch : anim::Grip::Open, 12}; }
        else if (hb.what == 5) {   // one hand only: the back of the first finger goes along under the nose
            if (h != (who.left ? 0 : 1)) continue; const f32 u = clampf((t - .5f) / 1.1f); w[h] = {kh, Eye(m * (.095f - .15f * smooth(.1f, .85f, u)), .125f + .02f * bell(u), .155f), norm(f * .55f - UP * .75f + r * (-m * .2f)), norm(r * -m * .92f + UP * .25f + f * .1f), anim::Grip::Fist, 11}; }
        else {   // the knuckles of one hand in the palm of the other, pressed, turned, pressed again
            const bool fist = h == first_; const f32 press = bell((t - 1.0f) / .45f) + .9f * bell((t - 2.1f) / .5f), x = m * (.040f - .008f * press); w[h] = {kh, Eye(x, .225f + breath + .004f * press * std::sin(t * 41), .36f + (fist ? -.012f : .012f)), norm(fist ? -UP * .55f - r * (m * .8f) : -r * m * .95f + f * .2f), norm(fist ? f * .55f - r * (m * .8f) + UP * .1f : f * .35f + UP * .85f - r * (m * .15f)), fist ? anim::Grip::Fist : anim::Grip::Hold, 12}; }
    }
}
// ---- what stays on them
void soils(f32 dt) {
    const bool low = L.stance > 1.25f && L.speed > .08f; auto up = [&](f32& x, f32 to, f32 rate) { if (x < to) x = std::min(to, x + rate * dt); }; const f32 rain = W.weather.rain * (indoors() ? 0.f : 1.f);
    if (low) up(st.mud, .55f + .25f * clampf(L.spot.wet), .05f + .10f * clampf(L.spot.wet)); if (L.mode == Mode::Climb) up(st.mud, L.climb.tree ? .42f : .22f, .04f); if (L.mode == Mode::Over) up(st.mud, .35f, .10f); st.mud = std::max(st.mud, S.mud * .92f);
    if (tending()) up(st.blood, .85f, .16f); if (carrying()) up(st.blood, .5f, .03f); for (int i : {(int)Zone::ArmL, (int)Zone::ArmR}) if (B.hole[i].any && !B.hole[i].bruise && B.hole[i].leak * B.hole[i].k > .4f) up(st.blood, .7f, .02f);
    const bool swim_ = L.mode == Mode::Swim; handWet = ease(handWet, std::max({S.wet, swim_ ? 1.f : 0.f, clampf(rain * .9f), low ? L.spot.wet * .6f : 0.f}), handWet < S.wet || swim_ || rain > .1f ? .5f : .02f, dt); st.wet = clampf(handWet);
    if (branch > .3f && L.speed > 1.2f) up(st.cuts, .75f, .012f * L.speed); if (L.mode == Mode::Climb && L.climb.tree) up(st.cuts, .6f, .05f); if (L.mode == Mode::Over && L.over.up > 1.2f) up(st.cuts, .5f, .10f); if (L.tripT > 0) up(st.cuts, .8f, .25f); st.cuts = std::max(0.f, st.cuts - .0002f * dt);   // they stay for more than an hour
    const f32 wash = (swim_ ? .35f : 0.f) + rain * .006f; st.mud = std::max(S.mud * .5f, st.mud - (wash + .0008f) * dt); st.blood = std::max(0.f, st.blood - (wash * .7f + .0006f) * dt); st.cold = ease(st.cold, clampf(S.shake * .8f + smooth(4, -12, W.weather.tempC) * .45f), .2f, dt);
}
}
void habitShow(int what) { if (hb.what != what) { hb.what = what; hb.t = 0; hb.n++; } hb.still = 9; }
f32 habitNod() { return hb.nod; }
void touchStart() { hb = {}; sd[0] = sd[1] = {}; st = {}; handWet = rayT = branch = branchT = trip = 0; last = 0; }
const Stains& stains() { return st; } void stainsPut(const Stains& s) { st = s; handWet = s.wet; }
void bloody(f32 k) { st.blood = std::max(st.blood, clampf(k)); }
f32 touches(int h, V3& at, V3& palm, V3& along, anim::Grip& grip) { const Side& s = sd[h]; if (s.k < .012f) return 0; const Pose home{L.p, axisAngle(UP, S.inCar ? 0.f : bodyYaw())}; at = home * s.p; palm = rot(home.q, s.palm); along = rot(home.q, s.along); grip = s.grip; return smooth(0, 1, s.k); }
// once a picture, before the arms are bent. gun: both hands lie on one now, only the free (left) hand may leave it for a moment
void touchShow(u32 him, f32 yaw, bool gun) {
    static const std::string shown = plat::option("habit"); if (!shown.empty()) { const char c = shown[0]; if (c >= '1' && c <= '9') { guns::need(3); if (hb.what != c - '0' || hb.t > 7) habitShow(c - '0'); hb.still = 9; } f32 v[5] = {}; if (shown.size() > 2 && sscanf(shown.c_str() + 2, "%f,%f,%f,%f,%f", v, v + 1, v + 2, v + 3, v + 4) > 0) { st = {v[0], v[1], v[2], v[3], v[4]}; handWet = v[2]; } }   // --habit=2,mud,blood,wet,cold,cuts: for pictures
    const f32 dt = clampf(f32(W.time - last), 0, .1f); last = W.time; if (dt > 0) soils(dt); people::stain(him, st); if (S.dead) return;
    Wish w[2]; bool seek = (rayT -= dt) <= 0; if (seek) rayT = .1f; const bool hold = S.held || S.asDead || hack::deck().hand || carrying() || acting() /* acts.cpp has them */ || (!gun && armsWork() > .35f && L.mode == Mode::Walk && L.tripT <= 0);
    if (hold) {} else if (L.mode == Mode::Climb) onRungs(w); else if (L.mode == Mode::Over) onEdge(w); else if (L.mode == Mode::Swim) swims(w, yaw); else if (tending()) tends(w, yaw);
    else if (!S.down) { Wish a[2]; alongWalls(w, yaw, gun, dt, seek); auto over = [&] { for (int h = 0; h < 2; h++) { if (a[h].k > w[h].k) w[h] = a[h]; a[h] = {}; } }; throughBrush(a, yaw, gun, dt); over(); if (!gun) { catches(a, yaw, dt); over(); } layGround(a, yaw, gun, dt); over(); layCrawl(a, yaw, gun, dt); over(); layWade(a, yaw, gun, dt); over(); works(a, yaw, gun); over(); const bool full = people::busyHand(him) > .1f; if (full) w[who.left ? 1 : 0].k *= L.mode == Mode::Walk ? 0.f : 1.f; if (!gun && !full && S.shake < .4f && std::max(w[0].k, w[1].k) < .05f) habits(w, yaw, dt); else { hb.still = 0; hb.what = 0; hb.nod = ease(hb.nod, 0, 6, dt); } }
    if (S.inCar) return; const Pose home{L.p, axisAngle(UP, yaw)}, back = inverse(home);
    for (int h = 0; h < 2; h++) {
        Side& s = sd[h]; const Wish& q = w[h]; const bool on = q.k > .01f; s.k = ease(s.k, on ? q.k : 0, on ? std::max(9.f, q.fast * .8f) : 8.f, dt); if (s.k < .012f && !on) { s.k = 0; people::reach(him, h, L.p, {}, 0); continue; }
        if (on) { const V3 p = back * q.p, n = rot(back.q, q.palm), d = rot(back.q, q.along); if (s.k < .06f) { s.p = p; s.palm = n; s.along = d; } const f32 t = 1 - std::exp(-q.fast * 1.6f * dt); const bool lies = L.mode == Mode::Walk && s.wallOn && q.grip == anim::Grip::Open && branch < .1f; s.p = lies ? mix(s.p, p, std::max(t, s.wallK)) : mix(s.p, p, t); s.palm = norm(mix(s.palm, n, t), n); s.along = norm(mix(s.along, d, t), d); s.grip = q.grip; }
        people::reach(him, h, home * s.p, rot(home.q, s.palm), smooth(0, 1, s.k), rot(home.q, s.along), s.grip);
    }
}
}
