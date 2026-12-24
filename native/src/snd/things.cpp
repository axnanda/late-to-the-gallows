// What happens out there: shots, bullets going by, impacts, blasts, things that knock, break and burn. Everything comes from events; levels and takes are chosen here.
#include "desk.h"
#include "../forest/forest.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../matter/matter.h"
#include "../phys/phys.h"
#include "../platform/platform.h"
#include "../player/player.h"
#include <string>
#if __has_include("../farm/farm.h")
#include "../farm/farm.h"
#define LF_DOORS 1
#define LF_ROOMS for (auto& r : farm::rooms()) LOG("hear: room %s (%s) at %.0f,%.0f", r.name.c_str(), r.sound.c_str(), r.at.p.x, r.at.p.z); /* to stand in: --at= */
#else
#define LF_ROOMS
#endif
// matter::fires() is on its way: a name asked for inside matter finds it there as soon as it exists, and until then this empty list outside
struct NoFire { V3 p; f32 watt; }; static const std::vector<NoFire>& fires() { static const std::vector<NoFire> none; return none; }
namespace matter { template <class F> static void eachFire(F f) { for (auto& x : fires()) f(x.p, x.watt); } }
namespace snd {
using phys::Mat;
// ---- guns. far: the family heard far away; q: 0 loud, 1 quiet, 2 very quiet, 3 no powder; ear: how hard it hits your ears; act: what the gun does by itself after the shot
struct Gun { const char* name; const char* file; const char* far_; u8 q; f32 ear; const char* act; f32 actAt; f32 pitch; };
static const Gun GUNS[] = {
    {"m4", "shot_m4", "quiet", 1, .22f, "", 0, 1}, {"bolt", "shot_bolt", "rifle", 0, .62f, "bolt_cycle", .42f, 1}, {"lever", "shot_lever", "carbine", 0, .5f, "lever_cycle", .13f, 1}, {"dmr", "shot_dmr", "rifle", 0, .42f, "", 0, 1}, {"smart", "shot_smart", "carbine", 0, .5f, "", 0, 1}, {"hush", "shot_hush", "quiet", 2, .1f, "", 0, 1}, {"machine", "shot_machine", "carbine", 0, .4f, "", 0, 1},
    {"pump", "shot_pump", "shotgun", 0, .58f, "pump_cycle", .17f, 1}, {"dshot", "shot_dshot", "shotgun", 0, .55f, "", 0, 1}, {"net", "shot_net", "quiet", 1, .2f, "pump_cycle", .2f, 1}, {"at20", "shot_at20", "at20", 0, 1, "at20_bolt", .62f, 1}, {"gl", "shot_gl", "quiet", 1, .22f, "", 0, 1}, {"smoke", "shot_gl", "quiet", 1, .15f, "", 0, 1}, {"pistol", "shot_pistol", "", 2, .08f, "", 0, 1}, {"revolver", "shot_revolver", "pistol", 0, .55f, "", 0, 1},
    {"xbow", "shot_xbow", "", 3, 0, "", 0, 1}, {"bow", "shot_bow", "", 3, 0, "", 0, 1}, {"sling", "shot_sling", "", 3, 0, "", 0, 1}, {"pipe", "shot_pipe", "at20", 0, 1, "", 0, .95f}, {"oneshot", "shot_pipe", "at20", 0, .95f, "", 0, 1.08f}, {"six", "shot_gl", "quiet", 1, .24f, "", 0, .95f}, {"belt", "shot_belt", "rifle", 0, .5f, "", 0, 1}, {"fifty", "shot_fifty", "at20", 0, .9f, "", 0, 1}, {"auto12", "shot_pump", "shotgun", 0, .5f, "", 0, 1.05f}};
static const char* ALIAS[][2] = {{"carbine300", "hush"}, {"carbine", "m4"}, {"guard", "m4"}, {"dgun", "dshot"}, {"launcher", "gl"}, {"crossbow", "xbow"}, {"netgun", "net"}, {"sentry", "machine"}, {"machinegun", "machine"}, {"turret", "machine"}, {"shotgun", "pump"}, {"rifle", "bolt"}, {"slingshot", "sling"}, {"marksman", "dmr"}, {"twenty", "at20"}, {"forty", "gl"}};
static const Gun* named(std::string_view n) { if (n.substr(0, 5) == "shot_") n.remove_prefix(5); for (auto& g : GUNS) if (n == g.name) return &g; for (auto& a : ALIAS) if (n == a[0]) return named(a[1]); return nullptr; }
static const Gun& gunOf(u32 id, bool quiet, f32 loud) { // what a gun sounds like: by its sound, its key, or at least its size
    auto& all = guns::all(); const guns::Spec* s = nullptr; if (id < all.size() && all[id].id == id) s = &all[id]; else for (auto& x : all) if (x.id == id) { s = &x; break; } if (!s && id < all.size()) s = &all[id];
    if (s) { if (auto* g = named(s->sound)) return *g; if (auto* g = named(s->key)) return *g; if (s->blast > 0) return *named("gl"); if (s->pellets > 1) return *named("pump"); if (s->bore > 11 && s->speed > 700) return *named("at20"); if (s->bolt) return *named("bolt"); } return *named(quiet ? "m4" : loud > 2500 ? "dmr" : "smart");
}
// ---- the valley: where would a bang come back from? Look out level in twelve directions once in a while and remember the slopes
struct Face { V3 at; f32 d, k; }; static Face faces[8]; static u32 nFaces; static V3 facesAt{1e9f, 0, 0}; static f64 facesT = -99, echoT = -9;
static void lookRound() {
    V3 p = E.at.p; if (dist(flat(p), flat(facesAt)) < 14 && W.time - facesT < 40) return; facesAt = p; facesT = W.time; Face f[12]; u32 n = 0;
    for (int i = 0; i < 12; i++) { f32 a = f32(i) / 12 * TAU + .13f, x = std::sin(a), z = std::cos(a); for (f32 s = 50; s < 900; s += 16 + s * .06f) { f32 X = p.x + x * s, Z = p.z + z * s; if (std::fabs(X) > 1020 || std::fabs(Z) > 1020) { f[n++] = {{X, p.y + 6, Z}, s, std::min(1.f, 120 / s)}; break; } if (land::height(X, Z) > p.y + 6 + s * .015f) { f[n++] = {{X, p.y + 6, Z}, s, std::min(1.f, 160 / s)}; break; } } }
    std::sort(f, f + n, [](const Face& a, const Face& b) { return a.k > b.k; }); nFaces = 0; for (u32 i = 0; i < n && nFaces < 5; i++) { bool other = true; for (u32 j = 0; j < nFaces; j++) if (std::fabs(faces[j].d - f[i].d) < 30) other = false; if (other) faces[nFaces++] = f[i]; }
}
// power 1 = a rifle. The roll of the hills plus three or four single answers from real slopes, each from its own side and at its own time
static void echo(V3 from, f32 power, bool big, bool small) {
    if (W.time - echoT < (big ? .15 : .3)) return; echoT = W.time; f32 d = dist(from, E.at.p), k = power * (1 - E.closed * .75f) * clampf(1.15f - d / 1800, .25f, 1); if (k < .03f) return; lookRound(); int n = 0;
    for (u32 i = 0; i < nFaces && n < 4; i++) { auto& f = faces[i]; f32 late = (dist(from, f.at) + f.d) / 343; if (late - d / 343 < .14f) continue; Play p; p.at = f.at; p.open = true; p.lag = false; p.delay = late; p.fade = .035f; p.db = -20 - 2.5f * f32(n) + (big ? 6 : 0) + 20 * std::log10(std::max(.05f, k)); p.near_ = 2000; p.cut = 3000 - f32(n) * 420; p.pitch = .95f; p.wet = .5f; p.pri = -3; play(big ? "far_at20" : small ? "mid_quiet" : "far_rifle", p); n++; }
}
// The tail: what wood, slope and yard give back of a shot, recorded out of doors. One at a time: the next shot takes the place of the last, so a burst ends in one long tail and not in a heap of them
static Voice rolls; static const char* tailOf(const Gun& g, int q) { std::string_view f = g.far_; return q ? "tail_quiet" : f == "at20" ? "tail_big" : f == "rifle" ? "tail_rifle" : f == "shotgun" ? "tail_shotgun" : f == "pistol" ? "tail_pistol" : "tail_carbine"; }
static void roll(const char* name, f32 gain, f32 late, f32 pitch) {
    f32 wood = clampf(forest::roof(E.at.p) * 1.2f), k = gain * (1 - .85f * E.closed); stop(rolls, .14f); rolls = {}; if (k < .02f) return; Play t; t.inHead = true; t.gain = k * (1 - .15f * wood); t.delay = late; t.fade = .11f; /* it grows out of the shot: from the start on it would fill the very hollow behind the edge */ t.vary = .03f; t.pitch = pitch * R.range(.97f, 1.03f); t.cut = E.closed > .3f ? 1400 : mix(9000, 4200, wood); t.wet = .25f; t.pri = -1; rolls = play(name, t);
}
static f32 burstHeat = 0; static std::string key;
static void shot(const Shot& s) {
    const Gun* ask = &gunOf(s.gun, s.quiet, s.loud); if (ask->q == 1 && !strcmp(ask->name, "m4") && !s.quiet && s.loud > 350) ask = named("smart"); /* its silencer is off */ const Gun& g = *ask;
    f32 d = dist(s.from, E.at.p); bool mine = s.by == W.player; int q = std::max<int>(g.q, s.quiet ? 1 : 0); bool hush = s.quiet && !g.q, big = !strcmp(g.far_, "at20"), small = q > 0 || !strcmp(g.name, "revolver"); f32 gain = 1;
    if (mine || d < 2.2f) { // what hits you: the take (edge, body, shove, working parts), then the place answers. No two alike: take, pitch, loudness, the weight of the low part
        Play p; p.inHead = true; p.gain = gain * lin(R.range(-.9f, .5f)); p.vary = .022f; p.pitch = g.pitch; p.pri = 5; p.wet = E.closed > .3f ? 2.1f : .45f; play(hush ? "shot_m4" : g.file, p); if (hush) { p.gain = .2f; p.cut = 900; play(g.file, p); } if (E.closed > .3f && !q) { p.gain = gain * .45f; p.delay = .009f; p.cut = 1300; p.pitch = .9f; p.wet = 1.6f; play(g.file, p); } /* walls throw the low part back at once */
        self("gear_light", q > 1 ? .5f : .8f, 1, .05f); if (g.act[0] && mine && s.gun < guns::all().size() && guns::all()[s.gun].cycle == guns::Cycle::Self) self(g.act, 1.1f, 1, g.actAt); f32 e = clampf(g.ear * (hush ? .3f : 1) * (1 + E.closed * .55f)); burstHeat = std::min(1.f, burstHeat + e * .12f); bang(e + burstHeat * .3f); if (e > .8f) ring(e * .42f); if (g.q < 3) { roll(tailOf(g, q), q ? 1.2f : 2.3f, .012f, g.pitch); echo(s.from, q > 1 ? .12f : q ? .3f : big ? 1.1f : 1, big, small); } return;
    }
    f32 h0 = q ? 40.f : big ? 120.f : 45.f, h1 = q ? 240.f : big ? 600.f : 210.f, nearK = clampf(1 - (d - h0) / (h1 - h0)), farK = clampf((d - h1) / (h1 * 1.6f)), midK = std::max(0.f, 1 - nearK) * (1 - farK); Play p; p.at = s.from + s.dir * .5f; p.by = s.by; p.pri = 2; p.pitch = g.pitch; if (hush) gain = .3f;
    if (nearK > 0) { p.gain = gain * std::sqrt(nearK); play(g.file, p); } p.pitch = 1; if (g.far_[0]) { if (midK > 0) { key = "mid_"; key += hush ? "quiet" : g.far_; p.gain = (hush ? 1 : gain) * std::sqrt(midK); play(key, p); } if (farK > 0 && q < 1) { key = "far_"; key += !strcmp(g.far_, "pistol") ? "carbine" : g.far_; p.gain = gain * std::sqrt(farK); play(key, p); } }
    if (!q && d < 60 && W.time - echoT > .3) roll(tailOf(g, q), .55f * clampf(1.2f - d / 90), d / 343 + .03f, 1);
    if (d < 260 && !q) bang(g.ear * clampf(1.2f - d / 200) * .8f); if (d < 9 && g.ear > .4f) ring(.35f * (1 - d / 12)); if (!q || d < 120) echo(s.from, q ? .18f : big ? 1.f : .7f, big, small);
}
// a round going by: faster than sound, so it cracks, and the gun is heard afterwards
static void pass(const NearMiss& n) {
    if (n.to != W.player || n.by == W.player) return; auto& all = guns::all(); std::string_view g = n.gun < all.size() ? std::string_view(all[n.gun].sound) : std::string_view(); bool arrow = g.find("bow") != g.npos || g == "sling"; f32 miss = n.dist; Play z; z.at = n.at; z.open = true; z.lag = false; if (n.crack) { z.gain = clampf(1.1f - miss / 45, .12f, 1); z.cut = 20000 * std::pow(.2f, clampf(miss / 40)); play("crack", z); } if (miss < 4) { z.cut = 0; z.gain = clampf(1.2f - miss / 5, .3f, 1); z.delay = .008f; play(arrow ? "arrow_pass" : "whizz", z); } if (n.crack && miss < 1.3f) ring(.3f * (1.4f - miss)); else if (n.crack) bang(.3f * clampf(1 - miss / 14));
}
// ---- what things are made of, for the ear
struct Stuff { const char *hit, *s, *m, *l, *b0, *b1, *b2, *rain; f32 db, ric; bool soft; };
static const Stuff& stuff(Mat m) {
    static const Stuff wood{"hit_wood", "wood_s", "wood_m", "wood_l", "break_wood_s", "break_wood_m", "break_wood_l", "debris_wood", 0, .02f, false}, live{"hit_wood", "wood_s", "green_m", "wood_l", "branch", "break_wood_m", "break_wood_l", "leaves_m", -2, 0, false}, metal{"hit_metal", "metal_s", "metal_m", "metal_l", "break_metal_s", "break_metal_s", "break_metal_l", "debris_metal", -2, .45f, false}, sheet{"hit_sheet", "sheet_s", "sheet_m", "sheet_l", "break_metal_s", "sheet_l", "break_metal_l", "debris_metal", 1, .22f, false}, glass{"hit_glass", "glass_s", "glass_m", "glass_l", "break_glass_s", "break_glass_l", "break_glass_l", "debris_glass", 0, 0, false}, stone{"hit_stone", "stone_s", "stone_m", "stone_l", "break_stone_s", "break_stone_s", "break_stone_l", "debris_stone", 0, .5f, false}, earth{"hit_dirt", "dirt_s", "dirt_m", "dirt_l", "dirt_m", "debris_dirt", "debris_dirt", "debris_dirt", -3, .05f, true},
        body{"hit_body", "cloth_s", "body_s", "body_l", "body_s", "body_s", "body_l", "", -3, 0, true}, cloth{"hit_body", "cloth_s", "cloth_m", "cloth_l", "tear", "tear", "tear", "", -6, 0, true}, rubber{"hit_body", "cloth_s", "rubber_m", "rubber_m", "rubber_m", "rubber_m", "tear", "", -2, 0, true}, plastic{"hit_machine", "plastic_s", "plastic_m", "plastic_l", "break_plastic", "break_plastic", "break_plastic", "", -1, .05f, false}, hay{"hit_leaves", "leaves_s", "leaves_m", "cloth_l", "leaves_m", "leaves_l", "leaves_l", "", -5, 0, true}, water{"hit_water", "water_s", "water_m", "water_l", "water_m", "water_l", "water_l", "", -1, .12f, true};
    switch (m) { case Mat::Wood: case Mat::Board: return wood; case Mat::WoodLive: return live; case Mat::Metal: return metal; case Mat::Sheet: return sheet; case Mat::Glass: case Mat::Ice: return glass; case Mat::Rock: case Mat::Brick: case Mat::Concrete: return stone; case Mat::Flesh: return body; case Mat::Cloth: case Mat::Paper: return cloth; case Mat::Rubber: return rubber; case Mat::Plastic: return plastic; case Mat::Hay: return hay; case Mat::Water: return water; default: return earth; }
}
static u32 hits; static f64 hitsT = -1;
static void hit(const Hit& h) {
    if (W.time - hitsT > .06) { hitsT = W.time; hits = 0; } if (++hits > 7) return; Mat m = h.material < (u32)Mat::Count ? (Mat)h.material : Mat::Earth; Kind k = kindOf(h.on); if (k == Kind::Robot || k == Kind::Drone) m = Mat::Plastic; const Stuff* s = &stuff(m); if (m == Mat::Earth) { auto g = land::spot(h.at.x, h.at.z).kind; if (g == land::Rock || g == land::Asphalt || g == land::Gravel) s = &stuff(Mat::Rock); else if (g == land::Water) s = &stuff(Mat::Water); }
    f32 p = clampf(h.joule / 2500, .05f, 6), g = std::pow(p, .35f); Play o; o.at = h.at; o.gain = g; o.pitch = p < .2f ? 1.25f : 1; o.vary = .08f; if (h.on == W.player) { self("hit_body", .5f + std::min(p, 1.f)); return; } play(s->hit, o); if (m == Mat::Plastic) hear("break_plastic", h.at, g * .5f);
    if (p > .2f && R.f() < s->ric * (p > 2.5f ? .4f : 1)) hear("ricochet", h.at, .8f, R.range(.88f, 1.12f), .015f); if (s->rain[0] && p > .4f && R.chance(.7f)) hear(m == Mat::WoodLive ? "leaf_fall" : s->rain, h.at, .35f * g, 1, .12f + R.f() * .12f); if (p > 2.5f) hear(s->l, h.at, .8f);
}
// one knock: J = joules that went into it. Many knocks at one place in one moment become one
struct Cell { u32 key = 0; f64 t = -9; f32 J = 0; }; static Cell cells[256]; static u32 burst; static f64 burstT = -1;
static bool fresh(V3 p, u32 tag, f32 J, f64 wait) { u32 k = hash32((i32)std::floor(p.x / 1.6f), (i32)std::floor(p.z / 1.6f), tag); Cell& c = cells[k & 255]; if (c.key == k && W.time - c.t < wait && J < c.J * 4) return false; c = {k, W.time, J}; return true; }
static void knock(Mat m, Mat other, f32 J, V3 at, f32 mass, Id by) {
    f32 d = dist(at, E.at.p); if (J < .012f || d > 420 || (d > 60 && J < 2)) return; const Stuff *s = &stuff(m), *o = &stuff(other); if (s->soft && !o->soft) std::swap(s, o); if (W.time - burstT > .05) { burstT = W.time; burst = 0; } if (!fresh(at, u32((size_t)s >> 4), J, J < 3 ? .09 : .06)) return; if (++burst > 7 && J < 40) return;
    int z = J < 1.6f ? 0 : J < 46 ? 1 : 2; f32 ref = z == 0 ? .35f : z == 1 ? 9.f : 220.f, usual = z == 0 ? .3f : z == 1 ? 2.5f : 25.f, db = clampf(7.2f * std::log10(J / ref), -11, 7) + s->db, pitch = clampf(std::pow(usual / clampf(mass > 0 ? mass : usual, .02f, 2000), .085f), .74f, 1.32f); bool damp = o->soft && !s->soft; auto pick = [&](const Stuff* q) { return z == 0 ? q->s : z == 1 ? q->m : q->l; };
    Play p; p.at = at; p.by = by; p.gain = lin(db - (damp ? 4 : 0)); p.pitch = pitch; p.vary = .07f; p.cut = damp ? 3800.f : 0; p.pri = std::log10(J + 1); play(pick(s), p); if (o != s && J > .4f) { p.cut = 0; p.gain = lin(db - 5 + (o->soft ? 2 : 0)); p.pri -= 1; play(pick(o), p); }
    if (J > 400 && d < 40) { Play b; b.at = at; b.gain = .22f * clampf(J / 4000, .3f, 1.4f); b.cut = 420; b.pitch = .8f; play("blast_s", b); }
}
static void broke(const Broke& b) {
    Mat m = b.material < (u32)Mat::Count ? (Mat)b.material : Mat::Wood; const Stuff& s = stuff(m); f32 kg = std::max(b.mass, .02f); if (!fresh(b.at, 7000 + b.material, kg, .07)) return; static const f32 us[3] = {.2f, 2.5f, 25}; int i = kg < .5f ? 0 : kg < 7 ? 1 : 2; f32 g = clampf(std::pow(kg / us[i], .22f), .45f, 1.7f);
    if (kindOf(b.what) == Kind::Tree) { f32 q = clampf(std::pow(300 / std::max(kg, 5.f), .1f), .8f, 1.3f); hear("creak_big", b.at, g, q); hear("tree_crack", b.at, g, q); hear("tree_fall", b.at + V3{0, 5, 0}, g, q, .6f); return; }
    Play p; p.at = b.at; p.gain = g; p.pitch = clampf(std::pow(us[i] / kg, .08f), .78f, 1.28f); p.vary = .06f; p.pri = f32(i) + 2; play(i == 0 ? s.b0 : i == 1 ? s.b1 : s.b2, p); if (s.rain[0] && kg > .3f) hear(s.rain, b.at, .5f * g, 1, .16f + f32(i) * .12f); if (kg > 60) hear("body_l", b.at, 1, .7f, .35f);
}
static void blast(const Blast& b) {
    f32 d = dist(b.at, E.at.p), pw = std::max(b.kg * 2, .02f); const char* n = b.fire > .8f && pw < .4f ? "ignite" : pw < .4f ? "blast_s" : pw < 1.8f ? "blast_m" : "blast_l"; f32 ref = pw < .4f ? .15f : pw < 1.8f ? 1.f : 4.f, g = clampf(std::pow(pw / ref, .3f), .5f, 1.6f); if (d < 700) hear(n, b.at, g * (d > 350 ? 1 - (d - 350) / 350 : 1)); if (d > 180 && pw > .3f) hear("far_blast", b.at, g * clampf((d - 180) / 250)); if (b.fire > .3f) hear("ignite", b.at, g * .8f);
    if (pw > .3f) { hear(pw > 1.8f ? "debris_metal" : "debris_dirt", b.at, .8f, 1, .5f); hear("debris_stone", b.at, .5f, 1, .9f); echo(b.at, clampf(.6f + pw * .2f, .4f, 1.3f), pw > 1.5f, pw < .4f); } f32 reach = 9 * std::cbrt(std::max(.05f, pw)), k = clampf(1.15f - d / (reach * 3.2f)); if (k > 0) { bang(k); if (d < reach * 1.4f) ring(clampf(1.25f - d / (reach * 1.5f)) * (1 - E.closed * .35f)); } else bang(.3f * clampf(1.5f - d / 600));
}
// ---- fires: the hottest ones near you burn aloud, with their own crackle
struct Burns { V3 at; f32 watt = 0; Keep k; f32 pop = .3f; f64 seen = -9; }; static Burns burns[6];
void fireAt(V3 at, f32 watt);
static void burning(f32 dt) {
    matter::eachFire([](V3 p, f32 w) { if (w > 3000 && dist2(p, E.at.p) < sq(220.f)) fireAt(p, w); });
    for (auto& f : burns) if (f.watt > 0) { f32 size = clampf(f.watt / 260e3f, .02f, 60); const char* n = size < .3f ? "fire_s" : size < 2.6f ? "fire_m" : "fire_l"; f32 ref = size < .3f ? .12f : size < 2.6f ? 1.f : 6.f; f.k.play(n, f.at, {}, clampf(std::pow(size / ref, .35f), .35f, 1.7f)); f.pop -= dt * std::pow(std::max(.1f, size), .3f); if (f.pop < 0) { f.pop = R.range(.08f, 1.7f); if (dist(f.at, E.at.p) < 70) hear("fire_pop", f.at, R.range(.3f, 1.2f), R.range(.8f, 1.2f)); } if (W.time - f.seen > 1.5) { f.k.off(1); f.watt = 0; } }
}
void fireAt(V3 at, f32 watt) { // six fires sound; one that would be louder here takes the place of the faintest
    auto here = [](V3 p, f32 w) { return w / std::max(dist2(p, E.at.p), 4.f); }; Burns* b = nullptr; for (auto& f : burns) if (f.watt > 0 && dist2(f.at, at) < 4) { b = &f; break; } if (!b) for (auto& f : burns) if (f.watt <= 0) { b = &f; break; }
    if (!b) { b = &burns[0]; for (auto& f : burns) if (here(f.at, f.watt) < here(b->at, b->watt)) b = &f; if (here(at, watt) < 1.5f * here(b->at, b->watt)) return; b->k.off(.3f); } b->at = at; b->watt = watt; b->seen = W.time; }
static void cue(const hack::Cue& c) {
    using Q = hack::Cue; const char* n = nullptr; f32 g = 1, p = 1; switch (c.what) { case Q::Raise: n = "phone_on"; break; case Q::Lower: n = "phone_off"; break; case Q::Lock: n = "ui_tag"; break; case Q::Lose: n = "ui_off"; break; case Q::Tick: n = "ui_tick"; g = .6f; break; case Q::Hold: n = "ui_on"; p = .85f; break; case Q::Let: n = "ui_off"; p = 1.1f; break; case Q::Never: n = "machine_lost"; g = .5f; break; case Q::Over: n = "ui_warn"; break; case Q::Catch: n = "ui_ok"; break; case Q::Nothing: n = "ui_no"; break; case Q::Play: n = "phone_msg"; break; case Q::Stop: n = "phone_tap"; break; case Q::Click: n = "switch"; g = 1.6f; break; case Q::Place: n = "switch"; g = 2; self("switch", 2, 1, .16f); break; case Q::Asked: n = "ui_pick"; break; case Q::Mistake: n = "ui_no"; p = .9f; break; case Q::Proven: n = "ui_warn"; p = .85f; break; case Q::NewWords: hear("machine_ask", c.at, 1, 1.3f); return; case Q::Cut: hear("snip", c.at.y != 0 ? c.at : E.at.p + E.ahead * .5f); return; case Q::Clip: n = "pickup"; break; case Q::Flat: n = "phone_off"; p = .8f; break; case Q::Cover: hear("cloth_m", c.at, 1.2f); return; case Q::SitDown: self("cloth_canvas", 1.2f); n = "ui_on"; break; case Q::StandUp: self("gear_light", 1); n = "ui_off"; break; case Q::Dark: n = "phone_off"; break; case Q::Wedge: n = "ui_tag"; p = .9f; break; default: return; }
    Play o; o.bus = 1; o.gain = g * clampf(c.how, .3f, 1.5f); o.pitch = p; o.vary = .01f; play(n, o);
}
void startMachines(); void stepMachines(f32 dt); void steps(f32 dt); void voices(f32 dt); void voicesStart();
#ifdef LF_DOORS
// ---- doors: the latch, the hinge or the rail as long as it moves, and how hard it meets the frame
struct Leaf { f32 open = 0; bool moves = false; Keep k; }; static Leaf leaves[64];
static void doors(f32 dt) {
    auto& all = farm::doors(); for (size_t i = 0; i < all.size() && i < 64; i++) { auto& d = all[i]; Leaf& l = leaves[i]; f32 v = std::fabs(d.open - l.open) / std::max(dt, .01f); bool was = l.moves; if (dist2(d.at, E.at.p) > sq(90.f) || d.gone) { l.k.off(); l.open = d.open; l.moves = false; continue; } l.moves = v > .01f;
        if (l.moves && !was && l.open < .02f) hear("machine_lock", d.at, clampf(d.speed, .25f, 1) * .6f, d.slides ? .8f : 1.35f); if (l.moves && d.speed > .5f) l.k.play(d.slides ? "creak_metal" : "creak_wood", d.at, {}, clampf(v * .7f, .15f, 1), clampf(.8f + v * .3f, .8f, 1.25f)); else l.k.off(.12f);
        if (was && !l.moves && d.open < .02f) hear(d.slides ? "metal_m" : "wood_m", d.at, clampf(.25f + d.speed * .6f, .2f, 1.2f)); l.open = d.open; }
}
#else
static void doors(f32) {}
#endif
// --hear=bolt:50,m4:0,hit_wood:8,crash_l:20  for the ear and for tools/sound_look.py: from second 3 on, one after the other every 3.5 s, straight ahead at that many metres. The key of a gun is a shot of it (0 m = your own), any other name a recording
static void rehearse() {
    static const std::string list = plat::option("hear"); static u32 done; if (list.empty()) return; static f64 from = -1; if (from < 0) { from = W.time; LF_ROOMS } u32 n = u32(std::max(0., (W.time - from + .5) / 3.5)); if (n <= done) return; done = n; size_t a = 0; for (u32 i = 1; i < n && a != std::string::npos; i++) { a = list.find(',', a); if (a != std::string::npos) a++; } if (a == std::string::npos || a >= list.size()) return;
    std::string one = list.substr(a, list.find(',', a) - a); size_t c = one.find(':'); f32 d = c == one.npos ? 0.f : (f32)atof(one.c_str() + c + 1); std::string name = one.substr(0, c); V3 h = norm(flat(E.ahead), {0, 0, -1}), at = E.at.p + h * d; if (d > 2) at.y = std::max(at.y, land::height(at.x, at.z) + 1.5f);
    if (auto* g = guns::find(name)) ev::send(Shot{d < 1 ? W.player : Id{}, at, d < 1 ? h : norm(cross(h, {0, 1, 0})), g->id, g->loud, g->quiet || g->muzzle == 1}); else hear(name, at); LOG("hear: %s at %.0f m, %.2f s, wood %.2f, room %.2f", name.c_str(), d, W.time - from, forest::roof(E.at.p), E.closed);
}
// Hands on a gun: guns/ says only "magazine out, magazine in, bolt"; what that sounds like depends on the gun in them
std::string_view handling(std::string_view n) {
    int i = n == "mag_out" ? 0 : n == "mag_in" ? 1 : n == "bolt_drop" ? 2 : n == "gl_round" ? 1 : n == "bolt_open" ? 3 : n == "bolt_close" ? 4 : -1; if (i < 0) return n; auto* s = guns::held(); if (!s) return n;
    struct Set { const char* of; const char* part[5]; }; static const Set sets[] = {{"at20", {"at20_mag", "at20_round", "at20_bolt", "at20_bolt", "bolt_close"}}, {"revolver", {"cyl_open", "cyl_load", "cyl_close", "cyl_eject", "cyl_close"}}, {"pistol", {"pistol_mag_out", "pistol_mag_in", "pistol_slide", "pistol_slide", "pistol_slide"}}, {"dshot", {"gl_open", "gl_round", "gl_close", "gl_open", "gl_close"}}, {"belt", {"mag_out_big", "mag_in_big", "charge_back", "bolt_open", "bolt_close"}}, {"pump", {"pump_open", "shell_in", "pump_close", "pump_open", "pump_close"}}, {"lever", {"lever_open", "gate_load", "lever_close", "lever_open", "lever_close"}}};
    const Gun& g = gunOf(s->id, s->quiet, s->loud); std::string_view k = !strcmp(g.name, "fifty") ? "at20" : !strcmp(g.name, "hush") && s->key == "pistol" ? "pistol" : g.name; if (s->feed == guns::Feed::Break) k = "dshot"; for (auto& t : sets) if (k == t.of && has(t.part[i])) return t.part[i]; return n;
}
void startThings() { for (auto& f : burns) f = {}; for (auto& c : cells) c = {}; nFaces = 0; facesT = -99; echoT = -9; burstT = hitsT = -1; burstHeat = 0; rolls = {}; key.reserve(64); startMachines(); voicesStart(); }
void stepThings(f32 dt) {
    rehearse(); burstHeat = std::max(0.f, burstHeat - dt * .5f); ev::each<Shot>(shot); ev::each<NearMiss>(pass); ev::each<Flash>([](const Flash& f) { f32 d = dist(f.at, E.at.p); hear("bang", f.at, 1.6f); if (d < 14) ring(clampf(f.strength * (1.1f - d / 14))); }); ev::each<Hit>(hit); ev::each<Blast>(blast); ev::each<Broke>(broke); ev::each<hack::Cue>(cue); ev::each<Flashlight>([](const Flashlight& f) { if (f.who == W.player) self("switch", 1); });
    for (auto& t : phys::touches()) { Id a = phys::owner(t.a), b = phys::owner(t.b); auto soft = [](Id i) { Kind k = kindOf(i); return k == Kind::Player || k == Kind::Person; }; if (soft(a) || soft(b)) continue; f32 ma = phys::mass(t.a), mb = phys::mass(t.b), m = std::min(ma > 0 ? ma : 1e9f, mb > 0 ? mb : 1e9f); if (m > 1e8f || m <= 0) m = 20; if ((kindOf(a) == Kind::Car || kindOf(b) == Kind::Car) && t.impulse > 900) { f32 J = t.impulse * t.impulse / (2 * std::max(m, 300.f)); if (!fresh(t.at, 9001, J, .25)) continue; const char* n = J < 6000 ? "crash_s" : J < 45000 ? "crash_m" : "crash_l"; f32 ref = J < 6000 ? 2000.f : J < 45000 ? 18000.f : 140000.f; hear(n, t.at, clampf(std::pow(J / ref, .2f), .45f, 1.5f)); if (dist(t.at, E.at.p) < 5) bang(clampf(J / 90000)); continue; } knock(phys::matOf(t.a), phys::matOf(t.b), t.impulse * t.impulse / (2 * m) * .5f, t.at, m, {}); }
    burning(dt); doors(dt); steps(dt); stepMachines(dt); voices(dt);
}
}
