// The lamps in their hands, as light: the beam tells you where he looks before you see him, and what it touches is lit for every eye. At most SHOWN burn at once, the nearest first; one of them throws shadows.
#include "crew.h"
#include "../deep/deep.h"
#include "../player/player.h"
#include "../render/draw.h"
#include "../render/passes.h"
namespace mind {
namespace { constexpr u32 SHOWN = 6; struct Beam { draw::Lamp lamp; i32 who = -1; f32 on = 0; V3 dir{0, 0, -1}; } B[SHOWN]; }
void lampsStart() { for (auto& b : B) { if (b.lamp) draw::drop(b.lamp); b = {}; } }
void lampsShow() {
    auto& M = crew(); V3 eye = player::eyes().p; i32 best[SHOWN]; f32 bd[SHOWN]; for (u32 i = 0; i < SHOWN; i++) best[i] = -1, bd[i] = 140.f * 140.f;
    for (size_t k = 0; k < M.size(); k++) { auto& m = M[k]; if (!m.lamp || !fit(m) || (m.inside && !deep::under(m.p + V3{0, .3f, 0})) || brainOf(m).gone) continue; f32 d = dist2(m.p, eye); for (u32 i = 0; i < SHOWN; i++) if (d < bd[i]) { for (u32 j = SHOWN - 1; j > i; j--) bd[j] = bd[j - 1], best[j] = best[j - 1]; bd[i] = d; best[i] = (i32)k; break; } }
    for (auto& b : B) { bool keep = false; for (i32 k : best) keep |= k >= 0 && k == b.who; if (!keep && b.who >= 0) { b.who = -1; draw::drop(b.lamp); b.lamp = {}; b.on = 0; } }
    for (u32 i = 0; i < SHOWN; i++) { i32 k = best[i]; if (k < 0) continue; Beam* b = nullptr; for (auto& q : B) if (q.who == k) b = &q; auto& m = M[(size_t)k]; auto& br = brainOf(m); f32 yaw = m.yaw + m.head, sway = std::sin(br.bob * 2.1f + f32(k)) * .035f; bool hole = br.hasHole && br.holeT > 0 && m.doing == Do::Search; f32 drop = hole ? clampf((m.p.y + 1.2f - br.hole.at.y - .4f) / std::max(1.f, dist(flat(m.p), flat(br.hole.at))), -.5f, .8f) : m.aim > .5f ? -std::tan(clampf(m.pitch, -1, 1)) : .13f; V3 f = ahead(yaw), dir = norm(f + V3{sway * f.z, -drop + sway * .5f, -sway * f.x});
        if (!b) { for (auto& q : B) if (q.who < 0) { b = &q; break; } if (!b) return; b->who = k; b->on = 0; b->dir = dir; } b->on = toward(b->on, 1, W.dt * 8); b->dir = norm(ease(b->dir, dir, 9, W.dt), dir);
        draw::Light l; l.p = m.p + V3{0, 1.34f - .55f * clampf(m.stance), 0} + f * .42f + V3{f.z, 0, -f.x} * .2f; l.range = 42; l.color = V3{1.f, .95f, .86f} * (440 * b->on); l.radius = .025f; l.dir = b->dir; l.cosIn = .982f; l.cosOut = .87f; l.shape = draw::Light::Torch; l.hot = std::cos(.10f); l.shadow = i < 4 && render::options().shadows > 0; l.fog = 1; if (b->lamp) draw::set(b->lamp, l); else b->lamp = draw::lamp(l); }
}
}
