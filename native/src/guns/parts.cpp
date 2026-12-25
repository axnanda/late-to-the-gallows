// What moves on a gun while it works: bolt, slide, pump, lever, magazine, drum, legs. The tables are those of the first version (where a part goes, and when, as a share of the work); player/ draws the gun and takes the places from here.
#include "own.h"
namespace guns {
struct Move { const char *gun, *part; V3 axis; f32 turn; V3 way; f32 early /* the turn is over that much sooner */, after /* the way begins only here */; };
struct Work { const char *name, *part; int n; V2 key[6]; };
static const Move moves[] = {
    {"bolt", "bolt", {0, 0, 1}, 1.12f, {0, 0, .088f}, 3.2f, .32f}, {"bolt", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"bolt", "safety", {0, 0, 0}, 0, {0, 0, .006f}, 0, 0},
    {"lever", "lever", {1, 0, 0}, 1.02f, {0, 0, 0}, 0, 0}, {"lever", "hammer", {1, 0, 0}, .62f, {0, 0, 0}, 0, 0}, {"lever", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"lever", "bolt", {0, 0, 0}, 0, {0, 0, .072f}, 0, 0},
    {"hush", "carrier", {0, 0, 0}, 0, {0, 0, .066f}, 0, 0}, {"hush", "charge", {0, 0, 0}, 0, {0, 0, .064f}, 0, 0}, {"hush", "mag", {0, 0, 0}, 0, {0, -.2f, .01f}, 0, 0}, {"hush", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"hush", "safety", {1, 0, 0}, -1.4f, {0, 0, 0}, 0, 0},
    {"m4", "carrier", {0, 0, 0}, 0, {0, 0, .066f}, 0, 0}, {"m4", "charge", {0, 0, 0}, 0, {0, 0, .064f}, 0, 0}, {"m4", "mag", {0, 0, 0}, 0, {0, -.2f, .01f}, 0, 0}, {"m4", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"m4", "safety", {1, 0, 0}, -1.4f, {0, 0, 0}, 0, 0},
    {"smart", "carrier", {0, 0, 0}, 0, {0, 0, .066f}, 0, 0}, {"smart", "charge", {0, 0, 0}, 0, {0, 0, .064f}, 0, 0}, {"smart", "mag", {0, 0, 0}, 0, {0, -.2f, .01f}, 0, 0}, {"smart", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"smart", "safety", {1, 0, 0}, -1.4f, {0, 0, 0}, 0, 0},
    {"dmr", "carrier", {0, 0, 0}, 0, {0, 0, .082f}, 0, 0}, {"dmr", "charge", {0, 0, 0}, 0, {0, 0, .064f}, 0, 0}, {"dmr", "mag", {0, 0, 0}, 0, {0, -.2f, .01f}, 0, 0}, {"dmr", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"dmr", "safety", {1, 0, 0}, -1.4f, {0, 0, 0}, 0, 0}, {"dmr", "bipodL", {1, 0, 0}, 1.45f, {0, 0, 0}, 0, 0}, {"dmr", "bipodR", {1, 0, 0}, 1.45f, {0, 0, 0}, 0, 0},
    {"xbow", "crank", {1, 0, 0}, 6.2832f, {0, 0, 0}, 0, 0}, {"xbow", "trigger", {1, 0, 0}, -.25f, {0, 0, 0}, 0, 0},
    {"pump", "pump", {0, 0, 0}, 0, {0, 0, .088f}, 0, 0}, {"pump", "carrier", {0, 0, 0}, 0, {0, 0, .074f}, 0, 0}, {"pump", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0},
    {"dshot", "carrier", {0, 0, 0}, 0, {0, 0, .074f}, 0, 0}, {"dshot", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0},
    {"at20", "bolt", {0, 0, 1}, .95f, {0, 0, .175f}, 3.4f, .3f}, {"at20", "mag", {0, 0, 0}, 0, {0, -.26f, .02f}, 0, 0}, {"at20", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"at20", "bipodL", {1, 0, 0}, 1.45f, {0, 0, 0}, 0, 0}, {"at20", "bipodR", {1, 0, 0}, 1.45f, {0, 0, 0}, 0, 0},
    {"gl", "breech", {1, 0, 0}, -.62f, {0, 0, 0}, 0, 0}, {"gl", "round", {0, 0, 0}, 0, {0, 0, .1f}, 0, 0}, {"gl", "latch", {0, 0, 0}, 0, {0, 0, .008f}, 0, 0}, {"gl", "trigger", {1, 0, 0}, -.22f, {0, 0, 0}, 0, 0},
    {"pistol", "slide", {0, 0, 0}, 0, {0, 0, .04f}, 0, 0}, {"pistol", "mag", {0, 0, 0}, 0, {0, -.15f, .052f}, 0, 0}, {"pistol", "trigger", {1, 0, 0}, -.24f, {0, 0, 0}, 0, 0},
    {"revolver", "crane", {0, 0, 1}, 1.55f, {0, 0, 0}, 0, 0}, {"revolver", "cylinder", {0, 0, 1}, 1.0472f, {0, 0, 0}, 0, 0}, {"revolver", "hammer", {1, 0, 0}, .72f, {0, 0, 0}, 0, 0}, {"revolver", "trigger", {1, 0, 0}, -.36f, {0, 0, 0}, 0, 0},
    {"jamgun", "trigger", {1, 0, 0}, -.16f, {0, 0, 0}, 0, 0},
    {"pipe", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"pipe", "hammer", {1, 0, 0}, .6f, {0, 0, 0}, 0, 0},
    {"oneshot", "trigger", {0, 0, 0}, 0, {0, -.003f, 0}, 0, 0},
    {"six", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"six", "drum", {0, 0, 1}, 1.0472f, {0, 0, 0}, 0, 0},
    {"belt", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"belt", "bipodL", {1, 0, 0}, -1.45f, {0, 0, 0}, 0, 0}, {"belt", "bipodR", {1, 0, 0}, -1.45f, {0, 0, 0}, 0, 0}, {"belt", "mag", {0, 0, 0}, 0, {-.02f, -.2f, .01f}, 0, 0}, {"belt", "carrier", {0, 0, 0}, 0, {0, 0, .058f}, 0, 0}, {"belt", "charge", {0, 0, 0}, 0, {0, 0, .060f}, 0, 0},
    {"fifty", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"fifty", "carrier", {0, 0, 0}, 0, {0, 0, .105f}, 0, 0}, {"fifty", "bipodL", {1, 0, 0}, -1.5f, {0, 0, 0}, 0, 0}, {"fifty", "bipodR", {1, 0, 0}, -1.5f, {0, 0, 0}, 0, 0}, {"fifty", "mag", {0, 0, 0}, 0, {0, -.22f, .02f}, 0, 0},
    {"auto12", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0}, {"auto12", "mag", {0, 0, 0}, 0, {0, -.24f, 0}, 0, 0}, {"auto12", "carrier", {0, 0, 0}, 0, {0, 0, .066f}, 0, 0}, {"auto12", "charge", {0, 0, 0}, 0, {0, 0, .060f}, 0, 0},
    {"torch", "trigger", {1, 0, 0}, -.07f, {0, 0, 0}, 0, 0}, {"burner", "trigger", {1, 0, 0}, -.2f, {0, 0, 0}, 0, 0},
    {"chainsaw", "trigger", {1, 0, 0}, .22f, {0, 0, 0}, 0, 0}, {"chainsaw", "chainT", {0, 0, 0}, 0, {0, 0, -.0356f}, 0, 0}, {"chainsaw", "chainB", {0, 0, 0}, 0, {0, 0, .0356f}, 0, 0}, {"chainsaw", "chainN", {1, 0, 0}, -1.0471f, {0, 0, 0}, 0, 0},   // one step of its pattern: upper run, lower run, round the nose
};
static const Work works[] = {
    {"mag", "mag", 6, {{.17f, 0}, {.25f, 1}, {.36f, 2}, {.42f, 2}, {.55f, 1}, {.635f, 0}}}, {"mag_empty", "mag", 6, {{.17f, 0}, {.25f, 1}, {.36f, 2}, {.42f, 2}, {.55f, 1}, {.635f, 0}}}, {"bigmag", "mag", 6, {{.19f, 0}, {.28f, 1}, {.385f, 2}, {.435f, 2}, {.56f, 1}, {.655f, 0}}},
    {"clear", "charge", 4, {{.30f, 0}, {.48f, 1}, {.55f, 1}, {.66f, 0}}}, {"clear", "carrier", 5, {{0, .35f}, {.30f, .35f}, {.48f, 1}, {.55f, 1}, {.66f, 0}}}, {"clear", "slide", 5, {{0, .35f}, {.30f, .35f}, {.48f, 1}, {.55f, 1}, {.66f, 0}}}, {"clear", "bolt", 5, {{0, .1f}, {.25f, .32f}, {.48f, 1}, {.55f, 1}, {.75f, 0}}},
    {"bolt_cycle", "bolt", 6, {{.15f, 0}, {.27f, .32f}, {.45f, 1}, {.52f, 1}, {.68f, .32f}, {.79f, 0}}},
    {"lever_cycle", "lever", 4, {{.04f, 0}, {.4f, 1}, {.48f, 1}, {.84f, 0}}},
    {"lever_cycle", "bolt", 4, {{.1f, 0}, {.4f, 1}, {.52f, 1}, {.8f, 0}}},
    {"lever_cycle", "hammer", 2, {{.12f, 0}, {.36f, 1}}},
    {"pump_cycle", "pump", 4, {{.12f, 0}, {.36f, 1}, {.42f, 1}, {.66f, 0}}},
    {"pump_cycle", "carrier", 4, {{.16f, 0}, {.37f, 1}, {.46f, 1}, {.68f, 0}}},
    {"big_cycle", "bolt", 6, {{.17f, 0}, {.28f, .3f}, {.47f, 1}, {.54f, 1}, {.7f, .3f}, {.8f, 0}}},
    {"mag_empty", "charge", 3, {{.79f, 0}, {.855f, 1}, {.885f, 0}}},
    {"mag_empty", "carrier", 3, {{0, 1}, {.86f, 1}, {.9f, 0}}},
    {"bigmag", "bolt", 6, {{.765f, 0}, {.8f, .3f}, {.855f, 1}, {.875f, 1}, {.92f, .3f}, {.94f, 0}}},
    {"clip", "bolt", 6, {{.085f, 0}, {.12f, .32f}, {.185f, 1}, {.77f, 1}, {.85f, .32f}, {.89f, 0}}},
    {"crank", "crank", 2, {{.075f, 0}, {.61f, 7}}},
    {"crank", "string", 2, {{.09f, 0}, {.6f, 1}}},
    {"break", "latch", 4, {{.08f, 0}, {.11f, 1}, {.82f, 1}, {.86f, 0}}},
    {"break", "breech", 4, {{.13f, 0}, {.25f, 1}, {.76f, 1}, {.85f, 0}}},
    {"pistol", "mag", 5, {{.1f, 0}, {.24f, 1.5f}, {.40f, 1.5f}, {.52f, 1}, {.63f, 0}}},
    {"pistol_empty", "mag", 5, {{.09f, 0}, {.22f, 1.5f}, {.38f, 1.5f}, {.47f, 1}, {.57f, 0}}},
    {"pistol_empty", "slide", 4, {{0, .9f}, {.73f, .9f}, {.78f, 1}, {.81f, 0}}},
    {"cylinder", "crane", 4, {{.08f, 0}, {.15f, 1}, {.79f, 1}, {.85f, 0}}},
    {"six", "drum", 3, {{.78f, 0}, {.9f, 1}, {.96f, 1}}},
};
static f32 track(const Work& w, f32 u) { if (u <= w.key[0].x) return w.key[0].y; for (int i = 0; i + 1 < w.n; i++) if (u < w.key[i + 1].x) return mix(w.key[i].y, w.key[i + 1].y, smooth(0, 1, (u - w.key[i].x) / std::max(1e-4f, w.key[i + 1].x - w.key[i].x))); return w.key[w.n - 1].y; }
static u32 spec_ = NONE, from_, to_, turned; static res::ModelId model_; static f32 legs, spin, cock, chain; static bool wasEmpty, oneFirst; static f32 boltOpen, oneU = 2;
void partsStart() { spec_ = NONE; legs = spin = cock = chain = 0; turned = 0; wasEmpty = false; boltOpen = 0; oneU = 2; }
static void put(const char* part, f32 k) {
    for (u32 i = from_; i < to_; i++) { auto& m = moves[i]; if (strcmp(m.part, part)) continue; auto& md = res::get(model_); i32 q = md.piece(part); if (q < 0) return; Quat rest = md.pieces[(size_t)q].rest.q, back = conj(rest), turn = m.turn ? axisAngle(m.axis, m.turn * (m.early > 0 ? std::min(1.f, k * m.early) : k)) : Quat{}; f32 way = m.after > 0 ? std::max(0.f, (k - m.after) / (1 - m.after)) : k; piece_(part, {rot(back, m.way * way), back * turn * rest}); return; }
}
static const char* now_ = ""; const char* work() { return now_; }
static bool on(const char* work, f32 u) { now_ = work;  bool any = false; for (auto& w : works) if (!strcmp(w.name, work)) { put(w.part, track(w, u)); any = true; } return any; }
// a piece that is not there now: the arrow that flew, the round of another kind, the string in its other shape
static void there(const char* part, bool yes) { piece_(part, yes ? Pose{} : Pose{{0, -600, 0}, {}}); }
static void loaded(const Spec& s, const Carried& c, f32 u /* of the reload, < 0: none */) {
    const bool full = c.inMag > 0, re = u >= 0;
    if (s.key == "xbow") { bool back = re ? u > .5f : full; there("string0", !back); there("string1", back); there("round", re ? u > .87f : full); }
    else if (s.key == "pipe") { static const char* kinds[] = {"round_wall", "round_hard", "round_fog"}; for (u32 i = 0; i < 3; i++) there(kinds[i], i == std::min<u32>(c.load, 2) && (re ? u > .60f : full)); }
    else if (s.key == "gl") there("round", re ? u < .32f || u > .60f : true);
}
void partsStep(f32 dt, f32 sinceShot) {
    now_ = ""; const Spec* s = held(); if (!s || rig.raise <= .02f) return; if (s->id != spec_) { spec_ = s->id; from_ = to_ = 0; model_ = res::model(s->model); for (u32 i = 0; i < std::size(moves); i++) if (s->key == moves[i].gun) { if (to_ == 0) from_ = i; to_ = i + 1; } spin = f32(turned = rig.shots); } if (to_ == from_ || !model_) return;
    auto& c = rig.slot[rig.now]; bool self = s->cycle == Cycle::Self, empty = self && !rig.chambered && !c.inMag; if (rig.doing == Doing::Nothing) wasEmpty = !rig.chambered;
    legs = ease(legs, rig.rested && (player::me().stance > 1.5f || rig.aim > .4f) ? 1.f : 0.f, 9, dt); put("bipodL", 1 - legs); put("bipodR", 1 - legs); put("trigger", clampf(C.fire)); cock = ease(cock, rig.chambered && sinceShot > .1f ? 1.f : 0.f, 16, dt); put("hammer", cock); spin = ease(spin, f32(rig.shots), s->key == "six" ? 9.f : 22.f, dt); /* the big drum is heavy: one sees it turn */ put("cylinder", spin - std::floor(spin / 6) * 6); put("drum", spin - std::floor(spin / 6) * 6);
    if (s->tool == Tool::Saw) { chain += rig.tool * dt * 23.3f; /* steps a second; at full speed every picture catches it elsewhere */ chain -= std::floor(chain + .5f); put("chainT", chain); put("chainB", chain); put("chainN", chain); }
    f32 goes = s->key == "fifty" ? .20f : .085f, t0 = sinceShot / goes, back = t0 < 1 ? std::sin((t0 < .3f ? t0 / .6f : .5f + (t0 - .3f) / 1.4f) * PI) : 0; /* back in a third of the time, home in the rest: that of the fifty is as long as a hand and can be seen to go */ if (empty && sinceShot > .04f) back = std::max(back, .92f); if (rig.jammed) back = .35f; if (self) { put("carrier", back); put("slide", back); }
    loaded(*s, c, rig.doing == Doing::Reload ? rig.done : -1.f);
    f32 u = rig.done; switch (rig.doing) {
        case Doing::Cycle: on(s->cycle == Cycle::Bolt ? s->kg > 12 ? "big_cycle" : "bolt_cycle" : s->cycle == Cycle::Lever ? "lever_cycle" : "pump_cycle", u); break; case Doing::Clear: on("clear", u); break;
        case Doing::Reload: { std::string_view k = s->key; if (k == "at20") on("bigmag", u); else if (k == "pistol") on(wasEmpty ? "pistol_empty" : "pistol", u); else if (k == "revolver") on("cylinder", u); else if (s->feed == Feed::Clip) on("clip", u); else if (s->feed == Feed::Crank) on("crank", u); else if (s->feed == Feed::Break) on("break", u); else on(wasEmpty ? "mag_empty" : "mag", u); break; }
        case Doing::One: if (s->feed == Feed::Clip) { // the right hand opens the bolt once, before the first, and shuts it once, over the last; between them it stays open
                if (u < oneU || oneU > 1) oneFirst = boltOpen < .5f; oneU = u; const bool last = lastRound(); if (oneFirst) boltOpen = std::max(boltOpen, smooth(.10f, .24f, u)); if (last) boltOpen = std::min(boltOpen, 1 - smooth(.84f, .94f, u)); put("bolt", boltOpen); now_ = oneFirst ? last ? "one_both" : "one_open" : last ? "one_shut" : "one"; } else on("six", u), now_ = "one"; break; default: break; }
    if (rig.doing != Doing::One) { oneU = 2; if (boltOpen > 0) { boltOpen = rig.doing == Doing::Nothing ? std::max(0.f, boltOpen - dt * 8) : 0.f; if (s->feed == Feed::Clip && rig.doing == Doing::Nothing) put("bolt", boltOpen); } }
}
}
