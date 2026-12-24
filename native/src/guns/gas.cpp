// What the player's own gun gives off beside the muzzle's blast (that is fx/'s, from the event Shot): the breath out of the port when the breech opens, the thread of smoke that rises from a warm barrel, the hot air over it; and the rest of the push that he and the picture get.
#include "own.h"
#include "../render/draw.h"
namespace guns {
bool powder(const Spec& s) { return s.speed > 0 && s.tool == Tool::None && !s.sling && s.feed != Feed::Crank && !(s.load.size() && s.load[0].arrow); }
f32 blow(const Spec& s, bool soft);
namespace {
f32 warm /* 0..1.4: how hot the barrel is, for the eye only */, due, portIn = -1; u32 counted; bool cycled;
V3 port(const Spec& s) { Pose g = guns_ask::gunNow(); if (auto m = res::model(s.model)) if (auto* p = res::get(m).point("eject")) return g * p->at.p; return g * V3{.02f, .03f, s.hands == 1 ? -.03f : -.08f}; }
void breath(const Spec& s, f32 strong) { Pose g = guns_ask::gunNow(); fx::Burst b{fx::Port, port(s), norm(rot(g.q, {.85f, .55f, .12f})), clampf(std::sqrt(s.gram * s.pellets / 11), .6f, 1.6f)}; b.seconds = strong; fx::burst(b); }
// The push. hands.cpp gives the climb that has to be fought; this is the blow on top of it, which one feels and which is over at once: the gun comes back into the shoulder and jumps, the head goes with it. By the weight of the gun and what it throws
void push(const Spec& s) {
    const Load* l = heldLoad(); const Muzzle& z = muzzles()[std::min<size_t>(rig.slot[rig.now].muzzle, muzzles().size() - 1)]; f32 k = blow(s, l && l->loud < .5f) * z.kick * (rig.rested ? .7f : 1); if (s.automatic && rig.burst) k *= .8f;
    player::kick(.021f * k * (s.hands == 1 ? 2.1f : 1), .021f * k * (std::fmod(f32(rig.shots % 1000) * .618034f, 1.f) * .75f - .45f), std::min(3.f, 1.15f * k * (s.hands == 1 ? .8f : 1)));
}
}
f32 blow(const Spec& s, bool soft) { return powder(s) ? std::max(.5f, std::min(.34f * std::sqrt(std::min(s.recoil, 60.f) * (soft ? .4f : 1)), 2.4f) * (1 + 1.1f * smooth(14, 55, s.recoil))) : 0; }
void gasStart() { warm = due = 0; portIn = -1; counted = 0; cycled = false; }
f32 barrelHeat() { return warm; }
void gasStep(f32 dt) {
    const Spec* s = held(); if (rig.shots < counted) counted = rig.shots; if (!s || !powder(*s)) { counted = rig.shots; warm = std::max(0.f, warm - dt * .4f); return; }
    if (rig.shots != counted) { counted = rig.shots; push(*s); warm = std::min(1.4f, warm + clampf(.55f * std::sqrt(s->gram * s->pellets / 11), .16f, .9f)); due = .10f; if (s->cycle == Cycle::Self) portIn = .025f; cycled = false; }
    if (portIn >= 0 && (portIn -= dt) < 0) { portIn = -1; if (s->feed != Feed::Break && s->key != "revolver" && s->key != "six") breath(*s, 1); }
    if (rig.doing == Doing::Cycle && rig.done > .28f && !cycled && warm > .1f) { cycled = true; breath(*s, 1.2f); } if (rig.doing != Doing::Cycle) cycled = false;   // bolt, lever, pump: it comes when he opens
    if (rig.raise < .5f) return; if (warm > .45f) fx::heat(guns_ask::muzzleNow(), (warm - .45f) * 1.4f); if (warm > .08f && (due -= dt) <= 0) { due = .042f; fx::burst({fx::Thread, guns_ask::muzzleNow(), rot(guns_ask::gunNow().q, {0, .5f, -.6f}), clampf(warm * 1.2f, .25f, 1)}); }
    warm = std::max(0.f, warm - dt * (.16f + .22f * warm));
}
}
