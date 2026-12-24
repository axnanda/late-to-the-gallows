#include "face.h"
#include "../core/log.h"
#include "../core/pack.h"
#include <cstring>
#include <functional>
#include <map>
#include <string>
#include <vector>
namespace anim {
namespace {
enum S : int { BlinkL, BlinkR, Wide, Squint, BrowIn, BrowOut, BrowDown, Cheek, Sneer, JawO, Close, Funnel, Pucker, SmileL, SmileR, Frown, Stretch, Press, Lower, Upper, RollLow, RollUp, Shrug, Dimple, Puff, LidDown, LidUp, Side, JawFwd, Brow1, Sil, Aa, Oh, Ee, SHAPES };
constexpr int USED = 26;                                                // jaw, both lids, then the 23 of the face
struct Pull { S s; f32 k; };
// What a face shows. Halves of a face are never alike: Face::side leans every one of them a little to one side
const std::vector<Pull> FEEL[(int)Feel::Count] = {
    {{LidDown, .10f}}, {{BrowDown, .42f}, {BrowIn, .30f}, {Brow1, .75f}, {Squint, .35f}, {Shrug, .28f}, {Side, .25f}}, {{Wide, .75f}, {BrowIn, .95f}, {BrowOut, .45f}, {Stretch, .45f}, {JawO, .10f}, {Lower, .18f}}, {{BrowDown, 1.f}, {Sneer, .42f}, {Squint, .40f}, {Press, .45f}, {JawFwd, .30f}, {Wide, .15f}},
    {{BrowDown, .85f}, {BrowIn, .45f}, {Squint, .95f}, {Cheek, .75f}, {Sneer, .5f}, {Stretch, .60f}, {Upper, .40f}, {Lower, .30f}, {JawO, .20f}, {BlinkL, .28f}, {BlinkR, .28f}}, {{SmileL, .50f}, {SmileR, .44f}, {Cheek, .45f}, {Squint, .30f}, {Dimple, .25f}}, {{LidDown, .55f}, {BrowIn, .15f}, {Frown, .20f}, {BlinkL, .16f}, {BlinkR, .16f}},
    {{BrowIn, .75f}, {Frown, .60f}, {LidDown, .35f}, {Shrug, .20f}}, {{BrowDown, .45f}, {Squint, .30f}, {Press, .40f}, {Wide, .10f}}, {{JawO, .30f}, {BlinkL, .42f}, {BlinkR, .50f}, {LidDown, .3f}, {Sil, .2f}}};
const std::vector<Pull> SOUND[(int)Mouth::Count] = {
    {}, {{Aa, .55f}, {JawO, .42f}, {Lower, .18f}}, {{Ee, .40f}, {JawO, .26f}, {Stretch, .25f}, {Lower, .16f}}, {{Ee, .55f}, {JawO, .10f}, {Stretch, .32f}, {Dimple, .15f}}, {{Oh, .60f}, {JawO, .30f}, {Funnel, .30f}}, {{Pucker, .60f}, {Funnel, .28f}, {JawO, .10f}},
    {{Press, .55f}, {RollLow, .28f}, {RollUp, .22f}, {Close, .10f}}, {{RollLow, .55f}, {Upper, .32f}, {JawO, .05f}}, {{Stretch, .30f}, {Ee, .28f}, {Lower, .28f}, {JawO, .04f}}, {{JawO, .20f}, {Aa, .20f}, {Upper, .12f}}, {{Funnel, .55f}, {Pucker, .30f}, {JawO, .06f}}};
f32 damp(f32 a, f32 b, f32 rate, f32 dt) { return b + (a - b) * std::exp(-rate * dt); } f32 easy(f32 x) { return x * x * (3 - 2 * x); }
bool shuts(Mouth m) { return m == Mouth::M || m == Mouth::F; }
}
struct Look { V3 place[34][USED], turn[34][USED]; };
const Look* lookOf(std::string_view who) {
    static std::map<std::string, Look, std::less<>> all; static bool asked; if (!asked) {
        asked = true; auto f = pack::find("data/folk-face"); if (!f) return nullptr; std::string_view t = f.text(); if (t.size() < 4) return nullptr; u32 n = 0; memcpy(&n, t.data(), 4); if (n + 4 > t.size()) return nullptr; std::string h(t.substr(4, n)); size_t at = (n + 7) / 4 * 4; int shapes = 0, bones = 0; if (sscanf(h.c_str(), "%d %d", &shapes, &bones) != 2 || shapes != SHAPES || bones != USED) { WARN("people: faces of another making"); return nullptr; }
        const size_t one = size_t(shapes) * size_t(bones) * 24; size_t a = h.find('\n'); if (a == h.npos) return nullptr; a++; while (a < h.size() && at + one <= t.size()) { size_t e = h.find('\n', a); if (e == h.npos) e = h.size(); Look& l = all[h.substr(a, e - a)]; const char* p = t.data() + at; for (int s = 0; s < shapes; s++) for (int b = 0; b < bones; b++) { f32 v[6]; memcpy(v, p, 24); p += 24; l.place[s][b] = {v[0], v[1], v[2]}; l.turn[s][b] = {v[3], v[4], v[5]}; } at += one; a = e + 1; }
    }
    auto i = all.find(who); return i == all.end() ? nullptr : &i->second;
}
void Face::begin(std::string_view who, u32 seed) { look = lookOf(who); rng = Rng(seed * 747796405u + 5); t = rng.f() * 50; side = rng.f() < .5f ? -1.f : 1.f; for (auto& x : w) x = 0; }
void Face::step(f32 dt, const Rig& r) {
    if (!look) return; t += dt; told += dt; f32 to[SHAPES] = {}; const bool dead = r.dead && r.deadT > .6f; const Feel f = dead ? Feel::Dead : r.hurtT > .15f ? Feel::Pain : feel; const f32 k = dead ? 1 : f == Feel::Pain && feel != Feel::Pain ? clampf(r.hurtT * 1.4f) : feelK;
    for (auto& p : FEEL[(int)f]) to[p.s] += p.k * k * (1 + .22f * side * (p.s == SmileL || p.s == BlinkL ? 1.f : p.s == SmileR || p.s == BlinkR ? -1.f : 0.f));
    f32 say = 0; Mouth m = Mouth::Rest;
    if (!dead) {
        const bool heard = told < .16f; if (heard && shape != Mouth::Rest) { say = clampf(open); m = shape; }
        else if (talking || heard) {                                             // syllables of uneven length and height, pauses between the words, and never the same mouth twice
            syl -= dt; if (syl < 0) { if (cur != Mouth::Rest && rng.f() < .22f) { cur = Mouth::Rest; sylLen = .10f + rng.f() * .28f; amp = 0; } else { static const Mouth V[8] = {Mouth::A, Mouth::E, Mouth::I, Mouth::O, Mouth::U, Mouth::E, Mouth::L, Mouth::A}, C[5] = {Mouth::M, Mouth::F, Mouth::S, Mouth::L, Mouth::W}; bool vowel = shuts(cur) || cur == Mouth::S || cur == Mouth::W || cur == Mouth::L || rng.f() < .4f; cur = vowel ? V[(int)(rng.f() * 7.99f)] : C[(int)(rng.f() * 4.99f)]; sylLen = vowel ? .09f + rng.f() * .13f : .05f + rng.f() * .05f; amp = vowel ? .55f + .45f * rng.f() : .8f; } syl = sylLen; }
            m = cur; say = amp; if (heard) { say = clampf(open); if (say < .04f) m = Mouth::Rest; }   // the sound tells how far, the shape is made up here
        }
        for (auto& p : SOUND[(int)m]) to[p.s] += p.k * (shuts(m) ? 1.f : .35f + .75f * say); if (say > .02f && !shuts(m)) to[JawO] += .10f * say;
        if (say > .02f) { to[Press] *= shuts(m) ? 1.f : .2f; to[Shrug] *= .4f; }
        const f32 pant = clampf(r.ask.tired - .4f) * .28f + .14f * r.run; to[JawO] = std::max(to[JawO], pant * (1.f - (m != Mouth::Rest ? .6f : 0.f))); to[JawO] += r.hurtT * .35f;
        // small life: a brow, the corner of the mouth, a swallow; stronger the less calm he is
        if ((tw -= dt) < 0) { tw = 1.2f + rng.f() * 4.5f; twK = .10f + .22f * rng.f(); static const S T[7] = {BrowIn, BrowOut, Press, Shrug, Squint, Brow1, Dimple}; twS = T[(int)(rng.f() * 6.99f)]; } if (tw < .5f) to[twS] += twK * std::sin(tw * 2 * PI) * (tw < .5f ? 1.f : 0.f) * .8f; to[BrowDown] += .10f * r.aim; to[Squint] += .30f * r.aim; if (say > .3f) { to[BrowIn] += .10f * say * (.5f + .5f * std::sin(t * 2.3f)); to[Cheek] += .06f * say; }
        // what the hands do shows in the face as well
        f32 asleep = 0; for (auto& q : r.work) { if (q.k < .05f || q.what == Do::None) continue; const f32 h = q.k; switch (q.what) {
            case Do::Doze: asleep = std::max(asleep, h); to[JawO] = std::max(to[JawO], h * (.10f + .05f * std::sin(t * 1.5f))); to[BrowDown] *= 1 - h; to[Squint] *= 1 - h; break;
            case Do::Smoke: { const f32 d = std::fmod(t, 9.f), in = clampf(1 - std::abs(d - 1.4f) / 1.1f), out = clampf(1 - std::abs(d - 4.f) / 1.0f); if (say < .02f) { to[Pucker] += h * (.55f * in + .30f * out); to[Funnel] += h * .35f * out; to[Cheek] += h * .15f * in; } to[Squint] += h * (.15f + .35f * in); break; }
            case Do::Shade: case Do::Point2: case Do::Binos: to[Squint] += .45f * h; to[BrowDown] += .15f * h; break;
            case Do::Warm: case Do::Rub: to[Press] += say < .02f ? .22f * h : 0.f; to[Shrug] += .10f * h; break;
            case Do::Stretch: { const f32 y = clampf(std::sin(std::min(t - std::floor(t / 6) * 6, 3.f) / 3 * PI)); to[JawO] += .75f * y * h; to[Funnel] += .2f * y * h; to[Squint] += .6f * y * h; to[BrowIn] += .35f * y * h; asleep = std::max(asleep, .85f * y * h); break; }   // he yawns
            case Do::Shrug: to[BrowOut] += .35f * h; to[BrowIn] += .35f * h; to[Frown] += .25f * h; to[Shrug] += .35f * h; break;
            case Do::Tell: case Do::Wave: case Do::Beckon: to[BrowOut] += .14f * h; to[SmileL] += .16f * h; to[SmileR] += .13f * h; to[Cheek] += .08f * h; break;
            case Do::Drink: case Do::Eat: if (q.what == Do::Eat) to[JawO] += h * .13f * (.5f + .5f * std::sin(t * 8.5f)); to[Press] += h * .25f; to[Puff] += h * .12f; break;
            case Do::Haul: case Do::Push: case Do::Shove: case Do::Drag: case Do::Chop: to[Press] += .45f * h; to[Squint] += .30f * h; to[BrowDown] += .35f * h; to[Puff] += .15f * h; break;
            case Do::Startle: case Do::HandsUp: to[Wide] += .45f * h; to[BrowIn] += .4f * h; to[JawO] += .10f * h; break;
            default: break; } }
        const f32 b = r.blinkT <= 0 ? 0 : r.blinkT > .14f ? (.21f - r.blinkT) / .07f : r.blinkT / .14f, shut = std::max(easy(clampf(b)), asleep); to[LidDown] += clampf(-r.eyeY * 2.6f, 0.f, .8f); to[LidUp] += clampf(r.eyeY * 2.2f, 0.f, .6f); for (int s : {(int)BlinkL, (int)BlinkR}) to[s] = std::max(to[s], shut * (s == (side > 0 ? BlinkL : BlinkR) ? 1.f : .97f)); if (shut > .02f) { to[Wide] *= 1 - shut; to[LidDown] *= 1 - shut; w[BlinkL] = to[BlinkL]; w[BlinkR] = to[BlinkR]; }
    }
    static const u8 quick[SHAPES] = {1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 1, 1}; for (int s = 0; s < SHAPES; s++) w[s] = damp(w[s], clampf(to[s], 0.f, 1.25f), s <= BlinkR ? 45.f : quick[s] ? 21.f : 6.5f, dt);
}
void Face::lay(const Rig& r, std::span<const V3> bind, std::span<Pose> out) const {
    if (bind.size() < size_t(FACE_FIRST + FACE_COUNT) || out.size() < size_t(FACE_FIRST + FACE_COUNT)) return; const Pose head{r.wp[HEAD], r.wq[HEAD]}; const V3 b5 = bind[HEAD];
    V3 pl[USED] = {}, tu[USED] = {}; if (look) for (int s = 0; s < SHAPES; s++) if (w[s] > .004f) for (int b = 0; b < USED; b++) { pl[b] += look->place[s][b] * w[s]; tu[b] += look->turn[s][b] * w[s]; }
    auto turn = [](V3 v) { f32 a = len(v); return a < 1e-5f ? Quat{} : axisAngle(v / a, std::min(a, 1.2f)); }; static const int at[3] = {JAW, LID_L, LID_R}; Pose jaw = head * Pose{bind[JAW] - b5 + pl[0], turn(tu[0])}; out[JAW] = jaw;
    for (int b = 1; b < USED; b++) { const int i = b < 3 ? at[b] : FACE_FIRST + b - 3; const bool onJaw = i >= 57 && i <= 60; out[(size_t)i] = (onJaw ? jaw : head) * Pose{bind[(size_t)i] - (onJaw ? bind[JAW] : b5) + pl[b], turn(tu[b])}; }
}
void Hang::step(f32 dt, V3 p, f32 l) {
    if (fresh || dist2(p, at) > 1 || dt <= 0) { fresh = false; at = p; v = {}; x = z = vx = vz = 0; return; } dt = std::min(dt, .1f); V3 n = (p - at) / dt, a = (n - v) / dt; at = p; v = n; a = {clampf(a.x, -25.f, 25.f), 0, clampf(a.z, -25.f, 25.f)}; const f32 g = 9.81f / std::max(l, .03f), c = 2 * .14f * std::sqrt(g); const int m = 1 + int(dt / .012f); const f32 h = dt / f32(m);
    for (int i = 0; i < m; i++) { vx += (-g * std::sin(x) - a.x / l * .8f - c * vx) * h; vz += (-g * std::sin(z) - a.z / l * .8f - c * vz) * h; vx = clampf(vx, -14.f, 14.f); vz = clampf(vz, -14.f, 14.f); x = clampf(x + vx * h, -1.1f, 1.1f); z = clampf(z + vz * h, -1.1f, 1.1f); }
}
}
