// The picture of the machines: bones or moving pieces of the cooked models; until a model is there, plain boxes of the right size. Lamps on them say who drives: green loop, white WARDEN, blue a person, amber asks, dark lost.
#include "unit.h"
#include "../core/jobs.h"
#include "../core/nearest.h"
#include "../fx/fx.h"
#include "../land/land.h"
#include "../player/player.h"
namespace robots {
struct Look { draw::Obj obj; std::vector<draw::Obj> boxes; res::ModelId model = 0; draw::Obj arm; u8 kit = 0; bool armOn = true, on = true; bool skinned = false; std::vector<i8> map; std::vector<M34> skin; Pose bones[body::MaxBones]; Pose root; bool shown = true, fresh = true; };
static std::vector<Look> looks; static draw::Obj rack_; static draw::Lamp small[10], beam[6]; static bool lampsMade = false; static bool isSmall[10], isBeam[6];
void showReset() { if (rack_) draw::drop(rack_); rack_ = {}; for (auto& l : looks) { if (l.obj) draw::drop(l.obj); if (l.arm) draw::drop(l.arm); for (auto o : l.boxes) if (o) draw::drop(o); } looks.clear(); }
static const char* MODEL[] = {"robot/hand", "robot/dog", "robot/mule", "robot/sentry", "robot/hunter", "robot/thread", "robot/bird", "robot/hornet"};
static const char* WEAPON[] = {"", "gun/m4", "robot/pod", "robot/tube", "" /* the sentry's gun is part of it */, ""};
static Pose weaponAt(Type t, const body::Ctl& c) { if (t == Type::Hand) return {c.hand[0] + rot(c.gq, V3{0, .035f, -.055f}), c.gq}; if (t == Type::Hunter) return body::pod(c); return {c.pel + rot(c.pq, V3{.07f, .235f, -.02f}), c.pq}; }     // in the hands, under the belly, on the back
static void arm(u32 i) { Look& l = looks[i]; u8 k = ms[i].kit; if (l.kit == k) return; l.kit = k; if (l.arm) draw::drop(l.arm); l.arm = {}; if (*WEAPON[k]) if (auto md = res::model(WEAPON[k])) { l.arm = draw::add(md, {ms[i].p, ms[i].q}); l.armOn = true; } }     // main thread
static void make(u32 i) {
    Look& l = looks[i]; Type t = ms[i].type; auto B = body::bones(t); l.model = res::model(MODEL[(u32)t]); if (!l.model && t == Type::Sentry) l.model = res::model("robot/mule");
    if (l.model) { const res::Model& M = res::get(l.model); l.skinned = !M.bones.empty(); auto idx = [&](std::string_view n) { for (u32 k = 0; k < B.size(); k++) if (n == B[k].name) return (i32)k; return -1; };
        if (l.skinned) { l.map.resize(M.bones.size()); for (u32 k = 0; k < M.bones.size(); k++) { i32 b = idx(M.bones[k].name), p = M.bones[k].parent; l.map[k] = (i8)(b >= 0 ? b : p >= 0 && (u32)p < k ? l.map[(u32)p] : 0); } l.skin.resize(M.bones.size()); } else { l.map.resize(M.pieces.size()); for (u32 k = 0; k < M.pieces.size(); k++) { i32 b = idx(M.pieces[k].name), p = M.pieces[k].parent; l.map[k] = (i8)(b >= 0 ? b : p >= 0 && (u32)p < k ? l.map[(u32)p] : 0); } }
        l.obj = draw::add(l.model, {ms[i].p, ms[i].q}); static const V4 paint[] = {{1, 1, 1, 0}, {.72f, .76f, .62f, .5f}, {1.05f, 1.05f, 1.02f, .4f}, {.8f, .82f, .85f, .5f}, {.9f, .82f, .66f, .5f}}; draw::look(l.obj, paint[(hash32(i * 7 + W.seed)) % 5], 0, .3f + .4f * f32(hash32(i) % 100) * .01f, .5f);
    } else if (auto bm = res::model("box")) for (u32 k = 0; k < B.size(); k++) { V3 s = B[k].hi - B[k].lo; l.boxes.push_back(s.x > 0 ? draw::add(bm, {ms[i].p, {}}, s) : draw::Obj{}); }
}
static Pose limbNow(const Look& l, u32 k) { Pose p = l.root * l.bones[l.map[k]]; return l.skinned ? p : p * res::get(l.model).pieces[k].rest; }   // body::solve() goes from the model at rest to where it is now
u32 limbAt(Id id, V3 at_) {
    u32 i = at(id); if (i >= looks.size() || !looks[i].obj || !isPlace(at_)) return NONE; auto& l = looks[i]; auto B = body::bones(ms[i].type); auto& M = res::get(l.model); u32 best = NONE; f32 least = .16f;
    for (u32 k = 0; k < l.map.size() && k < 250; k++) { V3 lo, hi, a; if (l.skinned) { auto& b = B[(size_t)l.map[k]]; lo = b.o + b.lo; hi = b.o + b.hi; if (!(hi.x > lo.x)) continue; a = inverse(l.root * l.bones[l.map[k]]) * at_; } else { lo = M.pieces[k].box.lo; hi = M.pieces[k].box.hi; a = inverse(limbNow(l, k)) * at_; } f32 d2 = 0; for (int q = 0; q < 3; q++) d2 += sq(std::max({lo[q] - a[q], a[q] - hi[q], 0.f})); f32 d = std::sqrt(d2) + .01f * len(hi - lo); if (d < least) { least = d; best = k; } } return best;
}
u32 drawnAs(Id id, u32 limb, Pose& frame, bool& skinned) { u32 i = at(id); if (i >= looks.size() || !looks[i].obj || limb >= looks[i].map.size()) return 0; frame = limbNow(looks[i], limb); skinned = looks[i].skinned; return looks[i].obj.id; }
static f32 part_; static V3 camAt;
void show(f32 part) {
    if (ms.empty()) return; if (looks.size() != ms.size()) { showReset(); looks.resize(ms.size()); for (u32 i = 0; i < ms.size(); i++) make(i); if (auto md = res::model("robot/nest"); md && LEVELS[(u32)W.hard & 3].count[(u32)Type::Hornet]) { V3 a = nest(0), b = nest(7); V3 p = (a + b) * .5f; p.y = land::height(p.x, p.z); rack_ = draw::add(md, {p, axisAngle({0, 1, 0}, nestYaw())}); } } for (u32 i = 0; i < ms.size(); i++) { arm(i); Look& l = looks[i]; bool on = !us[i].blast_; if (l.obj && on != l.on) { l.on = on; draw::show(l.obj, on); } } part_ = part; camAt = draw::camera().at.p;
    jobs::each((u32)ms.size(), 4, [](u32 a, u32 b) { for (u32 i = a; i < b; i++) {
        const Machine& m = ms[i]; const Unit& u = us[i]; Look& l = looks[i]; body::Ctl c = body::blend(u.was, u.now, part_); f32 d2 = dist2(m.p, camAt); if (!flies(m.type) && !u.near_ && u.fall == Fall::No) { body::Move mv = u.mv; mv.p = m.p - m.v * (W.dt * (1 - part_)); body::cheap(m.type, mv, groundAt, c); } if (d2 > 700 * 700 && m.type != Type::Bird && (i32)l.fresh == 0 && (hash32(i) & 3) != 0) { }
        Pose root{c.pel, m.q}; if (!flies(m.type)) { root.p = mix(m.p - m.v * W.dt, m.p, part_); root.q = axisAngle({0, 1, 0}, m.yaw); } else root.q = c.pq; body::solve(m.type, c, root, l.bones); l.root = root;
        if (l.obj) { if (l.fresh) draw::jump(l.obj, root); else draw::move(l.obj, root); if (l.skinned) { for (size_t k = 0; k < l.map.size(); k++) l.skin[k] = toM34(l.bones[l.map[k]]); draw::skin(l.obj, l.skin); } else { const auto& P = res::get(l.model).pieces; for (size_t k = 0; k < l.map.size(); k++) draw::piece(l.obj, (u32)k, l.bones[l.map[k]] * P[k].rest); } }
        else if (l.on) { auto B = body::bones(m.type); for (size_t k = 0; k < l.boxes.size(); k++) if (l.boxes[k]) { Pose p = l.bones[k]; p.p = p * (B[k].o + (B[k].lo + B[k].hi) * .5f); draw::move(l.boxes[k], root * p); } } if (l.arm) { Pose w = weaponAt(m.type, c); if (l.fresh) draw::jump(l.arm, w); else draw::move(l.arm, w); } l.fresh = false; } });
    // lamps: the nearest few
    Nearest<u32, 10> near_; for (u32 i = 0; i < ms.size(); i++) { f32 d = dist2(ms[i].p, camAt); if (!(d <= 90 * 90 || (ms[i].warns && d < 200 * 200)) || (ms[i].type == Type::Hornet && us[i].stage == 0) || !isPlace(ms[i].eye) || ms[i].does == Does::Out || ms[i].drive == Drive::Lost) continue; near_.add(d, i); } const auto& best = near_.at; const u32 n = near_.n;
    bool dark = W.sunLux < 400; u32 b = 0; for (u32 k = 0; k < 10; k++) {
        draw::Light L; if (k < n) { const Machine& m = ms[best[k].v]; V3 col = m.warns ? V3{1.6f, .012f, .006f} : m.raised ? V3{1, .55f, .08f} : m.drive == Drive::Rider || m.drive == Drive::Player ? V3{.15f, .4f, 1} : m.drive == Drive::Warden ? V3{1, .95f, .85f} : V3{.1f, 1, .25f}; f32 blink = m.warns ? (std::fmod(W.time, m.type == Type::Hornet ? .16 : .26) < (m.type == Type::Hornet ? .08 : .13) ? 5.f : .1f) : m.raised ? (std::fmod(W.time, .8) < .4 ? 1.f : .15f) : 1; L.p = m.type == Type::Hornet ? m.p + rot(m.q, V3{0, -.07f, -.05f}) : m.eye + rot(m.q, V3{0, .10f, -.06f}); L.range = m.warns ? 6.f : 3.f; L.color = col * (.35f * blink); L.radius = m.warns ? .04f : .01f; /* a small bright point turns white in the eye: the warning has to stay red */ L.fog = .4f; } if (!isSmall[k] && k < n) { small[k] = draw::lamp(L); isSmall[k] = true; } else if (isSmall[k]) { if (k >= n) L.color = {}; draw::set(small[k], L); }
        if (k < n && dark && b < 6) { const Machine& m = ms[best[k].v]; if (m.type == Type::Hornet) continue; /* only its red lamp */ if (m.does == Does::Go || m.does == Does::Look || m.does == Does::Hunt || m.does == Does::Guard) { draw::Light H; H.p = m.eye; H.dir = m.look; H.range = 34; H.color = (m.warns ? V3{1, .25f, .2f} * 260.f : V3{1, .96f, .88f} * 900.f) /* before it attacks its light turns red as well */; H.cosOut = .90f; H.cosIn = .97f; H.radius = .02f; H.shadow = b < 2; if (!isBeam[b]) { beam[b] = draw::lamp(H); isBeam[b] = true; } else draw::set(beam[b], H); b++; } } }
    for (; b < 6; b++) if (isBeam[b]) { draw::Light H; H.color = {}; draw::set(beam[b], H); } (void)lampsMade;
}
}
