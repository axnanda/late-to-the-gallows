// "Steady hand": what a thumb needs that a mouse does not. While a gun is up and somebody is under the sight, the stick turns more slowly there, and while a stick is being used the sight goes a part of the way with him when he moves. It never turns by itself, never finds anybody who is hidden, and never counts for a mouse. (Options, Hands.)
#include "parts.h"
#include "../mind/mind.h"
#include "../robots/robots.h"
#include "../ui/ui.h"
namespace player {
namespace {
struct Under { Id who; V3 at; f32 yaw = 0, pitch = 0, wait = 0, k = 0; bool fresh = true; } U;
f32 yawOf(V3 d) { return std::atan2(-d.x, -d.z); }
f32 pitchOf(V3 d) { return std::atan2(d.y, std::max(1e-3f, len(flat(d)))); }
bool middleOf(Id who, V3& at, f32& half) {
    if (kindOf(who) == Kind::Person) { auto* m = mind::man(who); if (!m || !m->alive || m->down || m->inside || m->doing == mind::Do::GiveUp) return false; at = m->p + V3{0, m->stance < 1 ? mix(1.25f, .8f, m->stance) : .3f, 0}; half = .34f; return true; }
    auto* m = robots::find(who); if (!m || m->drive == robots::Drive::Off || m->does == robots::Does::Out || m->does == robots::Does::Rack) return false; at = m->eye; if (len2(at) < 1) at = m->p; if (m->type == robots::Type::Hand) at = m->p + V3{0, 1.1f, 0}; half = m->type == robots::Type::Hunter || m->type == robots::Type::Thread ? .3f : .42f; return true;
}
}
f32 steadyShare(f32 off, f32 size) { return 1 - smooth(size, size * 2.6f, off); }   // 1 on him, 0 from two and a half of his widths on
void steadyStart() { U = {}; }
V2 steady(V2 look, f32 dt) {
    if (!ui::settings().assist || !C.padLast || !gunOut() || S.inCar || S.held || S.down) { U.who = {}; U.k = 0; return look; }
    V3 e = Vw.k > .5f ? Vw.cam.p : eyes().p, f = rot(yawPitchRoll(S.yaw, S.pitch, 0), {0, 0, -1}); f32 z = std::max(1.f, zoomNow()), most = 55 + 35 * std::min(z, 4.f);
    auto size = [&](f32 half, f32 d) { return half / std::max(1.f, d) + .013f / z; };
    if ((U.wait -= dt) <= 0) { // ten times a second: who stands nearest to the middle, and can he be seen at all
        U.wait = .1f; Id best; f32 bs = 2.6f; auto look_ = [&](Id who) { V3 at; f32 half; if (!middleOf(who, at, half)) return; V3 to = at - e; f32 d = len(to); if (d > most || d < 1) return; f32 off = std::acos(clampf(dot(to, f) / d, -1, 1)) / size(half, d); if (off < bs) { bs = off; best = who; } };
        for (auto& m : mind::men()) look_(m.id); for (auto& m : robots::all()) look_(m.id);
        if (best) { V3 at; f32 half; middleOf(best, at, half); if (forest::cover(e, at) > .7f || !phys::clear(e, at, best, W.player)) best = {}; } if (!(best == U.who)) { U.who = best; U.fresh = true; }
    }
    V3 at; f32 half; if (!U.who || !middleOf(U.who, at, half)) { U.k = 0; U.who = {}; return look; } V3 to = at - e; f32 d = std::max(1.f, len(to)), y = yawOf(to), p = pitchOf(to), off = std::acos(clampf(dot(to, f) / d, -1, 1)); U.k = steadyShare(off, size(half, d));
    f32 dy = U.fresh ? 0 : wrapAngle(y - U.yaw), dp = U.fresh ? 0 : p - U.pitch; U.yaw = y; U.pitch = p; U.fresh = false; bool thumb = len(look) > 1e-5f || len(C.move) > .2f;
    look = look * (1 - U.k * mix(.28f, .5f, S.aiming)); if (thumb && std::abs(dy) < .08f && std::abs(dp) < .08f) { f32 with = .42f * U.k * S.aiming; look.x -= dy * with; look.y -= dp * with; } return look;
}
}
