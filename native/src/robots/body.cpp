#include "body.h"
namespace robots::body {
// ---- skeletons: the same joints and names as the drawn models have
static const Bone HAND[] = {{"pelvis", -1, {0, 1, .01f}, {-.092f, -.162f, -.077f}, {.092f, .066f, .089f}}, {"waist", 0, {0, 1.1125f, -.03f}, {-.077f, -.065f, -.033f}, {.077f, .054f, .117f}}, {"waist2", 1, {0, 1.1125f, -.03f}, {}, {}}, {"chest", 2, {0, 1.1125f, -.03f}, {-.168f, .033f, -.152f}, {.169f, .457f, .271f}}, {"neck", 3, {0, 1.441f, .0003f}, {-.058f, .015f, -.064f}, {.058f, .212f, .081f}}, {"head", 4, {0, 1.6406f, -.0273f}, {-.099f, -.053f, -.11f}, {.118f, .21f, .143f}},
    {"whip", 3, {.15f, 1.485f, .215f}, {-.01f, -.012f, -.011f}, {.01f, .672f, .011f}}, {"pack", 3, {-.052f, 1.352f, .216f}, {-.05f, -.131f, -.053f}, {.094f, .133f, .017f}},
    {"shoulderA_R", 3, {.2f, 1.4325f, .02f}, {}, {}}, {"shoulderB_R", 8, {.2f, 1.4325f, .02f}, {-.042f, -.061f, -.06f}, {.096f, .063f, .048f}}, {"upperarm_R", 9, {.2391f, 1.4325f, .0095f}, {-.062f, -.374f, -.081f}, {.058f, .063f, .063f}}, {"elbow_R", 10, {.2326f, 1.1176f, -.0146f}, {-.061f, -.133f, -.057f}, {.061f, .059f, .056f}}, {"forearm_R", 11, {.243f, 1.0575f, .024f}, {-.04f, -.208f, -.07f}, {.056f, -.037f, .027f}}, {"wrist_R", 12, {.2671f, .8576f, .0175f}, {}, {}}, {"hand_R", 13, {.2671f, .8576f, .0175f}, {-.065f, -.145f, -.03f}, {.026f, .016f, .053f}},
    {"f0a_R", 14, {.211f, .723f, .004f}, {}, {}}, {"f1a_R", 14, {.218f, .72f, .022f}, {}, {}}, {"f2a_R", 14, {.223f, .722f, .042f}, {}, {}}, {"f3a_R", 14, {.226f, .729f, .061f}, {}, {}}, {"ta_R", 14, {.216f, .788f, .006f}, {}, {}}, {"f0b_R", 15, {.207f, .685f, .003f}, {}, {}}, {"f1b_R", 16, {.214f, .681f, .023f}, {}, {}}, {"f2b_R", 17, {.219f, .684f, .045f}, {}, {}}, {"f3b_R", 18, {.223f, .69f, .064f}, {}, {}}, {"tb_R", 19, {.21f, .77f, -.019f}, {}, {}},
    {"hipA_R", 0, {.11f, .9125f, .02f}, {-.092f, -.069f, -.082f}, {.049f, .092f, .074f}}, {"hipB_R", 25, {.11f, .9125f, .02f}, {}, {}}, {"thigh_R", 26, {.11f, .9125f, .02f}, {-.087f, -.48f, -.082f}, {.087f, -.077f, .104f}}, {"shin_R", 27, {.11f, .4875f, .07f}, {-.062f, -.447f, -.113f}, {.066f, .063f, .039f}}, {"ankle_R", 28, {.11f, .0625f, .02f}, {}, {}}, {"foot_R", 29, {.11f, .0625f, .02f}, {-.047f, -.062f, -.171f}, {.047f, .017f, .089f}},
    {"shoulderA_L", 3, {-.2f, 1.4325f, .02f}, {}, {}}, {"shoulderB_L", 31, {-.2f, 1.4325f, .02f}, {-.096f, -.061f, -.06f}, {.042f, .063f, .048f}}, {"upperarm_L", 32, {-.2391f, 1.4325f, .0095f}, {-.058f, -.374f, -.081f}, {.062f, .063f, .063f}}, {"elbow_L", 33, {-.2326f, 1.1176f, -.0146f}, {-.061f, -.133f, -.057f}, {.061f, .059f, .056f}}, {"forearm_L", 34, {-.243f, 1.0575f, .024f}, {-.056f, -.208f, -.07f}, {.04f, -.037f, .027f}}, {"wrist_L", 35, {-.2671f, .8576f, .0175f}, {}, {}}, {"hand_L", 36, {-.2671f, .8576f, .0175f}, {-.026f, -.145f, -.03f}, {.065f, .016f, .053f}},
    {"f0a_L", 37, {-.211f, .723f, .004f}, {}, {}}, {"f1a_L", 37, {-.218f, .72f, .022f}, {}, {}}, {"f2a_L", 37, {-.223f, .722f, .042f}, {}, {}}, {"f3a_L", 37, {-.226f, .729f, .061f}, {}, {}}, {"ta_L", 37, {-.216f, .788f, .006f}, {}, {}}, {"f0b_L", 38, {-.207f, .685f, .003f}, {}, {}}, {"f1b_L", 39, {-.214f, .681f, .023f}, {}, {}}, {"f2b_L", 40, {-.219f, .684f, .045f}, {}, {}}, {"f3b_L", 41, {-.223f, .69f, .064f}, {}, {}}, {"tb_L", 42, {-.21f, .77f, -.019f}, {}, {}},
    {"hipA_L", 0, {-.11f, .9125f, .02f}, {-.049f, -.069f, -.082f}, {.092f, .092f, .074f}}, {"hipB_L", 48, {-.11f, .9125f, .02f}, {}, {}}, {"thigh_L", 49, {-.11f, .9125f, .02f}, {-.087f, -.48f, -.082f}, {.087f, -.077f, .104f}}, {"shin_L", 50, {-.11f, .4875f, .07f}, {-.066f, -.447f, -.113f}, {.062f, .063f, .039f}}, {"ankle_L", 51, {-.11f, .0625f, .02f}, {}, {}}, {"foot_L", 52, {-.11f, .0625f, .02f}, {-.047f, -.062f, -.171f}, {.047f, .017f, .089f}}};
static const Bone DOG[] = {{"body", -1, {0, .62f, 0}, {-.186f, -.115f, -.565f}, {.186f, .19f, .566f}}, {"neck", 0, {0, .64f, -.47f}, {-.076f, .007f, -.043f}, {.076f, .16f, .054f}}, {"head", 1, {0, .768f, -.497f}, {-.076f, -.056f, -.108f}, {.076f, .067f, .084f}}, {"whip", 0, {.052f, .828f, -.06f}, {-.01f, -.009f, -.011f}, {.01f, .534f, .011f}}, {"pack", 0, {0, .808f, .115f}, {-.08f, -.056f, -.085f}, {.08f, .061f, .134f}},
    {"hip_FR", 0, {.104f, .62f, -.2999f}, {-.053f, -.059f, -.172f}, {.084f, .067f, 0}}, {"thigh_FR", 5, {.1878f, .62f, -.3598f}, {-.047f, -.354f, -.069f}, {.1f, .062f, .069f}}, {"shank_FR", 6, {.2881f, .335f, -.3598f}, {-.025f, -.347f, -.133f}, {.039f, .06f, .06f}}, {"hip_FL", 0, {-.104f, .62f, -.2999f}, {-.084f, -.059f, -.172f}, {.053f, .067f, 0}}, {"thigh_FL", 8, {-.1878f, .62f, -.3598f}, {-.1f, -.354f, -.069f}, {.047f, .062f, .069f}}, {"shank_FL", 9, {-.2881f, .335f, -.3598f}, {-.039f, -.347f, -.133f}, {.025f, .06f, .06f}},
    {"hip_HR", 0, {.104f, .62f, .2999f}, {-.053f, -.059f, 0}, {.084f, .067f, .172f}}, {"thigh_HR", 11, {.1878f, .62f, .3598f}, {-.047f, -.354f, -.069f}, {.1f, .062f, .069f}}, {"shank_HR", 12, {.2881f, .335f, .3598f}, {-.025f, -.347f, -.06f}, {.039f, .06f, .133f}}, {"hip_HL", 0, {-.104f, .62f, .2999f}, {-.084f, -.059f, 0}, {.053f, .067f, .172f}}, {"thigh_HL", 14, {-.1878f, .62f, .3598f}, {-.1f, -.354f, -.069f}, {.047f, .062f, .069f}}, {"shank_HL", 15, {-.2881f, .335f, .3598f}, {-.039f, -.347f, -.06f}, {.025f, .06f, .133f}}};
static const Bone MULE[] = {{"body", -1, {0, .55f, 0}, {-.354f, -.269f, -.823f}, {.354f, .3f, .831f}}, {"rock_R", 0, {.5f, .47f, 0}, {-.06f, -.1f, -.5f}, {.1f, .1f, .5f}}, {"rock_L", 0, {-.5f, .47f, 0}, {-.1f, -.1f, -.5f}, {.06f, .1f, .5f}}, {"wheel_FR", 1, {.5682f, .304f, -.457f}, {-.127f, -.25f, -.25f}, {.127f, .25f, .25f}}, {"wheel_FL", 2, {-.5682f, .304f, -.457f}, {-.127f, -.25f, -.25f}, {.127f, .25f, .25f}}, {"wheel_RR", 1, {.5682f, .304f, .457f}, {-.127f, -.25f, -.25f}, {.127f, .25f, .25f}}, {"wheel_RL", 2, {-.5682f, .304f, .457f}, {-.127f, -.25f, -.25f}, {.127f, .25f, .25f}}, {"turret", 0, {.085f, 1.03f, .4f}, {-.157f, -.2f, -.088f}, {.194f, .206f, .128f}}, {"gun", 7, {.085f, 1.19f, .4f}, {-.05f, -.05f, -.735f}, {.05f, .06f, .223f}}, {"whip", 0, {-.245f, .805f, .45f}, {-.01f, .014f, -.011f}, {.01f, 1.057f, .011f}}};
static const Bone HUNTER[] = {{"body", -1, {}, {-.12f, -.06f, -.17f}, {.12f, .06f, .17f}}, {"head", 0, {0, -.04f, -.075f}, {-.024f, -.022f, -.046f}, {.026f, .048f, .031f}}, {"rot0", 0, {.15f, .03f, -.15f}, {-.112f, .014f, -.01f}, {.112f, .024f, .01f}}, {"rot1", 0, {-.15f, .03f, -.15f}, {-.112f, .014f, -.01f}, {.112f, .024f, .01f}}, {"rot2", 0, {.15f, .03f, .15f}, {-.112f, .014f, -.01f}, {.112f, .024f, .01f}}, {"rot3", 0, {-.15f, .03f, .15f}, {-.112f, .014f, -.01f}, {.112f, .024f, .01f}}};
static const Bone THREAD[] = {{"body", -1, {}, {-.12f, -.1f, -.19f}, {.12f, .1f, .19f}}, {"rot0", 0, {.165f, .026f, -.17f}, {-.128f, .015f, -.01f}, {.128f, .025f, .01f}}, {"rot1", 0, {-.165f, .026f, -.17f}, {-.128f, .015f, -.01f}, {.128f, .025f, .01f}}, {"rot2", 0, {.165f, .026f, .17f}, {-.128f, .015f, -.01f}, {.128f, .025f, .01f}}, {"rot3", 0, {-.165f, .026f, .17f}, {-.128f, .015f, -.01f}, {.128f, .025f, .01f}}};
static const Bone BIRD[] = {{"body", -1, {}, {-.2f, -.16f, -.75f}, {.2f, .16f, .75f}}, {"head", 0, {0, -.09f, -.42f}, {-.07f, -.08f, -.07f}, {.07f, .06f, .07f}}, {"prop", 0, {0, .02f, .62f}, {-.3f, -.02f, -.01f}, {.3f, .02f, .01f}}, {"wing", 0, {0, .08f, -.05f}, {-1.75f, -.015f, -.14f}, {1.75f, .025f, .16f}}, {"tail", 0, {0, .05f, .7f}, {-.45f, -.01f, -.08f}, {.45f, .01f, .1f}}};
std::span<const Bone> bones(Type t) { switch (t) { case Type::Hand: return HAND; case Type::Dog: return DOG; case Type::Mule: case Type::Sentry: return MULE; case Type::Hunter: return HUNTER; case Type::Thread: return THREAD; default: return BIRD; } }

// ---- small tools
constexpr f32 DEEP = .0625f, LAT = .105f, L1 = .42793f, L2 = .42793f, REACH = (L1 + L2) * .998f, FOOT = .034f, WHEEL = .304f, TRACK = .5682f, AXLE = .457f, A1 = .3158f, A2 = .2643f; constexpr V3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};
f32 noise(f32 t, u32 seed) { f32 fl = std::floor(t); i32 i = (i32)fl; f32 f = t - fl, u = f * f * f * (f * (f * 6 - 15) + 10); auto h = [&](i32 k) { return f32(hash32(k, (i32)seed) >> 8) * (2.f / 16777216.f) - 1; }; return h(i) * (1 - u) + h(i + 1) * u; }
static Quat ypr(f32 yaw, f32 pitch, f32 roll) { return yawPitchRoll(yaw, pitch, -roll); }   // roll > 0: right side down
static V3 fwd(f32 yaw) { return {-std::sin(yaw), 0, -std::cos(yaw)}; } static V3 right(f32 yaw) { return {std::cos(yaw), 0, -std::sin(yaw)}; }
static f32 easeK(f32 rate, f32 dt) { return 1 - std::exp(-rate * dt); }
static V3 normalAt(Ground H, f32 x, f32 z, f32 y) { return norm(V3{H(x - .1f, z, y) - H(x + .1f, z, y), .2f, H(x, z - .1f, y) - H(x, z + .1f, y)}); }
static Quat basis(V3 d, V3 n) { V3 y = norm(d), x = norm(n - y * dot(n, y), X); return fromAxes(x, y, cross(x, y)); }     // a limb along d whose hinge is n
struct Limb { Quat inv; }; static Limb limbRest(V3 d) { return {conj(basis(d, X))}; } static Quat along(const Limb& l, V3 d, V3 n) { return basis(d, n) * l.inv; }
static V3 middle(V3 s, V3 t, f32 l1, f32 l2, V3 pole, f32 side, V3& hinge) { V3 d = t - s; f32 dl = len(d); d = dl > 1e-5f ? d * (1 / dl) : V3{0, -1, 0}; f32 D = clampf(dl, std::abs(l1 - l2) * 1.02f + .01f, (l1 + l2) * .9995f); V3 p = pole - d * dot(pole, d); if (len2(p) < 1e-6f) p = cross(d, X); p = norm(p, Z); f32 a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = std::sqrt(std::max(0.f, l1 * l1 - a * a)); hinge = cross(d, p) * side; return s + d * a + p * h; }
f32 footWide(Type t) { return t == Type::Hand ? LAT : .25f; }
static void corner(Type t, u32 i, f32& x, f32& z) { if (t == Type::Hand) { x = i ? -LAT : LAT; z = .02f; } else { x = i & 1 ? -.2881f : .2881f; z = i < 2 ? -.42f : .42f; } }

