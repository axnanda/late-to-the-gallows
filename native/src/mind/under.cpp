// The two or three men who live in the halls underneath. Nobody relieves them, no radio reaches them; they walk their rounds through the shelter and the works, and they are afraid of what hangs in the nursery: near it they walk fast and look round, and when one of the bodies is awake they run for the dormitory and wait.
// They see and hear like all others (men.cpp asks for that), but the plan of those up there does not reach them. Whoever is sure of him shouts, and the wire carries it up (deep::raise). They fire after a word of warning.
#include "crew.h"
#include "under.h"
#include "../deep/deep.h"
#include "../farm/farm.h"
#include "../player/player.h"
#include <iterator>
namespace mind {
namespace {
struct Round { const char* room[8]; u32 n; };
constexpr Round ROUND[UNDER] = {{{"deep.dorm1", "deep.canteen", "deep.radio", "deep.lock", "deep.generator", "deep.spine", "deep.maproom", "deep.canteen"}, 8}, {{"deep.office", "deep.sickbay", "deep.washroom", "deep.ringeast", "deep.canteen", "deep.kitchen", "deep.ringnorth", "deep.dorm2"}, 8}, {{"deep.lowwest", "deep.lowspine", "deep.pumps", "deep.loweast", "deep.assembly", "deep.coldplant", "deep.lobby2", "deep.lobby1"}, 8}};
struct Corner { V3 at; bool there = false; }; Corner corner[UNDER][8], refuge; f32 hideT[UNDER], sawT[UNDER]; f64 saidAt;
bool roomAt(const char* n, V3& out) { for (auto& v : deep::voids()) if (v.name == n) { out = deep::nearest({v.x, v.y0, v.z}, 6); return true; } return false; }
bool word(Man& m, const char* key, f32 gap) { if (W.time - saidAt < 3 && W.time >= saidAt) return false; saidAt = W.time; say(m.id, m.p, key, gap, 18); return true; }
}
u32 underCount() { static constexpr u8 n[] = {2, 2, 3, 3}; return deep::any() ? n[(u32)W.hard & 3] : 0; }
bool underStart(u32 k, V3& at) { if (k == 0) { saidAt = -99; refuge = {}; V3 r; if (roomAt("deep.dorm2", r)) refuge = {r, true}; } if (k >= UNDER) return false; hideT[k] = sawT[k] = 0; bool any = false; for (u32 i = 0; i < 8; i++) { auto& c = corner[k][i]; c = {}; V3 p; if (roomAt(ROUND[k].room[i], p)) { c = {p, true}; if (!any) at = p; any = true; } } return any; }
void underStep(Man& m, Brain& b, const Sensed& o) {
    const u32 k = std::min(b.role - UNDER_ROLE, UNDER - 1); const auto& P = body(); const f32 d = dist(m.p, P.feet); m.inside = true; b.duty = Duty::None; if (d > 35 && !deep::under(P.feet + V3{0, .3f, 0})) { m.v = {}; return; } /* nobody sees him: he stands still and costs nothing */ m.knows = deep::hotBelow() ? Alarm::Hunt : Alarm::Calm; sawT[k] = std::max(0.f, sawT[k] - W.dt * .5f);
    if (b.stagger > 0) { b.stagger -= W.dt; m.v = {}; return; } if (b.reload > 0 && (b.reload -= W.dt) <= 0) { b.reload = 0; b.mag = 30; }
    if (o.looked) { b.see = o.see; b.sees = o.see > 0; if (b.sees) { m.sure = std::min(1.3f, m.sure + o.see * o.dt); noticed(m.id, m.p, 'e', clampf(m.sure)); if (m.sure > .28f) { b.lookT = 2.5f; b.lookYaw = yawTo(m.p, P.feet); if (!b.huh) { b.huh = true; word(m, "huh", 10); } } } else { m.sure = std::max(0.f, m.sure - .12f * o.dt); if (m.sure <= .05f) b.huh = false; } }
    const bool sees = b.sees && m.sure >= 1; if (sees) { if (W.time - m.seenAt > 10) { noticed(m.id, m.p, 'e', 1, whyLine('e', d)); word(m, "dw.contact", 5); sawT[k] = 0; } m.seen = P.feet; m.seenAt = W.time; deep::raise(P.feet, true); sawT[k] += W.dt * 1.5f; }
    if (o.ear >= 1 && W.time - b.heardAt > .9) { b.heardAt = W.time; b.lookT = 4; b.lookYaw = yawTo(m.p, o.earAt); noticed(m.id, m.p, 'a', clampf(o.ear * .5f)); if (!sees && (o.ear > 2 || ++b.heardN > 2)) { b.heardN = 0; if (deep::dread(o.earAt) > .5f) word(m, "dw.moved", 12); /* it came from in there: he does not go and look */ else { m.seen = deep::nearest(o.earAt, 3); b.lookTill = W.time + 14; word(m, "dw.noise", 12); } } }
    // it walks: away from here. Whoever has him before his eyes at the same time fires first
    const f32 fear = deep::dread(m.p); if (fear > .55f && deep::awake() && !sees) { if (hideT[k] <= 0) { nerve(m, -10); word(m, "dw.awake", 20); } hideT[k] = 30; }
    if (hideT[k] > 0 && refuge.there && !(sees && d < 12)) { hideT[k] -= W.dt; m.doing = Do::Wait; m.aim = toward(m.aim, .5f, W.dt * 2); if (goTo(m, b, refuge.at + V3{f32(k) * 1.1f - 1, 0, 0}, 4.2f, .8f)) { m.stance = toward(m.stance, .9f, W.dt * 2); turnTo(m, b.lookT > 0 ? b.lookYaw : m.yaw + .2f * std::sin(f32(W.time) + f32(k)) * W.dt, 2); if (hideT[k] < 20 && hideT[k] > 19.9f) word(m, "dw.hide", 30); } else { m.stance = 0; faceWay(m, 7); } return; }
    if (sees || (W.time - m.seenAt < 5 && deep::hotBelow())) { m.doing = Do::Hold; const V3 foe = sees ? P.feet : m.seen; if (sees && d < 34) { m.v = ease(m.v, {}, 8, W.dt); m.stance = toward(m.stance, d > 9 ? .7f : .2f, W.dt * 3); if (sawT[k] > 1.8f || drawn()) shoot(m, b, false); else { m.aim = toward(m.aim, 1, W.dt * 3); turnTo(m, yawTo(m.p, foe), 6); } } else { m.stance = toward(m.stance, .2f, W.dt * 3); m.aim = toward(m.aim, .8f, W.dt * 2); if (goTo(m, b, deep::nearest(foe, 3), 2.4f, 1.5f)) turnTo(m, m.yaw + 1, 1.2f); else faceWay(m, 6); } return; }
    if (W.time < b.lookTill || deep::hotBelow()) { // he goes and looks, his gun half up; once they all know of him he goes where he was last
        m.doing = Do::Search; const V3 at = W.time < b.lookTill ? m.seen : deep::nearest(deep::lastBelow() + V3{std::sin(f32(k) * 2.1f + std::floor(f32(W.time) / 11)) * 5, 0, std::cos(f32(k) * 2.1f + std::floor(f32(W.time) / 11)) * 5}, 4); m.lamp = true; m.stance = toward(m.stance, .15f, W.dt); m.aim = toward(m.aim, .6f, W.dt * 2); if (deep::dread(at) > .5f || goTo(m, b, at, 1.9f, 1.4f)) { m.v = ease(m.v, {}, 8, W.dt); turnTo(m, b.lookT > 0 ? b.lookYaw : m.yaw + std::sin(f32(W.time) * .8f + f32(k)), 1.4f); } else faceWay(m, 5); b.lookT -= W.dt; m.head = .5f * std::sin(f32(W.time) * 1.4f + f32(k)); return;
    }
    // his round
    m.doing = Do::Routine; m.stance = toward(m.stance, 0, W.dt * 3); m.aim = toward(m.aim, .16f, W.dt * 2); const farm::Feed feed = m.p.y > 289 ? farm::Feed::DeepA : farm::Feed::DeepB; const bool dark = !farm::power(feed); m.lamp = dark || fear > .3f; if (dark && !b.missed) { b.missed = true; nerve(m, -8); word(m, "dw.dark", 30); } else if (!dark) b.missed = false;
    if (b.lookT > 0) { b.lookT -= W.dt; m.v = ease(m.v, {}, 6, W.dt); turnTo(m, b.lookYaw, 3); return; } const auto& c = corner[k][b.at % 8]; if (!c.there) { b.at = u8((b.at + 1) % 8); return; }
    if (b.wait > 0) { b.wait -= W.dt; m.v = ease(m.v, {}, 6, W.dt); m.head = .7f * std::sin(f32(W.time) * .6f + f32(k)); if (b.wait <= 0) b.at = u8((b.at + 1) % 8); return; }
    if (goTo(m, b, c.at, fear > .25f ? 2.3f : 1.25f, 1)) { b.wait = 7 + dice().f() * 12; static const char* const TALK[] = {"dw.count", "dw.bell", "dw.pipes", "dw.years", "dw.tenth", "dw.light"}; if (d < 30 && dice().chance(.6f)) word(m, TALK[dice().below((u32)std::size(TALK))], 120); } else { faceWay(m, 5); m.head = (fear > .25f ? .9f : .35f) * std::sin(f32(W.time) * (fear > .25f ? 2.2f : .8f) + f32(k)); if (fear > .4f && d < 25) word(m, "dw.pass", 90); }
}
}
