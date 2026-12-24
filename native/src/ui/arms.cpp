// Weapons on the screen: the wheel of Y with everything he carries, the name of what came into his hands, and the row of small things for the left hand.
#include "kit.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../tales/gear.h"
#include <cmath>
#include <cstdio>
namespace ui {
namespace {
struct Outline { const char *key, *runs; };
const Outline OUT[] = {
#include "arms.inc"
};
constexpr u32 CW = 192, CH = 64, COLS = 4, ROWS = (u32(std::size(OUT)) + COLS - 1) / COLS;
u32 sheet; bool tried;
void unpack() { // one picture for all, made once: white, and how much of each cell is covered
    tried = true; std::vector<u32> px(size_t(CW * COLS) * CH * ROWS, 0x00ffffff); std::vector<u8> bits(size_t(CW * 2) * CH * 2);
    for (u32 i = 0; i < std::size(OUT); i++) { std::fill(bits.begin(), bits.end(), u8(0)); size_t at = 0; u8 on = 0; for (const char* c = OUT[i].runs; *c && at < bits.size(); c++) { u32 n = 88; if (*c != '~') { n = 0; for (int k = 35; k < *c; k++) n += k != '\\' && k != '?'; } for (; n && at < bits.size(); n--) bits[at++] = on; if (*c != '~') on ^= 1; }
        for (u32 y = 0; y < CH; y++) for (u32 x = 0; x < CW; x++) { u32 s = 0; for (u32 k = 0; k < 4; k++) s += bits[size_t(y * 2 + k / 2) * CW * 2 + x * 2 + k % 2]; px[size_t(i / COLS * CH + y) * CW * COLS + i % COLS * CW + x] |= (s * 255 / 4) << 24; } }
    if (!gpu::device()) { sheet = picture("arms"); return; } gpu::TexDesc d; d.w = CW * COLS; d.h = CH * ROWS; d.name = "outlines of the weapons"; auto t = gpu::make(d); gpu::fill(t, {(const u8*)px.data(), px.size() * 4}); sheet = gpu::srv(t);
}
const char* const LEFT[] = {"Frag", "Flash", "Smoke", "Fire bottle", "Stone", "Charge", "Trigger", "Mine"};
void smallThing(u32 k, V2 c, f32 r, V4 col) { // simple signs for what is thrown, in the same white
    switch (k) {
    case 0: rect({c.x - r * .5f, c.y - r * .45f, r, r * 1.2f}, col, r * .5f); rect({c.x - r * .18f, c.y - r * .85f, r * .36f, r * .35f}, col, 2); line({c.x + r * .15f, c.y - r * .8f}, {c.x + r * .6f, c.y - r * .1f}, 3, col); break;
    case 1: rect({c.x - r * .32f, c.y - r * .7f, r * .64f, r * 1.4f}, col, 4); for (int i = 0; i < 3; i++) rect({c.x - r * .2f, c.y - r * .4f + f32(i) * r * .36f, r * .4f, r * .14f}, {0, 0, 0, .6f * col.w}, 2); break;
    case 2: rect({c.x - r * .36f, c.y - r * .6f, r * .72f, r * 1.3f}, col, 5); rect({c.x - r * .12f, c.y - r * .85f, r * .24f, r * .25f}, col, 2); break;
    case 3: rect({c.x - r * .34f, c.y - r * .2f, r * .68f, r * .95f}, col, 7); rect({c.x - r * .13f, c.y - r * .75f, r * .26f, r * .6f}, col, 3); break;
    case 4: rect({c.x - r * .55f, c.y - r * .32f, r * 1.1f, r * .74f}, col, r * .34f); break;
    case 5: rect({c.x - r * .6f, c.y - r * .38f, r * 1.2f, r * .8f}, col, 4); line({c.x + r * .3f, c.y - r * .4f}, {c.x + r * .62f, c.y - r * .85f}, 3, col); break;
    case 6: rect({c.x - r * .26f, c.y - r * .35f, r * .52f, r * 1.1f}, col, 5); rect({c.x - r * .12f, c.y - r * .7f, r * .24f, r * .3f}, a_(BLAZE, col.w), 3); break;
    default: rect({c.x - r * .7f, c.y - r * .1f, r * 1.4f, r * .4f}, col, r * .2f); rect({c.x - r * .22f, c.y - r * .3f, r * .44f, r * .24f}, col, 3); break; }
}
}
bool gunPicture(const char* key, Rect r, V4 c) { if (!tried) unpack(); if (!sheet) return false; if (!strcmp(key, "guard")) key = "m4"; for (u32 i = 0; i < std::size(OUT); i++) if (!strcmp(OUT[i].key, key)) { f32 k = std::min(r.w / CW, r.h / CH), w = CW * k, h = CH * k; f32 e = .5f; image({r.x + (r.w - w) * .5f, r.y + (r.h - h) * .5f, w, h}, sheet, c, {(f32(i % COLS * CW) + e) / f32(CW * COLS), (f32(i / COLS * CH) + e) / f32(CH * ROWS), (CW - 2 * e) / f32(CW * COLS), (CH - 2 * e) / f32(CH * ROWS)}); return true; } return false; }
void wheelHud(f32 dt) {
    auto& w = guns::wheel(); static f32 in; in = ease(in, w.open ? 1.f : 0.f, w.open ? 18.f : 26.f, dt); static f64 named = -9; static f32 show; f32 z = set().textSize;
    if (w.open && w.count) {
        V2 m{W_ * .5f, H_ * .5f}; f32 R = 330; rect(full(), {0, 0, 0, .34f * in}); f32 one = TAU / f32(w.count); arc(m, R, 0, TAU, 190, {.035f, .037f, .034f, .74f * in});
        for (u32 i = 0; i < w.count; i++) { auto& c = w.item[i]; f32 a = f32(i) * one - PI * .5f; bool f = (i32)i == w.pick; if (f) { arc(m, R, a - one * .5f, a + one * .5f, 190, a_(INK, .13f * in)); arc(m, R - 98, a - one * .5f, a + one * .5f, 6, a_(BLAZE, in)); }
            V2 p{m.x + std::cos(a) * R, m.y + std::sin(a) * R}; V4 col = a_(INK, (f ? 1.f : .72f) * in); f32 wide = std::min(168.f, R * one * .84f); bool drawn = false;
            if (c.what == guns::Choice::Gun && c.s) drawn = gunPicture(c.s->key.c_str(), {p.x - wide * .5f, p.y - 40, wide, 56}, col); else if (c.what == guns::Choice::Left) { smallThing(c.index, {p.x, p.y - 12}, 26, col); drawn = true; } else if (c.what == guns::Choice::Deck) { frame({p.x - 34, p.y - 34, 68, 44}, col, 4, 6); line({p.x + 22, p.y - 34}, {p.x + 34, p.y - 58}, 4, col); drawn = true; } else { frame({p.x - 17, p.y - 30, 34, 34}, col, 3, 17); drawn = true; }
            char t[48]; if (c.n > 0) snprintf(t, sizeof t, "%u", c.n); else t[0] = 0; if (!drawn) { text({p.x, p.y - 26}, c.name, 24 * z, col, Font::Bold, Align::Mid); } if (*t) text({p.x, p.y + 18}, t, 24 * z, a_(f ? INK : DIM, in), Font::Mono, Align::Mid); }
        if (w.pick >= 0) { auto& c = w.item[w.pick]; text({m.x, m.y - 46}, c.name, 40 * z, a_(INK, in), Font::Bold, Align::Mid); static const char* const at[] = {"In front of you", "At your side", "On your back"}; const char* s = c.what == guns::Choice::Gun ? at[std::min<u32>(c.index, 2)] : c.what == guns::Choice::Left ? "Left hand: RB" : c.what == guns::Choice::Deck ? "Hold LT and point" : ""; text({m.x, m.y + 8}, s, 26 * z, a_(DIM, in), Font::Body, Align::Mid); }
        hint({m.x - 330, H_ - 104}, Btn::RS, "Choose", 28 * z, in); hint({m.x - 130, H_ - 104}, Btn::Y, "Let go: take it", 28 * z, in); hint({m.x + 170, H_ - 104}, Btn::B, "Leave it", 28 * z, in); show = 0; named = w.changed; return;
    }
    // two seconds: what is in his hands now
    if (w.changed > named || w.changed < named - 1) { named = w.changed; if (W.time - named < 1 && W.time > 2) show = 2.2f; } if (show > 0 && !hack::deck().hand) { show -= dt; auto* s = guns::held(); u32 want = guns::mine().now; f32 a = clampf(show * 3); const char* n = s ? s->name.c_str() : want == 3 ? "Empty hands" : ""; if (*n) { f32 x = W_ - 96 - set().hudSafe * 60, y = H_ - 290; V2 q = measure(n, 38 * z, Font::Bold); shadow({x - std::max(q.x, 230.f), y - 74, std::max(q.x, 230.f), 74 + q.y}, {0, 0, 0, .42f * a}, 30); if (s) gunPicture(s->key.c_str(), {x - 230, y - 78, 230, 72}, a_(INK, a)); text({x, y}, n, 38 * z, a_(INK, a), Font::Bold, Align::Right); } }
}
void leftRow(f32 dt) { // LB: the whole row of what the left hand may take, the present one lit
    static f32 show; static i32 was = -99; auto& r = guns::mine(); i32 g = gear::now(), at = g >= 0 ? 100 + g : (i32)r.left; if (at != was) { if (was != -99) show = 2.6f; was = at; } if (C.left.down) show = std::max(show, .8f); if (show <= 0 || guns::wheel().open) return; show -= dt; f32 a = clampf(show * 3), z = set().textSize, x = 580 + set().hudSafe * 60, y = H_ - 122 - set().hudSafe * 40; u32 n = 0; const char* names[24]; i32 ids[24]; u32 left_[24];
    for (u32 k = 0; k < 8; k++) if ((k == 6 ? r.left == 6 : r.pouch[k] > 0) && n < 24) { names[n] = LEFT[k]; ids[n] = (i32)k; left_[n++] = k == 6 || k == 4 ? 0 : r.pouch[k]; } for (u32 k = 0; k < gear::Kinds && n < 24; k++) if (gear::have(k)) { names[n] = gear::about(k).hand; ids[n] = 100 + (i32)k; left_[n++] = 0; } if (n < 2) return;
    // no more than seven at a time, the present one in the middle where there is room
    u32 me_ = 0; for (u32 i = 0; i < n; i++) if (ids[i] == at) me_ = i; u32 from = n <= 7 ? 0 : std::min(n - 7, me_ > 3 ? me_ - 3 : 0), to = std::min(n, from + 7); f32 w = f32(to - from) * 62 + 74; shadow({x, y, w, 60}, {0, 0, 0, .5f * a}, 26); sign({x, y + 12}, Btn::LB, 30 * z, a); f32 q = x + 92; if (from > 0) rect({q - 26, y + 28, 5, 5}, a_(INK, .5f * a), 2.5f);
    for (u32 i = from; i < to; i++, q += 62) { bool f = i == me_; if (ids[i] < 100) smallThing((u32)ids[i], {q, y + 30}, 19, a_(INK, (f ? 1.f : .5f) * a)); else { char c[2] = {names[i][0], 0}; frame({q - 18, y + 12, 36, 36}, a_(INK, (f ? 1.f : .5f) * a), 2, 6); text({q, y + 12}, c, 26, a_(INK, (f ? 1.f : .5f) * a), Font::Bold, Align::Mid); } if (f) rect({q - 20, y + 58, 40, 4}, a_(BLAZE, a), 2); if (left_[i] > 1) { char t[8]; snprintf(t, sizeof t, "%u", left_[i]); text({q + 14, y + 34}, t, 20, a_(INK, .8f * a), Font::Mono); } }
    if (to < n) rect({q - 32, y + 28, 5, 5}, a_(INK, .5f * a), 2.5f);
}
}
