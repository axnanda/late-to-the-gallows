// Light that a room needs so that one sees what stands in it, without turning it into a lit room. The nursery: tubes over two of its rows are dead, and from the door half the picture was black.
// Low, cold lamps stand at the feet of both long walls behind the rows and shine across them towards the aisle: whoever hangs there is a black shape with a bright edge, and its shadow lies over the floor as far as the one who came in.
// They hang on the works' current: with the breaker off only two red ones are left, slow as breath.
#include "deep.h"
#include "../farm/farm.h"
#include "../player/player.h"
#include "../render/draw.h"
#include "../render/res.h"
#include <cmath>
#include <iterator>
namespace deep {
namespace {
const Void* room(const char* n) { for (auto& v : voids()) if (v.name == n) return &v; return nullptr; }
struct Foot { f32 x; i32 side; bool shadow; }; constexpr Foot FEET[] = {{-9.4f, -1, false}, {-3.6f, -1, true}, {3.6f, -1, true}, {9.4f, -1, false}, {-7.2f, 1, true}, {-.4f, 1, false}, {6.6f, 1, true}};
struct Fitting { draw::Lamp lamp; draw::Obj glass; f32 burn = 0; }; Fitting F[std::size(FEET)]; bool shown = false;
void away() { for (auto& f : F) { if (f.lamp) draw::drop(f.lamp); if (f.glass) draw::drop(f.glass); f = {}; } shown = false; }
u32 glass() { static u32 m = 0; if (!m) { res::Material g{}; g.tint = 0xffe8d8b0u; g.rough = .5f; g.flags = res::MatGlow; g.glowPower = 5; m = res::material(g); } return m; }
}
void roomLightStart() { away(); }
void roomLightStep() {
    auto* v = room("deep.nursery"); if (!v) return; const V3 p = player::me().p; if (std::abs(p.y - v->y0) > 4.5f || std::abs(p.x - v->x) > v->hx + 26 || std::abs(p.z - v->z) > v->hz + 26) { if (shown) away(); return; }
    shown = true; const bool on = farm::power(farm::Feed::DeepB); const f32 t = (f32)std::fmod(W.time, 1024.0);
    for (u32 i = 0; i < std::size(FEET); i++) {
        auto& q = FEET[i]; auto& f = F[i]; const bool red = !on && (i == 1 || i == 6); const f32 want = on ? 1.f : red ? .55f + .45f * std::sin(t * .9f + f32(i)) : 0.f; f.burn += (want - f.burn) * std::min(1.f, W.dt * (on ? 1.2f + .5f * f32(i % 3) : 6.f));
        const V3 at{v->x + q.x, v->y0 + .34f, v->z + q.side * (v->hz - .42f)}; if (!f.glass) { f.glass = draw::add(res::model("box"), {at + V3{0, 0, q.side * .07f}, {}}, V3{.62f, .07f, .05f}, draw::NoShadow); draw::swapMaterial(f.glass, 0, glass()); }
        const f32 worn = i == 3 && on ? (std::sin(t * 1.3f) + std::sin(t * .37f) > 1.1f ? (std::sin(t * 53) > 0 ? .9f : .15f) : 1.f) : 1.f, k = f.burn * worn; draw::Light l; l.p = at; l.dir = norm(V3{-q.x * .012f, .17f, -(f32)q.side}); l.cosIn = .82f; l.cosOut = .10f; l.range = 17; l.radius = .10f; l.shadow = q.shadow; l.fog = .7f;
        l.color = (red ? V3{1, .06f, .03f} * 16.f : V3{.42f, .82f, 1.f} * 34.f) * k; if (!f.lamp) f.lamp = draw::lamp(l); else draw::set(f.lamp, l); draw::show(f.glass, k > .05f);
    }
}
}