void plant(Gait& g, Type t, const Move& m, Ground H) {
    g = {}; u32 n = t == Type::Hand ? 2 : t == Type::Dog ? 4 : 0; f32 lift = t == Type::Hand ? DEEP : FOOT; V3 r = right(m.yaw), b = -fwd(m.yaw); f32 sum = 0;
    for (u32 i = 0; i < n; i++) { f32 x, z; corner(t, i, x, z); V3 p = m.p + r * x + b * z; p.y = H(p.x, p.z, m.p.y) + lift; Foot& f = g.f[i]; f.at = f.from = f.to = p; f.yaw = f.fyaw = f.tyaw = m.yaw; f.load = 1; sum += p.y; }
    g.gy = n ? sum / f32(n) : m.p.y; g.ready = true; g.hy.x = m.lookYaw; g.hp.x = m.lookPitch;
}

// ---- hands: where they want to be on the resting body (right hand; the left is its mirror)
static bool wantHand(const Move& m, f32 t, u32 i, V3& p, V3& pole, V3 reach) {
    f32 g = i ? -1.f : 1.f; pole = {.5f * g, -.6f, .6f};
    switch (m.act) {
        case Raise: if (i) return false; p = {.30f + std::sin(t * .9f) * .006f, 1.80f, -.10f}; pole = {1, -.5f, .2f}; return true;
        case Grab: { f32 u = smooth(0, .5f, t); if (i) return false; p = mix(V3{.25f, .95f, -.15f}, reach, u); return true; }
        case Hold: p = {clampf(reach.x + .08f * g, -.5f, .5f), clampf(reach.y, .75f, 1.5f), clampf(reach.z, -.75f, -.3f)}; return true;
        case Point: { if (i) return false; f32 y = clampf(m.lookYaw, -.9f, 1.1f), q = clampf(m.lookPitch, -.7f, .6f); p = {.18f - std::sin(y) * .52f, 1.42f + std::sin(q) * .52f, -.55f * std::cos(y) * std::cos(q)}; return true; }
        case Hood: { f32 u = std::sin(t * 8) * .03f; p = {g * (.13f + u * .4f), 1.72f + u, -.10f}; pole = {g, -.4f, .1f}; return true; }
        case Press: if (i) return false; p = mix(V3{.25f, .95f, -.15f}, reach, smooth(0, .6f, t)); return true;
        case Carry: p = {.2f * g, 1.06f + std::sin(t * 3) * .004f, -.34f}; pole = {.7f * g, -.4f, 1}; return true;
        case Sip: { if (i) return false; f32 u = smooth(0, .7f, t) * (1 - smooth(2.2f, 3, t)); p = {.10f + .16f * (1 - u), 1.12f + .46f * u, -.30f + .12f * u}; pole = {1, -.7f, .2f}; return true; }
        default: break;
    }
    if (m.aim > .02f) { f32 a = m.aim, c = std::cos(m.lookPitch), s = std::sin(m.lookPitch); f32 x = i ? mix(-.02f, .035f, a) : .125f, y = i ? mix(1.10f, 1.43f, a) : mix(1.12f, 1.41f, a), z = i ? mix(-.36f, -.60f, a) : mix(-.20f, -.30f, a); p = {x, 1.40f + (y - 1.40f) * c - z * s, z * c + (y - 1.40f) * s}; pole = {i ? -.35f : .75f, -1, .25f}; return true; }
    return false;
}
static V3 swing(u32 i, f32 flex, f32 abd, f32 el) { f32 g = i ? -1.f : 1.f; Quat q = axisAngle(Z, abd * g) * axisAngle(X, flex); V3 lower = rot(axisAngle(X, el), V3{.0345f * g, -.26f, .0321f}); return V3{.2391f * g, 1.4325f, .0095f} + rot(q, V3{-.0065f * g, -.3149f, -.0241f} + lower); }
static V3 chestAt(const Ctl& c) { return c.pel + rot(c.pq, V3{0, .1125f, -.04f}); }     // the waist joint, where the chest turns

