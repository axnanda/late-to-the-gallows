// What is not as it was. People know their place: a door that stood shut, a lamp that burned, a coat over a camera, a machine somebody switched off, a friend who is not at his post, blood on the leaves.
// Whoever walks by and really sees it goes there, puts it right and draws his conclusion: the first door was the wind, the second was somebody. Close doors behind you, dress your wounds, hide who sleeps.
#include "crew.h"
#include "../farm/farm.h"
#include "../forest/forest.h"
#include "../fx/fx.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../player/player.h"
#include "../robots/specs.h"
namespace mind {
namespace {
struct Change { Task task = Task::None; V3 at; u32 no = NONE; Id on; f64 since = 0; bool seen = false; };
struct Drop { V3 at; f64 t = -999; };
struct ChangeState { Change c[32]; u64 normal[2] = {} /* doors that belong open */, theirs[2] = {}, deadLamp[2] = {}, wasDead[2] = {}; bool first = true; u8 doors = 0 /* found open so far */; Drop drop[64]; u32 drops = 0; V3 dropAt; u32 tick = 0; } S;
bool bit(const u64* b, u32 i) { return i < 128 && (b[i >> 6] >> (i & 63) & 1); } void set(u64* b, u32 i, bool on) { if (i >= 128) return; u64 m = u64(1) << (i & 63); if (on) b[i >> 6] |= m; else b[i >> 6] &= ~m; }
Change* have(Task t, u32 no, Id on) { for (auto& c : S.c) if (c.task == t && c.no == no && c.on == on) return &c; return nullptr; }
void news(Task t, V3 at, u32 no, Id on, bool is) { Change* c = have(t, no, on); if (!is) { if (c) *c = {}; return; } if (c) { c->at = at; return; } Change* o = &S.c[0]; for (auto& q : S.c) if (q.task == Task::None) { o = &q; break; } else if (q.since < o->since) o = &q; *o = {t, at, no, on, W.time, false}; }

void watch() { // three times a second: compares the world with what they think is normal
    auto& D = farm::doors(); if (S.first) { S.first = false; for (u32 i = 0; i < D.size(); i++) set(S.normal, i, D[i].goal > .5f); auto& L = farm::lights(); for (u32 i = 0; i < L.size(); i++) set(S.wasDead, i, L[i].dead); return; }
    for (u32 i = 0; i < D.size() && i < 128; i++) { bool open = D[i].goal > .5f, odd = open != bit(S.normal, i) && !D[i].gone && D[i].name != "boom" /* cars and machines go through there all day */; if (!odd) set(S.theirs, i, false); news(Task::Shut, D[i].at, i, {}, odd && !bit(S.theirs, i)); }
    auto& L = farm::lights(); for (u32 i = 0; i < L.size() && i < 128; i++) news(Task::Lamp, L[i].at, i, {}, L[i].dead && !bit(S.wasDead, i));
    for (auto& v : hack::devices()) if (v.kind == hack::Dev::Camera || v.kind == hack::Dev::Trail) news(Task::Uncover, v.at, NONE, v.id, v.covered > 0);
    for (auto& r : robots::all()) if (!robots::flies(r.type) && !r.below) news(Task::Restart, r.p, NONE, r.id, r.does == robots::Does::Out && r.battery > .03f);
    for (auto& m : crew()) { auto& b = brainOf(m); bool post = !b.route && (m.job == (u8)Job::Gate || m.job == (u8)Job::Wall || m.job == (u8)Job::Watch) && b.outside; news(Task::Post, b.post, NONE, m.id, post && !b.gone && m.alive && !m.inside && (m.down || m.tied) && b.bodyT <= 0); }
    auto& P = player::me(); f32 leak = 0; for (auto& w : P.wounds) if (!w.care) leak += w.bleeds; if (leak > .25f && !P.inCar && P.ground && !close(P.p, S.dropAt, 2.2f)) { S.dropAt = P.p; if (land::spot(P.p.x, P.p.z).water < .05f) { S.drop[S.drops++ % 64] = {P.p, W.time}; fx::mark(fx::BloodMark, P.p + V3{0, .02f, 0}, land::normal(P.p.x, P.p.z), clampf(.07f + leak * .03f, .07f, .2f)); } }
}
f32 sightOf(const Man& m) { return W.sunLux > 800 ? 26.f : W.sunLux > 60 ? 18.f : m.lamp ? 15.f : 7.f; }
bool inView(const Man& m, V3 at, f32 range, Id skip) { V3 e = m.p + V3{0, 1.62f, 0}, v = flat(at - m.p); f32 d = len(v); if (d > range || std::abs(at.y - m.p.y) > 6 || (d > 1.6f && dot(v, ahead(m.yaw + m.head)) < .5f * d)) return false; if (d < 1.6f) return true; V3 to = e + (at - e) * (1 - .45f / std::max(1.f, dist(e, at))); return forest::cover(e, to) < .6f && phys::clear(e, to, m.id, skip); }
const char* whereIs(const Man& m) { static const char* const k[][2] = {{"Dunphy", "where.dunphy"}, {"Amsden", "where.amsden"}, {"Moody", "where.moody"}, {"Fitch", "where.fitch"}, {"Grady", "where.grady"}}; for (auto& q : k) if (!strcmp(q[0], m.name)) return q[1]; return "missing"; }

void see(Man& m, Brain& b) { // one man looks about him, four times a second
    if (!outside(m) || m.phone || m.carries || (m.doing != Do::Routine && m.doing != Do::Search && m.doing != Do::Look && m.doing != Do::Post && m.doing != Do::Sweep) || b.sees || W.alarm >= Alarm::Hunt || listening()) return; f32 r = sightOf(m);
    for (auto& c : S.c) {
        if (c.task == Task::None || c.seen || W.time - c.since < (c.task == Task::Post ? 25 : 1.5) || !close(flat(c.at), flat(m.p), r)) continue; V3 at = c.at + V3{0, c.task == Task::Post ? 1.2f : c.task == Task::Restart ? .5f : 0, 0}; if (!inView(m, at, c.task == Task::Uncover ? std::min(r, 14.f) : r, c.on)) continue;
        Id who = c.on; bool again = false; const char* key = nullptr; f32 sure = .5f, radius = 9; switch (c.task) {
            case Task::Shut: again = S.doors > 0; S.doors = u8(std::min(250, S.doors + 1)); key = again ? "door.again" : bit(S.normal, c.no) ? "door.open" : "door.shut"; break;
            case Task::Lamp: if (W.sunLux > 600) continue; key = "lamp.dead"; again = false; break;
            case Task::Uncover: key = "coat"; again = true; sure = .8f; break;
            case Task::Restart: { auto* q = robots::find(c.on); key = q && q->health > 0 ? "one.off" : "one.broken"; again = true; sure = .7f; break; }
            case Task::Post: { Man* f = man(c.on); if (f) key = whereIs(*f); again = false; break; }
            default: break; }
        if (!give(m, c.task, c.at, who, c.no)) continue; c.seen = true; if (key) say(m.id, m.p, key, 2, 20); nerve(m, again ? -6.f : -3.f); if (again) callIn(m, b, Says::Noise, c.at, radius, sure); return;
    }
    if (m.doing != Do::Search || !b.hasHole) for (u32 i = 0; i < 64; i++) { auto& d = S.drop[i]; if (W.time - d.t > 300 || !close(d.at, m.p, W.sunLux > 200 ? 6.f : m.lamp ? 5.f : 2.f)) continue; if (!inView(m, d.at + V3{0, .1f, 0}, 7, W.player)) continue; bool other = false; for (auto& o : crew()) other |= brainOf(o).task == Task::Trail; if (other || !give(m, Task::Trail, d.at, {}, i)) return; say(m.id, m.p, "blood", 10, 22); callIn(m, b, Says::Noise, d.at, 8, .7f); return; }
}
}

void changeStart() { S = {}; } void theirDoor(u32 d) { set(S.theirs, d, true); } u32 changes() { u32 n = 0; for (auto& c : S.c) n += c.task != Task::None && !c.seen; return n; }
void changeSave(Out& o) { o.put((u32)sizeof S); o.put(S); } void changeLoad(In& i) { if (i.bad || i.get<u32>() != sizeof S) { i.bad = true; return; } S = i.get<ChangeState>(); }
void changeStep() { S.tick++; if (S.tick % 20 == 9) watch(); auto& M = crew(); if (!M.empty()) { u32 k = S.tick % 16; for (u32 i = k; i < M.size(); i += 16) see(M[i], brainOf(M[i])); } }

bool give(Man& m, Task t, V3 at, Id on, u32 no) {
    if (!outside(m) || m.heldBy || m.carries || m.doing == Do::Errand || m.doing == Do::Flee || m.doing == Do::GiveUp || m.doing == Do::Take || m.doing == Do::Call || m.doing == Do::Retreat) return false; auto& b = brainOf(m); if (b.sees && m.sure >= .6f) return false;
    m.doing = Do::Errand; b.task = t; b.taskAt = at; b.taskOn = on; b.taskNo = no; b.taskT = 0; b.taskSince = W.time; b.hasHole = false; return true;
}
void bodySeen(Man& m, Man& f) { // he sleeps: shake him. He bleeds: bind it. Whoever is nearest does it, the others keep looking outwards
    if (!f.down || !f.alive || f.heldBy) return; for (auto& o : crew()) if (&o != &m && fit(o) && ((o.doing == Do::Errand && brainOf(o).taskOn == f.id) || o.carries == f.id)) return; auto& b = brainOf(m); if (b.sees || (W.alarm >= Alarm::Hunt && W.time - m.seenAt < 6)) return;
    if (f.blood >= 90) give(m, Task::Wake, f.p, f.id); else if (!brainOf(f).bound) give(m, Task::Bind, f.p, f.id);
}
void taskStep(Man& m, Brain& b, u32) {
    auto end = [&] { m.doing = Do::Routine; b.task = Task::None; b.taskOn = {}; b.taskT = 0; if (b.act == 3 || b.act == 4) b.act = 0; m.stance = 0; };
    if (W.time - b.taskSince > 70 && b.task != Task::Trail && b.task != Task::Walk) return end(); if (W.time - b.taskSince > 150) return end();
    m.lamp = W.sunLux < 200; bool help = b.task == Task::Wake || b.task == Task::Bind; Man* f = help ? man(b.taskOn) : nullptr; if (help) { if (!f || !f->alive || !f->down || f->heldBy) return end(); b.taskAt = f->p; } if (b.task == Task::Restart) if (auto* r = robots::find(b.taskOn)) b.taskAt = r->p;
    f32 pace = help ? 3.6f : b.task == Task::Trail ? 2.1f : b.task == Task::Walk ? 1.35f : 1.7f, near_ = help ? 1.0f : b.task == Task::Restart ? 1.3f : b.task == Task::Uncover || b.task == Task::Lamp ? 2.4f : b.task == Task::Walk ? 5.f : 1.5f; b.bob += W.dt;
    if (b.taskT <= 0) { m.aim = toward(m.aim, b.task == Task::Trail || W.alarm >= Alarm::Look ? .5f : 0, W.dt * 2); if (!goTo(m, b, b.taskAt, pace, near_)) { faceWay(m, 4.5f); f32 e = wrapAngle(yawTo(m.p, b.taskAt) - m.yaw); m.head = b.task == Task::Walk ? .6f * std::sin(b.bob * .9f) : clampf(e, -.9f, .9f); return; } b.taskT = .001f; if (b.task == Task::Wake) say(m.id, m.p, "wake", 4, 14); else if (b.task == Task::Bind) say(m.id, m.p, "bind", 4, 14); }
    b.taskT += W.dt; m.v = ease(m.v, {}, 8, W.dt); bool hands = help || b.task == Task::Restart; if (hands || b.task == Task::Shut) turnTo(m, yawTo(m.p, b.taskAt), 4); m.stance = toward(m.stance, hands ? 1.f : 0.f, W.dt * 3); b.act = hands ? 3 : b.act; f32 T = b.taskT;
    switch (b.task) {
        case Task::Shut: if (T > .5f && b.taskNo < farm::doors().size() && T - W.dt <= .5f) { farm::openDoor(b.taskNo, bit(S.normal, b.taskNo) ? 1.f : 0.f, m.id); news(Task::Shut, {}, b.taskNo, {}, false); } if (T > .9f) m.head = 1.0f * std::sin((T - .9f) * 2.2f); if (T > 3.8f) { if (S.doors < 2) say(m.id, m.p, "door.wind", 20, 12); end(); } break;
        case Task::Wake: if (T > 4.5f) { nerve(m, 6); f->blood = 100; wakeUp(*f, brainOf(*f)); nerve(*f, -20); later(brainOf(*f), "woke", 2.2f); if (Node* n = nodeOf(f->id)) tell({n->id, Says::Noise, f->p, 14, .8f, W.time, {}}); end(); } break;
        case Task::Bind: if (T > 6) { brainOf(*f).bound = true; f->blood = std::max(f->blood, 60.f); end(); b.friendDown = f->id; m.doing = Do::Carry; b.since = W.time; b.wait = 0; say(m.id, m.p, "carry", 5); } break;
        case Task::Restart: { auto* r = robots::find(b.taskOn); if (!r || r->does != robots::Does::Out) return end(); if (r->health <= 0) { if (T > 2.5f) { nerve(m, -4); end(); } break; } if (T > 3.2f) { robots::switchOn(b.taskOn); news(Task::Restart, {}, NONE, b.taskOn, false); say(m.id, m.p, "restarted", 5, 14); end(); } break; }
        case Task::Uncover: if (T > 1.8f) { hack::uncover(b.taskOn); end(); } break;
        case Task::Lamp: m.head = .9f * std::sin(T * 1.6f); if (T > 5) end(); break;
        case Task::Post: m.head = 1.0f * std::sin(T * 1.4f); if (T > 5.5f) { callIn(m, b, Says::Noise, m.p, 16, .7f); later(b, "post.empty", 1); if (Man* q = man(b.taskOn)) brainOf(*q).missed = true; end(); } break;
        case Task::Walk: m.head = .9f * std::sin(T * .8f); if (T > 11) { say(m.id, m.p, "nothing", 10); end(); } break;
        case Task::Trail: { u32 best = NONE; f64 t0 = b.taskNo < 64 ? S.drop[b.taskNo].t : 0, t = 1e18; for (u32 i = 0; i < 64; i++) if (S.drop[i].t > t0 + .01 && S.drop[i].t < t && close(S.drop[i].at, b.taskAt, 9)) { t = S.drop[i].t; best = i; } if (best != NONE) { b.taskNo = best; b.taskAt = S.drop[best].at; b.taskT = 0; b.looked++; if (b.looked % 5 == 4) { callIn(m, b, Says::Noise, b.taskAt, 7, .8f); noticed(m.id, m.p, 'e', .6f, "He follows your blood."); } break; } m.head = 1.0f * std::sin(T * 1.5f); if (T > 4) { say(m.id, m.p, "blood.end", 10); b.lookYaw = m.yaw; end(); } break; }
        default: end(); break;
    }
}
}
