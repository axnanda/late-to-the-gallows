#include "rig.h"
#include "../core/log.h"
#include "../core/pack.h"
#include <cstring>
namespace anim {
static constexpr V3 RIGHT{1, 0, 0};
static f32 damp(f32 a, f32 b, f32 k, f32 dt) { return b + (a - b) * std::exp(-k * dt); }
static f32 easy(f32 t) { return t * t * (3 - 2 * t); } static f32 seg(f32 t, f32 a, f32 b) { return easy(clampf((t - a) / (b - a))); }
static Quat rx(f32 a) { return {std::sin(a / 2), 0, 0, std::cos(a / 2)}; } static Quat ry(f32 a) { return {0, std::sin(a / 2), 0, std::cos(a / 2)}; } static Quat rz(f32 a) { return {0, 0, std::sin(a / 2), std::cos(a / 2)}; }
static V3 ortho(V3 h, V3 a) { return norm(h - a * dot(h, a), {0, 0, 1}); }
// the turn that takes the pair (direction a0, side h0) onto (a1, h1); all of length 1, each pair at right angles
static Quat pairTo(V3 a0, V3 h0, V3 a1, V3 h1) { f32 c = dot(a0, a1); Quat q; if (c < -.9999f) q = axisAngle(h0, PI); else { V3 x = cross(a0, a1); q = norm(Quat{x.x, x.y, x.z, 1 + c}); } V3 s = rot(q, h0); return norm(axisAngle(a1, std::atan2(dot(cross(s, h1), a1), dot(s, h1))) * q); }
// ---- clips
enum { W0, W1, W2, R0, R1, R2, HURT, IDLE, CLIPS };
struct Clip { u32 frames = 0; bool loop = true; f32 dist = 0, speed = 0; const i16* q = nullptr; const f32* p = nullptr; std::string con[2]; }; static Clip clip[CLIPS]; static pack::File moves; static f32 hipY = .895f;
void loadMoves() {
    if (moves) return; moves = pack::find("data/people-moves"); if (!moves) { static bool told; if (!told) WARN("people: no walking clips, everybody glides"); told = true; return; }
    u32 n; memcpy(&n, moves.bytes.data(), 4); std::string t((const char*)moves.bytes.data() + 4, n); const u8* base = moves.bytes.data() + 4 + ((n + 4 + 3) / 4 * 4 - 4); size_t at = t.find('\n'); int c = 0; sscanf(t.c_str(), "%d %f", &c, &hipY);
    static const char* names[CLIPS] = {"walk0", "walk1", "walk2", "run0", "run1", "run2", "hurt", "idle2"}; for (int i = 0; i < c; i++) { size_t e = t.find('\n', at + 1); std::string l = t.substr(at + 1, e - at - 1); at = e; char nm[32], a[256], b[256]; u32 f, o; int lp; f32 d, s; if (sscanf(l.c_str(), "%31s %u %d %f %f %u %255s %255s", nm, &f, &lp, &d, &s, &o, a, b) != 8) continue; for (int k = 0; k < CLIPS; k++) if (!strcmp(names[k], nm)) { Clip& x = clip[k]; x.frames = f; x.loop = lp != 0; x.dist = d; x.speed = s; x.q = (const i16*)(base + o); x.p = (const f32*)(base + o + f * 176); x.con[0] = a; x.con[1] = b; } }
}
static bool plantedIn(int c, f32 ph, int s) { const std::string& x = clip[c].con[s]; if (x.size() < 2) return true; return x[std::min((size_t)((ph - std::floor(ph)) * f32(clip[c].frames)), x.size() - 1)] == '1'; }
void Rig::addClip(int ci, f32 ph, f32 w, f32* acc, f32& sum) {
    const Clip& c = clip[ci]; if (w < .002f || !c.frames) return; f32 f = (ph - std::floor(ph)) * f32(c.frames); u32 i = std::min((u32)f, c.frames - 1), j = (i + 1) % c.frames; f32 u = f - f32(i); const i16 *a = c.q + i * 88, *b = c.q + j * 88;
    for (int k = 0; k < 22; k++, a += 4, b += 4) { f32 q[4], d = 0; for (int e = 0; e < 4; e++) { q[e] = a[e] * (1 - u) + b[e] * u; d += acc[k * 4 + e] * q[e]; } f32 s = (d < 0 ? -w : w) / 32767; for (int e = 0; e < 4; e++) acc[k * 4 + e] += q[e] * s; }
    const f32 *p = c.p + i * 3, *r = c.p + j * 3; clipP += mix(V3{p[0], p[1], p[2]}, V3{r[0], r[1], r[2]}, u) * w; sum += w;
}
// ---- sizes
void Frame::make(std::span<const V3> b, std::span<const i32> p) {
    for (int i = 0; i < BONES; i++) { bind[i] = b[i]; par[i] = p[i]; off[i] = p[i] < 0 ? b[i] : b[i] - b[p[i]]; }
    for (int s = 0; s < 2; s++) {
        i32 T = s ? THIGH_R : THIGH_L, A = s ? ARM_R : ARM_L, F = s ? FING_R : FING_L; Limb& g = leg[s]; g.u = norm(bind[T + 1] - bind[T]); g.l = norm(bind[T + 2] - bind[T + 1]); g.lu = len(off[T + 1]); g.ll = len(off[T + 2]); g.hu = ortho(RIGHT, g.u); g.hl = ortho(RIGHT, g.l);
        Limb& a = arm[s]; a.u = norm(bind[A + 1] - bind[A]); a.l = norm(bind[A + 2] - bind[A + 1]); a.lu = len(off[A + 1]); a.ll = len(off[A + 2]); a.hu = a.hl = norm(cross(a.u, a.l)); a.hl = ortho(a.hl, a.l);
        Palm& h = hand[s]; h.side = s ? 1.f : -1.f; h.dir = norm(bind[F + 6] - bind[A + 2]); V3 ac = norm(bind[F + 3] - bind[F + 12]); V3 pm = cross(h.dir, ac); if (s) pm = -pm; h.palm = ortho(pm, h.dir); h.curl = norm(cross(h.dir, h.palm)); h.thumb = norm(cross(norm(bind[F + 2] - bind[F]), h.palm));
    }
}
bool Frame::makeFrom(const res::Model& m) { if (m.bones.size() < BONES || m.bones[0].name != "pelvis" || m.bones[HAND_R].name != "handR") return false; V3 b[BONES]; i32 p[BONES]; for (int i = 0; i < BONES; i++) { p[i] = m.bones[i].parent; b[i] = m.bones[i].rest.p + (p[i] >= 0 ? b[p[i]] : V3{}); } make(b, p); return true; }
// ---- hands. Bend in radians, thumb to little finger, three joints; the thumb's two last numbers: swing across the palm, turn
static const Fingers HANDS[(int)Grip::Count] = {
    /*Rest*/ {{.05f, .15f, .15f}, {.18f, .3f, .2f}, {.25f, .38f, .25f}, {.3f, .42f, .28f}, {.34f, .45f, .3f}}, /*Trigger*/ {{.8f, -.75f, -.45f}, {.32f, .75f, .45f}, {.95f, 1.15f, .7f}, {1.0f, 1.2f, .75f}, {1.05f, 1.2f, .75f}}, /*Hold*/ {{.1f, .2f, .2f}, {.78f, .78f, .5f}, {.8f, .84f, .5f}, {.82f, .9f, .5f}, {.85f, .9f, .5f}}, /*Fist*/ {{.4f, .5f, .4f}, {1.1f, 1.3f, .8f}, {1.15f, 1.3f, .8f}, {1.2f, 1.3f, .8f}, {1.2f, 1.3f, .8f}}, /*Wheel*/ {{.3f, .3f, .2f}, {.95f, 1.05f, .7f}, {1.0f, 1.05f, .7f}, {1.0f, 1.1f, .7f}, {1.05f, 1.1f, .7f}}, /*Flat*/ {{.1f, .1f, .1f}, {.12f, .15f, .1f}, {.12f, .15f, .1f}, {.14f, .15f, .1f}, {.16f, .18f, .1f}},
    /*Grip*/ {{.03f, .013f, 0, -.02f, .06f}, {.505f, .635f, 1.0f}, {.73f, .92f, .84f}, {.64f, .8f, .55f}, {.46f, .58f, .57f}}, /*Open*/ {{-.12f, .05f, .05f}, {-.05f, .1f, .08f}, {-.04f, .1f, .08f}, {-.02f, .12f, .08f}, {0, .14f, .1f}}, /*Press*/ {{.12f, .1f, .1f}, {.2f, .16f, .08f}, {.18f, .16f, .08f}, {.2f, .18f, .08f}, {.24f, .2f, .1f}}, /*Pinch*/ {{0, 0, .02f, -.21f, -.28f}, {.39f, 1.02f, .7f}, {.46f, 1.02f, .66f}, {.5f, 1.0f, .62f}, {.52f, .98f, .6f}}, /*Pen*/ {{.02f, 0, .02f, -.15f, -.3f}, {.55f, .83f, .56f}, {.62f, .95f, .6f}, {.85f, 1.1f, .7f}, {1.0f, 1.15f, .7f}}, /*Slab*/ {{.06f, .10f, .10f, .12f, 0}, {-.12f, -.05f, .02f}, {-.13f, -.06f, .02f}, {-.12f, -.06f, .02f}, {-.08f, -.04f, .02f}},
    /*Cradle*/ {{.3f, .25f, .15f}, {.42f, .5f, .35f}, {.5f, .62f, .42f}, {.55f, .68f, .45f}, {.6f, .72f, .5f}}, /*Claw*/ {{.2f, .25f, .25f}, {.35f, .75f, .55f}, {.35f, .8f, .55f}, {.38f, .8f, .55f}, {.4f, .8f, .55f}}, /*Point*/ {{.6f, .5f, .4f}, {.08f, .1f, .08f}, {1.05f, 1.25f, .75f}, {1.1f, 1.25f, .75f}, {1.1f, 1.25f, .75f}}, /*Can*/ {{.35f, .3f, .25f}, {.55f, .62f, .45f}, {.58f, .66f, .45f}, {.62f, .68f, .45f}, {.66f, .7f, .45f}}, /*Limp*/ {{.12f, .2f, .2f}, {.3f, .45f, .3f}, {.36f, .5f, .32f}, {.42f, .55f, .35f}, {.46f, .55f, .35f}}};
// What hands can do: for one side (m = -1 left, 1 right) a place, where the fingers point, where the palm looks, the fingers. v: metres in front of the eyes, turning with the view; b: on a bone; limb: round an arm or a leg
struct Rig::Goal { V3 p, d, n; Grip f = Grip::Rest; i32 bone = -1; bool limb = false; f32 roll = 0; };
struct Info { const char* name; f32 per; i8 side; bool level; f32 bow, look; i8 lead, leg; };
static const Info INFO[(int)Do::Count] = {{"", 1, 0, false, 0, 0, 1, 0}, {"empty", 1, 0, false, 0, 0, 1, 0}, {"ready", 1, 0, false, 0, 0, 1, 0}, {"radio", 3, -1, false, 0, 0, 1, 0}, {"phone", 1.7f, -1, false, 0, 0, 1, 0}, {"phone2", 1.1f, 0, false, 0, 0, 1, 0}, {"notebook", 2.3f, 0, false, 0, 0, -1, 0}, {"map", 1, 0, false, 0, 0, 1, 0}, {"binos", 1, 0, false, 0, 0, 1, 0}, {"torch", 1, 1, false, 0, 0, 1, 0}, {"tool", 1, 1, false, 0, 0, 1, 0}, {"hammer", .85f, 0, false, 0, 0, 1, 0}, {"saw", .75f, 0, false, 0, 0, 1, 0}, {"chop", 1.2f, 0, false, 0, 0, 1, 0}, {"match", 1.6f, 0, false, 0, 0, 1, 0}, {"cup", 1, 0, false, 0, 0, 1, 0}, {"push", 1, 0, false, 0, 0, 1, 0}, {"shove", .7f, 0, false, 0, 0, 1, 0}, {"pull", 1, 0, false, 0, 0, 1, 0}, {"pickup", 1.4f, 1, false, .45f, -.6f, 1, 0}, {"climb", 1.6f, 0, false, 0, 0, 1, 0}, {"haul", 1, 0, false, 0, 0, 1, 0}, {"drag", 1, 0, true, .62f, -.75f, 1, 0}, {"carry", 1, 0, false, 0, 0, 1, 0}, {"drink", 3, 1, false, 0, 0, 1, 0}, {"eat", 1.5f, 1, false, 0, 0, 1, 0}, {"pouch", 1.6f, -1, false, 0, -1.1f, 1, 0}, {"knot", 1.2f, 0, false, 0, 0, 1, 0}, {"type", .9f, 0, false, 0, 0, 1, 0}, {"button", 1.1f, 1, false, 0, 0, 1, 0}, {"throw", 1.1f, 1, false, 0, 0, 1, 0}, {"handsup", 1, 0, false, 0, 0, 1, 0}, {"startle", 1, 0, false, 0, 0, 1, 0}, {"teleop", 1, 0, false, 0, 0, 1, 0}, {"tied", 1, 0, false, 0, 0, 1, 0}, {"cold", 1.1f, 0, false, 0, 0, 1, 0}, {"crank", 1, 1, false, .3f, -.4f, 1, 0}, {"smoke", 6, 1, false, 0, 0, 1, 0}, {"treat", 1.5f, 0, true, .62f, -.8f, 1, 0},
    {"press_armL", 3, 0, true, 0, -.6f, -1, 0}, {"press_armR", 3, 0, true, 0, -.6f, 1, 0}, {"wrap_armL", 1.15f, 0, true, 0, -.6f, -1, 0}, {"wrap_armR", 1.15f, 0, true, 0, -.6f, 1, 0}, {"strap_armL", 1.3f, 0, true, 0, -.6f, -1, 0}, {"strap_armR", 1.3f, 0, true, 0, -.6f, 1, 0}, {"press_legL", 3, 0, false, 0, -1.15f, 1, -1}, {"press_legR", 3, 0, false, 0, -1.15f, 1, 1}, {"wrap_legL", 1.5f, 0, false, 0, -1.15f, 1, -1}, {"wrap_legR", 1.5f, 0, false, 0, -1.15f, 1, 1}, {"strap_legL", 1.3f, 0, false, 0, -1.15f, 1, -1}, {"strap_legR", 1.3f, 0, false, 0, -1.15f, 1, 1}, {"press_belly", 3, 0, false, 0, -1, 1, 0}, {"press_chest", 3, 1, false, 0, -.95f, 1, 0}, {"wrap_belly", 1.8f, 0, false, 0, -1, 1, 0}, {"wrap_head", 1.6f, 0, false, 0, 0, 1, 0}};
Do doOf(std::string_view n) { for (int i = 1; i < (int)Do::Count; i++) if (n == INFO[i].name) return Do(i); return Do::None; }
static f32 wave(f32 t) { return std::sin(t * TAU); } static f32 hump(f32 t, f32 a, f32 b, f32 c, f32 d) { return clampf((t - a) / (b - a)) * (1 - clampf((t - c) / (d - c))); }
bool Rig::goalOf(Do w, int s, f32 q, Goal& g) const {
    f32 m = s ? 1.f : -1.f, T = t; auto V = [&](V3 p, V3 d, V3 n, Grip f) { g = {p, d, n, f}; return true; }; auto Bd = [&](i32 b, V3 p, V3 d, V3 n, Grip f) { g = {p, d, n, f, b}; return true; }; auto L = [&](i32 b, V3 angDnOut, Grip f) { g = {angDnOut, {}, {}, f, b, true}; return true; };
    auto armUp = [&] { return V({-m * .03f, -.225f + std::sin(T * 1.6f) * .003f, -.36f}, {-m * .95f, .10f, -.28f}, {0, -.45f, .9f}, Grip::Limp); };
    switch (w) {
    case Do::Empty: return V({m * .18f, -.225f + std::sin(T * 1.6f + m) * .004f, -.38f}, {-m * .35f, .12f, -1}, {-m * .75f, -.65f, 0}, Grip::Rest);
    case Do::Ready: return V({m * .15f, -.155f + std::sin(T * 1.6f + m) * .004f, -.40f}, {-m * .3f, .5f, -1}, {-m * .8f, -.3f, -.4f}, Grip::Open);
    case Do::Radio: return V({m * .062f, -.105f + std::sin(T * 1.9f) * .003f, -.125f}, {-m * .30f, .92f, -.18f}, {-m * .72f, .05f, .62f}, Grip::Can);
    case Do::Phone: return V({-.035f, -.075f, -.26f}, {.55f, .83f, -.10f}, {.10f, .20f, .97f}, Grip::Slab);
    case Do::Phone2: return m < 0 ? V({-.035f, -.075f, -.28f}, {.55f, .83f, -.10f}, {.10f, .20f, .97f}, Grip::Slab) : V({.075f, -.095f + .014f * hump(q, .2f, .4f, .45f, .6f), -.225f - .02f * hump(q, .2f, .4f, .45f, .6f)}, {-.62f, .5f, -.62f}, {-.45f, -.35f, -.6f}, Grip::Point);
    case Do::Notebook: return m < 0 ? V({-.075f, -.135f, -.33f}, {.80f, .42f, -.45f}, {.05f, .72f, .62f}, Grip::Slab) : V({.050f + .032f * std::fmod(q * 2, 1.f) + wave(q * 9) * .004f, -.105f + wave(q * 11) * .003f - .012f * std::floor(q * 2), -.31f}, {-.62f, .12f, -.75f}, {-.62f, -.68f, .1f}, Grip::Pen);
    case Do::Map: return V({m * .205f, -.125f + std::sin(T * .9f + m) * .003f, -.39f}, {-m * .30f, .75f, -.55f}, {-m * .85f, .10f, .40f}, Grip::Pinch);
    case Do::Binos: return V({m * .068f, -.035f, -.115f}, {-m * .28f, .82f, -.5f}, {-m * .93f, -.2f, -.25f}, Grip::Can);
    case Do::Torch: return V({.20f, -.075f + std::sin(T * 1.9f) * .005f, -.42f}, {-.5f, .2f, -.85f}, {-.85f, -.05f, .5f}, Grip::Grip);
    case Do::Tool: return V({.13f, -.14f, -.42f + std::sin(T * 1.6f) * .003f}, {-.55f, .1f, -.82f}, {-.82f, -.25f, .5f}, Grip::Grip);
    case Do::Hammer: { f32 up = hump(q, 0, .42f, .5f, .62f), hit = std::max(0.f, 1 - std::abs(q - .66f) * 14); return m < 0 ? V({-.07f, -.21f, -.50f}, {.55f, -.15f, -.8f}, {0, -1, .15f}, Grip::Pinch) : V({.13f, -.145f + up * .16f - hit * .02f, -.44f + up * .10f}, {-.45f, .15f + up * .75f, -.9f + up * .3f}, {-.88f, -.3f + up * .1f, .35f}, Grip::Grip); }
    case Do::Saw: { f32 x = wave(q) * .085f; return m < 0 ? V({-.13f, -.20f, -.50f}, {.35f, -.25f, -.9f}, {.05f, -1, .2f}, Grip::Press) : V({.09f, -.165f + x * .25f, -.40f + x}, {-.2f, -.2f, -.94f}, {-.98f, 0, .15f}, Grip::Grip); }
    case Do::Chop: { f32 up = hump(q, 0, .45f, .52f, .64f); return V({m < 0 ? .02f : .09f, -.20f + up * .27f + (m < 0 ? -.05f : .03f), -.45f + up * .16f}, {m * -.6f, .1f + up * .7f, -.8f}, {-m * .85f, -.3f, .35f}, Grip::Grip); }
    case Do::Match: { f32 go = clampf((q - .35f) / .12f), aft = clampf((q - .5f) / .25f); return m < 0 ? V({-.045f, -.135f, -.30f}, {.72f, .32f, -.6f}, {.2f, .35f, .9f}, Grip::Pinch) : V({.022f + go * .075f - aft * .03f, -.115f - go * .02f + aft * .045f, -.285f - go * .015f}, {-.72f, .28f, -.62f}, {-.35f, -.62f, .3f}, Grip::Pinch); }
    case Do::Cup: return V({m * .035f, -.12f, -.28f}, {-m * .45f, .72f, -.5f}, {-m * .55f, .1f, .8f}, Grip::Cradle);
    case Do::Push: return V({m * .155f, -.10f + std::sin(T * 1.3f) * .004f, -.47f}, {-m * .12f, 1, -.1f}, {0, .12f, -1}, Grip::Press);
    case Do::Shove: return V({m * .15f, -.12f, -.36f - .17f * hump(q, .15f, .4f, .55f, .95f)}, {-m * .1f, 1, -.15f}, {0, .1f, -1}, Grip::Press);
    case Do::Pull: return V({m * .10f, -.17f, -.42f + std::sin(T * 2.2f) * .015f}, {-m * .3f, -.1f, -.95f}, {-m * .5f, -.8f, .1f}, Grip::Fist);
    case Do::Pickup: { f32 d = hump(q, 0, .4f, .5f, 1); return V({.13f - .03f * d, -.13f - .08f * d, -.44f - .16f * d}, {-.15f, -.55f - .4f * d, -.75f}, {-.45f, -.75f, .1f}, q > .42f ? Grip::Can : Grip::Open); }
    case Do::Climb: { f32 u = clampf(q / .75f), e = u * u * (3 - 2 * u); return V({m * (.20f - .02f * e), .10f - .56f * e, -.40f + .13f * e}, {-m * .12f * (1 + e * 3), .25f - .5f * e, -1}, {0, -1, -.15f}, e < .55f ? Grip::Claw : Grip::Press); }
    case Do::Haul: return V({m * .20f, -.19f + std::sin(T * 1.6f) * .005f, -.43f}, {-m * .35f, .15f, -.95f}, {-m * .75f, .62f, 0}, Grip::Can);
    case Do::Carry: return Bd(SPINE1, {m * .19f, .02f, -.40f}, {-m * .35f, .05f, -.95f}, {-m * .55f, .8f, 0}, Grip::Can);
    case Do::Drag: return V({m * .11f, -.52f, -.36f}, {-m * .15f, -.85f, -.5f}, {-m * .8f, 0, .5f}, Grip::Fist);
    case Do::Drink: { f32 u = hump(q, 0, .22f, .78f, 1); return V({.10f - .055f * u, -.21f + .135f * u, -.33f + .165f * u}, {-.78f, .25f + .1f * u, -.4f}, {-.45f, .1f, .75f}, Grip::Can); }
    case Do::Smoke: { f32 u = hump(q, 0, .1f, .3f, .4f); return V({.13f - .10f * u, -.30f + .222f * u, -.26f + .11f * u}, {-.6f, .25f + .5f * u, -.5f + .3f * u}, {-.45f, .1f, .75f}, Grip::Pinch); }
    case Do::Eat: { f32 u = hump(q, .1f, .4f, .6f, .9f); return V({.09f - .05f * u, -.15f + .08f * u, -.34f + .17f * u}, {-.65f, .5f, .1f * u - .5f}, {-.3f, .1f, .85f}, Grip::Pinch); }
    case Do::Pouch: return Bd(PELVIS, {m * .155f, .055f + .035f * hump(q, .1f, .35f, .5f, .8f), -.155f}, {-m * .25f, -.85f, -.35f}, {-m * .2f, -.1f, 1}, q > .3f && q < .85f ? Grip::Pinch : Grip::Open);
    case Do::Knot: { f32 u = .5f + .5f * wave(q); return V({m * (.030f + .045f * u), -.145f + (m > 0 ? .012f : -.004f) * wave(q + .25f), -.30f}, {-m * .72f, .22f, -.62f}, {-m * .3f, -.55f, .45f}, Grip::Pinch); }
    case Do::Type: return V({m * .075f + wave(q * 1.3f + m) * .012f, -.37f + .008f * std::abs(wave(q * 3 + m * .3f)), -.42f}, {-m * .12f, -.12f, -1}, {0, -1, .1f}, Grip::Cradle);
    case Do::Button: return V({.075f, -.085f, -.40f - .035f * hump(q, .2f, .4f, .5f, .7f)}, {-.30f, .55f, -.78f}, {-.55f, -.65f, -.4f}, Grip::Point);
    case Do::Throw: { f32 bk = hump(q, 0, .4f, .45f, .55f), out = hump(q, .5f, .62f, .7f, 1); return V({.20f - .08f * out, -.12f + .16f * bk + .08f * out, -.30f + .17f * bk - .24f * out}, {-.1f, .75f - .5f * out, -.6f}, {-.3f, -.2f, -.9f}, out > .4f ? Grip::Open : Grip::Can); }
    case Do::HandsUp: return V({m * .27f, .015f + std::sin(T * 2.1f + m) * .006f, -.30f}, {m * .10f, 1, -.05f}, {-m * .1f, .05f, -1}, Grip::Open);
    case Do::Startle: return V({m * .21f, -.10f + std::sin(T * 7 + m) * .003f, -.34f}, {m * .12f, .9f, -.35f}, {-m * .1f, .1f, -1}, Grip::Open);
    case Do::Teleop: { f32 a = T * .55f + m * 1.9f, z = std::sin(a * 1.7f) + std::sin(a * .63f + 2) * .8f; return V({m * (.17f + .05f * std::sin(a * .8f)), -.14f + .06f * std::sin(a * 1.13f + 1) + .02f * std::sin(a * 3.1f), -.40f - .07f * std::sin(a * .71f + m)}, {-m * (.3f + .3f * std::sin(a * .5f)), .1f + .35f * std::sin(a * .9f), -1}, {-m * .7f, -.7f + .4f * std::sin(a * .77f), 0}, z > .5f ? Grip::Pinch : z > -.4f ? Grip::Can : Grip::Open); }
    case Do::Tied: return Bd(PELVIS, {m * .035f, .07f, .19f}, {-m * .75f, -.62f, .05f}, {0, .1f, 1}, Grip::Limp);
    case Do::Rub: return Bd(SPINE2, {m * .018f, -.05f + m * .035f * wave(q), -.30f}, {-m * .25f, .95f, -.2f}, {-m, .1f, 0}, Grip::Press);
    case Do::Crank: return V({.10f + .09f * wave(q), -.34f + .09f * wave(q + .25f), -.42f}, {-.3f, -.2f, -.9f}, {-.6f, -.7f, .1f}, Grip::Fist);
    case Do::Treat: { f32 u = wave(q + (m > 0 ? 0 : .37f)); return V({m * .085f + u * .015f, -.47f + std::max(0.f, u) * .03f, -.33f}, {-m * .4f, -.62f, -.65f}, {-m * .3f, -.8f, .3f}, u > .1f ? Grip::Pinch : Grip::Press); }
    case Do::PressArmL: case Do::PressArmR: case Do::WrapArmL: case Do::WrapArmR: case Do::StrapArmL: case Do::StrapArmR: { int a = ((int)w - (int)Do::PressArmL), S = a & 1, k = a >> 1; if (s == S) return armUp(); i32 b = S ? FORE_R : FORE_L; return k == 0 ? L(b, {0, .1f, .046f + .002f * wave(q)}, Grip::Press) : k == 1 ? L(b, {q * TAU, .1f + .02f * wave(q * .5f), .072f}, Grip::Pinch) : L(b, {.5f, .06f, .055f + .09f * hump(q, .1f, .5f, .6f, .95f)}, Grip::Fist); }
    case Do::PressLegL: case Do::PressLegR: case Do::WrapLegL: case Do::WrapLegR: case Do::StrapLegL: case Do::StrapLegR: { int a = ((int)w - (int)Do::PressLegL), S = a & 1, k = a >> 1; f32 m0 = S ? 1.f : -1.f; i32 b = S ? THIGH_R : THIGH_L; return k == 0 ? L(b, {s == S ? .55f * m0 : -.25f * m0, .335f + (s == S ? .03f : -.03f), .088f + .002f * wave(q)}, Grip::Press) : k == 1 ? L(b, {(m > 0 ? q : q + .5f) * TAU, .335f, .112f}, Grip::Pinch) : L(b, {m * .75f, .27f, .10f + (m > 0 ? .13f : .03f) * hump(q, .1f, .5f, .6f, .95f)}, Grip::Fist); }
    case Do::PressBelly: return Bd(SPINE, {m * .035f, .02f + m * .022f, -.155f - .002f * wave(q)}, {-m * .92f, -.2f, -.25f}, {0, 0, 1}, Grip::Press);
    case Do::PressChest: return Bd(SPINE2, {-.07f, .03f, -.155f}, {-.85f, .35f, -.25f}, {0, 0, 1}, Grip::Press);
    case Do::WrapBelly: { f32 a = m * (.35f + .9f * (.5f + .5f * wave(q + (m > 0 ? 0 : .5f)))); return Bd(SPINE, {std::sin(a) * .185f, .02f, -std::cos(a) * .165f}, {-m * std::cos(a), -.1f, -std::sin(std::abs(a))}, {-std::sin(a), 0, std::cos(a)}, Grip::Pinch); }
    case Do::WrapHead: { f32 a = m * (.5f + .7f * (.5f + .5f * wave(q + (m > 0 ? 0 : .5f)))); return V({std::sin(a) * .125f, .06f, .02f - std::cos(a) * .15f}, {-m * std::cos(a), .2f, -std::sin(std::abs(a)) * .6f}, {-std::sin(a), 0, std::cos(a)}, Grip::Pinch); }
    default: return false;
    }
}
void Rig::act(Do d, f32 k, i32 side, f32 at, f32 rate) { if (d == Do::None) return; Work* f = nullptr; for (auto& w : work) if (w.what == d) f = &w; if (!f) { if (k <= 0) return; for (auto& w : work) if (w.what == Do::None) { f = &w; break; } if (!f) { f = &work[0]; for (auto& w : work) if (w.k < f->k) f = &w; } *f = {}; f->what = d; } f->to = clampf(k); f->side = (i8)side; f->t = at; f->rate = rate; }
void Rig::begin(const Frame& f, u32 seed) {
    loadMoves(); D = &f; rng = Rng(seed * 2654435761u + 17); phase = rng.f(); t = rng.f() * 100; idleT = rng.f() * 15; breath = rng.f() * 6; blink = rng.f() * 4; for (int i = 0; i < BONES; i++) { wp[i] = f.bind[i]; wq[i] = lq[i] = {}; from[i] = {}; }
    for (int s = 0; s < 2; s++) { memcpy(now[s], HANDS[0], sizeof now[s]); memcpy(want[s], HANDS[0], sizeof want[s]); restArm[s] = {}; } pelvisP = f.bind[0]; fresh = true;
}
// Two bones reach for a point; pole says which way the joint points, the hinge follows from it
void Rig::reach(const Frame::Limb& L, i32 a, i32 b, i32 c, V3 target, V3 pole, bool arm) {
    V3 X = target - wp[a]; f32 d = len(X); if (d < 1e-4f) return; X = X / d; d = std::max(std::min(d, (L.lu + L.ll) * .9985f), std::abs(L.lu - L.ll) + .02f); V3 Y = ortho(pole, X); f32 co = clampf((L.lu * L.lu + d * d - L.ll * L.ll) / (2 * L.lu * d), -1, 1), si = std::sqrt(1 - co * co);
    V3 U = X * co + Y * si, w = norm((X * d - U * L.lu) / L.ll), Z = norm(arm ? cross(Y, X) : cross(X, Y)); wq[a] = pairTo(L.u, L.hu, U, ortho(Z, U)); chain(b); wq[b] = pairTo(L.l, L.hl, w, ortho(Z, w)); chain(c);
}
void Rig::legs(f32 dt, f32 spd, f32 idle, V3 root, f32 ryaw, bool near_) {
    f32 c = std::cos(ryaw), s = std::sin(ryaw); bool moving = spd > .1f; wp[PELVIS] = clipP; wq[PELVIS] = lq[PELVIS]; f32 kneel = crouch * idle * (1 - prone);
    for (int i = 0; i < 2; i++) {
        i32 T = i ? THIGH_R : THIGH_L; fk(T); fk(T + 1); fk(T + 2); V3 f = wp[T + 2]; Foot& o = feet[i]; f32 m = i ? 1.f : -1.f, x = f.x, z = f.z * (1 - .24f * crouch * (1 - idle)), y = f.y;
        f32 ready = idle * (gun.on ? 1 - relax : .15f) * (1 - kneel); x += m * (.035f * ready + style.wide); z += (i ? .11f : -.13f) * ready * (gun.pistol ? .5f : 1); x += kneel * (i ? .04f : -.05f); z += kneel * (i ? .3f : -.24f); y += kneel * (i ? .085f : 0);
        f32 tx = x * std::cos(hipYaw) + z * std::sin(stride), tz = -x * std::sin(hipYaw) + z * std::cos(stride); fp[i] = {tx, y, tz}; fq[i] = ry(hipYaw * .35f + stride * .65f + (kneel > 0 ? 0 : -m * (.06f * ready + style.toe))) * wq[T + 2]; if (kneel > .01f && i) fq[i] = rx(-.75f * kneel) * fq[i];
        // the ball of the foot is planted in the world, so the heel can roll up round it
        V3 b = rot(fq[i], D->off[T + 3]); f32 bx = tx + b.x, bz = tz + b.z, wx = root.x + bx * c + bz * s, wz = root.z - bx * s + bz * c; if (!o.ready) { o.x = wx; o.z = wz; o.yaw = ryaw; o.ready = true; o.locked = false; o.step = 1; o.gy = ground && near_ ? clampf(ground(wx, wz, root.y) - root.y, -.5f, .5f) : 0; }
        f32 lift = 0; bool was = o.locked && o.step >= 1;
        if (gait < .5f) {                                               // standing: feet stay until they are too far from home, then take a step
            Foot& other = feet[1 - i]; f32 ex = wx - o.x, ez = wz - o.z, ey = wrapAngle(ryaw - o.yaw), e = std::hypot(ex, ez); if (e > 1.2f) { o.x = wx; o.z = wz; o.yaw = ryaw; o.step = 1; ex = ez = ey = e = 0; } if (!o.locked) { o.locked = true; o.step = 1; if (e > .05f) { o.sx = o.x; o.sz = o.z; o.syaw = o.yaw; o.step = 0; } }
            if (o.step >= 1 && other.step >= 1 && (e > .13f || std::abs(ey) > .55f)) { o.step = 0; o.sx = o.x; o.sz = o.z; o.syaw = o.yaw; }
            if (o.step < 1) { o.step = std::min(1.f, o.step + dt / .3f); f32 u = easy(o.step); o.x = o.sx + (wx - o.sx) * u; o.z = o.sz + (wz - o.sz) * u; o.yaw = o.syaw + wrapAngle(ryaw - o.syaw) * u; lift = std::sin(o.step * PI) * .07f; if (o.step >= 1) landed[i] = true; } o.ox = o.oz = 0;
        } else {
            bool down = plant[i] > .5f && moving; f32 ex = o.x - wx, ez = o.z - wz, e = std::hypot(ex, ez);
            if (down && e < .2f && (o.locked || e < .09f)) { o.locked = true; o.ox = ex; o.oz = ez; } else { o.locked = false; f32 k = std::exp(-14 * dt); o.ox = clampf(o.ox, -.2f, .2f) * k; o.oz = clampf(o.oz, -.2f, .2f) * k; o.x = wx + o.ox; o.z = wz + o.oz; } o.yaw = ryaw; o.step = 1; if (o.locked && !was) landed[i] = true;
        }
        f32 dy = wrapAngle(o.yaw - ryaw); if (std::abs(dy) > .002f) fq[i] = ry(dy) * fq[i]; b = rot(fq[i], D->off[T + 3]); f32 dx = o.x - root.x, dz = o.z - root.z, ax = dx * c - dz * s - b.x, az = dx * s + dz * c - b.z; fp[i].x = ax; fp[i].z = az; f32 wx2 = root.x + ax * c + az * s, wz2 = root.z - ax * s + az * c;
        f32 g = 0; if (near_ && ground) { g = clampf(ground(wx2, wz2, root.y) - root.y, -.5f, .5f); constexpr f32 E = .13f; f32 gx = (ground(wx2 + E, wz2, root.y) - root.y - g) / E, gz = (ground(wx2, wz2 + E, root.y) - root.y - g) / E; o.nx = damp(o.nx, clampf(gx * c - gz * s, -.7f, .7f), 16, dt); o.nz = damp(o.nz, clampf(gx * s + gz * c, -.7f, .7f), 16, dt); } else o.nx = o.nz = 0;
        // neither ball nor heel goes into the ground, whatever the clip says
        { f32 ball = fp[i].y + b.y - D->bind[T + 3].y, heel = fp[i].y + rot(fq[i], {0, -D->bind[T + 2].y, .05f}).y; fp[i].y += std::max(0.f, -std::min(ball, heel)); }
        o.gy = near_ ? damp(o.gy, g, 28, dt) : g; fp[i].y += o.gy + lift;
    }
}
void Rig::solveLegs(f32 dt) {                                           // the hips sink until the lower foot can reach
    f32 y = pelvisP.y; for (int i = 0; i < 2; i++) { const auto& l = D->leg[i]; f32 m = (l.lu + l.ll) * .992f; V3 T = rot(wq[PELVIS], D->off[i ? THIGH_R : THIGH_L]); f32 dx = fp[i].x - pelvisP.x - T.x, dz = fp[i].z - pelvisP.z - T.z, r = m * m - dx * dx - dz * dz; y = std::min(y, fp[i].y + std::sqrt(std::max(r, .02f)) - T.y); }
    pel = damp(pel, y - pelvisP.y, 22, dt); pelvisP.y += std::min(pel, y - pelvisP.y + .015f); wp[PELVIS] = pelvisP;
}
void Rig::bendLegs() { for (int i = 0; i < 2; i++) { i32 T = i ? THIGH_R : THIGH_L; chain(T); f32 m = i ? 1.f : -1.f, y = hipYaw * .5f + stride * .5f - m * (.1f + .16f * crouch); reach(D->leg[i], T, T + 1, T + 2, fp[i], {-std::sin(y), .1f, -std::cos(y)}, false); wq[T + 2] = norm(Quat{-feet[i].nz * .5f, 0, feet[i].nx * .5f, 1}) * fq[i]; wq[T + 3] = wq[T + 2] * lq[T + 3]; chain(T + 3); } }
// ---- arms. The palm lies on p, fingers along d, palm facing n, all in the space of base
void Rig::handAt(int s, Quat base, V3 p, V3 d, V3 n, f32 along, f32 out) { d = norm(d); n = ortho(n, d); const auto& h = D->hand[s]; hq[s] = base * pairTo(h.dir, h.palm, d, n); ht[s] = p + rot(base, d * -along - n * out); }
void Rig::armTo(int s, f32 w, V3 pole) {
    const auto& a = D->arm[s]; i32 C = s ? CLAV_R : CLAV_L, A = C + 1, F = C + 2, H = C + 3;
    if (w > .001f) { V3 T = ht[s] - wp[A]; f32 l = len(T), far_ = clampf((l - .47f) / .12f) * .42f * w; if (far_ > .001f) { V3 x = cross(norm(wp[A] - wp[C]), T / l); f32 sl = len(x); if (sl > .01f) { wq[C] = axisAngle(x / sl, std::min(far_, std::asin(std::min(1.f, sl)))) * wq[C]; chain(A); } } }   // the shoulder helps
    fk(F); fk(H); if (w <= .001f) return; Quat q0 = wq[A], q1 = wq[F], q2 = wq[H]; reach(a, A, F, H, ht[s], pole, true); Quat r = conj(wq[F]) * hq[s]; f32 tw = wrapAngle(2 * std::atan2(r.x * a.l.x + r.y * a.l.y + r.z * a.l.z, r.w)); wq[F] = wq[F] * axisAngle(a.l, tw * .55f); wq[H] = hq[s];   // the forearm takes its share of the wrist's twist
    if (w < .999f) { wq[A] = nlerp(q0, wq[A], w); wq[F] = nlerp(q1, wq[F], w); wq[H] = nlerp(q2, wq[H], w); chain(F); chain(H); }
}
void Rig::curl(int s, f32 dt) {
    const auto& h = D->hand[s]; f32 k = 1 - std::exp(-14 * dt); i32 F = s ? FING_R : FING_L; for (int f = 0; f < 5; f++) for (int j = 0; j < 3; j++) {
        now[s][f][j] += (want[s][f][j] - now[s][f][j]) * k; i32 i = F + f * 3 + j; f32 v = now[s][f][j]; lq[i] = axisAngle(f || v < 0 ? h.curl : h.thumb, v); if (!f && !j) { for (int o = 3; o < 5; o++) now[s][0][o] += (want[s][0][o] - now[s][0][o]) * k; if (now[s][0][3] != 0 || now[s][0][4] != 0) lq[i] = axisAngle(h.palm, -h.side * now[s][0][3]) * axisAngle(h.dir, h.side * now[s][0][4]) * lq[i]; } fk(i); }
}
// ---- the rifle. Carry positions in the chest's frame: where the butt sits, then yaw, pitch, roll of the barrel
static const f32 CARRY[2][3][6] = {{{.13f, .075f, -.13f, .2f, -.62f, .1f}, {.15f, -.01f, -.13f, .62f, -.92f, .35f}, {.2f, -.13f, -.13f, .95f, .38f, .5f}}, {{.03f, -.13f, -.3f, .15f, -.75f, 0}, {.1f, -.3f, -.2f, .1f, -1.15f, .1f}, {.14f, -.12f, -.24f, .3f, .5f, 0}}};
void Rig::place(const f32* c, Pose& o) { Quat g = ry(c[3]) * rx(c[4]) * rz(c[5]), m = ry(chestYaw) * rx(chestPitch); o.q = m * g; o.p = wp[SPINE2] + rot(m, {c[0], c[1], c[2]}); if (!gun.pistol) o.p += rot(o.q, {0, 0, -gun.butt}); }
void Rig::holdGun(f32 dt) {
    if (ownGun) return;
    const auto& C = CARRY[gun.pistol ? 1 : 0]; Pose g, o; place(C[0], g); auto to = [&](f32 w) { if (w < .001f) return; g.q = nlerp(g.q, o.q, w); g.p = mix(g.p, o.p, w); }; if (relax > .001f) { place(C[1], o); to(relax * (1 - run)); } if (run > .001f) { place(C[2], o); to(run); }
    f32 rl = ask.reload, away = rl > 0 ? seg(rl, 0, .12f) * (1 - seg(rl, .84f, 1)) : 0, a = aim * (1 - away * .75f);
    // from his own eye the gun rides low on the right of the view; aim .55 and below is from the hip, 1 is on the sights
    first = damp(first, view ? 1.f : 0.f, 20, dt); if (view && first > .98f) first = 1; f32 hip = first * (1 - easy(clampf((aim - .55f) / .45f))); a = std::max(a * (1 - first), first * (1 - away * .35f));
    if (a > .001f) {
        o.q = ry(yaw) * rx(pitch + fkick * .07f); V3 X = rot(o.q, {1, 0, 0}), Y = rot(o.q, {0, 1, 0}), Z = rot(o.q, {0, 0, -1}); f32 b = gun.pistol ? dot(vue, Z) + .37f + gun.sight.z : dot(wp[ARM_R], Z) + .075f + gun.butt, sz = -gun.sight.z, along = b - fkick * (gun.heavy ? .05f : .045f); if (!gun.pistol) along = std::max(along, dot(vue, Z) + .055f - sz);
        f32 w = phase * TAU, sw = gait * hip * clampf(std::hypot(vx, vz) / 3, .4f, 1.6f), side = gun.pistol ? .06f : .072f, ax = dot(vue, X) - gun.sight.x + hip * (side + run * .02f) + std::sin(w) * .007f * sw, ay = dot(vue, Y) - gun.sight.y - hip * ((gun.heavy ? .13f : .095f) + run * .02f - away * .055f) - std::abs(std::cos(w)) * .009f * sw; along += hip * (gun.pistol ? -.06f : .1f + away * .05f); o.p = X * ax + Y * ay + Z * along;
        if (hip > .001f) o.q = o.q * ry(hip * (.035f + run * .42f)) * rx(hip * (.02f + run * .06f)) * rz(hip * (.07f + run * .35f)); to(easy(a));
    }
    if (away > .001f) g.q = g.q * rz(.35f * away) * rx(.28f * away); if (stow > .01f) { f32 w = easy(stow); g.p = mix(g.p, wp[SPINE2] + rot(wq[SPINE2], {.1f, -.55f, -.12f}), w * .8f); g.q = g.q * rx(-.9f * w); } if (prone > .3f) g.p.y = std::max(g.p.y, .1f); gun.p = g.p; gun.q = g.q;
}
void Rig::gunHands() {
    f32 rl = ask.reload; handAt(1, gun.q, gun.p + rot(gun.q, {.002f, .022f, -.008f}), {-.1f, -.1f, -1}, {-1, 0, .1f}, .07f, .032f); V3 X = gun.p + rot(gun.q, gun.fore); f32 longest = D->arm[0].lu + D->arm[0].ll + .035f; auto at = [&](f32 f) { X = gun.p + rot(gun.q, {gun.fore.x, gun.fore.y, gun.fore.z * f}); return dist(X, wp[ARM_L]) > longest; };
    f32 f0 = 1 - .4f * prone; if (!gun.pistol && at(f0)) { f32 lo = .45f, hi = f0; for (int k = 0; k < 7; k++) { f32 f = (lo + hi) / 2; if (at(f)) hi = f; else lo = f; } at(lo); }   // a short arm holds nearer the magazine
    if (gun.pistol) X = gun.p + rot(gun.q, {-.012f, -.02f, -.012f});
    if (rl > 0 && rl < 1) { V3 Y = gun.p + rot(gun.q, gun.mag), Z = wp[PELVIS] + rot(ry(hipYaw), {-.2f, .1f, -.1f}); f32 a = seg(rl, .06f, .2f), b = seg(rl, .26f, .42f), c = seg(rl, .48f, .66f), d = seg(rl, .82f, .96f); V3 v = mix(X, Y, a); v = mix(v, Z, b); v = mix(v, Y, c); X = mix(v, X, d); }   // magazine out, to the pouch, back in, catch
    if (gun.pistol) handAt(0, gun.q, X, {.35f, -.15f, -.9f}, {.95f, 0, .3f}, .068f, .045f); else handAt(0, gun.q, X, {.42f, .2f, -.88f}, {.2f, .97f, .1f}, .075f, .032f); memcpy(want[1], HANDS[(int)Grip::Trigger], sizeof(Fingers)); memcpy(want[0], HANDS[(int)(rl > .22f && rl < .82f ? Grip::Fist : Grip::Hold)], sizeof(Fingers));
}
void Rig::wheelHands() { f32 turn = clampf(ask.wheel * 1.35f, -1.35f, 1.35f); Quat M = rx(wheel.tilt); for (int s = 0; s < 2; s++) { f32 m = s ? 1.f : -1.f, a = m * 1.35f - turn * .8f, r = wheel.r; V3 T{std::sin(a) * r, std::cos(a) * r, 0}; f32 tx = -std::cos(a) * m; handAt(s, M, wheel.at + rot(M, T), {tx * .35f - T.x / r * .25f, .45f, -.8f}, {-m * .9f, -.1f, -.45f}, .072f, .03f); memcpy(want[s], HANDS[(int)Grip::Wheel], sizeof(Fingers)); } }
void Rig::lapHands() { for (int s = 0; s < 2; s++) { f32 m = s ? 1.f : -1.f; V3 k = wp[s ? CALF_R : CALF_L], h = wp[s ? THIGH_R : THIGH_L], X = k * .62f + h * .38f; X.x -= m * .02f; X.y += .085f; handAt(s, {}, X, {-m * .25f, -.12f, -1}, {0, -1, .1f}, .07f, .02f); memcpy(want[s], HANDS[(int)Grip::Flat], sizeof(Fingers)); } }
void Rig::putHand(int s, const Goal& h, f32 k, bool level) {
    if (k <= .001f) return; V3 w0 = ht[s]; Quat q0 = hq[s];
    if (h.limb) { i32 b = h.bone; bool isArm = b == FORE_L || b == FORE_R; V3 l = isArm ? D->arm[b == FORE_R].l : D->leg[b == THIGH_R].u, X = norm(rot(wq[b], l)); Quat M = ry(chestYaw); if (isArm) M = M * rx(pitch); V3 Y = ortho(rot(M, {0, .35f, isArm ? 1.f : -1.f}), X), Z = cross(X, Y), U = norm(Y * std::cos(h.p.x) + Z * std::sin(h.p.x)), w = wp[b] + X * h.p.y + U * h.p.z, n = -U; V3 y = cross(n, X); f32 g = dot(wp[s ? ARM_R : ARM_L] - w, y) < 0 ? -1.f : 1.f; handAt(s, {}, w, y * -g + X * .25f, n, .07f, .016f); }
    else if (h.bone == -2) handAt(s, {}, h.p, h.d, h.n, .09f, .02f); else if (h.bone >= 0) handAt(s, wq[h.bone], wp[h.bone] + rot(wq[h.bone], h.p), h.d, h.n, .07f, .02f); else { Quat q = level ? ry(yaw) : ry(yaw) * rx(pitch); handAt(s, q, cam + rot(q, h.p), h.d, h.n, .07f, .03f); }
    if (K[s] > .001f || based[s]) { ht[s] = mix(w0, ht[s], k); hq[s] = nlerp(q0, hq[s], k); } const auto& f = HANDS[(int)h.f]; for (int i = 0; i < 5; i++) for (int j = 0; j < 5; j++) want[s][i][j] += (f[i][j] - want[s][i][j]) * k; K[s] += (1 - K[s]) * k;
}
void Rig::workHands(f32 dt, bool b0, bool b1, V3 pr, V3 pl) {
    based[0] = b0; based[1] = b1; K[0] = K[1] = 0; Quat hv = ry(yaw) * rx(pitch); cam = view ? vue : vue + rot(hv, {0, 0, -.09f}) + V3{0, .03f, 0}; if (bow > .01f) cam += V3{std::sin(yaw) * bow * .35f, -bow * .36f, std::cos(yaw) * bow * .35f}; int lead = 1; for (auto& e : work) if (e.what != Do::None) { const Info& d = INFO[(int)e.what]; if (d.lead < 0 && e.k > .3f) lead = -1; e.clock = std::fmod(e.clock + dt / d.per, 1.f); }
    for (int n = 0; n < 2; n++) { int s = lead < 0 ? n : 1 - n; f32 m = s ? 1.f : -1.f; for (auto& e : work) { if (e.what == Do::None || e.k < .002f) continue; const Info& d = INFO[(int)e.what]; i32 own = e.side ? e.side : d.side; if (own && own != (i32)m) continue; int as = d.side && e.side && e.side != d.side ? 1 - s : s; Goal g; if (!goalOf(e.what, as, e.t >= 0 ? e.t : e.clock, g)) continue; if (as != s && !g.limb) { g.p.x = -g.p.x; g.d.x = -g.d.x; g.n.x = -g.n.x; } putHand(s, g, e.k, d.level); }
        if (far[s].on && far[s].k > .002f) { Goal g; g.p = far[s].w; g.d = far[s].d; g.n = far[s].n; g.f = far[s].f; g.bone = -2; putHand(s, g, far[s].k, false); }
        f32 w = based[s] ? 1 : K[s]; V3 po = mix(s ? pr : pl, rot(ry(chestYaw), {m * .8f, -1, .25f}), K[s]); armTo(s, w, po); }
}
// ---- one step
void Rig::update(f32 dt, V3 root, f32 ryaw, int detail) {
    landed[0] = landed[1] = false; if (!D) return; dt = std::min(dt, .1f); if (dead) { ragdoll(dt, root, ryaw); if (detail > 1) { curl(0, dt); curl(1, dt); } else for (int i = FING_L; i < BONES; i++) fk(i); face(dt, true); return; }
    const Ask& p = ask; bool near_ = detail > 0; t += dt; breath += dt * (1.5f + run * 3 + std::hypot(vx, vz) * .3f); if (rising > 0) rising = std::max(0.f, rising - dt / 2.2f);
    f32 up0 = rising, wantCrouch = std::max(p.crouch, up0 > 0 ? clampf(up0 * 2.2f) : 0), wantFloor = std::max(p.floor, up0 > .55f ? 1.f : 0.f);
    crouch = damp(crouch, wantCrouch, up0 > 0 ? 5.f : 11.f, dt); prone = damp(prone, p.prone, 9, dt); aim = damp(aim, gun.on ? p.aim : 0, 16, dt); if (fresh) sit = p.sit; else sit = damp(sit, p.sit, p.seat > 0 ? 7.f : 30.f, dt); floor_ = damp(floor_, wantFloor, up0 > 0 ? 9.f : 6.f, dt); recline = damp(recline, p.recline, 5, dt); relax = damp(relax, p.relax * (1 - aim), 5, dt); pitch = damp(pitch, p.pitch, 30, dt); yaw = damp(yaw, p.yaw, 30, dt);
    vx = damp(vx, p.moveX, 14, dt); vz = damp(vz, p.moveZ, 14, dt); f32 spd = std::hypot(vx, vz), low = crouch; run = damp(run, spd > 3.9f && aim < (view ? .7f : .3f) ? 1.f : 0.f, 7, dt);
    f32 yr = lastYaw > 1e8f || dt <= 0 ? 0 : clampf(wrapAngle(ryaw - lastYaw) / dt, -5, 5); lastYaw = ryaw; yawRate = damp(yawRate, yr, 7, dt); bank = damp(bank, clampf(yawRate * spd * .022f, -.2f, .2f), 6, dt);
    for (f32 r = dt; r > 1e-5f; r -= .02f) { f32 h = std::min(r, .02f); kickV += (-fkick * 420 - kickV * 30) * h; fkick += kickV * h; fxV += (-fx * 120 - fxV * 14) * h; fx += fxV * h; fzV += (-fz * 120 - fzV * 14) * h; fz += fzV * h; } if (!(std::abs(fkick) + std::abs(fx) + std::abs(fz) < 9)) fkick = kickV = fx = fxV = fz = fzV = 0;
    // ---- walking comes from the speed over the ground
    gait = damp(gait, spd > .12f ? 1.f : 0.f, 9, dt); f32 acc[88] = {}, sum = 0; clipP = {}; f32 mv = clampf(spd / .55f) * clampf(gait * 1.6f), idle = 1 - mv;
    if (spd > .1f) { f32 a = std::atan2(-vx, -vz); if (back ? std::abs(a) < 1.65f : std::abs(a) > 1.95f) back = !back; f32 b = back ? wrapAngle(a + PI) : a; stride += wrapAngle(b - stride) * (1 - std::exp(-12 * dt)); } else stride = damp(stride, 0, 8, dt);
    hipYaw = damp(hipYaw, clampf(stride * .55f, -.8f, .8f) - (gun.on && !gun.pistol ? .14f * aim + .12f * (1 - relax) * idle : 0), 12, dt); int i = 0; f32 v = clampf(spd, clip[0].speed, clip[R2].speed); while (i < 4 && clip[i + 1].speed < v) i++; f32 u = clampf((v - clip[i].speed) / std::max(clip[i + 1].speed - clip[i].speed, .01f)), limp = std::max(p.hurt, style.limp * (1 - run)) * mv;
    if (mv > .001f) {
        addClip(i, phase, mv * (1 - u) * (1 - limp), acc, sum); addClip(i + 1, phase, mv * u * (1 - limp), acc, sum); if (limp > .01f) addClip(HURT, phase, limp, acc, sum); f32 lng = ((clip[i].dist * (1 - u) + clip[i + 1].dist * u) * (1 - limp) + clip[HURT].dist * .5f * limp) * D->k * (1 + (style.stride - 1) * (1 - run)); int big = u > .5f ? i + 1 : i; for (int s = 0; s < 2; s++) plant[s] = plantedIn(big, phase, s);
        phase += (back ? -1.f : 1.f) * spd / std::max(lng * (1 - .24f * crouch) * clampf(spd / std::max(clip[0].speed, .1f), .62f, 1), .1f) * dt; if (p.step >= 0 && !back && spd > .5f) { f32 e = p.step + .04f - phase; e -= std::round(e); phase += e * (1 - std::exp(-4 * dt)); } phase -= std::floor(phase); }
    if (idle > .001f) { idleT += dt; addClip(IDLE, idleT / 15.5f, idle, acc, sum); }
    for (int k = 0; k < 22; k++) lq[k] = sum > 0 ? norm(Quat{acc[k * 4], acc[k * 4 + 1], acc[k * 4 + 2], acc[k * 4 + 3]}) : Quat{}; if (sum > 0) clipP = clipP * (D->k / sum); else clipP = D->bind[PELVIS];
    for (int s = 0; s < 2; s++) { Quat& a = lq[s ? ARM_R : ARM_L]; restArm[s] = nlerp(restArm[s], a, 1 - std::exp(-1.5f * dt)); if (style.arms != 1 && mv > .01f) a = nlerp(a, restArm[s], clampf((1 - style.arms) * .8f, -.3f, .8f) * mv * (1 - aim)); }
    if (!view) { worn = damp(worn, p.tired, 1.2f, dt); kilo = damp(kilo, p.kilo, 1.5f, dt); } else worn = kilo = 0; f32 breathe = std::sin(breath) * (.006f + .008f * run + .016f * worn); breath += worn * dt * 2.2f; if (sit < .5f) legs(dt, spd, idle, root, ryaw, near_ && prone < .9f);
    // ---- hips and back
    f32 lean = clampf((spd - 1.2f) * .045f, 0, .21f) * (back ? -.4f : 1), kneel = low * idle, scan = p.scan * std::sin(t * .55f) * .7f + p.scan * std::sin(t * .23f + 1) * .35f;
    pelvisP = {clipP.x * std::cos(hipYaw), clipP.y - low * (.25f + .11f * idle) * D->k + style.bounce * std::abs(std::sin(phase * TAU)) * mv - aim * .025f, clipP.z + low * .06f * mv + kneel * .03f}; f32 drop = std::min(feet[0].gy, feet[1].gy); pelvisP.y += drop * .75f + (feet[0].gy + feet[1].gy) * .125f;
    { f32 w = 0; if (!view) for (auto& e : work) if (e.what != Do::None) w = std::max(w, e.k * INFO[(int)e.what].bow); bow = damp(bow, w, 6, dt); }
    f32 lame = view ? 0 : p.hurt * mv, badly = p.badLeft ? -1.f : 1.f, onBad = lame > .01f ? std::pow(std::max(0.f, std::sin((phase - (badly < 0 ? 0 : .5f)) * TAU)), .8f) : 0; pelvisP.y -= .055f * lame * onBad; pelvisP.x += badly * .02f * lame * onBad;   // over the bad leg the hip gives way
    f32 torsoYaw = yaw * (.55f + .35f * aim) - (gun.on && !gun.pistol ? .3f * aim + .1f * (1 - relax) : 0) + (aim < .5f ? (p.look + scan) * .25f : 0), backA = -bow - lean - style.slump * (1 - aim) * (1 - run * .5f) - low * (.30f + .2f * mv) - aim * .1f - (gun.on && gun.heavy ? .05f : 0) - lame * (.05f + .07f * onBad) - (worn * .10f * idle + worn * .05f + kilo * .13f) * (1 - aim * .7f), up = pitch * aim * .45f + (1 - aim) * clampf(pitch, -.6f, .5f) * .2f, side = -bank * .8f - p.lean * .3f - badly * lame * (.17f * onBad - .03f);
    wq[PELVIS] = ry(hipYaw) * rx(backA * .35f) * rz(bank * .6f + style.sway * std::sin(phase * TAU) * mv * (1 - run * .6f)) * lq[PELVIS];
    if (sit > .01f) { pelvisP.x *= 1 - sit; pelvisP.y += (.015f + p.seat - p.duck - pelvisP.y) * sit; pelvisP.z *= 1 - sit; if (p.seat > 0) pelvisP.z += .14f * sit; wq[PELVIS] = nlerp(wq[PELVIS], rx(.3f), sit); } if (sit < .5f) solveLegs(dt); else wp[PELVIS] = pelvisP;
    Quat M = lq[PELVIS]; for (int b = SPINE; b <= SPINE2; b++) { f32 f = f32(b) / 3; M = M * lq[b]; wq[b] = M; if (sit > .01f) wq[b] = nlerp(wq[b], {}, sit * .8f); wq[b] = ry(hipYaw * (1 - f) * (1 - sit) + torsoYaw * f * (1 - sit * .8f)) * rx((backA + up) * (.35f + .65f * f) + fz * f + (b > 1 ? breathe * .6f : 0) + sit * (.3f - .22f * f) - (b == 3 ? fkick * -.02f : 0)) * rz(side * f + fx * f + bank * .5f * (1 - f)) * wq[b]; chain(b); }
    chestYaw = torsoYaw; chestPitch = (backA + up) * .8f + fz + sit * .1f;
    // ---- head: level and on the target, cheek on the stock when aiming
    f32 lookYaw = clampf(yaw + (aim > .5f ? 0 : p.look + scan), -1.45f, 1.45f), lookPitch = clampf(-style.chin * (1 - aim) * (view ? 0.f : 1.f) + pitch * (aim * .75f + .75f * (1 - aim)) + p.lookPitch - bow * .7f, -.95f, .8f), cheek = gun.pistol ? .25f : 1, nk = aim * .17f * cheek + low * .05f + run * .12f;
    wq[NECK] = ry(torsoYaw * .5f + lookYaw * .5f) * rx(backA * .5f + up * .8f - nk + lookPitch * .3f + breathe) * rz(-aim * .24f * cheek + side * .5f); chain(NECK); Quat hd = ry(lookYaw + aim * .1f * cheek) * rx(lookPitch - aim * .1f * cheek - run * .03f + fz * .7f) * rz(-aim * .4f * cheek + side * .4f + fx * .8f); M = M * lq[NECK] * lq[HEAD]; wq[HEAD] = nlerp(hd, hd * M, .35f * (1 - aim)); chain(HEAD);
    if (prone > .001f) lieFlat(dt, spd, root, ryaw);
    if (sit > .01f) seated(); else if (prone < .999f) { if (prone < .001f) bendLegs(); else { Quat k[8]; for (int s = 0, n = 0; s < 2; s++) for (int b = 0; b < 4; b++) k[n++] = wq[(s ? THIGH_R : THIGH_L) + b]; bendLegs(); for (int s = 0, n = 0; s < 2; s++) for (int b = 0; b < 4; b++) { i32 q = (s ? THIGH_R : THIGH_L) + b; wq[q] = nlerp(wq[q], k[n++], easy(prone)); chain(q); } } }
    if (floor_ > .003f) onFloor();
    chain(EYE_L); chain(EYE_R); f32 ew = .5f + .5f * clampf(aim * (gun.pistol ? .6f : 1)); eye = mix(wp[EYE_L], wp[EYE_R], ew) + rot(wq[HEAD], {0, 0, -.012f}); vue = view ? viewAt : eye;
    { bool l = landed[0], r = landed[1]; arms(dt, detail); landed[0] = l; landed[1] = r; } face(dt, false);
    if (up0 > 0) { f32 w = seg(up0, .62f, 1); if (w > 0) for (int b = 0; b < BONES; b++) { wp[b] = mix(wp[b], from[b].p, w); wq[b] = nlerp(wq[b], from[b].q, w); } } fresh = false;
}
// ---- shoulders and arms: once a step, and once more before the picture for the player's own (dt 0)
void Rig::arms(f32 dt, int detail) {
    const Ask& p = ask; vue = view ? viewAt : eye; f32 breathe = std::sin(breath) * (.006f + .008f * run + .016f * worn); bool busy = false; stow = 0; for (auto& e : work) if (e.what != Do::None) { e.k = e.rate > 0 ? damp(e.k, e.to, e.rate, dt) : e.to; if (e.to <= 0 && e.k < .004f) { e = {}; continue; } busy = true; i32 sd = e.side ? e.side : INFO[(int)e.what].side; if (sd != -1) stow = std::max(stow, e.k); } for (int s = 0; s < 2; s++) if (far[s].on) { far[s].k = far[s].rate > 0 ? damp(far[s].k, far[s].to, far[s].rate, dt) : far[s].to; if (far[s].to <= 0 && far[s].k < .004f) far[s].on = false; else { busy = true; if (s) stow = std::max(stow, far[s].k); } }
    for (int s = 0; s < 2; s++) { f32 m = s ? 1.f : -1.f, w = gun.on ? (.12f + .2f * aim) * (1 - sit) : 0; i32 C = s ? CLAV_R : CLAV_L; wq[C] = wq[SPINE2] * lq[C]; if (p.cold > .02f && !view) wq[C] = wq[C] * rz(m * p.cold * (.16f + .012f * std::sin(t * 61 + f32(s)) * std::max(0.f, std::sin(t * 1.7f)))); if (w > 0) wq[C] = nlerp(wq[C], ry(chestYaw + m * w) * rz(m * (.05f + .1f * aim) + breathe), .8f); chain(C); fk(C + 1); }
    V3 PR, PL; if (gun.on && (sit < .5f || ownGun)) { holdGun(dt); gunHands(); Quat q = ry(chestYaw); PR = rot(q, {.75f - .35f * prone, -1 + .3f * run, .5f}); PL = rot(q, {-.55f + .3f * prone, -1, .1f}); if (busy) workHands(dt, true, true, PR, PL); else { armTo(1, 1, PR); armTo(0, 1, PL); } }
    else if (sit > .5f) { if (p.lap || !wheel.on || p.seat > 0) lapHands(); else wheelHands(); PR = {.75f, -1, .25f}; PL = {-.75f, -1, .25f}; if (busy) workHands(dt, true, true, PR, PL); else { armTo(1, 1, PR); armTo(0, 1, PL); } }
    else { for (int s = 0; s < 2; s++) { memcpy(want[s], HANDS[(int)(run > .5f ? Grip::Fist : Grip::Rest)], sizeof(Fingers)); if (!busy) armTo(s, 0, {}); } if (busy) workHands(dt, false, false, {.75f, -1, .25f}, {-.75f, -1, .25f}); }
    if (detail > 1) { curl(0, dt); curl(1, dt); } else for (int b = FING_L; b < BONES; b++) fk(b);
}
void Rig::face(f32 dt, bool shut) {
    wq[JAW] = wq[HEAD]; if (ask.talk) wq[JAW] = wq[JAW] * rx(-.05f - .07f * std::max(0.f, std::sin(t * 13) * std::sin(t * 4.1f + 1))); chain(JAW); blink -= dt; if (blink < 0) { blink = 1.5f + rng.f() * 4.5f; blinkT = .16f; } blinkT = std::max(0.f, blinkT - dt); sacT -= dt; if (sacT < 0) { sacT = .4f + rng.f() * 2; sacX = (rng.f() - .5f) * .16f; sacY = (rng.f() - .5f) * .07f; }
    f32 lid = shut ? .62f : blinkT > 0 ? std::sin(blinkT / .16f * PI) * .62f : aim * .05f + .09f + ask.tired * .08f, ex = clampf(ask.look * .3f, -.35f, .35f) + sacX * (1 - aim), ey = sacY * (1 - aim); for (int s = 0; s < 2; s++) { i32 E = EYE_L + s, L = LID_L + s; wq[E] = wq[HEAD] * ry(ex) * rx(ey); chain(E); wq[L] = wq[HEAD] * rx(-lid); wp[L] = wp[E] + rot(wq[L], D->bind[L] - D->bind[E]); }
}
// flat on the ground, up on the elbows, following the slope
void Rig::lieFlat(f32 dt, f32 spd, V3 root, f32 ryaw) {
    f32 w = easy(clampf(prone)), c = std::cos(ryaw), s = std::sin(ryaw), a = root.y, b = root.y; if (ground) { a = ground(root.x - s * .8f, root.z - c * .8f, root.y); b = ground(root.x + s * .9f, root.z + c * .9f, root.y); } tilt = damp(tilt, clampf(std::atan2(a - b, 1.7f), -.6f, .6f), 8, dt); f32 mid = (a + b) / 2 - root.y; Quat L = rx(tilt); f32 cr = std::sin(phase * TAU) * clampf(spd * 1.4f);
    wp[PELVIS] = mix(wp[PELVIS], rot(L, {0, .118f + (D->fatBody - 1) * .06f, .42f}) + V3{0, mid, 0}, w); auto put = [&](i32 i, f32 pi, f32 ya, f32 ro) { wq[i] = nlerp(wq[i], L * rx(pi) * rz(ya) * ry(ro), w); }; put(PELVIS, -1.53f, cr * .1f, cr * .12f); put(SPINE, -1.42f, cr * .06f, cr * .06f); chain(SPINE); put(SPINE1, -1.28f, 0, 0); chain(SPINE1); put(SPINE2, -1.13f, -cr * .05f, 0); chain(SPINE2); put(NECK, -.55f, 0, 0); chain(NECK);
    wq[HEAD] = nlerp(wq[HEAD], ry(yaw + ask.look * (1 - aim)) * rx(pitch * .8f - .06f) * rz(-aim * .16f), w); chain(HEAD); for (int k = 0; k < 2; k++) { f32 m = k ? 1.f : -1.f, q = std::max(0.f, m * cr); i32 T = k ? THIGH_R : THIGH_L; chain(T); wq[T] = L * rx(-1.48f + q * .25f) * rz(m * (.16f + q * .75f)) * ry(-m * .5f); wq[T + 1] = L * rx(-1.47f - q * .1f) * rz(m * (.14f - q * .55f)) * ry(-m * .5f); wq[T + 2] = wq[T + 3] = L * rz(-m * .5f) * rx(-2.35f); chain(T + 1); chain(T + 2); chain(T + 3); }
}
// sitting or lying on the ground, leaning back: hurt against a wall, tied, or looking after a leg
void Rig::onFloor() {
    f32 own = 0, b = 0; for (auto& e : work) if (e.what != Do::None && INFO[(int)e.what].leg) { own = std::max(own, e.to); b = INFO[(int)e.what].leg > 0 ? 1.f : 0.f; } tend += (own - tend) * .1f; if (own > .5f) bent += (b - bent) * .08f; f32 w = easy(clampf(floor_)), r = recline + (.12f - recline) * tend, pul = clampf(std::hypot(vx, vz) * 1.2f) * std::sin(t * 7) * .04f; wp[PELVIS] = mix(wp[PELVIS], {0, .125f, .12f}, w); auto put = [&](i32 q, f32 a) { wq[q] = nlerp(wq[q], rx(a), w); };
    put(PELVIS, r * .9f + .12f); put(SPINE, r * .95f - .02f); chain(SPINE); put(SPINE1, r - .10f); chain(SPINE1); put(SPINE2, r - .18f + pul); chain(SPINE2); put(NECK, r * .55f - .12f); chain(NECK); wq[HEAD] = nlerp(wq[HEAD], ry(ask.look + yaw * .5f) * rx(r * .3f - .12f + ask.lookPitch + pitch * .55f) * rz(.08f), w); chain(HEAD);
    for (int s = 0; s < 2; s++) { f32 m = s ? 1.f : -1.f, up = s ? bent : 1 - bent; i32 T = s ? THIGH_R : THIGH_L; Quat k[4]; for (int q = 0; q < 4; q++) k[q] = wq[T + q]; chain(T); fp[s] = {m * (.12f + .08f * up), .075f, -.70f + (.28f - r * .16f) * up}; reach(D->leg[s], T, T + 1, T + 2, fp[s], {m * .3f, 1, -.15f}, false); wq[T + 2] = wq[T + 3] = ry(-m * .5f) * rx(1.15f - .9f * up); for (int q = 0; q < 4; q++) { wq[T + q] = nlerp(k[q], wq[T + q], w); chain(T + q); } } chestYaw *= 1 - w; chestPitch += (r - chestPitch) * w;
}
void Rig::seated() { for (int s = 0; s < 2; s++) { f32 m = s ? 1.f : -1.f; i32 T = s ? THIGH_R : THIGH_L; chain(T); fp[s] = ask.seat > 0 ? V3{m * .14f, .09f, -.27f - (s ? .06f : -.08f)} : V3{m * .15f + (s ? -.03f : 0), -.31f, -.68f - (s ? .04f : 0)}; reach(D->leg[s], T, T + 1, T + 2, fp[s], {m * .25f, 1, -.5f}, false); wq[T + 2] = wq[T + 3] = ry(-m * .1f) * rx(ask.seat > 0 ? .02f : .55f); chain(T + 3); } }
// ---- falling: sixteen points joined by sticks; the living pose is the start, the ground stops them
static const i32 PT[16] = {THIGH_L, THIGH_R, ARM_L, ARM_R, NECK, -1, FORE_L, -2, FORE_R, -3, CALF_L, FOOT_L, CALF_R, FOOT_R, TOE_L, TOE_R}; static const f32 RAD[16] = {.115f, .115f, .1f, .1f, .08f, .1f, .05f, .04f, .05f, .04f, .07f, .065f, .07f, .065f, .035f, .035f}, MASS[16] = {.25f, .25f, .3f, .3f, .4f, .5f, 1, 1.4f, 1, 1.4f, .7f, 1, .7f, 1, 1.5f, 1.5f};
struct Stick { u8 a, b; f32 s; }; static const Stick STICK[25] = {{0, 1, 1}, {2, 3, 1}, {2, 4, 1}, {3, 4, 1}, {0, 2, .5f}, {1, 3, .5f}, {0, 3, .25f}, {1, 2, .25f}, {0, 4, .3f}, {1, 4, .3f}, {4, 5, 1}, {2, 5, .25f}, {3, 5, .25f}, {2, 6, 1}, {6, 7, 1}, {3, 8, 1}, {8, 9, 1}, {0, 10, 1}, {10, 11, 1}, {1, 12, 1}, {12, 13, 1}, {11, 14, 1}, {13, 15, 1}, {10, 14, .3f}, {12, 15, .3f}}, APART[11] = {{0, 11, .34f}, {1, 13, .34f}, {2, 7, .24f}, {3, 9, .24f}, {10, 12, .17f}, {11, 13, .14f}, {5, 10, .5f}, {5, 12, .5f}, {7, 9, .1f}, {6, 0, .16f}, {8, 1, .16f}};
void Rig::die(V3 push, V3, f32 ryaw) {
    if (dead) return; for (int i = 0; i < 16; i++) { i32 b = PT[i]; doll.P[i] = b >= 0 ? wp[b] : b == -1 ? wp[HEAD] + rot(wq[HEAD], {0, .1f, -.015f}) : wp[b == -2 ? HAND_L : HAND_R] + rot(wq[b == -2 ? HAND_L : HAND_R], D->hand[b == -2 ? 0 : 1].dir) * .07f; doll.O[i] = doll.P[i]; }
    V3 l = rot(ry(-ryaw), push); constexpr f32 h = 1.f / 120; f32 rnd = (rng.f() - .5f) * .5f; for (int i = 0; i < 16; i++) { f32 up = i == 5 || i == 4 || i == 2 || i == 3 ? 1.5f : i < 2 ? .6f : i > 9 ? -.05f : .7f; doll.O[i].x -= (vx * (i > 9 ? .55f : 1) + l.x * 1.1f * up + (i == 2 ? rnd : i == 3 ? -rnd : 0)) * h; doll.O[i].y -= l.y * h; doll.O[i].z -= (vz * (i > 9 ? .55f : 1) + l.z * 1.1f * up + (i == 2 ? -rnd : rnd) * .4f) * h; }
    for (int k = 0; k < 25; k++) doll.R[k] = dist(doll.P[STICK[k].a], doll.P[STICK[k].b]); doll.R[13] = D->arm[0].lu; doll.R[15] = D->arm[1].lu; doll.R[17] = D->leg[0].lu; doll.R[18] = D->leg[0].ll; doll.R[19] = D->leg[1].lu; doll.R[20] = D->leg[1].ll; doll.acc = doll.still = 0; dead = true; asleep = false; deadT = 0; rising = 0;
    doll.gun = gun.on; if (gun.on) { doll.ga = doll.goa = gun.p + rot(gun.q, {0, 0, gun.butt}); doll.gb = doll.gob = gun.p + rot(gun.q, {0, 0, gun.fore.z}); V3 g{vx * h, .002f, vz * h}; doll.goa -= g; doll.gob -= g; doll.gl = std::max(dist(doll.ga, doll.gb), .1f); }
}
void Rig::rise() { if (!dead) return; for (int i = 0; i < BONES; i++) from[i] = {wp[i], wq[i]}; dead = asleep = false; rising = 1; floor_ = 1; recline = .3f; crouch = 1; vx = vz = 0; gait = 0; sit = prone = 0; for (auto& f : feet) f = {}; lastYaw = 1e9f; }
void Rig::ragdoll(f32 dt, V3 root, f32 ryaw) {
    auto& P = doll.P; auto& O = doll.O; f32 c = std::cos(ryaw), sn = std::sin(ryaw); auto floorAt = [&](V3 p) { return ground ? ground(root.x + p.x * c + p.z * sn, root.z - p.x * sn + p.z * c, root.y + p.y) - root.y : 0.f; }; deadT += dt; bool pulled = pullBone >= 0 && pullK > 0; if (pulled) { asleep = false; doll.still = 0; }
    if (!asleep) {
        doll.acc = std::min(doll.acc + dt, .06f); constexpr f32 h = 1.f / 120; f32 moved = 0; while (doll.acc >= h) {
            doll.acc -= h; f32 tone = std::max(0.f, 1 - deadT / .45f), g = 9.81f * h * h; for (int i = 0; i < 16; i++) { V3 v = (P[i] - O[i]) * .994f; O[i] = P[i]; P[i] += v; P[i].y -= g; moved = std::max(moved, std::abs(v.x) + std::abs(v.y) + std::abs(v.z)); } if (tone > 0) { P[10].z -= .0009f * tone; P[12].z -= .0009f * tone; }   // knees give way first
            f32 fl[16]; for (int i = 0; i < 16; i++) fl[i] = floorAt(P[i]) + RAD[i];
            for (int it = 0; it < 9; it++) {
                for (int k = 0; k < 25; k++) { V3 &p = P[STICK[k].a], &q = P[STICK[k].b], x = q - p; f32 l = std::max(len(x), 1e-5f), w = MASS[STICK[k].a] + MASS[STICK[k].b], f = (l - doll.R[k]) / l * STICK[k].s / w; p += x * (f * MASS[STICK[k].a]); q -= x * (f * MASS[STICK[k].b]); }
                for (auto& a : APART) { V3 &p = P[a.a], &q = P[a.b], x = q - p; f32 l = std::max(len(x), 1e-5f); if (l < a.s) { x = x * ((l - a.s) / l * .5f); p += x; q -= x; } }
                V3 X = norm(P[1] - P[0]), Y = norm(P[2] + P[3] - P[0] - P[1]), Z = norm(cross(Y, X)); static const f32 J[4][4] = {{0, 10, 11, 1}, {1, 12, 13, 1}, {2, 6, 7, -1}, {3, 8, 9, -1}}; for (auto& j : J) { V3 &a = P[(int)j[0]], &k = P[(int)j[1]], &b = P[(int)j[2]]; f32 e = dot(k - (a + b) * .5f, Z) * j[3]; if (e < .015f) { V3 f = Z * ((.015f - e) * .35f * j[3]); k += f; a -= f * .3f; b -= f * .5f; } }   // knees bend back, elbows forward
                if (pulled) { int best = 4; for (int i = 0; i < 16; i++) if (PT[i] == pullBone) best = i; if (pullBone == HAND_L) best = 7; if (pullBone == HAND_R) best = 9; P[best] = mix(P[best], pull, .12f * pullK); }
                if (it % 3 == 2) for (int i = 0; i < 16; i++) if (P[i].y < fl[i]) { P[i].y = fl[i]; f32 fr = i > 9 ? .8f : .55f; if (pulled) fr *= .25f; O[i].x += (P[i].x - O[i].x) * fr; O[i].z += (P[i].z - O[i].z) * fr; O[i].y = std::max(O[i].y, fl[i] - .002f); }
            }
            if (doll.gun) { V3* e[2][2] = {{&doll.ga, &doll.goa}, {&doll.gb, &doll.gob}}; for (auto& x : e) { V3 v = (*x[0] - *x[1]) * .995f; *x[1] = *x[0]; *x[0] += v; x[0]->y -= g; } for (int it = 0; it < 3; it++) { V3 X = doll.gb - doll.ga; f32 l = std::max(len(X), 1e-4f); X = X * ((l - doll.gl) / l * .5f); doll.ga += X; doll.gb -= X; for (auto& x : e) { f32 f = floorAt(*x[0]) + .035f; if (x[0]->y < f) { x[0]->y = f; x[1]->y = f; x[1]->x += (x[0]->x - x[1]->x) * .35f; x[1]->z += (x[0]->z - x[1]->z) * .35f; } } } }
        }
        doll.still = moved < .0012f ? doll.still + dt : 0; if (!pulled && deadT > 1.2f && (doll.still > .3f || deadT > 5)) asleep = true;
    } pullBone = -1;
    V3 X = norm(P[1] - P[0]), Y = norm(P[2] + P[3] - P[0] - P[1]); Quat G = pairTo({0, 1, 0}, RIGHT, Y, ortho(X, Y)); V3 U = norm(P[4] - (P[0] + P[1]) * .5f); Quat H = pairTo({0, 1, 0}, RIGHT, U, ortho(norm(P[3] - P[2]), U)); f32 fade = clampf(deadT / .12f); wq[PELVIS] = nlerp(wq[PELVIS], G, fade); V3 o = D->off[THIGH_L]; wp[PELVIS] = (P[0] + P[1]) * .5f - rot(wq[PELVIS], {0, o.y, o.z}); for (int b = SPINE; b <= SPINE2; b++) { wq[b] = nlerp(wq[b], nlerp(G, H, f32(b) / 3), fade); chain(b); }
    chain(NECK); V3 hy = norm(P[5] - P[4]); Quat M = pairTo({0, 1, 0}, RIGHT, hy, ortho(rot(H, RIGHT), hy)); wq[HEAD] = nlerp(wq[HEAD], M, fade); wq[NECK] = nlerp(H, M, .5f); chain(HEAD);
    for (int s = 0; s < 2; s++) {
        i32 T = s ? THIGH_R : THIGH_L, C = s ? CLAV_R : CLAV_L; int kn = s ? 12 : 10, an = s ? 13 : 11, to = s ? 15 : 14; chain(T); V3 y = norm(P[an] - P[s]), x = ortho(P[kn] - P[s], y); reach(D->leg[s], T, T + 1, T + 2, P[an], x + rot(G, {0, 0, -1}) * .15f, false); V3 f = norm(P[to] - P[an]), u = norm(D->bind[T + 3] - D->bind[T + 2]); wq[T + 2] = pairTo(u, ortho(RIGHT, u), f, ortho(rot(wq[T + 1], RIGHT), f)); wq[T + 3] = wq[T + 2]; chain(T + 3);
        wq[C] = wq[SPINE2]; chain(C); chain(C + 1); V3 el = P[s ? 8 : 6], ha = P[s ? 9 : 7]; V3 hy2 = norm(ha - wp[C + 1]), px = ortho(el - wp[C + 1], hy2); reach(D->arm[s], C + 1, C + 2, C + 3, ha, px + rot(H, {0, 0, 1}) * .15f, true); wq[C + 3] = wq[C + 2]; memcpy(want[s], HANDS[(int)Grip::Limp], sizeof(Fingers)); f32 fl2 = floorAt(wp[C + 3]) + .03f; wp[C + 3].y = std::max(wp[C + 3].y, fl2); }
    if (doll.gun) { V3 x = norm(doll.gb - doll.ga), z = ortho({-x.z, .15f, x.x}, x); if (deadT < .5f) z = ortho(mix(rot(gun.q, {0, 1, 0}), z, deadT / .5f), x); gun.q = pairTo({0, 0, -1}, {0, 1, 0}, x, z); gun.p = doll.ga + rot(gun.q, {0, 0, -gun.butt}); } chain(EYE_L); chain(EYE_R); eye = (wp[EYE_L] + wp[EYE_R]) * .5f;
}
}
