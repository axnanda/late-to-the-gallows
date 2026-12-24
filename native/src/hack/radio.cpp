// Speaking is loud. Three receivers: the mast, the Big Bird, the log landing. One that hears you for 4 s has a direction: one click. A second within 20 s is a place 22 m wide: two clicks, renewed every 4 s.
// The Deck is directional (.4 of its strength more than 25 degrees off its aim); a clip sends from its box, a wedged Deck from its tree, a phone from your pocket.
#include "in.h"
#include "../tales/gear.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include <cstdio>
namespace hack {
static void noticedBy(Id who, V3 at, f32 k) { mind::noticed(who, at, 'm', k, "The mast heard your radio."); }
struct Radio { Fix f; f32 heardFor[3] = {1.5f, 1.5f, 1.5f}, loss[3] = {}; f64 clicks[4] = {-99, -99, -99, -99}; u32 n = 0, turn = 0; V3 from; f32 power = 0; }; static Radio r;
const Fix& fix() { return r.f; } f32 bearing(V3& at) { at = r.f.at; return r.f.k; }
void radioStart() { r = {}; } void radioSave(Out& o) { o.put(r); } void radioLoad(In& i) { r = i.get<Radio>(); }
void fixNow(V3 at) { r.f.at = at; r.f.when = W.time; r.f.k = .9f; r.f.radius = 22; for (auto& c : r.clicks) c = W.time; cue(Cue::Place, at); }
void radioStep() {
    f32 dt = W.dt; V3 rec[3]; bool on[3] = {}; rec[0] = node(g.mast).at; on[0] = g.mast != NONE && node(g.mast).power; for (auto& m : robots::all()) if (m.type == robots::Type::Bird && m.drive != robots::Drive::Off && m.health > 0) rec[1] = m.p, on[1] = true; if (auto* p = find("pads")) { rec[2] = p->at; on[2] = !p->dead; } else { rec[2] = {160, land::height(160, 250) + 5, 250}; on[2] = !(mission::now().legs & mission::Wings); }
    // what sends now, and from where
    struct Src { V3 at, dir; f32 p; bool aimed; } src[4]; u32 n = 0; V3 me = player::me().p + V3{0, 1.4f, 0}; if (d.power > 0) { V3 dir = d.wedged ? rot(d.wedge.q, {0, 0, -1}) : player::aimDir(); if (d.link != NONE) dir = norm(pointAt(d.link) - me); src[n++] = {d.wedged ? d.wedge.p : me, dir, d.power, true}; }
    for (auto& p : t.plays) if (p.own && n < 3) src[n++] = {p.from, {0, 1, 0}, p.power, false}; f32 other = player::signs().radio; if (other > .05f && other > d.power + .01f) src[n++] = {me, {0, 1, 0}, other, false};
    r.f.heard = 0; r.turn++;
    for (u32 i = 0; i < 3; i++) {
        f32 best = 0; const Src* who = nullptr; if (on[i]) for (u32 k = 0; k < n; k++) { V3 to = rec[i] - src[k].at; f32 m = std::max(1.f, len(to)); if (src[k].p * 100 < m) continue; if (r.turn % 30 == i * 10 || r.loss[i] <= 0) { V3 h; r.loss[i] = land::ray(src[k].at, rec[i], h) && dist(h, rec[i]) > 3 ? .0001f : 1 - .5f * clampf(forest::cover(src[k].at, rec[i]) * 1.4f); } f32 q = src[k].p * 100 * r.loss[i] / m; if (src[k].aimed && dot(to, src[k].dir) < .906f * m) q *= .4f; if (q > best) best = q, who = &src[k]; }
        if (best < 1 || mind::deafToYou()) { r.heardFor[i] = std::max(1.5f, r.heardFor[i] - dt * .5f); continue; } r.f.heard++; r.f.from[r.f.heard - 1] = rec[i]; noticedBy(node(g.mast).body, rec[i], clampf(r.heardFor[i] / 4)); r.heardFor[i] += dt * (mind::talksOver() ? .4f : 1.f) * clampf(.7f + best * .15f, .8f, 1.3f); if (r.heardFor[i] < 4) continue;
        r.heardFor[i] = 0; r.clicks[r.n++ % 4] = W.time; u32 within = 0; for (f64 c : r.clicks) within += W.time - c < 20; f32 a = dice().f() * TAU, off = 11 * std::sqrt(dice().f()); if (f32 foil = gear::chaff(who->at); foil > .2f) off += 60 + 90 * foil; /* foil strips hang there */ r.f.at = who->at + V3{std::cos(a) * off, 0, std::sin(a) * off}; r.f.at.y = land::height(r.f.at.x, r.f.at.z); r.f.when = W.time;
        if (within >= 2) { bool first = r.f.k < .8f; r.f.k = .9f; r.f.radius = 22; if (first) act("They have a place"); cue(Cue::Place, rec[i]); mind::tell({g.mast, mind::Says::Noise, r.f.at, 22, .5f, W.time, W.player}); } else { r.f.k = .3f; r.f.radius = dist(rec[i], who->at); cue(Cue::Click, rec[i]); act("One bearing on you"); }
    }
    f64 age = W.time - r.f.when; if (age > 20) r.f.k = std::min(r.f.k, .9f * clampf(f32(60 - age) / 40)); d.clicks = r.f.k >= .7f ? 2 : r.f.k > .05f ? 1 : 0;
}
}