static u32 walkHand(Gait& g, const Move& m, f32 dt, Ground H, Ctl& c, Step* steps) {
    u32 out = 0; f32 st = m.style, sp = len(flat(m.v)); V3 F = fwd(m.yaw), R = right(m.yaw); f32 vf = dot(m.v, F), vs = dot(m.v, R), fc = sp > .02f ? std::max(0.f, vf / sp) : 0, run = smooth(2, 3, sp), fast = smooth(2.8f, 5, sp), w = m.turn; g.bend += (m.crouch - g.bend) * easeK(6, dt); f32 cr = g.bend;
    f32 T = mix(mix(clampf(1 - .15f * sp, .58f, 1), clampf(1.18f - .25f * sp, .56f, 1.18f), st) * (1 - .12f * cr), mix(.60f, .47f, fast), run), be = mix(.62f + .05f * (1 - std::min(1.f, sp)), mix(.35f, .26f, fast), run), hw = LAT * mix(1, 1.12f, st * (1 - std::min(1.f, sp))) * (1 + .35f * cr), pw = sp / std::max(.25f, sp + .15f);
    bool need = sp > .04f || std::abs(w) > .07f, busy = g.f[0].swings || g.f[1].swings; i32 first = -1; f32 worst = 0;
    if (!need && !busy) for (i32 i = 0; i < 2; i++) { V3 d = flat(m.p + R * ((i ? -1.f : 1.f) * hw) - g.f[i].at); f32 e = len(d) / .085f + std::abs(wrapAngle(g.f[i].yaw - m.yaw)) / .26f; if (e > 1 && e > worst) { worst = e; need = true; first = i; } }
    if (need && !busy && !g.going) { if (first < 0) first = std::abs(w) > .1f ? (w > 0 ? 1 : 0) : vs > .1f ? 0 : vs < -.1f ? 1 : g.last; g.phase = first ? be - .5f : be; g.phase -= std::floor(g.phase); g.phase += 1e-6f; }
    g.going = need; if (need || busy) { g.phase += dt / T; g.phase -= std::floor(g.phase); }
    f32 lift = mix(.055f, .06f, st) + .035f * std::min(1.6f, sp) + .05f * run + .07f * fast + .02f * cr, th = .24f * std::min(1.f, sp / 1.2f) * fc * mix(.45f, 1, st), to = .62f * std::min(1.f, sp / 1.3f) * fc * mix(.45f, 1, st), ls = 0, lx = 0, gy = 0;
    for (u32 i = 0; i < 2; i++) {
        Foot& f = g.f[i]; f32 s1 = i ? -1.f : 1.f, p = g.phase + f32(i) * .5f; p -= std::floor(p);
        if (!f.swings && need && p >= be && p < be + (1 - be) * .6f && !(g.f[1 - i].swings && run < .05f)) { f.swings = true; f.set = false; f.from = f.at; f.fyaw = f.yaw; f.fn = f.n; g.last = u8(1 - i); }
        if (f.swings) {
            f32 s = p < be ? 1 : (p - be) / (1 - be), tr = (1 - clampf(s)) * (1 - be) * T;
            if (!f.set) { f32 ty = m.yaw + w * (tr + be * T * .4f), ah = tr + be * T * .5f, jit = st * .012f * noise(m.time * 1.3f, m.seed + i + 7); V3 q = m.p + m.v * ah + right(ty) * (s1 * hw) + V3{jit, 0, jit}; q.y = H(q.x, q.z, m.p.y) + DEEP; f.to = q; f.tyaw = ty - s1 * .06f * (.4f + st); if (s > .72f) { f.set = true; f.tn = normalAt(H, q.x, q.z, m.p.y); if (f.tn.y < .82f) { f.tn.y = .82f; f.tn = norm(f.tn); } } else f.tn = Y; }
            V3 gap = flat(f.to - f.at); f32 gl = len(gap), reach = 11 * dt;
            if (s >= 1 && gl > reach) { f.at += gap * (reach / gl); f.at.y = std::max(f.at.y - 1.5f * dt, H(f.at.x, f.at.z, m.p.y) + DEEP + .01f); f.yaw += wrapAngle(f.tyaw - f.yaw) * .3f; f.u = 2; f.load = 0; }     // the plan changed under it: hurry, never jump
            else if (s >= 1) { f.at = f.to; f.yaw = f.tyaw; f.n = f.tn; f.swings = false; f.u = 0; steps[out++] = {f.at - Y * DEEP, clampf(.25f + sp * .3f + run * .3f)}; }
            else { f32 e = s * s * (3 - 2 * s), k = mix(e, s, .25f), b = std::sin(PI * std::pow(clampf(s), .82f)); f.at.x = mix(f.from.x, f.to.x, k); f.at.z = mix(f.from.z, f.to.z, k); f32 hi = H(f.at.x, f.at.z, m.p.y) + DEEP; f.at.y = std::max(mix(f.from.y, f.to.y, k), hi - .01f) + b * lift * (m.limp && i == 0 ? .5f : 1); f.yaw = f.fyaw + wrapAngle(f.tyaw - f.fyaw) * k; f.n = norm(mix(f.fn, f.tn, k)); f.u = 1 + s; f.pit = s < .45f ? -to * (1 - smooth(0, .45f, s)) : th * smooth(.5f, .95f, s); f.load = 0; }
        }
        if (!f.swings) { bool on = need || busy; f32 u = on ? clampf(p / be) : .5f; f.u = u; f.pit = on ? (u < .16f ? th * (1 - u / .16f) : u > .66f ? -to * smooth(.66f, 1, u) : 0) : f.pit * (1 - easeK(18, dt)); f.load += ((on ? std::min({1.f, u / .14f, (1 - u) / .14f + .02f}) : .5f) - f.load) * easeK(30, dt); }
        // the sole turns round heel or toe, whichever is down
        Quat fq = fromTo(Y, f.n) * axisAngle(Y, f.yaw), tip = axisAngle(X, f.pit); V3 piv{0, -DEEP, f.pit < 0 ? -.118f : .056f}; c.foot[i] = f.at + rot(fq, piv - rot(tip, piv)); c.fq[i] = fq * tip;
        ls += f.load; lx += f.load * dot(f.at - m.p, R); gy += (f.swings ? mix(f.from.y, f.to.y, clampf(f.u - 1)) : f.at.y) * .5f;
    }
    // the body over the feet
    f32 shift = need ? 0 : st * (.042f * noise(m.time * .16f, m.seed + 3) + .012f * noise(m.time * .5f, m.seed + 4)), latT = (ls > .05f ? lx / ls : 0) * mix(.62f, .5f, st) * (1 - run * .5f) + shift; g.lat += (latT - g.lat) * easeK(9, dt); g.gy += (gy - g.gy) * easeK(11, dt);
    f32 lp = g.lean.step(clampf(-(m.accel * .035f) - vf * mix(.045f, .055f, st) - cr * .06f, -.5f, .35f) + st * .012f * noise(m.time * .7f, m.seed + 5), mix(14, 9, st), mix(.9f, .42f, st), dt), lr = g.roll.step(clampf(m.side * .03f, -.25f, .25f) - w * vf * .05f, mix(14, 9, st), mix(.9f, .45f, st), dt);
    f32 a = TAU * g.phase, amp = need || busy ? pw : 0; g.twist += (.11f * st * amp * std::cos(a) - g.twist) * easeK(12, dt); g.dip += (-.05f * mix(.35f, 1, st) * amp * std::sin(a + .35f) - g.dip) * easeK(12, dt);
    c.pq = ypr(m.yaw + g.twist, lp * .55f - cr * .12f, g.dip + lr * .6f); f32 back = cr * .07f - lp * .02f; c.pel = m.p + R * g.lat - F * back; bool lame = m.lost & 3;
    f32 y = g.gy + REACH + .006f + .0875f - mix(.040f, .026f, st) - .02f * std::min(1.f, sp) * (1 - st) - cr * .30f + run * .035f * std::cos(2 * a + .9f) - (m.limp && g.f[0].load > .5f ? .05f : 0) - (lame ? .06f : 0), cap = 1e9f;
    for (u32 i = 0; i < 2; i++) { V3 h = rot(c.pq, V3{i ? -.11f : .11f, -.0875f, .01f}); f32 dx = c.foot[i].x - c.pel.x - h.x, dz = c.foot[i].z - c.pel.z - h.z, slack = g.f[i].swings ? run * .3f * (1 - smooth(.45f, .95f, g.f[i].u - 1)) : 0; cap = std::min(cap, c.foot[i].y + std::sqrt(std::max(.04f, REACH * REACH - dx * dx - dz * dz)) - h.y + slack); }     // a foot about to land counts more and more, so the hips do not drop when it does
    y = std::min(y, cap); g.y = g.y == 0 ? y : g.y + (y - g.y) * easeK(24, dt); c.pel.y = std::min(g.y, cap);
    for (u32 i = 0; i < 2; i++) if (g.f[i].swings) { V3 h = c.pel + rot(c.pq, V3{i ? -.11f : .11f, -.0875f, .01f}), d = c.foot[i] - h; f32 l = len(d); if (l > REACH) c.foot[i] = h + d * (REACH / l); }     // in the air a foot goes no further than the leg is long
    f32 follow = clampf(m.lookYaw * mix(.12f, .32f, st) + m.lookYaw * m.aim * .75f, -1, 1); g.cy += (follow - g.cy) * easeK(mix(6, 4.5f, st), dt); c.cq = ypr(m.yaw + g.cy - g.twist * .9f, lp * 1.1f - cr * .30f + st * .012f * noise(m.time * .33f, m.seed + 9), -g.dip * .6f + lr - shift * .35f);
    for (u32 i = 0; i < 2; i++) { f32 s1 = i ? -1.f : 1.f; c.knee[i] = fwd(g.f[i].yaw) + R * (s1 * (.10f + cr * .35f)) + Y * .12f; }
    // the head: a machine turns it at one speed, a person swings it over and back
    f32 wy = clampf(m.lookYaw, -1.75f, 1.75f), wp = clampf(m.lookPitch, -.75f, .6f); if (st < .5f) { g.hy.x = toward(g.hy.x, wy, 2.6f * dt); g.hp.x = toward(g.hp.x, wp, 1.8f * dt); g.hy.v = g.hp.v = 0; } else { f32 j = .05f * noise(m.time * .9f, m.seed + 11) + .03f * noise(m.time * 2.7f, m.seed + 12); g.hy.step(wy + j, 10.5f, .62f, dt); g.hp.step(wp + j * .5f, 10.5f, .66f, dt); }
    c.hq = ypr(m.yaw + g.hy.x, m.slack ? -.6f : g.hp.x, st * (.07f * noise(m.time * .4f, m.seed + 13)));
    // arms: from hanging and swinging to what they are asked to do
    if (m.act != g.act) { g.act = m.act; g.actT = 0; } g.actT += dt; V3 ca = chestAt(c), reach{}; if (m.act == Grab || m.act == Hold || m.act == Press) reach = rot(conj(c.cq), m.reach - ca) + V3{0, 1.1125f, -.03f};
    for (u32 i = 0; i < 2; i++) {
        f32 s1 = i ? -1.f : 1.f, opp = i ? a : a + PI, aw = mix(.13f, .42f, st) * amp * (1 + run * .8f), jig = st * (1 - amp) * .035f * noise(m.time * .35f, m.seed + 20 + i); V3 hang = swing(i, mix(.10f, .04f, st) + run * .15f + aw * std::cos(opp + .25f) + jig, mix(.10f, .07f, st) + cr * .1f, mix(.42f, .26f, st) + run * .9f + aw * .35f * std::max(0.f, std::cos(opp)) + cr * .4f); if (m.slack) hang = swing(i, .02f, .02f, .03f);
        V3 want, pole{.32f * s1, -.35f, 1}; bool on = !m.slack && wantHand(m, g.actT, i, want, pole, reach); if (on) g.goal[i] = want; g.armK[i] = toward(g.armK[i], on ? 1.f : 0.f, dt * 3.4f); f32 k = g.armK[i], e = k * k * (3 - 2 * k); V3 t = mix(hang, g.goal[i], e); if (e > 0) { f32 b = 4 * e * (1 - e) * clampf((g.goal[i].y - 1.05f) * 2); t.z -= .17f * b; t.x += s1 * .1f * b; }
        if (len2(g.arm[i]) == 0) g.arm[i] = t; f32 ww = on ? 13.f : 17.f, z = mix(1, .72f, st); g.armV[i] += ((t - g.arm[i]) * (ww * ww) - g.armV[i] * (2 * z * ww)) * dt; g.arm[i] += g.armV[i] * dt; c.hand[i] = ca + rot(c.cq, g.arm[i] - V3{0, 1.1125f, -.03f}); c.pole[i] = rot(c.cq, pole);
    }
    c.curl = toward(c.curl, m.act == Grab || m.act == Hold || m.aim > .1f ? .8f : m.act == Raise ? .04f : .35f, 3 * dt);
    c.whipX = clampf(g.wx.step(-m.accel * .02f - vf * .03f + .03f * noise(m.time * 2.3f, m.seed + 40), 17, .1f, dt), -.5f, .5f); c.whipZ = clampf(g.wz.step(m.side * .02f + .03f * noise(m.time * 2.1f, m.seed + 41), 17, .1f, dt), -.5f, .5f);
    return out;
}

