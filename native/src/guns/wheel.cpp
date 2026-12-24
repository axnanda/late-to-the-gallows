// Y. A tap: the last two weapons change places. Held: a wheel with everything he carries, the right stick points at one, letting go takes it, B leaves everything as it is.
#include "own.h"
#include "../tales/gear.h"
#include "../ui/ui.h"
namespace guns {
namespace {
Wheel w; u32 cur, other; bool letB, spent /* this press of Y has done its work */; V2 point;
constexpr f32 HOLD = .22f; const char* const LEFT[] = {"Frag", "Flash", "Smoke", "Fire bottle", "Stone", "Charge", "Trigger", "Mine"};
bool has(u32 k) { return k < 3 && rig.slot[k].spec < specs.size(); }
u32 roundsOf(u32 k) { auto& s = specs[rig.slot[k].spec]; if (s.tool == Tool::Swing || s.tool == Tool::Jam) return 0; u32 n = rig.slot[k].inMag; for (u32 x : rig.spareOf[k]) n += x; return n; }
void fill() {
    w.count = 0; w.pick = -1; auto add = [](Choice c, bool now) { if (w.count >= std::size(w.item)) return; if (now) w.pick = (i32)w.count; w.item[w.count++] = c; }; bool deck = hack::deck().hand;
    for (u32 k = 0; k < 3; k++) if (has(k)) { auto& s = specs[rig.slot[k].spec]; add({Choice::Gun, (u8)k, roundsOf(k), &s, s.name.c_str()}, !deck && wanted() == k); }
    if (hack::has()) add({Choice::Deck, 0, 0, nullptr, "The Deck"}, deck);
    bool fuse = false; for (auto& c : charge) fuse |= c.step <= 0 && c.by == W.player; for (u32 k : {0u, 1u, 2u, 3u, 7u, 5u, 6u, 4u}) if (k == 6 ? fuse : rig.pouch[k] > 0) add({Choice::Left, (u8)k, k == 6 ? 0u : rig.pouch[k], nullptr, LEFT[k]}, false);
    add({Choice::Empty, 3, 0, nullptr, "Empty hands"}, !deck && wanted() == 3);
}
void take(const Choice& c) {
    if (c.what == Choice::Left) { rig.left = c.index; gear::none(); w.changed = W.time; return; } if (c.what == Choice::Deck) { hack::raise(true); return; } hack::raise(false); need(c.index);
}
void tap() { if (hack::deck().hand) { hack::raise(false); if (wanted() == 3 && has(other)) need(other); return; } u32 now_ = wanted(), to = has(other) && other != now_ ? other : NONE; if (to == NONE) for (u32 k = 1; k <= 3 && to == NONE; k++) if (u32 n = (now_ + k) % 4; has(n) && n != now_) to = n; need(to == NONE ? 3 : to); }
}
const Wheel& wheel() { return w; } f32 pace() { return w.open ? .4f : 1.f; }
void wheelStart() { w = {}; cur = 0; other = NONE; spent = letB = false; point = {}; }
void input() {
    scripted();   // the buttons stay as they are in C: what is wiped there would count as pressed anew in the next step
    if (letB) { letB = C.crouch.down; C.crouch = {}; }
    if (wanted() != cur) { if (cur < 3) other = cur; cur = wanted(); w.changed = W.time; } auto& me = player::me(); bool ride = me.inCar && !cars::shooting(me.inCar, W.player);
    if (me.dead || me.down || me.held || W.over || W.inVan || hack::deck().seat || hack::flying() || ride) { w.open = false; spent = C.swap.down; return; }
    if (C.pick == 2) hack::raise(!hack::deck().hand); else if (C.pick >= 0) hack::raise(false);
    Act y = C.swap; if (y.pressed) spent = false; if (spent) { if (!y.down) spent = false; return; }
    if (!w.open) { if (y.released && y.held < HOLD + .02f) tap(); else if (y.down && y.held >= HOLD) { fill(); w.open = true; w.since = W.time; point = {}; sound("cloth_s_1", me.p, .5f, 1, true); } if (!w.open) return; }
    // the stick points; a mouse is pushed that way
    V2 l = C.look; if (ui::settings().invert) l.y = -l.y; f32 full_ = 2.6f * W.dt; if (C.padLast) point = {l.x / full_, l.y / full_}; else { point = point + V2{l.x * 9, l.y * 9}; f32 m = len(point); if (m > 1) point = point * (1 / m); }
    i32 was = w.pick; i32 n = (i32)w.count; if (len(point) > .3f && n) { f32 a = std::atan2(point.x, -point.y); if (a < 0) a += TAU; w.pick = (i32)std::floor(a / TAU * f32(n) + .5f) % n; } if (n && C.nextR.pressed) w.pick = (w.pick + 1 + n) % n; if (n && C.nextL.pressed) w.pick = (std::max(w.pick, 0) + n - 1) % n; if (w.pick != was) sound("cloth_s_1", me.p, .25f, 1.5f, true);
    bool no = C.crouch.pressed; C.look = {}; C.fire = 0; for (Act* a : {&C.nextL, &C.nextR, &C.crouch, &C.left, &C.leftUse, &C.strike, &C.hands, &C.fireA, &C.reload}) *a = {};
    if (no) { w.open = false; spent = letB = true; return; } if (!y.down) { w.open = false; if (w.pick >= 0 && w.pick < n) take(w.item[w.pick]); }
}
}
