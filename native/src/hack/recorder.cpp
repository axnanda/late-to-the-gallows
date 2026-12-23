// The clockwork recorder: the analog twin of a voice tape. No radio, so the mast never hears it and a lamp of WARDEN never lights. A man speaks near you: record him. Crouch, set it down, wind it: four seconds later his voice stands there and the next man goes to look, calm, because he knows that voice. The man himself is not fooled.
#include "in.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../render/res.h"
#include <cstdio>
#include <cstring>
namespace hack {
struct Clockwork { char key[32]; Id of; V3 at; f32 yaw, till; bool set, ran; }; static Clockwork c; static char heardKey[32]; static Id heardOf; static f64 heardAt; static draw::Obj obj; static bool drawn_;
static bool have() { if (bare()) return false; for (auto& s : mission::loadout().kit) if (s == "recorder") return true; return false; }
void clockStart() { c = {}; heardKey[0] = 0; heardOf = {}; heardAt = -99; if (obj) draw::drop(obj); obj = {}; drawn_ = false; } void clockSave(Out& o) { o.put(c); } void clockLoad(In& i) { c = i.get<Clockwork>(); drawn_ = false; }
static void run() {
    c.ran = true; ev::send(Said{c.of, c.at + V3{0, .2f, 0}, c.key, 25}); mind::Man* best = nullptr; f32 m = 32; bool himself = false;
    for (auto& p : mind::men()) if (p.alive && !p.down && !p.tied && !p.heldBy && p.seat < 0 && dist(p.p, c.at) < m && (p.doing == mind::Do::Routine || p.doing == mind::Do::Look || p.doing == mind::Do::Talk)) { if (p.id == c.of) { himself = true; continue; } m = dist(p.p, c.at); best = mind::man(p.id); }
    if (best && send(best->id, c.at)) { ev::send(Said{best->id, best->p + V3{0, 1.6f, 0}, "going", 25}); char b[80]; snprintf(b, sizeof b, "%s goes to the voice", best->name ? best->name : "Somebody"); act(b); }
    else if (himself) { if (auto* p = mind::man(c.of)) mind::tell({p->node, mind::Says::Noise, c.at, 8, .5f, W.time, {}, 0, false}); act("\"That was me.\""); } else act("Nobody near enough to hear it");
}
void clockStep() {
    if (!have()) return; V3 p = player::me().p;
    ev::each<Said>([&](const Said& s) { if (!s.key || !s.key[0] || kindOf(s.who) != Kind::Person || s.who == W.player || dist(s.at, p) > 12 || (c.set && !c.ran && c.till <= 0)) return; if (auto* m = mind::man(s.who); m && m->alive && !m->down) { snprintf(heardKey, sizeof heardKey, "%s", s.key); heardOf = s.who; heardAt = W.time; } });
    if (!c.set && W.time - heardAt < 4 && !(c.of == heardOf && !strcmp(c.key, heardKey))) if (auto* m = mind::man(heardOf)) player::offer({"Record", m->name ? m->name : "his voice", heardOf, p + V3{0, 1, 0}, .4f, 0x4820}, [](const player::Offer&) { memcpy(c.key, heardKey, sizeof c.key); c.of = heardOf; cue(Cue::Catch, player::me().p); act("Eight seconds of his voice"); });
    if (!c.set && c.key[0] && player::me().stance > .5f) player::offer({"Set down", "the recorder", W.player, p, .5f, 0x4821}, [](const player::Offer&) { c.at = player::me().p; c.yaw = player::me().yaw; c.set = true; c.ran = false; c.till = 4; drawn_ = false; cue(Cue::Play, c.at); act("It runs: four seconds"); });
    if (c.set) { if (!c.ran && (c.till -= W.dt) <= 0) run(); if (c.ran && dist(c.at, p) < 1.6f) player::offer({"Pick up", "the recorder", W.player, c.at, .4f, 0x4822}, [](const player::Offer&) { c.set = false; c.key[0] = 0; draw::show(obj, false); act("Rewound"); }); }
    if (c.set && !drawn_) { drawn_ = true; Pose at{c.at + V3{0, .03f, 0}, yawPitchRoll(c.yaw, 0)}; if (!obj) obj = draw::add(res::model("gear/recorder"), at); draw::jump(obj, at); draw::show(obj, true); }
}
}
namespace hack { void clockTest(Id of, const char* key, V3 at) { snprintf(c.key, sizeof c.key, "%s", key); c.of = of; c.at = at; c.set = true; c.ran = false; c.till = 4; drawn_ = false; } }   // for the test: as if set down there
