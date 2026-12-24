// Sights: the line the eye looks along, what stands on the rail for it, the dot in its little window, the round picture of a telescope. hold.cpp lays the gun so that the line of the sight is the line of the eye; here is where that line lies on every gun.
#include "parts.h"
#include "../post/post.h"
#include "../ui/ui.h"
#include <algorithm>
namespace player {
Sighting Si; static draw::Obj part_, end_; static u32 partIs, endIs; static bool window_;
// Notch and post: the eye's line goes through the post. Over a flat old breech the head comes up a finger, so that the post stands free above the notch: on the very line of both the breech hid them, and he aimed with nothing
static bool oldStock(std::string_view n) { return n.ends_with("/bolt") || n.ends_with("/lever") || n.ends_with("/pump"); }
Pose ironLine(std::string_view model, Pose rear, V3 front) { if (oldStock(model)) rear.p.y += .0065f; if (dist(front, rear.p) > .09f) rear.q = fromTo({0, 0, -1}, norm(front - rear.p)); return rear; }
// What is looked through: a sight that the gun was built with, or one that stands on its rail. Gun space: -Z to the muzzle.
void sightOf(const guns::Spec* s, u32 model, u8 fitted, u8 muzzle, bool hand) {
    Si = {}; Si.line = {{0, hand ? .045f : .085f, hand ? .02f : -.02f}, {}}; Si.relief = hand ? .46f : .22f; if (!model) return; const auto& m = res::get(model); auto* at = m.point("sight"); if (!at) at = m.point("eye"); if (at) Si.line = at->at; if (!s) return;
    const auto& all = guns::sights(); u8 k = all[std::min<size_t>(fitted, all.size() - 1)].kind; bool own = fitted == s->sight; struct Lens { const char* gun; V3 at; f32 r; }; static const Lens lenses[] = {{"m4", {0, .118f, -.139f}, .0132f}, {"hush", {0, .118f, -.098f}, .0112f}, {"dshot", {0, .073f, -.138f}, .0130f}};
    for (auto& l : lenses) if (s->key == l.gun && (own || k == 0)) { k = 1; own = true; Si.lens = l.at; Si.lensR = l.r; }                                                          // these have a dot of their own and nothing else
    auto* rail = m.point("rail"); V3 r = rail ? rail->at.p : Si.line.p - V3{0, .034f, 0}; if (k > 0 && !own) {
        const char* name = k == 1 ? "kit/part_dot" : k == 2 ? "kit/part_scope4" : "kit/part_thermo"; Si.partModel = res::model(name); Si.part = {r, {}}; Si.line = {r + (k == 1 ? V3{0, .034f, .02f} : k == 2 ? V3{0, .040f, .113f} : V3{0, .035f, .078f}), {}}; if (k == 1) { Si.lens = r + V3{0, .034f, -.02f}; Si.lensR = .0133f; } }
    else if (auto* f = m.point("front"); k == 0) {
        struct Iron { const char* gun; V3 rear, front; }; static const Iron irons[] = {{"auto12", {0, .1370f, -.208f}, {0, .1395f, -.433f}}, {"pipe", {-.062f, .1240f, .077f}, {-.062f, .1240f, -.403f}}, {"oneshot", {0, .1295f, .085f}, {0, .1340f, -.330f}}, {"belt", {.003f, .1480f, -.138f}, {0, .1480f, -.650f}}};   // measured on the models where their points missed the notch
        V3 fr = f ? f->at.p : Si.line.p; for (auto& i : irons) if (s->key == i.gun) { Si.line.p = i.rear; fr = i.front; } if (f || dist(fr, Si.line.p) > .09f) { Si.bead = fr; Si.beaded = dist(fr, Si.line.p) > .07f; } Si.line = ironLine(m.name, Si.line, fr); }                                  // notch and post: the line goes through both, whatever the barrel does
    Si.kind = k; Si.tube = k >= 2; if (!hand) { // where the eye stands behind the grip (every gun's origin lies in the web of the firing hand): close behind a dot, so that its ring is wide; a hand further back over a straight old stock, so that the breech is small and low and the notch stands free
        std::string_view n = m.name; bool stock = oldStock(n); f32 eye = Si.tube ? .10f : n.ends_with("/pipe") || n.ends_with("/oneshot") ? .26f : stock ? .165f : k == 1 || n.ends_with("/xbow") ? .070f : .125f; Si.relief = clampf(eye - Si.line.p.z, .09f, .56f); }
    if (muzzle && muzzle != s->muzzle && muzzle < guns::muzzles().size()) { std::string_view w = guns::muzzles()[muzzle].key; const char* n = w == "can" ? "kit/part_can" : w == "brake" ? "kit/part_brake" : w == "choke" ? "kit/part_choke" : nullptr; if (auto* e = m.point("muzzle"); n && e) { Si.endModel = res::model(n); Si.end = e->at; } }
}
// 0..1: the eye is at a telescope. Then the picture is what its tube shows, the camera goes with the barrel, and the cross stands in the middle of the picture, which is where the round goes
f32 throughGlass() { return Si.tube && Vw.k < .5f && !S.inCar && !S.dead ? smooth(.80f, .97f, S.aiming) * (1 - smooth(.02f, .2f, W_.low)) : 0; }
static void bead() {   // iron sights on a television: the post is a few pixels of black on a dark wood. As on many a hunting rifle a drop of bright paint sits on it, never smaller than one can see from the sofa
    if (!Si.beaded || Si.kind != 0 || !W_.seen || Vw.k > .5f || S.inCar || S.dead) return; V3 c = W_.in * Si.bead; f32 on = smooth(.75f, .96f, S.aiming) * (1 - smooth(.02f, .2f, W_.low)); if (c.z > -.1f || on < .02f) return;
    f32 px = 540 / std::tan(draw::camera().fovY * .5f), r = clampf(.0011f / -c.z * px, 3.3f, 5.5f); V2 at{960 + c.x / -c.z * px, 540 - c.y / -c.z * px}; ui::rect({at.x - r - 1.4f, at.y - r - 1.4f, 2 * r + 2.8f, 2 * r + 2.8f}, {.02f, .02f, .02f, .55f * on}, r + 1.4f); ui::rect({at.x - r, at.y - r, 2 * r, 2 * r}, {1, .36f, .07f, on}, r);
}
static void dot() {   // the dot hangs far away on the line of the barrel: it is seen where that line goes through the window, wherever the eye is
    bead(); if (Si.lensR <= 0 || !W_.seen || Vw.k > .5f || S.inCar || S.dead) return; Pose g = W_.in; V3 d = rot(g.q * Si.line.q, {0, 0, -1}), c = g * Si.lens; if (d.z > -.2f || c.z > -.06f) return;
    V3 h = d * (c.z / d.z); f32 on = 1 - smooth(.84f, 1, std::hypot(h.x - c.x, h.y - c.y) / Si.lensR); if (on <= .01f) return; f32 px = 540 / std::tan(draw::camera().fovY * .5f), r = std::max(2.3f, .00075f * px); V2 at{960 + d.x / -d.z * px, 540 - d.y / -d.z * px};
    ui::rect({at.x - r * 2.6f, at.y - r * 2.6f, r * 5.2f, r * 5.2f}, {1, .06f, .03f, .16f * on}, r * 2.6f); ui::rect({at.x - r, at.y - r, r * 2, r * 2}, {1, .13f, .08f, on}, r);
}
void sightStart() { if (part_) draw::drop(part_); if (end_) draw::drop(end_); part_ = end_ = {}; partIs = endIs = 0; ui::onDraw(dot); }
void sightShow(const Pose& gun, bool on) {   // once a picture, after the gun
    auto hang = [&](draw::Obj& o, u32& is, u32 want, const Pose& at) { if (want != is) { if (o) draw::drop(o); o = want ? draw::add(want, gun * at) : draw::Obj{}; is = want; } if (!o) return; draw::show(o, on); if (on) draw::move(o, gun * at); }; hang(part_, partIs, Si.partModel, Si.part); hang(end_, endIs, Si.endModel, Si.end);
    auto& l = post::look(); f32 g = throughGlass(); if (g > .002f) { window_ = true; l.glass = g; l.glassKind = Si.kind == 3 ? 1 : Si.kind == 4 ? 2 : 0; l.scope = {.5f, .5f, .43f, .012f}; l.heat = Si.kind == 4 ? smooth(.4f, .9f, g) : 0; l.lines = Si.kind == 4 ? 320.f : 480.f; l.nearSoft = 0; const auto& q = W_.sp; l.eyeOff = {clampf(q[0].x * 6 + q[4].x * 2.2f, -.2f, .2f), clampf(-q[1].x * 6 - q[3].x * 2.2f, -.2f, .2f)}; }
    else { l.nearSoft = Si.relief > .3f ? .14f : .32f; /* soft, but still a gun: an eye of a few millimetres, not a wide open lens; a pistol at arm's length lies nearly in the focus */ if (window_) { window_ = false; l.glass = 0; l.scope = {}; l.heat = 0; l.lines = 480; l.eyeOff = {}; } }
}
}
