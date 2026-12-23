// Pad and keyboard become the same Controls (table in DESIGN.md 3). Bumpers count when they are let go, and both together are one button of their own and never the two single ones.
#include "player.h"
namespace game {
static void act(Act& a, bool d, f32 dt) { a.pressed = d && !a.down; a.released = !d && a.down; if (d) a.held = a.pressed ? dt : a.held + dt; else if (!a.released) a.held = 0; a.down = d; }
static V2 stick(V2 s, f32 dead) { f32 l = len(s); if (l <= dead) return {}; f32 k = clampf((l - dead) / (.96f - dead)) / l; return s * k; }
void readControls(const Input& in, f32 dt, f32 padSpeed, f32 mouseSpeed, bool invert) { // called once per step before game::step
    const auto& o = player::options(); padSpeed *= o.padSpeed / 2.6f; mouseSpeed *= o.mouseSpeed / .0022f; const Pad& p = in.pad; auto& k = in.keys; auto b = [&](u32 m) { return p.on && (p.buttons & m) != 0; }; C.padLast = in.padLast;
    // the left stick: a round dead zone; the right one: small near the middle, and it speeds up a little when it is held right out
    V2 l = p.on ? stick(p.l, .16f) : V2{}, r = p.on ? stick(p.r, .11f) : V2{}; static f32 out = 0; f32 rl = len(r); out = rl > .93f ? std::min(1.f, out + dt * 2.2f) : std::max(0.f, out - dt * 6); r = r * (rl > 0 ? (.30f * rl + .70f * rl * rl) / rl * (1 + .45f * out) : 0);
    V2 keys{f32(k['D']) - f32(k['A']), f32(k['W']) - f32(k['S'])}; f32 kl = len(keys); if (kl > 1) keys = keys * (1 / kl); C.move = {clampf(l.x + keys.x, -1, 1), clampf(l.y + keys.y, -1, 1)}; f32 ml = len(C.move); if (ml > 1) C.move = C.move * (1 / ml); C.look = {r.x * padSpeed * dt + in.mouse.x * mouseSpeed, (invert ? 1.f : -1.f) * r.y * padSpeed * .66f * dt + in.mouse.y * mouseSpeed};
    // M: a tap stays, held = as long as it is held
    static bool stay = false, was = false; static f32 mt = 0; bool m = k['M']; if (m && !was) { mt = 0; if (stay) { stay = false; mt = 9; } else stay = true; } if (m) mt += dt; if (!m && was && mt > .25f) stay = false; was = m; if (k[KeyMouseR] || (p.on && p.lt > .3f)) stay = false;
    C.aim = std::max(p.on ? p.lt : 0, f32(k[KeyMouseR] || stay)); C.fire = std::max(p.on ? p.rt : 0, f32(k['J'] || k[KeyMouseL])); act(C.aimA, C.aim > (C.aimA.down ? .2f : .3f), dt); act(C.fireA, C.fire > (C.fireA.down ? .25f : .38f), dt);
    // bumpers: a tenth of a second of patience, so that the second one can join
    static bool both = false; static f32 lt = 0, rt = 0; bool lb = b(PadLB), rb = b(PadRB); if (lb && rb) both = true; act(C.dark, (both && lb && rb) || k['X'], dt); lt = lb ? lt + dt : 0; rt = rb ? rt + dt : 0; static bool lw = false, rw = false; bool lUp = !lb && lw && !both, rUp = !rb && rw && !both; static i32 tapL = 0, tapR = 0; if (lUp && !C.left.down) tapL = 1; if (rUp && !C.leftUse.down) tapR = 1; lw = lb; rw = rb;
    if (both && (C.left.down || C.leftUse.down)) { C.left = {}; C.leftUse = {}; } act(C.left, (!both && lt > .1f) || tapL > 0 || k[KeyTab], dt); act(C.leftUse, (!both && rt > .1f) || tapR > 0 || k['F'], dt); if (tapL) tapL--; if (tapR) tapR--; if (!lb && !rb) both = false;
    act(C.hands, b(PadX) || k['E'], dt); act(C.reload, k['R'], dt); act(C.climb, b(PadA) || k[KeySpace], dt); act(C.crouch, b(PadB) || k['C'], dt); act(C.lie, k['Z'], dt); act(C.swap, b(PadY) || k['H'], dt); act(C.strike, b(PadR3) || k[KeyCtrl], dt); act(C.ask, b(PadUp) || k['T'], dt); act(C.body, b(PadDown) || k['V'], dt); act(C.nextL, b(PadLeft) || k['L'], dt); act(C.nextR, b(PadRight) || k['K'], dt); act(C.map, b(PadView) || k['N'], dt); act(C.phone, k['P'], dt); act(C.menu, b(PadMenu) || k[KeyEsc], dt); C.leanX = f32(k['Q']) - f32(k['G']);
    // L3: a click runs until the stick comes back or he does something else; the key is held
    static bool running = false, l3was = false; bool l3 = b(PadL3); if (l3 && !l3was) running = !running; l3was = l3; if (l.y < .35f || C.aimA.down || C.fireA.down || C.crouch.pressed || C.hands.pressed) running = false; act(C.run, running || k[KeyShift] || (l3 && C.aimA.down), dt); act(C.lamp, k['B'], dt); C.pick = -1; for (int i = 0; i < 4; i++) { static bool w[4]; bool d = k[(size_t)('1' + i)]; if (d && !w[i]) C.pick = i; w[i] = d; }
}
}
