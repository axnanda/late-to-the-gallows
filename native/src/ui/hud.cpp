// In play the screen is empty except for what the body would know: who notices you and by what sense, what the hands could do, a wound that needs you, the magazine when you look at it, voices, aids you wear. Nothing here covers the whole picture (that costs .23 ms at 4K and is the film pass's work).
#if __has_include("../player/parts.h")   // the player's whole door
#define LF_BODY 1
#endif
#include "kit.h"
#include "../tales/gear.h"
#include "../core/log.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include "../render/passes.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
namespace ui {
constexpr V2 MID{W_ / 2, H_ / 2}; constexpr f32 RING = 318;
struct Eye { Id who; V3 at; f32 k = 0, shown = 0; char why = 'e'; f64 last = -9; }; static Eye eyes_[6];
struct Pain { f32 yaw, t; bool hurt = true; }; static Pain pain[4]; static f32 hitShow, hitHard, gunShow, gunWas; static u32 magWas, spareWas, slotWas; static f64 whyAt = -99; static std::string whyLine, bodyLine; static f64 bodyAt = -99; static f32 bledWas; static std::string bodyWas;

static V4 meaning(V4 bad) { switch (set().colour) { case 1: return {.45f, .65f, .95f, 1}; case 2: return {.95f, .40f, .55f, 1}; default: return bad; } }   // the one colour that says danger, for eyes that mix red and green, or blue and yellow
static f32 around(V3 at) { auto& m = player::me(); V3 d = at - m.p; return wrapAngle(std::atan2(-d.x, -d.z) - m.yaw); }                                       // 0 ahead, positive to the left
// signs drawn with lines, 26 across: an eye, an ear, a flame, a nose, a mast
static void sense(V2 c, char why, f32 s, V4 col, f32 fat = 0) {
    f32 w = std::max(1.8f, s * .085f) + fat; auto L = [&](f32 x0, f32 y0, f32 x1, f32 y1) { line({c.x + x0 * s, c.y + y0 * s}, {c.x + x1 * s, c.y + y1 * s}, w, col); };
    switch (why) {
    case 'e': arc({c.x, c.y + s * .34f}, s * .60f, -2.52f, -.62f, w, col); arc({c.x, c.y - s * .34f}, s * .60f, .62f, 2.52f, w, col); rect({c.x - s * .15f, c.y - s * .15f, s * .3f, s * .3f}, col, s * .15f); break;
    case 'a': arc({c.x, c.y - s * .10f}, s * .36f, -3.5f, .9f, w, col); L(.22f, .18f, .02f, .44f); arc({c.x - s * .06f, c.y + s * .36f}, s * .13f, .3f, 3.f, w, col); arc({c.x, c.y - s * .10f}, s * .16f, -3.1f, .6f, w, col); break;
    case 'h': L(0, -.5f, .27f, -.08f); L(.27f, -.08f, .3f, .2f); L(0, -.5f, -.2f, -.12f); L(-.2f, -.12f, -.3f, .2f); arc({c.x, c.y + s * .17f}, s * .3f, 0, PI, w, col); L(0, .02f, .1f, .24f); L(0, .02f, -.1f, .24f); break;
    case 'n': L(-.08f, -.46f, .24f, .2f); L(.24f, .2f, .16f, .34f); L(.16f, .34f, -.12f, .34f); arc({c.x - s * .1f, c.y + s * .24f}, s * .1f, .8f, 3.6f, w, col); L(-.42f, .1f, -.26f, .06f); L(-.44f, .3f, -.28f, .28f); break;
    default: L(0, -.18f, -.2f, .46f); L(0, -.18f, .2f, .46f); L(-.12f, .2f, .12f, .2f); arc({c.x, c.y - s * .24f}, s * .22f, -.8f, .8f, w, col); arc({c.x, c.y - s * .24f}, s * .22f, PI - .8f, PI + .8f, w, col); arc({c.x, c.y - s * .24f}, s * .4f, -.7f, .7f, w, col); arc({c.x, c.y - s * .24f}, s * .4f, PI - .7f, PI + .7f, w, col); break;
    }
}
static void noticing(f32 dt) {
    bool wanted = W.hard != Hard::LiveFree; auto put = [&](Id who, V3 at, f32 k, char why) { Eye* e = nullptr; for (auto& x : eyes_) if (x.who == who && who) e = &x; if (!e) for (auto& x : eyes_) if (x.shown < .01f && clock_ - x.last > .3) { e = &x; e->shown = 0; break; } if (!e) return; e->who = who; e->at = at; e->k = k; e->why = why; e->last = clock_; };
    if (wanted) { mind::Notice n[6]; u32 c = mind::notices(n, 6); for (u32 i = 0; i < c; i++) if (n[i].k > .03f && n[i].why != 'm') put(n[i].who, n[i].at, n[i].k, n[i].why); V3 at; if (f32 b = hack::bearing(at); b > .05f) put(makeId(Kind::Structure, 0xffff), at, b, 'm'); }
    for (auto& e : eyes_) { bool on = clock_ - e.last < .25 && wanted; e.shown = ease(e.shown, on ? 1.f : 0.f, on ? 14.f : 4.f, dt); if (e.shown < .01f) { if (!on) e.who = {}; continue; } f32 a = -PI / 2 - around(e.at), k = clampf(e.k); V4 col = k < .5f ? INK : k < .98f ? BLAZE : meaning(BAD); f32 al = e.shown * mix(.70f, 1, k), half = .30f;
        arcSoft(MID, RING, a, half + .012f, 12, {0, 0, 0, .62f * e.shown}, .12f); arcSoft(MID, RING, a, half, 3.2f, a_(col, .30f * al), .1f); arcSoft(MID, RING, a, std::max(.02f, half * k), 5, a_(col, al), .04f);   // the thin one is how much there is to fill, the thick one how far it has come: in the middle he is sure
        V2 c{MID.x + std::cos(a) * (RING + 38), MID.y + std::sin(a) * (RING + 38)}; shadow({c.x - 17, c.y - 17, 34, 34}, {0, 0, 0, .45f * e.shown}, 14, 17); sense(c, e.why, 36, {0, 0, 0, .72f * e.shown}, 4); sense(c, e.why, 36, a_(col, al)); /* a dark edge below: it must also be read against the sun */ if (k >= .98f) { f32 p = std::fmod(f32(clock_) * 1.4f, 1.f); arcSoft(MID, RING - 8 - 14 * p, a, half * .8f, 2.4f, a_(col, al * (1 - p)), .1f); } }
    whySaid = {W_, H_}; const char* t = mind::told(); std::string now = t ? t : ""; static std::string was; if (now != was) { was = now; if (!now.empty()) { whyLine = now; whyAt = clock_; } }
    if (set().why && W.hard != Hard::LiveFree && W.hard != Hard::Real && clock_ - whyAt < 4.5 && !whyLine.empty()) { f32 a = clampf(f32(clock_ - whyAt) * 6) * clampf((4.5f - f32(clock_ - whyAt)) * 2); f32 z = 30 * set().textSize; V2 m = measure(whyLine.c_str(), z); f32 y = std::min(806.f, std::min(std::min(spoken.y, lessonTop), player::offers().empty() ? H_ : 742.f) - m.y - 16) /* above who speaks and what is taught: two lines lay in each other */; whySaid = {MID.x - m.x * .5f - 24, y - 6}; shows(TextKind::Why); shadow({MID.x - m.x * .5f, y, m.x, m.y}, {0, 0, 0, .55f * a}, 20); text({MID.x, y}, whyLine.c_str(), z, a_(INK, a), Font::Body, Align::Mid); }
}
#ifndef LF_BODY
static const char* zoneName(player::Zone z) { static const char* n[] = {"Head", "Chest", "Belly", "Left arm", "Right arm", "Left leg", "Right leg"}; return n[std::min(6, (int)z)]; }
#endif
static void body(f32) { // one line when something changes, and again every twenty seconds while it runs: never a bar
#ifndef LF_BODY
    auto& m = player::me(); const player::Wound* worst = nullptr; f32 bleed = 0; for (auto& w : m.wounds) { bleed += w.bleeds; if (!worst || w.bleeds > worst->bleeds || (w.bleeds == worst->bleeds && w.deep > worst->deep)) worst = &w; } std::string l; if (worst) { l = zoneName(worst->zone); if (worst->care >= 3) l += ", dressed."; else if (worst->bleeds > 6) l += worst->care ? ", soaked through. Hold on." : ", spurting. Strap it."; else if (worst->bleeds > .5f) l += worst->care ? ", plugged. It will open if you run." : ", bleeding. Tend it."; else l += worst->care ? ", plugged." : ", grazed."; }
    if (l != bodyWas) { if (!l.empty()) { bodyLine = l; bodyAt = clock_; } bodyWas = l; } if (bleed > 2 && clock_ - bodyAt > 20) bodyAt = clock_; bledWas = bleed; f32 t = f32(clock_ - bodyAt); if (t > 5 || bodyLine.empty()) return; f32 a = clampf(t * 5) * clampf((5 - t) * 2), z = 28 * set().textSize; f32 x = 96 + set().hudSafe * 60, y = H_ - 142; V2 s = measure(bodyLine.c_str(), z); bool open_ = worst && worst->bleeds > .5f && worst->care < 3; f32 w = 0; shadow({x, y, s.x + (open_ ? 260 : 0), s.y}, {0, 0, 0, .5f * a}, 20); text({x, y}, bodyLine.c_str(), z, a_(INK, a)); if (open_) w = s.x + 28, hint({x + w, y}, Btn::DDown, "hold", z * .9f, a); (void)w;
#else
    auto& m = player::me(); f32 bleed = 0; for (auto& w : m.wounds) if (w.care < 3) bleed += w.bleeds; auto& l = player::saying(); if (l != bodyWas) { if (!l.empty()) bodyLine = l, bodyAt = clock_; bodyWas = l; } if (bleed > 2 && clock_ - bodyAt > 20) bodyAt = clock_; bledWas = bleed; f32 t = f32(clock_ - bodyAt); if (t > 5 || bodyLine.empty()) return; f32 a = clampf(t * 5) * clampf((5 - t) * 2), z = 28 * set().textSize; f32 x = 96 + set().hudSafe * 60, y = H_ - 142; V2 s = measure(bodyLine.c_str(), z); bool open_ = bleed > .5f && !player::tending(); shadow({x, y, s.x + (open_ ? 180 : 0), s.y}, {0, 0, 0, .5f * a}, 20); text({x, y}, bodyLine.c_str(), z, a_(INK, a)); if (open_) hint({x + s.x + 28, y}, Btn::DDown, "hold", z * .9f, a);
#endif
}
#ifndef LF_BODY
static void hands(f32 dt) {
    static f32 show; static std::string verb, what; static Btn btn = Btn::X; auto& o = player::offers(); bool on = !o.empty(); if (on) { verb = o[0].verb; what = o[0].what; } show = ease(show, on ? 1.f : 0.f, on ? 16.f : 9.f, dt); if (show < .02f) return; f32 z = 29 * set().textSize; std::string l = what.empty() ? verb : verb + " " + what; f32 y = 742; V2 m = measure(l.c_str(), z); f32 x = 1120; shadow({x, y, m.x + 50, z * 1.3f}, {0, 0, 0, .45f * show}, 20); hint({x, y}, btn, l.c_str(), z, show);
    if (on && o.size() > 1) { if (C.hands.down && C.hands.held > .3f) for (size_t i = 1; i < o.size() && i < 4; i++) { std::string s = o[i].what.empty() ? o[i].verb : o[i].verb + " " + o[i].what; text({x + z * 1.28f + z * .42f, y + i * z * 1.42f}, s.c_str(), z, a_(INK, .8f * show)); } else for (size_t i = 1; i < o.size() && i < 4; i++) rect({x + m.x + z * 1.28f + 24 + i * 12.f, y + z * .62f, 5, 5}, a_(INK, .5f * show), 2.5f); }
#else
static void hands(f32 dt) { // what the hands could do now: one line; the list only while the button is held; while they work, how far they are
    static f32 show, busy; static std::string first; auto& o = player::offers(); auto say = [](const player::Offer& f) { return f.what.empty() ? f.verb : f.verb + " " + f.what; }; f32 z = 29 * set().textSize, x = 1120, y = 742; const char* what = nullptr; f32 k = player::working(what); busy = ease(busy, k > 0 ? 1.f : 0.f, 14, dt);
    if (k > 0) { static f32 kept; kept = k; f32 w = 250; shadow({x, y, w, 50}, {0, 0, 0, .42f * busy}, 22); if (what) text({x, y}, what, z, a_(INK, busy)); rect({x, y + z * 1.42f, w, 4}, a_(INK, .22f * busy), 2); rect({x, y + z * 1.42f, w * clampf(kept), 4}, a_(BLAZE, busy), 2); show = 0; return; }
    bool on = !o.empty() && player::me().aiming < .5f; if (on) first = say(o[0]); show = ease(show, on ? 1.f : 0.f, on ? 16.f : 9.f, dt); if (show < .02f) return; i32 c = player::chosen(); V2 m = measure(first.c_str(), z);
    if (on && c >= 0) { f32 h = z * 1.55f, w = 0; u32 n = std::min<u32>((u32)o.size(), 4); for (u32 i = 0; i < n; i++) w = std::max(w, measure(say(o[i]).c_str(), z, Font::Bold).x); rect({x - 14, y - 10, w + 90, n * h + 14}, {.03f, .032f, .03f, .62f * show}, 8); for (u32 i = 0; i < n; i++) { bool f = (i32)i == c; if (f) rect({x - 14, y - 6 + i * h, 4, h - 2}, BLAZE); text({x + 14, y + i * h}, say(o[i]).c_str(), z, a_(INK, f ? 1.f : .62f), f ? Font::Bold : Font::Body); } return; }
    shadow({x, y, m.x + 50, z * 1.3f}, {0, 0, 0, .45f * show}, 20); hint({x, y}, Btn::X, first.c_str(), z, show); if (on) for (u32 i = 1; i < o.size() && i < 4; i++) rect({x + m.x + z * 1.28f + 22 + i * 12.f, y + z * .62f, 5, 5}, a_(INK, .5f * show), 2.5f);
#endif
}
static void weapon(f32 dt) { // what is in the magazine: only for the moments you would look at it
    auto& r = guns::mine(); const guns::Spec* s = guns::held(); static f32 whyShow; static u8 whyWas; u8 why = r.jammed ? 3 : r.why; if (why && (why != whyWas || C.fireA.pressed)) whyShow = 1.8f; whyWas = why; f32 x = W_ - 96 - set().hudSafe * 60, y = H_ - 150;
    if (whyShow > 0 && s) { whyShow -= dt; static const char* w[] = {"", "Too heavy to fire standing. Rest it.", "Empty", "Jammed", "No room for the barrel", "Too hot"}; f32 a = clampf(whyShow * 3), z = 29 * set().textSize; const char* t = w[std::min<u8>(whyWas ? whyWas : 0, 5)]; V2 m = measure(t, z); if (*t) { shadow({x - m.x, y - 52, m.x, m.y}, {0, 0, 0, .45f * a}, 20); text({x, y - 52}, t, z, a_(INK, a), Font::Body, Align::Right); } }
    static u8 leftWas; static f32 leftShow; if (r.left != leftWas) leftWas = r.left, leftShow = 2.4f; if (gear::now() >= 0) leftShow = 0; if (leftShow > 0) { leftShow -= dt; static const char* n[] = {"Frag", "Flash", "Smoke", "Fire bottle", "Stone", "Charge", "Trigger", "Mine"}; if (r.left < 8) { char t[48]; u32 c = r.pouch[r.left]; if (r.left == guns::Stone || r.left == 6) snprintf(t, sizeof t, "%s", n[r.left]); else snprintf(t, sizeof t, "%s, %u", n[r.left], c); f32 a = clampf(leftShow * 2.5f); V2 m = measure(t, 29); f32 lx = 96 + set().hudSafe * 60; shadow({lx, H_ - 94, m.x + 60, m.y}, {0, 0, 0, .4f * a}, 20); hint({lx, H_ - 94}, Btn::RB, t, 29, a); } }
    if (!s || r.now > 2) { gunShow = 0; slotWas = r.now; return; } auto& c = r.slot[r.now]; if (r.now != slotWas || c.spare != spareWas || r.doing == guns::Doing::Reload || (c.inMag == 0 && magWas)) gunShow = 2.6f; if (C.hands.down && C.hands.held > .25f && player::offers().empty()) gunShow = std::max(gunShow, .6f); slotWas = r.now; spareWas = c.spare; magWas = c.inMag; if (gunShow <= 0) return; gunShow -= dt;
    f32 a = clampf(gunShow * 2.5f); char t[24], u_[96]; snprintf(t, sizeof t, "%u", c.inMag); auto* l = guns::heldLoad(); snprintf(u_, sizeof u_, "%u more%s%s", c.spare, l && s->load.size() > 1 ? ", " : "", l && s->load.size() > 1 ? l->name : ""); V2 n = measure(u_, 26); shadow({x - 260, y, 260, 84}, {0, 0, 0, .42f * a}, 26); text({x - n.x - 18, y - 8}, t, 44, a_(c.inMag ? INK : meaning(BAD), a), Font::Mono, Align::Right); text({x, y + 14}, u_, 26, a_(DIM, a), Font::Body, Align::Right); if (W.time - guns::wheel().changed > 2.4) text({x, y + 50}, s->name.c_str(), 26, a_(DIM, a), Font::Body, Align::Right);
}
static void glass() { // a sight that thinks: distance, and where to hold so that the round falls there. Only smart glass, only at the eye. And the throw, while it is held
    auto& r = guns::mine(); auto* si = guns::heldSight(); V4 k{.72f, .86f, .62f, .9f}; if (si && si->kind == 3 && r.aim > .9f && r.sol.on) { V2 p; if (toScreen(r.sol.at, p)) { f32 g = r.sol.sure ? 4.f : 8.f; line({p.x - g - 9, p.y}, {p.x - g, p.y}, 2, k); line({p.x + g, p.y}, {p.x + g + 9, p.y}, 2, k); line({p.x, p.y + g}, {p.x, p.y + g + 9}, 2, k); if (r.sol.sure) rect({p.x - 1.5f, p.y - 1.5f, 3, 3}, k, 1.5f); } char u_[48]; snprintf(u_, sizeof u_, "%.0f", r.sol.range); text({MID.x + 150, MID.y + 92}, u_, 27, k, Font::Mono); if (std::fabs(r.sol.wind) > .8f) { snprintf(u_, sizeof u_, "wind %.0f", std::fabs(r.sol.wind)); text({MID.x + 150, MID.y + 126}, u_, 25, a_(k, .8f)); f32 d = r.sol.wind > 0 ? 1.f : -1.f, x = MID.x + 262, y = MID.y + 143; line({x - 12 * d, y}, {x + 12 * d, y}, 2, k); line({x + 12 * d, y}, {x + 5 * d, y - 6}, 2, k); line({x + 12 * d, y}, {x + 5 * d, y + 6}, 2, k); } if (r.held) { f32 w = 40; line({MID.x - w, MID.y + 60}, {MID.x + w, MID.y + 60}, 2, a_(k, .4f)); } }
    if (r.power > .02f && C.leftUse.down) { V3 pts[40]; Pose e = player::eyes(); V3 d = norm(rot(e.q, {0, 0, -1}) + V3{0, .16f, 0}); u32 n = guns::arc(e.p + rot(e.q, {-.18f, .02f, -.25f}), d * mix(7.f, 17.5f, r.power) + player::me().v * .7f, pts, 40); V2 a, b; bool have = false; for (u32 i = 0; i < n; i++) { bool ok = toScreen(pts[i], b); if (ok && have && i % 2) line(a, b, 2.4f, a_(INK, .55f * (1 - f32(i) / f32(n + 8)))); a = b; have = ok; } if (have) frame({b.x - 9, b.y - 4, 18, 9}, a_(BLAZE, .9f), 2, 4.5f); }
}
// a round that passed close: a pale arc towards where it came from, one for each direction, fainter than the red one of a wound and never in its place
static void passed(const NearMiss& n) { if (n.to != W.player || len2(n.dir) < .5f) return; f32 y = around(player::me().p - n.dir * 10); Pain* p = nullptr; for (auto& x : pain) if (x.t > 0 && std::fabs(wrapAngle(x.yaw - y)) < .35f) { if (!x.hurt) x = {y, 1, false}; return; } for (auto& x : pain) if (x.t <= 0 || (!x.hurt && (!p || x.t < p->t))) p = &x; if (p) *p = {y, 1, false}; }
void gameStep() { // once per step of the game: events live for one step only
    ev::each<Hit>([](const Hit& h) { if (h.on == W.player && h.on) { f32 y = around(player::me().p - h.dir * 10); Pain* p = &pain[0]; for (auto& x : pain) if (x.t < p->t) p = &x; *p = {y, 1}; } else if (h.by == W.player && h.by && (kindOf(h.on) == Kind::Person || kindOf(h.on) == Kind::Robot || kindOf(h.on) == Kind::Drone || kindOf(h.on) == Kind::Dog)) hitShow = 1, hitHard = kindOf(h.on) == Kind::Person ? 0.f : 1.f; });
    ev::each<NearMiss>(passed);
}
void hudStep(f32 dt) { for (auto& p : pain) p.t = std::max(0.f, p.t - dt * 1.1f); hitShow = std::max(0.f, hitShow - dt * 5); }
V2 whySaid{W_, H_}; // the same for the line that says why he was seen
V2 spoken{W_, H_}; // the left end and the top of the lines of speech in the last picture: notes and lessons keep above them
void subtitles() { // one speaker at a time, and only what he can really make out (snd::caption): the fainter he hears it the fainter it is written, small, in one or two lines
    spoken = {W_, H_}; static char name[40], words[260]; static V3 at; static f32 seen = 0; static bool ear, loud, radio; static f64 was = 0; const f32 dt = clampf(f32(clock_ - was), 0, .1f); was = clock_; if (!set().subtitles) { seen = 0; return; }
    const snd::Line* l = snd::caption(); if (l && seen > .05f && strncmp(words, l->text, sizeof words - 1)) seen = std::max(0.f, seen - dt * 9); else if (l) { snprintf(name, sizeof name, "%s", l->name); snprintf(words, sizeof words, "%s", l->text); at = l->at; ear = l->inEar; loud = l->loud; radio = l->radio; seen += (l->clear - seen) * std::min(1.f, dt * 10); } else seen = std::max(0.f, seen - dt * 4); if (seen < .03f || !words[0]) return;
    const f32 z = 26 * set().textSize, a = .25f + .75f * seen, fade = clampf(seen * 6); const Font f = loud ? Font::Bold : Font::Body; const V2 n = measure(name, z * .86f, Font::Bold), m = measure(words, z, f, 860); const bool arrow = !ear && game::running(); const f32 lead = arrow ? 26.f : 0.f, w = lead + n.x + 14 + m.x, x = W_ / 2 - w * .5f, y = H_ - 74 - set().hudSafe * 40 - m.y;
    shadow({x - 18, y - 2, w + 36, m.y + 4}, {.02f, .022f, .02f, .5f * a * fade}, 20); if (arrow) { f32 q = -PI / 2 - around(at); V2 c{x + 8, y + z * .66f}, d{std::cos(q), std::sin(q)}, s{-d.y, d.x}; line({c.x + d.x * 7, c.y + d.y * 7}, {c.x - d.x * 4 + s.x * 5, c.y - d.y * 4 + s.y * 5}, 2.2f, a_(BLAZE, a * fade)); line({c.x + d.x * 7, c.y + d.y * 7}, {c.x - d.x * 4 - s.x * 5, c.y - d.y * 4 - s.y * 5}, 2.2f, a_(BLAZE, a * fade)); }
    text({x + lead, y + z * .1f}, name, z * .86f, a_(radio ? V4{.62f, .78f, .74f, 1} : V4{.80f, .75f, .62f, 1}, a * fade), Font::Bold); text({x + lead + n.x + 14, y}, words, z, a_(INK, a * fade), f, Align::Left, 860); spoken = {x - 18, y - 2}; shows(TextKind::Voice);
}
// What to do now: one line at the top with the way to it and how far. It comes when there is something new, when the map was open, and again after a while without anything happening; then it goes, and the picture is his
static void goalLine(f32 dt) {
    static char text_[200] = ""; static f64 from = -1e9, last = -1e9; static f32 a; auto& m = mission::now(); if (W.time < .2) from = last = -1e9, text_[0] = 0, a = 0; if (m.aim.empty()) { a = 0; return; }
    if (m.aim != text_) { snprintf(text_, sizeof text_, "%s", m.aim.c_str()); from = clock_ + (W.time < 3 ? .2 : 1.2); last = from + 7; } else if (screen() == Screen::None && W.alarm < Alarm::Look && set().hints && clock_ > last + 55) { from = clock_; last = from + 7; }
    bool on = clock_ > from && clock_ < last && W.alarm < Alarm::Hunt && player::me().aiming < .3f; if (on && others(TextKind::Goal)) { on = false; if (clock_ < from + 40) last += dt; /* it waits until the other line has gone */ } if (on) shows(TextKind::Goal); a = std::clamp(a + (on ? dt * 3 : -dt * 4), 0.f, 1.f); if (a <= .01f) return; f32 z = 33 * set().textSize; V2 q = measure(text_, z, Font::Bold, 1040); f32 x = W_ / 2 - q.x / 2, y = 74 + set().hudSafe * 40; V3 at; bool there = mission::goal(at); f32 d = there ? dist(at, player::me().p) : 0;
    rect({x - 26, y - 14, q.x + 52, q.y + (there ? 62.f : 26.f)}, {.03f, .032f, .03f, .56f * a}, 8); rect({x - 26, y - 14, 4, q.y + (there ? 62.f : 26.f)}, a_(BLAZE, a)); text({x, y}, text_, z, a_(INK, a), Font::Bold, Align::Left, 1040); if (!there) return;
    char t[32]; if (d < 995) snprintf(t, sizeof t, "%.0f metres", std::round(d / (d < 50 ? 1 : 5)) * (d < 50 ? 1 : 5)); else snprintf(t, sizeof t, "%.1f km", d / 1000); f32 w = -PI / 2 - around(at); V2 c{x + 14, y + q.y + 24}, e{std::cos(w), std::sin(w)}, s{-e.y, e.x}; line({c.x + e.x * 12, c.y + e.y * 12}, {c.x - e.x * 8 + s.x * 9, c.y - e.y * 8 + s.y * 9}, 3.2f, a_(BLAZE, a)); line({c.x + e.x * 12, c.y + e.y * 12}, {c.x - e.x * 8 - s.x * 9, c.y - e.y * 8 - s.y * 9}, 3.2f, a_(BLAZE, a)); text({x + 38, y + q.y + 8}, t, 28 * set().textSize, a_(INK, .8f * a));
}
void hud() {
    f32 dt = N.dt; auto& me = player::me(); if (hack::deck().hand) { hack::drawLines(); hack::drawWrist(96 + set().hudSafe * 60, H_ - 420, 440, 300); } noticing(dt); if (!me.dead) { hands(dt); weapon(dt); body(dt); glass(); goalLine(dt); gearHud(dt); if (!guns::wheel().open) coach(dt); leftRow(dt); wheelHud(dt); }
    for (auto& p : pain) if (p.t > 0) { f32 a = -PI / 2 - p.yaw; if (p.hurt) arcSoft(MID, RING - 60, a, .26f, 12, a_(meaning(BAD), p.t * p.t * .85f), .24f); else { arcSoft(MID, RING - 60, a, .20f, 11, {0, 0, 0, p.t * .38f}, .16f); arcSoft(MID, RING - 60, a, .19f, 6, a_(INK, p.t * .9f), .15f); } }
    if (me.third && me.aiming > .1f) { rect({MID.x - 2.5f, MID.y - 2.5f, 5, 5}, a_(INK, .85f * me.aiming), 2.5f); frame({MID.x - 3.5f, MID.y - 3.5f, 7, 7}, {0, 0, 0, .4f * me.aiming}, 1, 3.5f); }
    if (hitShow > 0) { f32 a = hitShow * .42f, r0 = 9, r1 = 9 + 5 * hitShow; for (int i = 0; i < 2; i++) { f32 s = i ? 1.f : -1.f; line({MID.x + s * r0, MID.y + r0}, {MID.x + s * r1, MID.y + r1}, 2, a_(INK, a)); if (hitHard > 0) line({MID.x + s * r0, MID.y - r0}, {MID.x + s * r1, MID.y - r1}, 2, a_(INK, a)); } }
}
}
