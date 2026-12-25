// The light of the thing on the island. It has a feed of its own: it burns when the lamps over the quarry are dark, blue and slow like breath, faster when somebody comes near, red while it calls for help, and goes out for good with the last tray.
#include "deep.h"
#include "../farm/farm.h"
#include "../player/player.h"
#include "../render/draw.h"
#include <cmath>
#include <iterator>
namespace deep {
namespace {
struct Glow { V3 at; f32 candela, range, fog, late /* how far behind the others it beats */; bool shadow; };
constexpr Glow GLOW[] = {   // from the middle of the island. Four round its foot so that its cabinets throw their shadows outwards over the water, one in its crown, one high up between the pipes for the roof of the hall
    {{1.5f, 1.3f, 1.5f}, 62, 21, 1.f, .00f, true}, {{-1.5f, 2.6f, 1.5f}, 62, 21, 1.f, .25f, true}, {{1.5f, 2.6f, -1.5f}, 62, 21, 1.f, .50f, true}, {{-1.5f, 1.3f, -1.5f}, 62, 21, 1.f, .75f, true}, {{0, 6.9f, 0}, 190, 30, 1.6f, .10f, false}, {{0, 12.2f, 0}, 70, 18, 1.2f, .35f, false}};
draw::Lamp lamps[std::size(GLOW)]; f32 burn = 1, near_ = 0, red = 0, beat = 0; V3 mid; bool there = false;
void out() { for (auto& l : lamps) if (l) { draw::drop(l); l = {}; } }
}
void coreLightStart() { out(); burn = 1; near_ = red = beat = 0; auto* c = farm::spot("deep.core"); there = c != nullptr; if (c) mid = {-88, 272.5f, 440}; }
void coreLightStep() {
    if (!there) return; const V3 p = player::me().p; if (mindOut()) burn = std::max(0.f, burn - W.dt * .35f); else burn = 1; const f32 d = std::sqrt(sq(p.x - mid.x) + sq(p.z - mid.z)); if (burn <= 0 || p.y > 300 || d > 160) { out(); return; }
    const f32 want = clampf((16 - d) / 12) * (p.y < 280 ? 1.f : 0.f); near_ += (want - near_) * std::min(1.f, W.dt * .8f); const f32 anger = coreState() == Core::Wait ? 1.f : coreState() == Core::Open ? .28f : 0.f; red += (anger - red) * std::min(1.f, W.dt * 1.6f); beat += W.dt * (.16f + .34f * near_ + .9f * red);
    for (u32 i = 0; i < std::size(GLOW); i++) {
        const Glow& g = GLOW[i]; f32 u = (beat - g.late * .35f) * 2 * PI, k = .72f + .28f * std::sin(u) * std::sin(u * .5f + .4f); if (burn < 1) k *= burn * (std::sin((f32)std::fmod(W.time, 512.0) * 37 + (f32)i) > -.2f ? 1.f : .1f);
        draw::Light l; l.p = mid + g.at; l.range = g.range; l.color = mix(V3{.10f, .50f, 1.f}, V3{1.f, .07f, .035f}, red) * (g.candela * k); l.radius = .22f; l.shadow = g.shadow; l.fog = g.fog; if (!lamps[i]) lamps[i] = draw::lamp(l); else draw::set(lamps[i], l);
    }
}
}
