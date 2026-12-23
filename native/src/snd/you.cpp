// You: breath that follows what the body needs, a heart when it is bad, teeth in the cold, pain.
#include "desk.h"
#include "../player/player.h"
namespace snd {
static f32 effort, breathT, gasp, heartT, teethT, painT; static bool inhale, holding; static f32 bloodWas, strengthWas; static f64 hurtAt;
void startYou() { effort = 0; breathT = 1; gasp = 0; heartT = 0; teethT = 9; painT = 12; inhale = holding = false; bloodWas = 5000; strengthWas = 100; hurtAt = -9; }
void stepYou(f32 dt) {
    auto& m = player::me(); if (m.dead || W.inVan) return; f32 v = len(flat(m.v)), need = std::max({m.running ? .9f : clampf(v / 6) * .5f, clampf(1 - m.breath) * .95f, clampf((60 - m.strength) / 60) * .55f}); if (m.inCar) need = std::min(need, .3f);
    if (m.strength < strengthWas - 3 && W.time - hurtAt > .25) { hurtAt = W.time; f32 d = clampf((strengthWas - m.strength) / 60, .05f, 1); self("hurt", .55f + d * .8f, 1, .05f); gasp = 2 + d * 8; breathT = .5f; inhale = false; } strengthWas = m.strength; bloodWas = m.blood;
    effort += (need - effort) * std::min(1.f, dt * (need > effort ? .5f : .045f + (1 - effort) * .05f)); gasp = std::max(0.f, gasp - dt); f32 e = effort; bool hold = m.aiming > .9f && m.running == false && C.run.down && m.breath > .1f; if (hold != holding) { holding = hold; if (hold) self("breath_hold", .5f); else { self("breath_out", .9f); breathT = .7f; inhale = true; } }
    if (!holding && (breathT -= dt) < 0) { inhale = !inhale; f32 rate = 1 / (4.4f - e * 3.25f); breathT = (inhale ? .42f : .58f) / rate * R.range(.92f, 1.08f); int set = gasp > 0 || e > .82f ? 2 : e > .32f ? 1 : 0; static const char* N[3][2] = {{"breath_out", "breath_in"}, {"breath_work_out", "breath_work_in"}, {"breath_gasp_out", "breath_gasp_in"}}; f32 g = e < .05f ? .22f + m.aiming * .25f : clampf(.25f + e * 1.5f, .25f, 1.6f); if (e > .92f && !inhale && R.chance(.3f)) self("breath_hard", 1); else self(N[set][inhale], g, .97f + e * .04f); if (!inhale && W.weather.tempC < 2 && e < .5f && R.chance(.25f)) self("breath_cold", .4f, 1, .1f); }
    if ((m.warmth < .45f || W.weather.tempC < -4) && (teethT -= dt) < 0) { teethT = R.range(6, 16); self("teeth", .3f + (1 - m.warmth) * .5f); }
    f32 bad = std::max(clampf((4100 - m.blood) / 1500), m.down ? .8f : 0.f), bpm = 72 + e * 80 + bad * 40; if ((heartT -= dt) < 0) { heartT = std::max(.3f, heartT + 60 / bpm); if (bad > .05f || e > .95f) self("heart", .35f + bad * .9f, .92f + bpm / 900); } if (m.strength < 45 && (painT -= dt) < 0) { painT = R.range(9, 22); self("groan", .35f + (45 - m.strength) / 45 * .4f); }
}
}