static u32 walkDog(Gait& g, const Move& m, f32 dt, Ground H, Ctl& c, Step* steps) {
    static const f32 WALK[4] = {.75f, .25f, .5f, 0}, TROT[4] = {0, .5f, .5f, 0}, RUN[4] = {.05f, .16f, .55f, .66f}; u32 out = 0, gone = 0; for (u32 i = 0; i < 4; i++) gone += (m.lost >> i) & 1;
    f32 st = m.style, sp = len(flat(m.v)), es = std::hypot(sp, m.turn * .5f), run = smooth(2.4f, 3.4f, sp), tr = smooth(.45f, .8f, es), sit = m.crouch; const f32* goal = run > .5f ? RUN : tr > .5f ? TROT : WALK; for (u32 i = 0; i < 4; i++) g.off[i] += wrapAngle((goal[i] - g.off[i]) * TAU) / TAU * easeK(5, dt);
    bool need = sp > .04f || std::abs(m.turn) > .08f, busy = false; for (auto& f : g.f) busy |= f.swings; f32 be = mix(mix(.76f, .56f, tr), .36f, run) * (gone ? .85f : 1), T = mix(mix(.95f - .35f * std::min(es, 1.f), .52f - .06f * clampf(es - .8f), tr), .36f, run) * mix(1, 1.08f, st) * (gone ? .8f : 1); if (sp > .5f) T = std::min(T, .54f / (be * sp));     // no longer a stride than the legs
    V3 F = fwd(m.yaw), R = right(m.yaw); auto spot = [&](V3 p, f32 yaw, u32 i) { f32 x, z; corner(Type::Dog, i, x, z); V3 q = p + right(yaw) * x - fwd(yaw) * z; q.y = H(q.x, q.z, m.p.y) + FOOT; return q; };
    f32 err = 0; if (!need && !busy) for (u32 i = 0; i < 4; i++) if (!((m.lost >> i) & 1)) err = std::max(err, len(flat(spot(m.p, m.yaw, i) - g.f[i].at))); bool go = need || err > .07f; if (go || busy) { g.phase += dt / T; g.phase -= std::floor(g.phase); } g.going = go;
    f32 lift = mix(.055f, .085f, tr) + run * .03f + st * .015f, fr = 0, re = 0, le = 0, ri = 0, sx = 0, sz = 0, w = 0; u32 nf = 0, nr = 0, nl = 0, ng = 0;
    for (u32 i = 0; i < 4; i++) {
        Foot& f = g.f[i]; if ((m.lost >> i) & 1) { f.swings = false; f.load = 0; f.at = c.foot[i] = c.pel + rot(c.pq, V3{i & 1 ? -.25f : .25f, -.30f, i < 2 ? -.36f : .36f}); continue; } f32 p = g.phase + g.off[i]; p -= std::floor(p); if (p < 0) p += 1;
        if (!f.swings && go && p >= be && p < be + (1 - be) * .5f) { f.swings = true; f.set = false; f.from = f.at; }
        if (f.swings) {
            f32 s = p < be ? 1 : (p - be) / (1 - be); if (!f.set) { f32 ah = (1 - s) * (1 - be) * T + be * T * .5f; f.to = spot(m.p + m.v * ah, m.yaw + m.turn * ah, i); if (st > 0) f.to.x += .014f * st * noise(m.time * 1.7f, m.seed + i); if (s > .7f) f.set = true; }
            V3 gap = flat(f.to - f.at); f32 gl = len(gap), most = 11 * dt;
            if (s >= 1 && gl > most) { f.at += gap * (most / gl); f.at.y = std::max(f.at.y - 1.5f * dt, H(f.at.x, f.at.z, m.p.y) + FOOT + .01f); }
            else if (s >= 1) { f.at = f.to; f.swings = false; steps[out++] = {f.at - Y * FOOT, clampf(.12f + sp * .18f)}; }
            else { f32 e = s * s * (3 - 2 * s) * .7f + s * .3f; f.at.x = mix(f.from.x, f.to.x, e); f.at.z = mix(f.from.z, f.to.z, e); f.at.y = std::max(mix(f.from.y, f.to.y, e), H(f.at.x, f.at.z, m.p.y) + FOOT - .01f) + std::sin(PI * std::pow(clampf(s), .85f)) * lift; }
        }
        c.foot[i] = f.at; f.load += ((f.swings ? 0.f : 1.f) - f.load) * easeK(26, dt); f32 gr = f.swings ? mix(f.from.y, f.to.y, .5f) : f.at.y; if (i < 2) { fr += gr; nf++; } else { re += gr; nr++; } if (i & 1) { le += gr; nl++; } else { ri += gr; ng++; } sx += f.load * dot(f.at - m.p, R); sz += f.load * dot(f.at - m.p, -F); w += f.load;
    }
    f32 mid = nf && nr ? (fr / f32(nf) + re / f32(nr)) * .5f : g.gy, pit = nf && nr ? std::atan2(fr / f32(nf) - re / f32(nr), .84f) : 0, rol = nl && ng ? std::atan2(le / f32(nl) - ri / f32(ng), .58f) : 0; g.gy += (mid - g.gy) * easeK(12, dt);
    if (m.lost) { for (u32 i = 0; i < 4; i++) if ((m.lost >> i) & 1) { pit += i < 2 ? -.12f : .12f; rol += i & 1 ? -.1f : .1f; } }
    f32 lp = g.lean.step(pit - m.accel * .02f + (m.act == Sniff ? -.16f : 0), 15, .62f, dt), lr = g.roll.step(rol + m.side * .02f, 15, .62f, dt), h = mix(.53f, .16f, sit) - run * .02f + run * .025f * std::sin(TAU * g.phase * 2) - (m.act == Sniff ? .07f : 0) - .05f * f32(gone); g.bend += (h - (g.bend == 0 ? 0 : g.bend)) * (g.bend == 0 ? 1 : easeK(7, dt));
    f32 lx = w > .3f ? sx / w : 0, lz = w > .3f ? sz / w : 0; g.lat += (lx * .35f * (1 - tr) - g.lat) * easeK(7, dt); g.cy += (lz * .35f * (1 - tr) - g.cy) * easeK(7, dt); c.pel = m.p + R * g.lat - F * g.cy; c.pel.y = g.gy - FOOT + g.bend; f32 shake = m.act == Shake ? std::sin(m.time * 38) * .22f : 0; c.pq = ypr(m.yaw, lp, lr + shake); c.cq = c.pq;
    if (m.act != g.act) { g.act = m.act; g.actT = 0; } g.actT += dt; if (m.act == Listen && !gone && !go) { f32 u = smooth(.15f, .7f, g.actT); c.foot[0] = mix(c.foot[0], m.p + R * .24f + F * .46f + Y * (g.gy - m.p.y + .20f), u); }     // one foot up, and nothing else moves
    // no leg is longer than it is: the body comes down to a foot that stands, a foot in the air comes along
    { f32 down = 0; const f32 most = (.285f + .3187f) * .995f; auto far_ = [&](u32 i, V3& hip, V3& f, f32& zt) { f32 sx = i & 1 ? -1.f : 1.f, sz = i < 2 ? -1.f : 1.f; hip = c.pel + rot(c.pq, V3{.104f * sx, 0, .2999f * sz}); f = rot(conj(c.pq), c.foot[i] - hip); zt = f.z - .0599f * sz; return std::sqrt(std::max(0.f, f.x * f.x + f.y * f.y - .1915f * .1915f) + zt * zt); };
      V3 up = rot(conj(c.pq), Y); f32 stand = std::max(.6f, up.y); for (u32 i = 0; i < 4; i++) if (!((m.lost >> i) & 1)) { V3 hip, f; f32 zt; if (far_(i, hip, f, zt) > most) { f32 y = std::sqrt(std::max(.01f, most * most + .1915f * .1915f - f.x * f.x - zt * zt)), k = g.f[i].swings ? smooth(.45f, .95f, (g.phase + g.off[i] - std::floor(g.phase + g.off[i]) - be) / (1 - be)) : 1; down = std::max(down, (-f.y - y) / stand * k); } } g.dip += (down - g.dip) * (down > g.dip ? 1 : easeK(10, dt)); c.pel.y -= g.dip;
      for (u32 i = 0; i < 4; i++) if (!((m.lost >> i) & 1) && g.f[i].swings) for (u32 n = 0; n < 3; n++) { V3 hip, f; f32 zt, D = far_(i, hip, f, zt); if (D <= most) break; c.foot[i] = hip + (c.foot[i] - hip) * (most / D * .998f); } }
    f32 wy = clampf(m.lookYaw, -1.1f, 1.1f), wp = m.act == Sniff ? -.9f + .12f * std::sin(m.time * 7) : clampf(m.lookPitch, -.6f, .5f); if (st < .5f) { g.hy.x = toward(g.hy.x, wy, 3 * dt); g.hp.x = toward(g.hp.x, wp, 2.4f * dt); } else { g.hy.step(wy + .06f * noise(m.time * .9f, m.seed + 11), 11, .6f, dt); g.hp.step(wp, 11, .6f, dt); } c.hq = ypr(m.yaw + g.hy.x, m.slack ? -.8f : g.hp.x, st * .08f * noise(m.time * .5f, m.seed + 13));
    c.whipX = clampf(g.wx.step(-m.accel * .03f - lp * .3f, 15, .08f, dt), -.6f, .6f); c.whipZ = clampf(g.wz.step(m.side * .03f, 15, .08f, dt), -.6f, .6f); return out;
}

