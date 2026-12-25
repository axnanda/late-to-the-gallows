// After he has been seen it is another farm: every lamp that was off goes on, work lights are carried out and set up towards where he was seen, doors that always stood open are locked, and nobody stands about alone.
// All of it can be watched, and all of it can be undone: a work light goes out with one round or one kick, a lock can be worked, and whoever sets up a lamp has both hands full.
#include "crew.h"
#include "../farm/farm.h"
#if __has_include("../mission/yard.h")
#include "../mission/yard.h"
#endif
#include "../fx/fx.h"
#include "../render/draw.h"
#include "../render/passes.h"
namespace mind {
namespace {
constexpr u32 STANDS = 4; struct Stand { V3 at; f32 yaw = 0; bool on = false, dead = false; };
struct AfterState { Stand stand[STANDS]; V3 plan[STANDS]; u64 locks[8] = {}; f64 next = 0; u32 locked = 0, lit = 0; f64 drillAt = -1; } A; struct Shown { draw::Obj obj; draw::Lamp lamp; phys::Body body; f32 k = 0; } S[STANDS]; f32 lampHigh = 1.6f, scale = 1;
enum Chore : u8 { None, Switch, Lock, Carry };
bool mayLock(const farm::Door& d) { if (d.locked || d.gone || d.wedged || d.slides || d.width > 1.5f || d.structure >= farm::structures().size()) return false; auto& n = farm::structures()[d.structure].name; return n.find("barn") == std::string::npos && n.find("silo") == std::string::npos && n.find("cold") == std::string::npos && d.name.find("cellar") == std::string::npos && d.name.find("hatch") == std::string::npos; }
}
bool ownLock(u32 d) { return d < 512 && A.locks[d >> 6] >> (d & 63) & 1; }
void afterStart() { A = {}; for (auto& s : S) { if (s.obj) draw::drop(s.obj); if (s.lamp) draw::drop(s.lamp); if (s.body) phys::drop(s.body); s = {}; } }
void afterSave(Out& o) { o.put((u32)sizeof A); o.put(A); } void afterLoad(In& i) { if (i.bad || i.get<u32>() != sizeof A) { i.bad = true; return; } afterStart(); A = i.get<AfterState>(); }
bool drillOf(Man& m, Brain& b) {
#if __has_include("../mission/yard.h")
    if (A.drillAt < 0 && yard::has(yard::Drill)) A.drillAt = W.time;
#endif
    if (A.drillAt < 0 || W.time - A.drillAt > 130 || W.alarm >= Alarm::Look || m.job == (u8)Job::Rider || m.job == (u8)Job::Officer || m.inside || dist(flat(m.p), {-80, 0, 400}) > 130) return false; auto& L = b.life; if (L.bit != Bit::None) lifeBreak(m, b); u32 k = 0; for (auto& o : crew()) { if (&o == &m) break; k++; } f32 a = f32(k % 12) * TAU / 12, r = k < 12 ? 2.6f : 4.f; const V3 c = spotAt("yard", {-66, YARD, 392}); if (!goTo(m, b, standAt(c + V3{std::sin(a) * r, 0, std::cos(a) * r}, .3f), 1.6f, .5f)) { faceWay(m, 4); return true; }
    turnTo(m, yawTo(m.p, c), 3); m.head = ease(m.head, .4f * std::sin(b.bob += W.dt), 3, W.dt); L.slung = true; static constexpr Gest G[] = {Gest::Fold, Gest::Hips, Gest::Pockets, Gest::Rub}; L.gest = G[k % 4]; if (dice().chance(.0012f)) { sayAny(m, "drill", 30); L.talkGest = Gest::Shrug; L.talkT = 1.4f; } if (W.time - A.drillAt > 128) { L.gest = Gest::None; L.slung = false; } return true;
}
void afterStep() {
    ev::each<Noise>([&](const Noise& n) { if (n.what != Noise::Horn || n.loud < 500) return; static f64 last = -99; if (W.time < last) last = -99; if (W.time - last < 20) return;   // the bell of the meeting house: the nearest who hears it wonders aloud, then somebody answers him
        Man* who = nullptr; f32 best = 150; for (auto& m : crew()) if (fit(m) && !gone(m) && m.doing == Do::Routine && m.p.y > n.at.y - 30) if (f32 d = dist(flat(m.p), flat(n.at)); d < best) best = d, who = &m;
        if (who && sayAny(*who, "bell", 30)) last = W.time; });
    ev::each<Hit>([&](const Hit& h) { for (auto& s : A.stand) if (s.on && !s.dead) if (V3 head = s.at + V3{0, lampHigh, 0}; dist(h.at, head) < .42f || dist(h.at, s.at + V3{0, .5f, 0}) < .3f) { s.dead = true; fx::Burst g{}; g.what = fx::Glass; g.at = head; g.dir = h.normal; g.count = 18; fx::burst(g); fx::Burst e{}; e.what = fx::Sparks; e.at = head; e.count = 14; fx::burst(e); ev::send(Noise{h.by, head, 34, Noise::Glass}); } }); ev::each<Blast>([&](const Blast& b) { for (auto& s : A.stand) if (s.on && !s.dead && dist(s.at, b.at) < 5 * std::cbrt(std::max(b.kg, .05f))) s.dead = true; });
    auto& M = crew(); for (auto& m : M) { auto& L = brainOf(m).life; if (L.sworn == 3 && (!fit(m) || m.doing != Do::Routine || m.knows >= Alarm::Hunt)) { L.sworn = 0; L.chore = None; L.crate = 0; } }
    if (!known() || W.time < A.next || W.alarm > Alarm::Look) return; A.next = W.time + 7; f64 s; if (!lost(s) || s < 25) return; const bool dark = W.sunLux < 500;
    for (auto& m : M) { auto& b = brainOf(m); auto& L = b.life; if (!fit(m) || gone(m) || m.inside || m.doing != Do::Routine || L.sworn || b.posted || b.drives || b.mate >= 0 || m.phone || m.job == (u8)Job::Rider || m.job == (u8)Job::Officer || (m.job == (u8)Job::Watch && !b.route) || m.nerve < 30) continue; bool other = false; for (auto& o : M) other |= brainOf(o).life.sworn == 3; if (other) return;
        auto give_ = [&](Chore c, u32 no, V3 at) { if (L.bit != Bit::None) lifeBreak(m, b); L.chore = c; L.choreNo = (u16)no; L.dragTo = at; L.choreT = 0; L.sworn = 3; L.ready = false; b.wayTo = {1e9f, 0, 0}; };
        if (dark) { auto& ls = farm::lights(); f32 best = 42; i32 w = -1; for (size_t i = 0; i < ls.size(); i++) if (!ls[i].on && !ls[i].dead && std::abs(ls[i].at.y - m.p.y) < 7) if (f32 d = dist(flat(ls[i].at), flat(m.p)); d < best) best = d, w = (i32)i; if (w >= 0) { give_(Switch, (u32)w, standAt(ls[(size_t)w].at, .3f)); return; } }
        if (A.lit < STANDS && (dark || W.hour > 16)) { const V3 F{-80, YARD, 400}, seen = seenWhere(); f32 far_ = dist(flat(seen), flat(F)); V3 u = far_ > 6 ? norm(flat(seen - F)) : ahead(f32(A.lit) * 1.9f); f32 a = (f32(A.lit & 1) * 2 - 1) * f32((A.lit + 1) / 2) * .8f; u = {u.x * std::cos(a) - u.z * std::sin(a), 0, u.x * std::sin(a) + u.z * std::cos(a)}; V3 at = standAt(F + u * clampf(far_ - 9, 20, 44), .5f); if (dist(at, m.p) < 90) { A.plan[A.lit] = at; give_(Carry, A.lit, at); return; } }
        if (A.locked < 5) { auto& ds = farm::doors(); f32 best = 34; i32 w = -1; for (size_t i = 0; i < ds.size() && i < 512; i++) if (!ownLock((u32)i) && ds[i].goal < .1f && mayLock(ds[i])) if (f32 d = dist(ds[i].at, m.p); d < best) best = d, w = (i32)i; if (w >= 0) { give_(Lock, (u32)w, standAt(ds[(size_t)w].at + flat(m.p - ds[(size_t)w].at) * .02f + norm(flat(ds[(size_t)w].out)) * .8f, .3f)); return; } } }
}
bool afterOf(Man& m, Brain& b) {
    auto& L = b.life; if (L.sworn != 3 || !L.chore) return false; if ((L.choreT += W.dt) > 90) { L.sworn = 0; L.chore = None; L.crate = 0; L.gest = Gest::None; L.slung = false; return false; } auto end = [&] { L.sworn = 0; L.chore = None; L.gest = Gest::None; L.slung = false; L.crate = 0; L.ready = false; A.next = W.time + 5; };
    if (!L.ready) { if (L.chore == Carry) { L.gest = Gest::Carry; L.slung = true; L.crate = 4; } if (!goTo(m, b, L.dragTo, L.chore == Carry ? 1.5f : 1.9f, .5f)) { faceWay(m, 4); m.head = ease(m.head, .55f * std::sin(W.dt * 0 + b.bob * 1.1f), 4, W.dt); b.bob += W.dt; return true; } L.ready = true; L.choreT = 0; }
    m.v = ease(m.v, {}, 7, W.dt); if (L.chore == Switch) { L.gest = Gest::Tool; L.slung = true; if (L.choreT < .8f) return true; farm::lightSwitch(L.choreNo, true); if (dice().chance(.6f)) sayAny(m, "aft.lamp", 40); end(); return true; }
    if (L.chore == Lock) { auto& D = farm::doors()[std::min<size_t>(L.choreNo, farm::doors().size() - 1)]; L.gest = Gest::Tool; L.slung = true; turnTo(m, yawTo(m.p, D.at), 5); if (L.choreT < 1.7f) return true; if (D.goal < .1f && !D.locked && !D.gone) { farm::openDoor(L.choreNo, 0, m.id); farm::lockDoor(L.choreNo, true); A.locks[L.choreNo >> 6] |= u64(1) << (L.choreNo & 63); A.locked++; ev::send(Noise{m.id, D.at, 14, Noise::Metal}); if (dice().chance(.6f)) sayAny(m, "aft.lock", 40); LOG("after: %s has locked %s", m.name, D.name.c_str()); } end(); return true; }
    V3 out = seenWhere(); const f32 yaw = yawTo(m.p, len2(out) > 1 ? out : m.p + flat(m.p - V3{-80, 0, 400})); turnTo(m, yaw, 3); m.stance = toward(m.stance, L.choreT < 1 ? .8f : .2f, W.dt * 3); if (L.choreT > .9f) L.crate = 0, L.gest = Gest::Tool; if (L.choreT < 3.4f) return true; auto& s = A.stand[L.choreNo % STANDS]; s.at = m.p + ahead(m.yaw) * .9f; s.at.y = floorAt(s.at.x, s.at.z); s.yaw = m.yaw; s.on = true; s.dead = false; A.lit = std::max<u32>(A.lit, L.choreNo + 1u); m.stance = 0; sayAny(m, "aft.lamp", 20); LOG("after: %s has put up a lamp at %.0f,%.0f", m.name, s.at.x, s.at.z); end(); return true;
}
void afterShow() {
    if (!res::vertices()) return; for (u32 i = 0; i < STANDS; i++) { auto& s = A.stand[i]; auto& q = S[i]; if (!s.on) continue; if (!q.obj) { auto m = res::model("prop/floodstand"); auto& b = res::get(m).box; const f32 h = b.hi.y - b.lo.y; scale = h > .1f && h < 20 ? 1.75f / h : 1; lampHigh = 1.62f; q.obj = draw::add(m, {s.at - V3{0, b.lo.y * scale, 0}, axisAngle({0, 1, 0}, s.yaw)}, V3{1, 1, 1} * scale); phys::Def d; phys::Shape c; c.half = {.22f, .85f, .22f}; c.at.p = {0, .85f, 0}; d.shapes.push_back(c); d.at = {s.at, axisAngle({0, 1, 0}, s.yaw)}; d.moves = false; d.mat = phys::Mat::Sheet; q.body = phys::add(d); blockWay(s.at, .3f, true); }
        if (s.dead) { if (q.lamp) draw::drop(q.lamp), q.lamp = {}; continue; } q.k = toward(q.k, 1, W.dt * 3); f32 fl = q.k < 1 ? q.k * (std::sin(q.k * 60) > -.2f ? 1.f : .25f) : 1; draw::Light l; V3 f = ahead(s.yaw); l.p = s.at + V3{0, lampHigh, 0} + f * .16f; l.range = 48; l.color = V3{.93f, .97f, 1} * (1500 * fl); l.radius = .09f; l.dir = norm(f + V3{0, -.17f, 0}); l.cosIn = .90f; l.cosOut = .55f; l.shadow = i < 2 && render::options().shadows > 1; l.fog = 1; if (q.lamp) draw::set(q.lamp, l); else q.lamp = draw::lamp(l); }
}
}
