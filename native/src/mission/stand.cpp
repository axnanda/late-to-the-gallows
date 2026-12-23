// Where the drive stands: along the north-west wall of the barn, near the small back door. Three grey cabinets side by side, one of them warm, a case in the front of each, and a steel shutter that is seen to fall and to rise.
// The bodies belong to the evening (made in start), the pictures are made when there is a screen (show).
#include "inside.h"
#include "../farm/farm.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../phys/phys.h"
#include "../render/draw.h"
namespace mission {
static const V3 F{.7195f, 0, -.6945f} /* out into the barn */, R{-.6945f, 0, -.7195f} /* along the row */; static constexpr f32 WIDE = 4.1f, HIGH = 2.12f, YAW = 2.3387f; static const V3 MID{-101.784f, 0, 384.677f} /* middle of the row, at the front of the cabinets; the brace of the wall goes between two of them */;
static f32 floorY; static phys::Body door; static bool solid = false, told = false, open_ = true;
V3 standRack(u32 i) { return V3{MID.x, floorY + 1, MID.z} + R * ((f32(i) - 1) * 1.3f); } V3 standFront(f32 side, f32 off) { return V3{MID.x, floorY, MID.z} + R * side + F * off; } V3 standShutter() { return V3{MID.x, floorY + 1, MID.z} + F * .1f; }
void standStart() {
    floorY = land::height(MID.x, MID.z); solid = farm::structure("barn") >= 0; told = false; open_ = true; door = {}; if (!solid) return;
    for (f32 k : {0.f, 1.8f}) { V3 a = V3{MID.x, floorY + 1.6f, MID.z} + F * k; if (auto h = phys::ray(a, a - V3{0, 3, 0}, phys::World); h && std::abs(h.at.y - floorY) < 1.4f) { floorY = h.at.y; break; } }   // boards lie above the ground
    phys::Def d; d.moves = false; d.mat = phys::Mat::Sheet; for (u32 i = 0; i < 3; i++) { phys::Shape s; s.half = {.45f, 1, .4f}; s.at.p = {(f32(i) - 1) * 1.3f, 1, -.42f}; d.shapes.push_back(s); } d.at = {{MID.x, floorY, MID.z}, yawPitchRoll(YAW, 0)}; phys::add(d);
}
void standStep(f32 shut) { // 1 = down
    if (!solid) return; if (!told) { told = true; for (int i = -2; i <= 2; i++) mind::blockWay(V3{MID.x, floorY, MID.z} + R * (f32(i) * .8f) - F * .42f, .4f, true); }
    if ((shut < .5f) == open_) return; open_ = shut < .5f; if (open_) { phys::drop(door); door = {}; return; } phys::Def d; d.moves = false; d.mat = phys::Mat::Sheet; phys::Shape s; s.half = {WIDE * .5f, HIGH * .5f, .03f}; s.at.p = {0, HIGH * .5f, .1f}; d.shapes.push_back(s); d.at = {{MID.x, floorY, MID.z}, yawPitchRoll(YAW, 0)}; door = phys::add(d);
}

// ---- the pictures
struct Mesh { std::vector<res::Vtx> v; std::vector<u32> i; void quad(V3 a, V3 b, V3 c, V3 d, u32 col) { V3 n = norm(cross(b - a, d - a)); u32 k = (u32)v.size(); f32 w = len(b - a), h = len(d - a); V2 uv[4] = {{0, 0}, {w, 0}, {w, h}, {0, h}}; V3 p[4] = {a, b, c, d}; for (int q = 0; q < 4; q++) v.push_back(res::vtx(p[q], n, uv[q], norm(b - a), false, col)); for (u32 q : {0u, 1u, 2u, 0u, 2u, 3u}) i.push_back(k + q); }
    void box(V3 lo, V3 hi, u32 col = 0xffffffffu) { V3 p[8]; for (u32 k = 0; k < 8; k++) p[k] = {k & 1 ? hi.x : lo.x, k & 2 ? hi.y : lo.y, k & 4 ? hi.z : lo.z}; quad(p[4], p[5], p[7], p[6], col); quad(p[1], p[0], p[2], p[3], col); quad(p[5], p[1], p[3], p[7], col); quad(p[0], p[4], p[6], p[2], col); quad(p[6], p[7], p[3], p[2], col); quad(p[0], p[1], p[5], p[4], col); } };
static u32 metal(u32 tint, f32 rough, f32 metal_, f32 glow = 0) { res::Material m{}; m.tint = tint; m.rough = rough; m.metal = metal_; m.spec = .5f; m.uvScale = 1; m.detailScale = 1; m.cut = .5f; if (glow > 0) { m.flags = res::MatGlow; m.glowPower = glow; } return res::material(m); }
static draw::Obj cab[3], units[3], lights[3], cases[3], roller, hood; static bool made = false; static f32 drawn = -1;
void standShow(f32 shut, u32 warm, bool power, bool gone) {
    if (!solid) return;
    if (!made) {
        made = true; Mesh c, u, l, k, s, h; c.box({-.45f, 0, -.82f}, {.45f, 2, -.02f}); for (int q = 0; q < 11; q++) { if (q == 4 || q == 5) continue; f32 y = .16f + q * .162f; u.box({-.4f, y, -.03f}, {.4f, y + .14f, .012f}); for (int e = 0; e < 3; e++) u.box({-.3f + e * .11f, y + .035f, .012f}, {-.23f + e * .11f, y + .105f, .02f}, 0x808080ffu); for (int e = 0; e < 2 + q % 3; e++) l.box({.2f + e * .035f, y + .06f, .012f}, {.212f + e * .035f, y + .072f, .016f}); }
        k.box({-.36f, .82f, -.03f}, {.36f, 1.1f, .035f}); k.box({-.12f, 1.0f, .035f}, {.12f, 1.03f, .07f}); for (f32 x : {-.28f, .24f}) k.box({x, .87f, .035f}, {x + .04f, .95f, .055f});
        for (int q = 0; q < 22; q++) { f32 y0 = -HIGH + f32(q) * HIGH / 22, y1 = y0 + HIGH / 22, y = (y0 + y1) * .5f, x = WIDE * .5f; s.quad({-x, y0, .07f}, {x, y0, .07f}, {x, y, .1f}, {-x, y, .1f}, 0xffffffffu); s.quad({-x, y, .1f}, {x, y, .1f}, {x, y1, .07f}, {-x, y1, .07f}, 0xffffffffu); s.quad({x, y0, .05f}, {-x, y0, .05f}, {-x, y1, .05f}, {x, y1, .05f}, 0xffffffffu); } s.box({-WIDE * .5f, -HIGH - .001f, .04f}, {WIDE * .5f, -HIGH + .07f, .12f});
        h.box({-WIDE * .5f - .1f, HIGH, -.12f}, {WIDE * .5f + .1f, HIGH + .27f, .24f}); for (f32 x : {-WIDE * .5f - .1f, WIDE * .5f}) h.box({x, 0, .02f}, {x + .1f, HIGH, .16f});
        auto put = [](const char* n, Mesh& m, u32 mat) { return res::build(n, m.v, m.i, mat); }; u32 mc = put("mission/cabinet", c, metal(0xff2c2a28u, .5f, 0)), mu = put("mission/units", u, metal(0xff4a4844u, .38f, .6f)), ml = put("mission/lights", l, metal(0xff50ff70u, .4f, 0, 6)), mk = put("mission/case", k, metal(0xff20507au, .55f, 0)), ms = put("mission/shutter", s, metal(0xff8c9092u, .42f, .85f)), mh = put("mission/hood", h, metal(0xff5a5e60u, .5f, .7f));
        for (int q = 0; q < 3; q++) { cab[q] = draw::add(mc, {}); units[q] = draw::add(mu, {}); lights[q] = draw::add(ml, {}, {1, 1, 1}, draw::NoShadow); cases[q] = draw::add(mk, {}); } roller = draw::add(ms, {}); hood = draw::add(mh, {}); drawn = -1;
    }
    static f32 at = -1e9f; static u32 state = NONE; Quat q = yawPitchRoll(YAW, 0); if (at != floorY) { at = floorY; drawn = -1; state = NONE; for (u32 i = 0; i < 3; i++) { Pose p{standRack(i) - V3{0, 1, 0}, q}; for (auto o : {cab[i], units[i], lights[i], cases[i]}) draw::jump(o, p); } draw::jump(hood, {{MID.x, floorY, MID.z}, q}); draw::jump(roller, {{MID.x, floorY + HIGH, MID.z}, q}); }
    if (u32 now_ = warm | u32(power) << 2 | u32(gone) << 3; now_ != state) { state = now_; for (u32 i = 0; i < 3; i++) { draw::look(cases[i], {1, 1, 1, 0}, 0, 0, i == warm ? .85f : power ? .3f : .05f); draw::look(cab[i], {1, 1, 1, 0}, 0, 0, i == warm ? .45f : power ? .2f : .02f); draw::show(lights[i], power); draw::show(cases[i], !(gone && i == warm)); } }
    if (std::abs(drawn - shut) > .002f) { drawn = shut; draw::move(roller, {{MID.x, floorY + HIGH, MID.z}, q}, {1, std::max(.05f, shut), 1}); }
}
}
