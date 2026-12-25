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
struct Corner { V3 at; f32 yaw = 0; Gest gest = Gest::None; bool there = false, place = false /* one of the spots hall.* of that room: he leans, mends, looks at something */; }; Corner corner[UNDER][8], refuge; f32 hideT[UNDER], sawT[UNDER]; f64 saidAt;
// How each of them fights. He fires from beside something, not from the middle of the room; who has lost him waits a moment with his gun on that door, and the other one comes round by another way
struct Fight { V3 cover, out /* one step beside it: from there he sees */, via /* the room he goes round by */; f32 t = 0, lookT = 0, waitT = 0; bool has = false, round = false, been = false; u8 k = 0, room = 0; f64 wentAt = -99, doorAt = -99; V3 foe; }; Fight fights[UNDER]; std::vector<V3> ways_;
bool roomAt(const char* n, V3& out) { for (auto& v : deep::voids()) if (v.name == n) { out = deep::nearest({v.x, v.y0, v.z}, 6); return true; } return false; }
constexpr struct { const char* kind; Gest gest; } HABIT[] = {{"lean", Gest::Wall}, {"guard", Gest::Fold}, {"view", Gest::Hips}, {"smoke", Gest::Pockets}, {"coffee", Gest::Hips}, {"fix", Gest::Tool}, {"phone", Gest::Ear}, {"locker", Gest::Tool}, {"pile", Gest::Scratch}};
void placeIn(const char* room, u32 pick, Corner& c) { // names are hall.<kind>.<room><number>, made by tools/farm_deep_dress.py
    const std::string_view r = std::string_view(room).substr(5); const farm::Spot* got[16]; Gest how[16]; u32 n = 0;
    for (auto& s : farm::spots()) { if (s.name.rfind("hall.", 0) != 0 || std::abs(s.at.y - c.at.y) > 1.2f) continue; for (auto& h : HABIT) if (s.kind == h.kind && n < 16) { std::string_view tail = std::string_view(s.name).substr(5 + s.kind.size() + 1); while (!tail.empty() && tail.back() >= '0' && tail.back() <= '9') tail.remove_suffix(1); std::string_view q = r; while (!q.empty() && q.back() >= '0' && q.back() <= '9') q.remove_suffix(1); if (tail == q && s.name.compare(5 + s.kind.size() + 1, r.size(), r) == 0) got[n] = &s, how[n++] = h.gest; } }
    if (!n) return; const u32 i = pick % n; const V3 at = deep::nearest(got[i]->at, 1.2f); if (dist2(at, got[i]->at) > 1.5f) return; c.at = at; c.yaw = got[i]->yaw; c.gest = how[i]; c.place = true;
}
bool word(Man& m, const char* key, f32 gap) { if (W.time - saidAt < 3 && W.time >= saidAt) return false; saidAt = W.time; say(m.id, m.p, key, gap, 18); return true; }
// a place within a few steps from where a crouched man is not seen and a step beside it he sees him. A few places a step are tried, so it costs nothing
void lookForCover(Man& m, Fight& f, V3 foe, u32 no) {
    const V3 eye = foe + V3{0, 1.45f, 0}; for (u32 q = 0; q < 3; q++) { const f32 a = f32(f.k) * 2.39996f + f32(no), r = 1.f + .28f * f32(f.k % 20); f.k++; V3 c = m.p + V3{std::sin(a) * r, 0, std::cos(a) * r}; const V3 n = deep::nearest(c, .5f); if (std::abs(n.y - m.p.y) > .6f || dist2(flat(n), flat(c)) > .3f) continue; const f32 d = len(flat(n - foe)); if (d < 4.5f || phys::clear(eye, n + V3{0, .72f, 0}, m.id, W.player)) continue;
        const V3 u = norm(flat(foe - n)), side{-u.z, 0, u.x}; for (f32 o : {.0f, .8f, -.8f, 1.2f, -1.2f}) { const V3 e = n + side * o; if (o != 0 && !deep::clear(n, e)) continue; if (!phys::clear(e + V3{0, 1.5f, 0}, foe + V3{0, 1.2f, 0}, m.id, W.player)) continue; if (dist2(f.cover, n) > .01f) { bool taken = false; for (auto& x : fights) taken |= &x != &f && x.has && dist2(x.cover, n) < 1.4f; if (taken) continue; } f.cover = n; f.out = e; f.has = true; f.foe = foe; f.t = 0; return; } }
}
// another way to him: over a room that lies neither on the short way nor behind it. Tries one room a step
bool lookForRound(Man& m, Fight& f, V3 foe) {
    auto& V = deep::voids(); static V3 come[UNDER]; const u32 no = u32(&f - fights); if (f.room == 0) { if (!deep::way(m.p, foe, ways_) || ways_.size() < 2) { f.room = 255; return false; } come[no] = norm(flat(ways_[ways_.size() - 1] - ways_[ways_.size() - 2])); }
    if (f.room >= V.size() || f.room == 255) { f.room = 255; return false; } const auto& v = V[f.room++]; if (v.name.empty() || !v.walk || std::abs(v.y0 - foe.y) > 1.5f) return false; const V3 c = deep::nearest({v.x, v.y0, v.z}, 2); const f32 d = dist(c, foe); if (d < 5 || d > 26 || dist(c, m.p) > 32 || !deep::way(c, foe, ways_) || ways_.size() < 2) return false;
    const V3 in = norm(flat(ways_[ways_.size() - 1] - ways_[ways_.size() - 2])); if (dot(in, come[no]) > .1f) return false; for (auto& q : ways_) if (dist2(flat(q), flat(m.p)) < 6) return false; f.via = c; f.round = true; f.been = false; return true;
}
// Where he looks next: the rooms round the last place, the nearest first, each man others. Fourteen seconds for one, and he does not begin again while there are more
V3 searchAt(u32 k, V3 p) {
    static struct { V3 at, last; f64 till = -99; u32 no = 0; } R[UNDER]; auto& r = R[k]; const V3 L = deep::lastBelow(); if (W.time < r.till && r.till - W.time < 60 && dist2(L, r.last) < 36) return r.at; if (dist2(L, r.last) >= 36) r.no = k; else r.no += 2; r.last = L; struct C { f32 d; V3 p; } best[8]; u32 n = 0; const f32 most = std::abs(p.y - L.y) > 4 ? 40.f : 28.f;
    for (auto& v : deep::voids()) { if (v.name.empty() || !v.walk || std::abs(v.y0 - L.y) > 2) continue; const V3 q{v.x, v.y0, v.z}; const f32 d = dist(q, L); if (d > most) continue; u32 at = n; if (n < 8) n++; else if (best[7].d <= d) continue; else at = 7; while (at > 0 && best[at - 1].d > d) best[at] = best[at - 1], at--; best[at] = {d, q}; }
    r.at = n ? deep::nearest(best[r.no % n].p + V3{dice().range(-1.5f, 1.5f), 0, dice().range(-1.5f, 1.5f)}, 4) : deep::nearest(L, 4); r.till = W.time + 14 + dist(p, r.at) / 2; return r.at;
}
}
u32 underCount() { static constexpr u8 n[] = {2, 2, 3, 3}; return deep::any() ? n[(u32)W.hard & 3] : 0; }
bool underStart(u32 k, V3& at) { if (k == 0) { saidAt = -99; refuge = {}; V3 r; if (roomAt("deep.dorm2", r)) refuge = {r, true}; } if (k >= UNDER) return false; hideT[k] = sawT[k] = 0; fights[k] = {}; ways_.reserve(200); bool any = false; for (u32 i = 0; i < 8; i++) { auto& c = corner[k][i]; c = {}; V3 p; if (roomAt(ROUND[k].room[i], p)) { c.at = p; c.there = true; placeIn(ROUND[k].room[i], k * 3 + i, c); p = c.at; if (!any) at = p; any = true; } } return any; }
void underStep(Man& m, Brain& b, const Sensed& o) {
    const u32 k = std::min(b.role - UNDER_ROLE, UNDER - 1); const auto& P = body(); const f32 d = dist(m.p, P.feet); m.inside = true; b.duty = Duty::None; b.life.gest = Gest::None; if (d > 35 && !deep::under(P.feet + V3{0, .3f, 0})) { m.v = {}; return; } /* nobody sees him: he stands still and costs nothing */ m.knows = deep::hotBelow() ? Alarm::Hunt : Alarm::Calm; sawT[k] = std::max(0.f, sawT[k] - W.dt * .5f);
    if (b.stagger > 0) { b.stagger -= W.dt; m.v = {}; return; } if (b.reload > 0 && (b.reload -= W.dt) <= 0) { b.reload = 0; b.mag = 30; }
    if (o.looked) { b.see = o.see; b.sees = o.see > 0; if (b.sees) { m.sure = std::min(1.3f, m.sure + o.see * o.dt); noticed(m.id, m.p, 'e', clampf(m.sure)); if (m.sure > .28f) { b.lookT = 2.5f; b.lookYaw = yawTo(m.p, P.feet); if (!b.huh) { b.huh = true; word(m, "huh", 10); } } } else { m.sure = std::max(0.f, m.sure - .12f * o.dt); if (m.sure <= .05f) b.huh = false; } }
    const bool sees = b.sees && m.sure >= 1; if (sees) { if (W.time - m.seenAt > 10) { noticed(m.id, m.p, 'e', 1, whyLine('e', d)); word(m, "dw.contact", 5); sawT[k] = 0; } m.seen = P.feet; m.seenAt = W.time; deep::raise(P.feet, true); sawT[k] += W.dt * 1.5f; }
    if (o.ear >= 1 && W.time - b.heardAt > .9) { b.heardAt = W.time; b.lookT = 4; b.lookYaw = yawTo(m.p, o.earAt); noticed(m.id, m.p, 'a', clampf(o.ear * .5f)); if (!sees && (o.ear > 1.3f || ++b.heardN > 2)) { b.heardN = 0; if (deep::dread(o.earAt) > .5f) word(m, "dw.moved", 12); /* it came from in there: he does not go and look */ else { m.seen = deep::nearest(o.earAt, 3); b.lookTill = W.time + 14; word(m, "dw.noise", 12); } } }
    // it walks: away from here. Whoever has him before his eyes at the same time fires first
    const f32 fear = deep::dread(m.p); if (fear > .55f && deep::awake() && !sees) { if (hideT[k] <= 0) { nerve(m, -10); word(m, "dw.awake", 20); } hideT[k] = 30; }
    if (hideT[k] > 0 && refuge.there && !(sees && d < 12)) { hideT[k] -= W.dt; m.doing = Do::Wait; m.aim = toward(m.aim, .5f, W.dt * 2); if (goTo(m, b, refuge.at + V3{f32(k) * 1.1f - 1, 0, 0}, 4.2f, .8f)) { m.stance = toward(m.stance, .9f, W.dt * 2); turnTo(m, b.lookT > 0 ? b.lookYaw : m.yaw + .2f * std::sin(f32(W.time) + f32(k)) * W.dt, 2); if (hideT[k] < 20 && hideT[k] > 19.9f) word(m, "dw.hide", 30); } else { m.stance = 0; faceWay(m, 7); } return; }
    auto& F_ = fights[k]; const f64 ago = W.time - m.seenAt; if (!sees && ago > 60) F_ = {};
    if (sees || (ago < 16 && deep::hotBelow())) {
        m.doing = Do::Hold; const V3 foe = sees ? P.feet : m.seen; F_.t += W.dt; if (sees) { F_.waitT = 0; F_.round = false; F_.room = 0; }
        if (F_.has && (dist2(F_.foe, foe) > 16 || dist2(F_.cover, foe) < 9)) F_.has = false, F_.k = 0; if (!F_.has && F_.k < 60 && sees && d > 4) lookForCover(m, F_, foe, k);
        const bool free_ = drawn() || sawT[k] > 1.8f;
        if (sees && !free_) { m.v = ease(m.v, {}, 8, W.dt); m.stance = toward(m.stance, .1f, W.dt * 3); m.aim = toward(m.aim, 1, W.dt * 3); turnTo(m, yawTo(m.p, foe), 6); return; }   // a word first, and his gun on him
        if (F_.has && ago < 7) { // in and out: three seconds he stands and fires, two he sits behind it. Hurt or with an empty gun he stays down
            const f32 beat = std::fmod(F_.t + f32(k) * 1.7f, 5.2f); const bool in = b.reload > 0 || beat > 3.3f || b.life.press > .8f; const V3 to = in ? F_.cover : F_.out; const f32 l = len(flat(to - m.p)); if (l > 1.6f) { goTo(m, b, to, 3.4f, .25f); m.stance = toward(m.stance, .3f, W.dt * 4); if (sees && l < 4) shoot(m, b, false); else faceWay(m, 7); if (F_.t > 6) F_.has = false; return; }
            m.v = ease(m.v, l > .08f ? flat(to - m.p) * (std::min(2.2f, l * 5) / l) : V3{}, 10, W.dt); m.stance = toward(m.stance, in ? 1.f : .1f, W.dt * 4); if (!in && (sees || ago < 3)) { shoot(m, b, !sees); if (F_.t > 3 && dice().chance(.003f)) sayAny(m, "fgt.set", 14); } else { m.aim = toward(m.aim, .5f, W.dt * 3); turnTo(m, yawTo(m.p, foe), 5); } return; }
        if (sees && d < 34) { // nothing to stand behind: he fires on the move, back and to the side
            const V3 u = norm(flat(m.p - foe), {1, 0, 0}), side{-u.z, 0, u.x}; const f32 w = std::sin(f32(W.time) * .9f + f32(k) * 2) > 0 ? 1.f : -1.f; const V3 q = m.p + side * (w * .8f) + u * (d < 6 ? .8f : 0.f); m.v = ease(m.v, deep::clear(m.p, q) ? norm(q - m.p) * 1.1f : V3{}, 5, W.dt); m.stance = toward(m.stance, d > 9 ? .7f : .2f, W.dt * 3); shoot(m, b, false); return; }
        // he has him no longer. The first waits and watches that corner, then goes there slowly; the second goes round
        F_.waitT += W.dt; if (!F_.round && F_.room != 255 && k != 0) lookForRound(m, F_, foe); m.stance = toward(m.stance, .25f, W.dt * 3); m.aim = toward(m.aim, .8f, W.dt * 2);
        if (F_.round) { if (!F_.been) { if (F_.wentAt < m.seenAt) { F_.wentAt = W.time; sayAny(m, "fgt.move", 8); } if (goTo(m, b, F_.via, 3.2f, 1.2f)) F_.been = true; faceWay(m, 7); } else if (goTo(m, b, deep::nearest(foe, 3), 2.f, 1.5f)) turnTo(m, m.yaw + 1, 1.2f); else faceWay(m, 6); return; }
        if (F_.waitT < 3.5f + f32(k)) { m.v = ease(m.v, {}, 8, W.dt); turnTo(m, yawTo(m.p, foe), 5); if (F_.waitT > 2 && F_.waitT < 2.1f) sayAny(m, "fgt.quiet", 15); return; }
        if (goTo(m, b, deep::nearest(foe, 3), 2.1f, 1.5f)) turnTo(m, m.yaw + 1, 1.2f); else faceWay(m, 6); return; }
    if (W.time < b.lookTill || deep::hotBelow()) { // he goes and looks, his gun half up; once they all know of him he goes where he was last
        m.doing = Do::Search; const V3 at = W.time < b.lookTill ? m.seen : searchAt(k, m.p); m.lamp = true; m.stance = toward(m.stance, .15f, W.dt); m.aim = toward(m.aim, .6f, W.dt * 2); if (deep::dread(at) > .5f || goTo(m, b, at, 1.9f, 1.4f)) { m.v = ease(m.v, {}, 8, W.dt); turnTo(m, b.lookT > 0 ? b.lookYaw : m.yaw + std::sin(f32(W.time) * .8f + f32(k)), 1.4f); } else faceWay(m, 5); b.lookT -= W.dt; m.head = .5f * std::sin(f32(W.time) * 1.4f + f32(k)); return;
    }
    // his round
    m.doing = Do::Routine; m.stance = toward(m.stance, 0, W.dt * 3); m.aim = toward(m.aim, .16f, W.dt * 2); const farm::Feed feed = m.p.y > 289 ? farm::Feed::DeepA : farm::Feed::DeepB; const bool dark = !farm::power(feed); m.lamp = dark || fear > .3f; if (dark && !b.missed) { b.missed = true; nerve(m, -8); word(m, "dw.dark", 30); } else if (!dark) b.missed = false;
    if (b.lookT > 0) { b.lookT -= W.dt; m.v = ease(m.v, {}, 6, W.dt); turnTo(m, b.lookYaw, 3); return; } const auto& c = corner[k][b.at % 8]; if (!c.there) { b.at = u8((b.at + 1) % 8); return; }
    if (b.wait > 0) { b.wait -= W.dt; m.v = ease(m.v, {}, 6, W.dt); m.head = .7f * std::sin(f32(W.time) * .6f + f32(k)); if (c.place) { turnTo(m, c.yaw, 3); b.life.gest = c.gest; if (c.gest == Gest::Tool) m.head *= .3f; } if (b.wait <= 0) b.at = u8((b.at + 1) % 8); return; }
    if (goTo(m, b, c.at, fear > .25f ? 2.3f : 1.25f, c.place ? .35f : 1.f)) { b.wait = 7 + dice().f() * 12; static const char* const TALK[] = {"dw.count", "dw.bell", "dw.pipes", "dw.years", "dw.tenth", "dw.light"}; if (d < 30 && dice().chance(.6f)) word(m, TALK[dice().below((u32)std::size(TALK))], 120); } else { faceWay(m, 5); m.head = (fear > .25f ? .9f : .35f) * std::sin(f32(W.time) * (fear > .25f ? 2.2f : .8f) + f32(k)); if (fear > .4f && d < 25) word(m, "dw.pass", 90); }
}
}