static f32 under(Ground H, V3 p, V3 F, f32 y) { f32 m = -1e9f; for (i32 k = -1; k <= 1; k++) { f32 d = f32(k) * .19f, h = H(p.x + F.x * d, p.z + F.z * d, y) + std::sqrt(WHEEL * WHEEL - d * d); m = std::max(m, h); } return m; }     // a wheel rides on the highest thing below it
static void mule(Gait& g, const Move& m, f32 dt, Ground H, Ctl& c, bool cheapOne) {
    V3 F = fwd(m.yaw), R = right(m.yaw); f32 h[4]; for (u32 i = 0; i < 4; i++) { V3 p = m.p + R * (i & 1 ? -TRACK : TRACK) + F * (i < 2 ? AXLE : -AXLE); h[i] = (m.lost >> i) & 1 ? H(p.x, p.z, m.p.y) + .1f : cheapOne ? H(p.x, p.z, m.p.y) + WHEEL : under(H, p, F, m.p.y); }
    f32 yr = (h[0] + h[2]) * .5f, yl = (h[1] + h[3]) * .5f, pit = std::atan2((h[0] + h[1] - h[2] - h[3]) * .5f, 2 * AXLE), rol = std::atan2(yl - yr, 2 * TRACK), y = (yr + yl) * .5f; if (g.gy == 0 || !g.ready || cheapOne) { g.gy = y; g.pit.x = pit; g.roll.x = rol; g.pit.v = g.roll.v = 0; g.ready = true; } g.gy += (y - g.gy) * easeK(18, dt);
    f32 vf = dot(m.v, F); if (!cheapOne) { g.pit.step(pit + m.accel * .012f, 17, .5f, dt); g.roll.step(rol + m.side * .01f, 17, .5f, dt); }
    c.pel = {m.p.x, g.gy + .55f - WHEEL, m.p.z}; c.pq = ypr(m.yaw, g.pit.x, g.roll.x); c.cq = c.pq; c.knee[0].x = std::atan2(h[0] - h[2], 2 * AXLE) - g.pit.x; c.knee[1].x = std::atan2(h[1] - h[3], 2 * AXLE) - g.pit.x;
    for (u32 i = 0; i < 4; i++) c.spin[i] = std::fmod(c.spin[i] + (vf + (i & 1 ? 1.f : -1.f) * -m.turn * TRACK) / WHEEL * dt, TAU); f32 ty = m.slack ? c.tY : clampf(m.lookYaw, -2.9f, 2.9f), tp = m.slack ? -.32f : clampf(m.lookPitch, -.35f, .75f); if (m.style < .5f) { c.tY = toward(c.tY, ty, 1.9f * dt); c.tP = toward(c.tP, tp, 1.4f * dt); } else { g.hy.x = c.tY; g.hp.x = c.tP; c.tY = g.hy.step(ty, 7, .6f, dt); c.tP = g.hp.step(tp, 7, .6f, dt); }
    if (!cheapOne) { c.whipX = clampf(g.wx.step(-m.accel * .03f - vf * .025f, 11, .07f, dt), -.5f, .5f); c.whipZ = clampf(g.wz.step(m.side * .02f, 11, .07f, dt), -.5f, .5f); }
}
static void flyer(Gait& g, Type t, const Move& m, f32 dt, Ctl& c) {   // speed and lean belong to the flight itself (robots.cpp); here only what turns
    c.pel = m.p; c.tY = toward(c.tY, clampf(m.lookYaw, -1.4f, 1.4f), 3 * dt); c.tP = toward(c.tP, clampf(m.lookPitch, -1.5f, .4f), 3 * dt); f32 rate = m.slack ? 4.f : t == Type::Bird ? 60.f : 95.f + m.aim * 60; for (u32 i = 0; i < 4; i++) c.spin[i] = std::fmod(c.spin[i] + (i == 1 || i == 2 ? -rate : rate) * dt * (m.act == Crash ? 0.f : 1.f), TAU); (void)g;
}
u32 walk(Gait& g, Type t, const Move& m, f32 dt, Ground H, Ctl& c, Step* steps) {
    if (!g.ready) plant(g, t, m, H); switch (t) { case Type::Hand: return walkHand(g, m, dt, H, c, steps); case Type::Dog: return walkDog(g, m, dt, H, c, steps); case Type::Mule: case Type::Sentry: mule(g, m, dt, H, c, false); return 0; default: flyer(g, t, m, dt, c); return 0; }
}
void cheap(Type t, const Move& m, Ground H, Ctl& c) {
    V3 F = fwd(m.yaw), R = right(m.yaw); f32 sp = len(flat(m.v)); if (t == Type::Mule || t == Type::Sentry) { Gait g; mule(g, m, 1.f / 60, H, c, true); return; } if (t >= Type::Hunter) { Gait g; flyer(g, t, m, 1.f / 60, c); return; }
    bool hand = t == Type::Hand; f32 run = smooth(2, 3, sp), T = hand ? mix(1 - .15f * std::min(sp, 2.f), .5f, run) : mix(.8f, .42f, smooth(.5f, 3, sp)), be = hand ? mix(.62f, .36f, run) : mix(.7f, .45f, smooth(.5f, 3, sp)), ph = m.time / T, gy = 0; ph -= std::floor(ph); f32 half = sp * T * be * .5f, y0 = H(m.p.x, m.p.z, m.p.y); u32 n = hand ? 2 : 4;
    for (u32 i = 0; i < n; i++) { f32 x, z; corner(t, i, x, z); f32 o = hand ? f32(i) * .5f : (i == 1 || i == 2 ? .5f : 0.f), p = ph + o; p -= std::floor(p); f32 k = p < be ? 1 - 2 * p / be : -1 + 2 * (p - be) / (1 - be), up = p < be || sp < .05f ? 0 : std::sin(PI * (p - be) / (1 - be)) * (hand ? .09f : .07f); if (sp < .05f) k = 0; V3 q = m.p + R * x - F * z + F * (half * k); q.y = y0 + (hand ? DEEP : FOOT) + up; c.foot[i] = q; gy += q.y; }
    if (hand) { c.pq = ypr(m.yaw, -sp * .03f, 0); c.cq = ypr(m.yaw, -sp * .055f - m.crouch * .3f, 0); c.hq = ypr(m.yaw + clampf(m.lookYaw, -1.6f, 1.6f), m.slack ? -.6f : m.lookPitch, 0); c.pel = m.p; c.pel.y = y0 + DEEP + .9f - .03f - run * .04f - m.crouch * .3f; f32 a = TAU * ph; V3 ca = chestAt(c); for (u32 i = 0; i < 2; i++) { c.fq[i] = axisAngle(Y, m.yaw); c.knee[i] = F + Y * .12f; V3 p, pole; if (!wantHand(m, 9, i, p, pole, {.1f, 1.2f, -.5f})) { f32 opp = i ? a : a + PI; p = swing(i, .08f + .25f * std::min(1.f, sp) * std::cos(opp), .1f, .4f + run * .8f); pole = {i ? -.32f : .32f, -.35f, 1}; } c.hand[i] = ca + rot(c.cq, p - V3{0, 1.1125f, -.03f}); c.pole[i] = rot(c.cq, pole); } }
    else { c.pel = m.p; c.pel.y = y0 + mix(.53f, .16f, m.crouch); f32 a = H(m.p.x + F.x * .4f, m.p.z + F.z * .4f, m.p.y), b = H(m.p.x - F.x * .4f, m.p.z - F.z * .4f, m.p.y); c.pq = c.cq = ypr(m.yaw, std::atan2(a - b, .8f), 0); c.hq = ypr(m.yaw + clampf(m.lookYaw, -1.1f, 1.1f), m.act == Sniff ? -.9f : m.lookPitch, 0); }
}

