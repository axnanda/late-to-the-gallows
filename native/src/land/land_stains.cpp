// What the game leaves on the ground: blood, oil, soot, tyre and foot prints. A picture of 128 m round the eye (2048 x 2048, 6 cm); new marks are laid over the old ones, everything is laid again only when the window moves on by 32 m.
#include "land_draw.h"
#include "land_data.h"
namespace land {
using namespace gpu;
static Pso p; static u32 seen = 0; static bool any = false; constexpr f32 SIZE = 128, STEP = 32;
void startStains() { GfxDesc g; g.vs = "land_stain.vs"; g.ps = "land_stain.ps"; g.rt[0] = Fmt::RGBA8; g.depth = Cmp::Off; g.depthWrite = false; g.cull = Cull::None; g.blend[0] = Blend::Max; g.name = "stains"; p = pso(g); chip.stain = make(TexDesc{2048, 2048, 1, 1, Fmt::RGBA8, Target, {}, "stains"}); }
void drawStains(Cmd& c, V3 eye) {
    u32 ever = stainsEver(); if (ever < seen) any = false, seen = 0; f32 x0 = std::floor(eye.x / STEP + .5f) * STEP - SIZE / 2, z0 = std::floor(eye.z / STEP + .5f) * STEP - SIZE / 2; bool all = !any || chip.stainMap.x != x0 || chip.stainMap.y != z0; if (!all && ever == seen) return; auto& S = stains(); chip.stainMap = {x0, z0, 1 / SIZE, S.empty() ? 0.f : 1.f}; any = true; u32 fresh = all ? (u32)S.size() : std::min(ever - seen, (u32)S.size()); seen = ever; if (S.empty() && !all) return;
    c.targets({chip.stain}); if (all) c.clear(chip.stain, {0, 0, 0, 0});
    if (fresh) { Tmp t = tmp(u64(fresh) * 32, 16); auto* o = t.as<f32>(); u32 n = 0; for (u32 k = 0; k < fresh; k++) { auto& s = S[all ? k : (ever - 1 - k) % S.size()]; f32 r = s.r * 1.6f; if (s.x + r < x0 || s.z + r < z0 || s.x - r > x0 + SIZE || s.z - r > z0 + SIZE) continue; f32* q = o + n++ * 8; q[0] = (s.x - x0) / SIZE; q[1] = (s.z - z0) / SIZE; q[2] = s.r / SIZE; q[3] = s.turn; q[4] = f32(s.what); q[5] = s.x * 3.7f + s.z * 1.9f; q[6] = q[7] = 0; }
        if (n) { c.use(p); struct { u32 t, at, noise, pad; } k{t.srv, t.at, srv(chip.noise), 0}; c.push(k); c.draw(6, n); } }
    c.read({chip.stain});
}
}
