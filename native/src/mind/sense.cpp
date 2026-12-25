// The law of signs: k = sign x (what lies between) x receiver / distance; below 1 nothing. Eyes fill up in base / clamp((k - 1) / 1.5). The only code that looks at the player.
#include "inner.h"
#include "../core/jobs.h"
#include "../deep/deep.h"
#include "../forest/forest.h"
#include "../fx/fx.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../matter/matter.h"
#include "../phys/phys.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../sky/sky.h"
#include "../snd/snd.h"
namespace mind {
static Seen B_; static const Seen* fake; void pretend(const Seen* s) { fake = s; } static std::vector<Heard> loud; static std::vector<Notice> seenNow; struct Told { char text[96]; f64 at; }; static Told toldNow; static f32 maskHere;
const Seen& body() { return B_; } std::span<const Heard> sounds() { return loud; } V3 playerSeenAt() { return B_.mid; }
void senseStart() { B_ = {}; loud.clear(); loud.reserve(64); seenNow.clear(); seenNow.reserve(96); toldNow = {}; }
static bool ours(Id i) { /* a machine in the player's hands is not one of theirs, whatever it knocks over */ if (kindOf(i) != Kind::Robot && kindOf(i) != Kind::Drone) return kindOf(i) == Kind::Person; auto* m = robots::find(i); return m && m->drive != robots::Drive::Player; }
static bool own(Id i) { Kind k = kindOf(i); return k == Kind::Person || k == Kind::Robot || k == Kind::Drone; }
void senseShare() { // once per step, before anybody looks
    auto& s = player::me(); auto& g = player::signs(); B_.on = !s.dead && !(W.inVan && mission::now().phase == mission::Phase::Van) /* W.inVan is also true when he drives it through their yard */; B_.stance = s.stance; B_.feet = s.p; B_.v = s.v; B_.car = s.inCar; B_.weapon = g.weapon; f32 speed = len(flat(s.v));
    f32 tall = mix(player::build().height, mix(1.15f, .38f, clampf(s.stance - 1)), clampf(s.stance)); if (s.stance < .5f) tall = player::build().height; B_.height = g.height > .1f ? g.height : tall;
    if (g.height > .1f || g.visible > 0) { B_.visible = g.visible; B_.heat = g.heatC; B_.loud = g.loud; B_.smell = g.smell; B_.radio = g.radio; B_.head = len2(g.head) > 1 ? g.head : s.p + V3{0, B_.height - .12f, 0}; B_.mid = len2(g.at) > 1 && dist(g.at, s.p) < 4 && !deep::under(s.p + V3{0, .3f, 0}) /* that place is at his feet: on a bare floor a table or a step hid all of him */ ? g.at : s.p + V3{0, B_.height * .55f, 0}; }
    else { // the player's own signs are not built yet: the table of DESIGN 5
        f32 st = s.stance < 1 ? mix(1, .7f, s.stance) : mix(.7f, .5f, s.stance - 1), lux = sky::lightAt(s.p + V3{0, 1, 0}), li = lux > 4000 ? 1.f : lux > 800 ? .8f : lux > 30 ? .6f : lux > 0 ? .3f : 1.f; B_.visible = st * (speed < .15f ? .8f : 1.f) * li * (1 - .3f * s.mud); B_.heat = 30 * (1 - .65f * s.mud); B_.loud = speed < .15f ? 0 : speed > 4 ? 31.f : s.stance > .5f ? 6.5f : speed > 1 ? 15.f : 3.f; B_.radio = hack::deck().power; B_.smell = 1; B_.head = s.p + V3{0, B_.height - .12f, 0}; B_.mid = s.p + V3{0, B_.height * .55f, 0};
    }
    if (fake) { B_ = *fake; speed = len(flat(B_.v)); }
    if (hack::deck().power > B_.radio) B_.radio = hack::deck().power;
    // sounds of the last step that mean something to them. Their own steps, voices and engines do not.
    loud.clear(); auto add = [&](const Heard& h) { if (loud.size() < loud.capacity()) loud.push_back(h); };
    if (B_.on && !B_.car && B_.loud > .5f && speed > .15f) add({B_.feet, B_.loud, Noise::Step, W.player});
    ev::each<Noise>([&](const Noise& n) { if (!n.by && n.what == Noise::Engine) return; /* their own generator in the shed: they know that sound */ if (n.by == W.player && n.what == Noise::Step) { if (B_.loud < n.loud) add({n.at, n.loud, n.what, n.by}); return; } if (own(n.by) && (n.what <= Noise::Voice || n.what == Noise::Machine || n.what == Noise::Engine || n.what == Noise::Horn || n.what == Noise::Tool || n.what == Noise::Fall)) return; if ((n.what == Noise::Wood || n.what == Noise::Metal || n.what == Noise::Glass) && ours(n.by)) return; /* they know their own clatter in the yard */ if (n.what == Noise::Shot || n.what == Noise::Blast) return; if (n.loud > 1) add({n.at, n.by == W.player && (n.what == Noise::Bush || n.what == Noise::Splash || (n.what == Noise::Wood && n.loud > 12) /* a door he left swinging is 11 */) && dist2(flat(n.at), flat(B_.feet)) > 6 * 6 ? n.loud * 1.5f : n.loud /* a stone he threw: a knock where nobody should be carries further in a man's mind than a step */, n.what, n.by}); });
    ev::each<Shot>([&](const Shot& e) { if (!own(e.by) && e.loud > 1) add({e.from, e.loud, Noise::Shot, e.by}); }); ev::each<Blast>([&](const Blast& e) { add({e.at, 1500 * std::sqrt(clampf(e.kg, .05f, 9)), Noise::Blast, e.by}); });
    maskHere = snd::masking(B_.mid);
}
static f32 windK(V3 from, V3 to) { V3 w = wind(from); f32 l = len(flat(w)); if (l < .4f) return 1; f32 c = dot(norm(flat(to - from), {0, 0, 0}), w * (1 / l)), k = clampf(l / 3); return c > 0 ? 1 + .25f * c * k : 1 + .35f * c * k; }
f32 earAt(V3 ear, f32 keen, const Heard& h) { // k of one sound at one ear
    f32 d = std::max(.6f, dist(ear, h.at)); f32 k = h.loud * keen / d; if (k * 1.25f < 1) return 0; k *= windK(h.at, ear); f32 m = snd::masking(ear); k *= 1 - .7f * m; if (k < 1) return 0; if (deep::any() && deep::under(ear) != deep::under(h.at + V3{0, .3f, 0})) { k *= .15f; if (k < 1) return 0; } /* rock between them */ if (d > 3 && h.loud < 400 && !phys::clear(ear, h.at + V3{0, .8f, 0}, h.by, {})) k *= .45f; return k >= 1 ? k : 0;
}
f32 hears(V3 ear, f32 keen, V3& where) { f32 best = 0; for (auto& h : loud) { f32 k = earAt(ear, keen, h); if (k > best) { best = k; where = h.at; } } return best; }
f32 sees(Id who, V3 eye, V3 dir, const Sense& s) {
    auto& P = B_; if (!P.on || P.visible <= 0) return 0; V3 to = P.mid - eye; f32 d = std::max(.3f, len(to)), vis = P.visible; if (P.car) vis = std::max(vis, 1.f) * 1.6f; if (s.night) { f32 flat_ = clampf(P.stance - 1) * clampf(1 - len(flat(P.v)) * 2); vis = std::max(vis, mix(mix(.8f, .5f, clampf(P.stance)), .25f, flat_)); if (flat_ > 0) vis = std::min(vis, mix(9.f, .6f, flat_)); }   /* a lamp on somebody shows him; flat and still among leaves it slides over him */ f32 k = s.range * vis / d; if (k <= 1) return 0;
    f32 c = dot(norm(flat(to)), norm(flat(dir), {0, 0, -1})), half = s.fovDeg * PI / 360; if (d > 1.1f) { if (c < std::cos(half)) return 0; f32 a = std::acos(clampf(c, -1, 1)); if (a > half * .5f) k *= mix(1, .5f, (a / half - .5f) * 2); } if (k <= 1) return 0;
    f32 open = 1 - forest::cover(eye, P.mid); if (d < 2.2f) open = std::max(open, .7f); k *= open * (1 - fx::smokeBetween(eye, P.mid)); if (k <= 1) return 0; k *= 1 - sky::fogBetween(eye, P.mid); if (k <= 1) return 0;
    Id skip = P.car ? P.car : W.player; bool mid = phys::clear(eye, P.mid, who, skip), head = phys::clear(eye, P.head, who, skip); if (!mid && !head) return 0; if (!mid) k *= .55f; if (k <= 1) return 0; // only his head looks over the wall
    f32 r = clampf((k - 1) / 1.5f) / s.base; if (d < 8) r *= 2; if (W.alarm >= Alarm::Look) r /= .6f; return r;
}
f32 feelsWarmth(V3 eye, f32 range, V3& where) { auto& P = B_; if (!P.on || P.heat <= 0) return 0; f32 d = std::max(1.f, dist(eye, P.mid)), k = range * clampf(P.heat / 30) / d; if (P.stance > 1.5f) k *= .75f; if (k <= 1) return 0; bool above = eye.y > P.mid.y + 14; k *= above ? 1 - forest::roof(P.mid) * .7f : 1 - forest::cover(eye, P.mid); if (k <= 1 || matter::fireNear(P.mid, 6) > 200) return 0; if (!above && !phys::clear(eye, P.mid, {}, P.car ? P.car : W.player)) return 0; where = P.mid; return clampf((k - 1) / 1.5f); }
f32 smells(V3 nose, f32 keen) { auto& P = B_; if (!P.on) return 0; V3 w = wind(P.mid); f32 l = len(flat(w)); V3 to = flat(nose - P.mid); f32 d = std::max(.5f, len(to)), c = l > .3f ? dot(to * (1 / d), flat(w) * (1 / l)) : 0, reach = (c > .5f ? 80 * c : c > 0 ? 30.f : 8.f) * keen * P.smell; return d < reach ? clampf(1.5f * (1 - d / reach)) : 0; }

const char* whyLine(char why, f32 d) { // one sentence, from what hurt most
    static char t[96]; auto& P = B_; int m = std::max(1, (int)std::lround(d)); f32 v = len(flat(P.v)); const char* how = P.stance > 1.4f ? (v > .4f ? "crawling" : "lying still") : P.stance > .4f ? (v > .4f ? "moving in a crouch" : "crouching") : v > 4 ? "running" : v > .4f ? "walking" : "standing"; bool dim = W.sunLux < 300;
    switch (why) { case 'a': { u32 k = land::spot(P.feet.x, P.feet.z).kind; const char* on = k == land::Leaves ? "on dry leaves" : k == land::Gravel ? "on gravel" : k == land::Water ? "in the water" : k == land::Boards ? "on boards" : k == land::Mud ? "in the mud" : ""; snprintf(t, sizeof t, "Heard you %s%s%d m.", on, *on ? ", " : "from ", m); break; }
        case 'h': snprintf(t, sizeof t, forest::roof(P.mid) < .3f ? "Your warmth, from %d m. No roof over you." : "Your warmth, from %d m, through thin crowns.", m); break; case 'n': snprintf(t, sizeof t, "The wind carried you to the dog, %d m.", m); break; case 'm': snprintf(t, sizeof t, "Two bearings on what you send."); break; case 'l': if (d >= 9 && sky::lightAt(P.mid) <= 6) { snprintf(t, sizeof t, "Seen from %d m, %s in the light of his lamp.", m, how); break; } [[fallthrough]];
        default: if (P.car) snprintf(t, sizeof t, "Seen from %d m. A car is hard to miss.", m); else if (d < 9) snprintf(t, sizeof t, "Seen from %d m. Too close to his face.", m); else snprintf(t, sizeof t, "Seen from %d m, %s %s.", m, how, dim && W.sunLux < 15 ? (sky::lightAt(P.mid) > 6 ? "in the light of a lamp" : "in the dark") : dim ? "in the dusk" : P.visible > .75f ? "in the open light" : "in the shade"); }
    return t;
}
void noticed(Id who, V3 at, char why, f32 k, const char* text) { if (text && *text) { snprintf(toldNow.text, sizeof toldNow.text, "%s", text); toldNow.at = W.time; } for (auto& n : seenNow) if (n.who == who) { if (k >= n.k || n.why == why) { n.k = k; n.why = why; } n.at = at; return; } if (k > .02f && seenNow.size() < seenNow.capacity()) seenNow.push_back({who, at, clampf(k), why}); }
f32 attention(Id who, char& why) { if (!who || who == W.player) { f32 most = 0; why = ' '; for (auto& n : seenNow) if (n.k > most) { most = n.k; why = n.why; } return most; } for (auto& n : seenNow) if (n.who == who) { why = n.why; return n.k; } why = ' '; return 0; }
u32 notices(Notice* out, u32 most) { u32 n = 0; for (auto& x : seenNow) { if (n < most) out[n++] = x; else { u32 low = 0; for (u32 i = 1; i < n; i++) if (out[i].k < out[low].k) low = i; if (n && out[low].k < x.k) out[low] = x; } } std::sort(out, out + n, [](const Notice& a, const Notice& b) { return a.k > b.k; }); return n; }
const char* told() { return W.time - toldNow.at < 8 ? toldNow.text : ""; } const char* toldLast() { return W.time - toldNow.at < 300 ? toldNow.text : ""; }
void senseStep() { for (size_t i = 0; i < seenNow.size();) { seenNow[i].k -= W.dt * .7f; if (seenNow[i].k <= 0) { seenNow[i] = seenNow.back(); seenNow.pop_back(); } else i++; } }
}