// ---- from controls to bones
void solve(Type t, const Ctl& c, const Pose& root, Pose* out) {
    auto B = bones(t); Pose w[MaxBones]; auto child = [&](u32 i, Quat q) { u32 p = (u32)B[i].parent; w[i] = {w[p].p + rot(w[p].q, B[i].o - B[p].o), q}; }; auto local = [&](u32 i, Quat q) { child(i, w[B[i].parent].q * q); };
    w[0] = {c.pel, c.pq};
    if (t == Type::Hand) {
        static const Limb rT = limbRest({0, -.425f, .05f}), rS = limbRest({0, -.425f, -.05f}), rU[2] = {limbRest({-.0065f, -.3149f, -.0241f}), limbRest({.0065f, -.3149f, -.0241f})}, rF[2] = {limbRest({.0345f, -.26f, .0321f}), limbRest({-.0345f, -.26f, .0321f})};
        child(1, nlerp(c.pq, c.cq, .34f)); child(2, nlerp(c.pq, c.cq, .67f)); child(3, c.cq); child(4, nlerp(c.cq, c.hq, .5f)); child(5, c.hq); local(6, axisAngle(X, c.whipX) * axisAngle(Z, c.whipZ)); local(7, {});
        for (u32 s = 0; s < 2; s++) {
            u32 a = s ? 31 : 8, h = s ? 48 : 25; f32 g = s ? -1.f : 1.f; V3 n, hip = w[0].p + rot(c.pq, B[h].o - B[0].o), k = middle(hip, c.foot[s], L1, L2, c.knee[s], 1, n); Quat qt = along(rT, k - hip, n); child(h, nlerp(c.pq, qt, .35f)); child(h + 1, nlerp(c.pq, qt, .72f)); child(h + 2, qt); Quat qs = along(rS, c.foot[s] - k, n); child(h + 3, qs); child(h + 4, nlerp(qs, c.fq[s], .5f)); child(h + 5, c.fq[s]);
            V3 sh = w[3].p + rot(c.cq, B[a + 2].o - B[3].o), e = middle(sh, c.hand[s], A1, A2, c.pole[s], -1, n); Quat qu = along(rU[s], e - sh, n); V3 d = rot(conj(c.cq), norm(e - sh)); f32 ab = clampf(std::atan2(d.x * g, -d.y + .02f), -.15f, 1.4f) * clampf(1.2f - std::abs(d.z)); local(a, axisAngle(Z, ab * g * .8f)); child(a + 1, nlerp(w[a].q, qu, .3f));
            sh = w[a + 1].p + rot(w[a + 1].q, B[a + 2].o - B[a + 1].o); e = middle(sh, c.hand[s], A1, A2, c.pole[s], -1, n); qu = along(rU[s], e - sh, n); child(a + 2, qu); child(a + 3, along(rF[s], c.hand[s] - e, n)); local(a + 4, {}); local(a + 5, {}); local(a + 6, {}); V3 ax{0, 0, -g}; for (u32 f = 0; f < 4; f++) { local(a + 7 + f, axisAngle(ax, c.curl * 1.35f - .05f)); local(a + 12 + f, axisAngle(ax, c.curl * 1.55f)); } local(a + 11, axisAngle(norm(V3{.5f, -.6f * g, -.62f * g}), c.curl * .8f)); local(a + 16, axisAngle(ax, c.curl * .7f));
        }
    } else if (t == Type::Dog) {
        child(1, nlerp(c.pq, c.hq, .45f)); child(2, c.hq); local(3, axisAngle(X, c.whipX) * axisAngle(Z, c.whipZ)); local(4, {}); constexpr f32 l1 = .285f, l2 = .3187f, dL = .1915f;
        for (u32 i = 0; i < 4; i++) { u32 h = 5 + i * 3; f32 sx = i & 1 ? -1.f : 1.f, sz = i < 2 ? -1.f : 1.f; V3 hip = w[0].p + rot(c.pq, B[h].o - B[0].o), f = rot(conj(c.pq), c.foot[i] - hip); f32 d = dL * sx, r = std::sqrt(std::max(.0036f, f.x * f.x + f.y * f.y - d * d)), phi = wrapAngle(std::atan2(f.y, f.x) - std::atan2(-r, d)), zt = f.z - .0599f * sz; f32 D = clampf(std::hypot(r, zt), .1f, (l1 + l2) * .998f), ga = std::atan2(zt, r), b = std::acos(clampf((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), ak = ga - b * sz, ku = l1 * std::sin(ak), kw = l1 * std::cos(ak), as = std::atan2(D * std::sin(ga) - ku, D * std::cos(ga) - kw), a0 = std::atan2(.0947f, .3043f) * sz; Quat qh = c.pq * axisAngle(Z, phi); child(h, qh); child(h + 1, qh * axisAngle(X, -ak)); child(h + 2, qh * axisAngle(X, -(as - a0))); }
    } else if (t == Type::Mule || t == Type::Sentry) { local(1, axisAngle(X, c.knee[0].x)); local(2, axisAngle(X, c.knee[1].x)); for (u32 i = 0; i < 4; i++) local(3 + i, axisAngle(X, -c.spin[i])); local(7, axisAngle(Y, c.tY)); local(8, axisAngle(X, c.tP)); local(9, axisAngle(X, c.whipX) * axisAngle(Z, c.whipZ)); }
    else if (t == Type::Bird) { local(1, yawPitchRoll(c.tY, c.tP)); local(2, axisAngle(Z, c.spin[0])); local(3, {}); local(4, {}); }
    else { u32 k = 1; if (t == Type::Hunter) local(k++, yawPitchRoll(c.tY, c.tP)); for (u32 i = 0; i < 4; i++) local(k + i, axisAngle(Y, c.spin[i])); }
    Pose in = inverse(root); for (u32 i = 0; i < B.size(); i++) { Pose p = in * w[i]; out[i] = {p.p - rot(p.q, B[i].o), p.q}; }
}
Ctl blend(const Ctl& a, const Ctl& b, f32 t) {
    Ctl c; c.pel = mix(a.pel, b.pel, t); c.pq = nlerp(a.pq, b.pq, t); c.cq = nlerp(a.cq, b.cq, t); c.hq = nlerp(a.hq, b.hq, t); for (u32 i = 0; i < 4; i++) { c.foot[i] = mix(a.foot[i], b.foot[i], t); c.spin[i] = a.spin[i] + wrapAngle(b.spin[i] - a.spin[i]) * t; } for (u32 i = 0; i < 2; i++) { c.knee[i] = mix(a.knee[i], b.knee[i], t); c.hand[i] = mix(a.hand[i], b.hand[i], t); c.pole[i] = mix(a.pole[i], b.pole[i], t); c.fq[i] = nlerp(a.fq[i], b.fq[i], t); }
    c.tY = mix(a.tY, b.tY, t); c.tP = mix(a.tP, b.tP, t); c.whipX = mix(a.whipX, b.whipX, t); c.whipZ = mix(a.whipZ, b.whipZ, t); c.curl = mix(a.curl, b.curl, t); return c;
}

// ---- falling: a chain of balls and sticks takes over. Hand: 0 hips 1 neck 2 head 3,4 shoulders 5,6 elbows 7,8 hands 9,10 hip joints 11,12 knees 13,14 ankles. Dog: 0..3 body corners 4 back 5 head 6..9 knees 10..13 feet
struct Stick { u8 a, b; f32 lo, hi; }; static const f32 RAD_H[15] = {.13f, .15f, .13f, .14f, .14f, .05f, .05f, .06f, .06f, .11f, .11f, .065f, .065f, .06f, .06f}, RAD_D[15] = {.09f, .09f, .09f, .09f, .05f, .08f, .05f, .05f, .05f, .05f, .034f, .034f, .034f, .034f, 0};
static const V3 REST_H[15] = {{0, 1, .01f}, {0, 1.42f, 0}, {0, 1.72f, -.02f}, {.2391f, 1.4325f, .0095f}, {-.2391f, 1.4325f, .0095f}, {.2326f, 1.1176f, -.0146f}, {-.2326f, 1.1176f, -.0146f}, {.2671f, .8576f, .0175f}, {-.2671f, .8576f, .0175f}, {.11f, .9125f, .02f}, {-.11f, .9125f, .02f}, {.11f, .4875f, .07f}, {-.11f, .4875f, .07f}, {.11f, .0625f, .02f}, {-.11f, .0625f, .02f}};
static const V3 REST_D[14] = {{.1878f, .62f, -.36f}, {-.1878f, .62f, -.36f}, {.1878f, .62f, .36f}, {-.1878f, .62f, .36f}, {0, .8f, 0}, {0, .77f, -.5f}, {.2881f, .335f, -.36f}, {-.2881f, .335f, -.36f}, {.2881f, .335f, .36f}, {-.2881f, .335f, .36f}, {.2955f, .034f, -.45f}, {-.2955f, .034f, -.45f}, {.2955f, .034f, .45f}, {-.2955f, .034f, .45f}};
struct Sticks { Stick s[48]; u32 n = 0; void add(const V3* r, u32 a, u32 b, f32 lo = 1, f32 hi = 1) { f32 d = dist(r[a], r[b]); s[n++] = {u8(a), u8(b), d * lo, d * hi}; } };
static const Sticks& sticks(Type t) {
    static const Sticks h = [] { Sticks k; const u8 p[][2] = {{0, 1}, {0, 3}, {0, 4}, {1, 3}, {1, 4}, {3, 4}, {9, 10}, {0, 9}, {0, 10}, {3, 9}, {4, 10}, {3, 10}, {4, 9}, {1, 9}, {1, 10}, {1, 2}}; for (auto& q : p) k.add(REST_H, q[0], q[1]); for (u32 i = 0; i < 2; i++) { k.add(REST_H, 9 + i, 11 + i); k.add(REST_H, 11 + i, 13 + i); k.s[k.n++] = {u8(9 + i), u8(13 + i), .34f, .85f}; k.add(REST_H, 3 + i, 5 + i); k.add(REST_H, 5 + i, 7 + i); k.s[k.n++] = {u8(3 + i), u8(7 + i), .24f, .57f}; k.s[k.n++] = {2, u8(3 + i), .24f, .5f}; } k.s[k.n++] = {11, 12, .14f, 2}; return k; }();
    static const Sticks d = [] { Sticks k; for (u32 a = 0; a < 5; a++) for (u32 b = a + 1; b < 5; b++) k.add(REST_D, a, b); for (u32 b = 0; b < 5; b++) k.add(REST_D, 5, b, .8f, 1.1f); for (u32 i = 0; i < 4; i++) { k.add(REST_D, i, 6 + i); k.add(REST_D, 6 + i, 10 + i); k.s[k.n++] = {u8(i), u8(10 + i), .2f, .6f}; k.s[k.n++] = {u8(i ^ 1), u8(6 + i), .42f, .75f}; } return k; }(); return t == Type::Hand ? h : d;
}
void fall(Doll& d, Type t, const Ctl& c, V3 v, V3 kick) {
    d.t = d.rest = 0; d.hits = 0; u32 n = t == Type::Hand ? 15 : 14; Pose root{}, B[MaxBones]; solve(t, c, root, B); const V3* r = t == Type::Hand ? REST_H : REST_D; static const u8 hb[15] = {0, 3, 5, 10, 33, 11, 34, 14, 37, 27, 50, 28, 51, 30, 53}, db[14] = {0, 0, 0, 0, 0, 2, 7, 10, 13, 16, 7, 10, 13, 16}; f32 low = 1e9f, hd = 1.f / 120;
    for (u32 i = 0; i < n; i++) { d.p[i] = B[t == Type::Hand ? hb[i] : db[i]] * r[i]; low = std::min(low, d.p[i].y); } for (u32 i = 0; i < n; i++) { f32 u = clampf((d.p[i].y - low) / (t == Type::Hand ? 1.4f : .7f), 0, 1.2f); d.o[i] = d.p[i] - (v + kick * u) * hd; }
}
bool tumble(Doll& d, Type t, f32 dt, Ground H, f32& thud) {
    const Sticks& S = sticks(t); bool hand = t == Type::Hand; u32 n = hand ? 15 : 14; const f32* rad = hand ? RAD_H : RAD_D; f32 h = 1.f / 120, fast = 0; thud = 0; d.t += dt; u32 loops = std::max(1u, (u32)(dt * 120 + .5f));
    for (u32 q = 0; q < loops; q++) {
        for (u32 i = 0; i < n; i++) { V3 v = (d.p[i] - d.o[i]) * .9995f; if (f32 l = len(v); l > 25 * h) v *= 25 * h / l; d.o[i] = d.p[i]; d.p[i] += v; d.p[i].y -= 9.81f * h * h; }
        for (u32 it = 0; it < 6; it++) {
            for (u32 k = 0; k < S.n; k++) { const Stick& s = S.s[k]; V3 e = d.p[s.b] - d.p[s.a]; f32 l = std::max(1e-5f, len(e)), w = l < s.lo ? s.lo : l > s.hi ? s.hi : 0; if (w == 0) continue; V3 m = e * ((l - w) / l * .5f); d.p[s.a] += m; d.p[s.b] -= m; }
            if (it & 1) continue; for (u32 i = 0; i < n; i++) { V3& p = d.p[i]; f32 g = H(p.x, p.z, p.y) + rad[i]; if (p.y >= g) continue; V3& o = d.o[i]; f32 deep = g - p.y, vy = (o.y - p.y) / h; p.y = g; if (vy > 1.4f && it == 0) thud = std::max(thud, clampf(vy / 5)); f32 f = clampf(.35f + deep * 20, 0, .8f); o.x += (p.x - o.x) * f; o.z += (p.z - o.z) * f; o.y = p.y; }
        }
    }
    for (u32 i = 0; i < n; i++) fast = std::max(fast, len2(d.p[i] - d.o[i]) / (h * h)); d.rest = fast < .08f ? d.rest + dt : 0; return d.rest > .35f || d.t > 4.5f;
}
void lie(const Doll& d, Type t, Ctl& c) {
    if (t == Type::Hand) {
        V3 mid = (d.p[9] + d.p[10]) * .5f, x = norm(d.p[9] - d.p[10], X), y = norm(d.p[1] - mid, Y); y = norm(y - x * dot(x, y), Y); c.pq = fromAxes(x, y, cross(x, y)); c.pel = mid - rot(c.pq, V3{0, -.0875f, .01f}); x = norm(d.p[3] - d.p[4], X); V3 y2 = norm(d.p[1] - d.p[0], y); y2 = norm(y2 - x * dot(x, y2), Y); c.cq = fromAxes(x, y2, cross(x, y2)); V3 up = norm(d.p[2] - d.p[1], y2); c.hq = norm(fromTo(rot(c.cq, Y), up) * c.cq);
        for (u32 i = 0; i < 2; i++) { c.foot[i] = d.p[13 + i]; V3 ha = (d.p[9 + i] + d.p[13 + i]) * .5f; c.knee[i] = norm(d.p[11 + i] - ha + rot(c.pq, V3{0, 0, -.05f}), rot(c.pq, V3{0, 0, -1})); V3 sh = norm(d.p[13 + i] - d.p[11 + i], {0, -1, 0}); c.fq[i] = norm(fromTo(rot(c.pq, V3{0, -1, 0}), sh) * c.pq); c.hand[i] = d.p[7 + i]; c.pole[i] = norm(d.p[5 + i] - (d.p[3 + i] + d.p[7 + i]) * .5f + rot(c.cq, V3{0, 0, .04f}), rot(c.cq, Z)); }
    } else { V3 x = norm(d.p[0] + d.p[2] - d.p[1] - d.p[3], X), z = norm(d.p[2] + d.p[3] - d.p[0] - d.p[1], Z); z = norm(z - x * dot(x, z), Z); c.pq = c.cq = fromAxes(x, cross(z, x), z); c.pel = (d.p[0] + d.p[1] + d.p[2] + d.p[3]) * .25f; c.hq = c.pq; for (u32 i = 0; i < 4; i++) c.foot[i] = d.p[10 + i]; }
}
Pose eye(Type t, const Ctl& c) {
    switch (t) { case Type::Hand: { V3 n = chestAt(c) + rot(c.cq, V3{0, .3285f, .0303f}); return {n + rot(nlerp(c.cq, c.hq, .5f), V3{0, .1996f, -.0276f}) + rot(c.hq, V3{0, .07f, -.11f}), c.hq}; } case Type::Dog: return {c.pel + rot(c.pq, V3{0, .14f, -.5f}) + rot(c.hq, V3{0, .01f, -.11f}), c.hq}; case Type::Mule: case Type::Sentry: { Quat q = c.pq * axisAngle(Y, c.tY) * axisAngle(X, c.tP); return {c.pel + rot(c.pq, V3{.085f, .64f, .4f}) + rot(q, V3{-.115f, .07f, -.13f}), q}; } case Type::Bird: return {c.pel + rot(c.pq, V3{0, -.3f, -.55f}), c.pq * yawPitchRoll(c.tY, c.tP)}; default: return {c.pel + rot(c.pq, V3{0, -.04f, -.16f}), c.pq * yawPitchRoll(c.tY, c.tP)}; }
}
V3 muzzle(Type t, const Ctl& c) { if (t == Type::Mule || t == Type::Sentry) { Quat q = c.pq * axisAngle(Y, c.tY) * axisAngle(X, c.tP); return c.pel + rot(c.pq, V3{.085f, .64f, .4f}) + rot(q, V3{0, 0, -.76f}); } if (t == Type::Hand) return c.hand[0] + rot(c.hq, V3{0, .06f, -.55f}); return c.pel; }
V3 button(Type t, const Ctl& c) { return t == Type::Hand ? chestAt(c) + rot(c.cq, V3{.05f, .24f, .30f}) : c.pel + rot(c.pq, V3{0, .24f, .2f}); }
void selfTest(Type t, const Ctl& c, f32& gap) { Pose p[MaxBones]; solve(t, c, {}, p); auto B = bones(t); gap = 0; for (u32 i = 0; i < B.size(); i++) { if (B[i].parent >= 0) gap = std::max(gap, dist(p[i] * B[i].o, p[B[i].parent] * B[i].o)); if (t == Type::Hand && (i == 30 || i == 53)) gap = std::max(gap, dist(p[i] * B[i].o, c.foot[i == 53])); if (t == Type::Dog && i > 5 && (i - 5) % 3 == 2) { u32 k = (i - 7) / 3; f32 sx = k & 1 ? -1.f : 1.f, sz = k < 2 ? -1.f : 1.f; gap = std::max(gap, dist(p[i] * (B[i].o + V3{.0074f * sx, -.3043f, .0947f * sz}), c.foot[k])); } } }
}
