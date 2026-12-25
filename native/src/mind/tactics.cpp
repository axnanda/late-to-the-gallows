// What makes a crowd a crew. Three habits that cost him something without anybody aiming better:
//   falling back   two have fallen in a few seconds: nobody dies for a woodpile. Half of them run to the next thing behind them while the other half empties a magazine, then the other way round; smoke and a machine stand in the gap
//   the walking wall   whoever sees nothing and has a mule, a sentry or a hand going the same way walks behind it, a hand on its back, until he stands where he sees
//   the house      he is in a room: nobody waits at the front door only. The two who cut him off each take a way out of that house and look at the door, not at him
#include "crew.h"
#include "../farm/farm.h"
#include "../guns/guns.h"
#include "../player/player.h"
#include "../robots/robots.h"
namespace mind {
namespace {
constexpr u32 MEN = 64; struct Wits { f64 fell[4] = {-99, -99, -99, -99}, peelAt = -999, wallAt[MEN]; u32 n = 0; u8 phase = 0, half[MEN] = {}; f32 t = 0; Id behind[MEN]; f64 still[MEN]; } X; // some seconds of a fight: not saved
bool hot() { return drawn() && W.alarm >= Alarm::Hunt; }
bool ready(const Man& m) { auto& b = brainOf(m); return fit(m) && !b.gone && !m.inside && m.armed && !m.carries && !sworn(b) && !b.drives && m.job != (u8)Job::Rider && m.job != (u8)Job::Tech && m.job != (u8)Job::Officer; }
void back(Man& m, V3 foe, bool says) { auto& b = brainOf(m); const V3 u = norm(flat(m.p - foe), {1, 0, 0}), ref = standAt(m.p + u * 19.f, .3f); V3 c; b.dAt = findCover(m, foe, 13, c, ref, dist(flat(m.p), flat(foe)) + 18) ? c : ref; b.duty = Duty::Back; b.dSince = W.time; m.doing = Do::Retreat; b.cover = NONE; b.inPlace = false; b.wayTo = {1e9f, 0, 0}; b.life.moves = false; b.life.hasOut = false; b.life.pair = -1; if (says) say(m.id, m.p, "fallback", 4, 40); }
void peel(V3 foe) {
    auto& M = crew(); if (X.phase == 1 && (X.t += W.dt) > 4.2f) { X.phase = 0; bool first = true; for (size_t i = 0; i < M.size() && i < MEN; i++) if (X.half[i] == 2) { if (ready(M[i]) && (M[i].doing == Do::Hold || M[i].doing == Do::Go)) back(M[i], foe, first), first = false; X.half[i] = 0; } return; }
    if (X.phase || W.time - X.peelAt < 70) return; static constexpr u32 most[] = {2, 2, 3, 3}; const u32 need = most[(u32)W.hard & 3]; u32 lost_ = 0; for (f64 q : X.fell) lost_ += W.time - q < 24; if (lost_ < need) return;
    size_t who[MEN]; u32 n = 0; V3 mid{}; for (size_t i = 0; i < M.size() && i < MEN; i++) if (auto& m = M[i]; ready(m) && (m.doing == Do::Hold || m.doing == Do::Go) && brainOf(m).life.rage <= 0 && dist(flat(m.p), flat(foe)) < 62) who[n++] = i, mid += m.p; if (n < 3) return; mid = mid * (1.f / f32(n));
    std::sort(who, who + n, [&](size_t a, size_t b) { const f32 x = dist2(M[a].p, foe), y = dist2(M[b].p, foe); return x < y || (x == y && a < b); }); X.peelAt = W.time; X.phase = 1; X.t = 0; for (f64& q : X.fell) q = -99; for (u32 i = 0; i < n; i++) { X.half[who[i]] = i < (n + 1) / 2 ? 1 : 2; if (i < (n + 1) / 2) back(M[who[i]], foe, i == 0); else sayAny(M[who[i]], "fgt.cover", 5); }
    for (u32 i = 0; i < n; i++) if (auto& m = M[who[i]]; brainOf(m).cans && brainOf(m).can == guns::SmokeCan) { auto& b = brainOf(m); b.cans--; const V3 to = mix(mid, foe, .35f), from = m.p + V3{0, 1.6f, 0} + ahead(m.yaw) * .4f; const f32 t = clampf(dist(flat(from), flat(to)) / 9, .5f, 1.6f); V3 v = flat(to - from) * (1 / t); v.y = (to.y + .1f - from.y) / t + 4.9f * t; guns::toss(m.id, from, v, guns::SmokeCan); say(m.id, m.p, "smoke", 5, 45); break; }
    const robots::Machine* w = nullptr; f32 bd = 70; for (auto& r : robots::all()) if ((r.type == robots::Type::Mule || r.type == robots::Type::Sentry) && !r.below && r.does != robots::Does::Out && r.does != robots::Does::Down && r.drive != robots::Drive::Off && r.drive != robots::Drive::Lost && r.drive != robots::Drive::Player) if (f32 d = dist(flat(r.p), flat(mid)); d < bd) bd = d, w = &r; if (w) orderTo(w->id, standAt(mix(mid, foe, .3f), .7f), 8);
    LOG("wits: %u fell in a few seconds, %u men go back by halves%s", lost_, n, w ? ", a machine stands in the gap" : "");
}
}
void witsStart() { X = {}; for (u32 i = 0; i < MEN; i++) X.wallAt[i] = X.still[i] = -99; }
void witsStep() { ev::each<Down>([](const Down& e) { if (Man* m = man(e.who); m && m->job != (u8)Job::Rider) X.fell[X.n++ % 4] = W.time; }); if (!hot()) { X.phase = 0; return; } peel(seenWhere()); }
bool witsOf(Man& m, Brain& b, u32 k) { // true: this step was his own
    if (!hot() || k >= MEN || !ready(m) || m.doing != Do::Hold) return false; const V3 foe = b.sees ? body().feet : m.seen; const f32 d = dist(flat(m.p), flat(foe));
    if (X.phase == 1 && X.half[k] == 2 && b.reload <= 0 && W.time - m.seenAt < 16) { m.v = ease(m.v, {}, 8, W.dt); m.stance = toward(m.stance, .15f, W.dt * 5); shoot(m, b, !b.sees); return true; }
    if (b.sees || b.reload > 0 || d < 13 || d > 90 || m.arm == Arm::Marksman) { X.behind[k] = {}; return false; }
    if (!X.behind[k]) { if ((tickOf() + k * 7) % 45 || W.time - X.wallAt[k] < 12) return false; f32 bd = 14; for (auto& r : robots::all()) { if ((r.type != robots::Type::Mule && r.type != robots::Type::Sentry && r.type != robots::Type::Hand) || r.below || r.drive == robots::Drive::Player || r.drive == robots::Drive::Off || r.drive == robots::Drive::Lost || r.does == robots::Does::Out || r.does == robots::Does::Down) continue; const V3 u = norm(flat(foe - r.p)); if (dot(flat(r.v), u) < .35f || dist(flat(r.p), flat(foe)) > d + 4) continue; u32 others = 0; for (u32 q = 0; q < MEN; q++) others += X.behind[q] == r.id; if (others >= (r.type == robots::Type::Hand ? 1u : 2u)) continue; if (f32 e = dist(flat(r.p), flat(m.p)); e < bd) bd = e, X.behind[k] = r.id; } if (!X.behind[k]) return false; X.still[k] = W.time; sayAny(m, "fgt.move", 12); LOG("wits: %s goes behind a machine", m.name); }
    const auto* r = robots::find(X.behind[k]); const V3 u = r ? norm(flat(foe - r->p)) : V3{}; if (r && dot(flat(r->v), u) > .2f) X.still[k] = W.time;
    if (!r || r->does == robots::Does::Out || r->does == robots::Does::Down || W.time - X.still[k] > 3.5) { X.behind[k] = {}; X.wallAt[k] = W.time; b.cover = NONE; b.inPlace = false; return false; } // it stands or lies: from here on he looks for himself
    u32 before = 0; for (u32 q = 0; q < k; q++) before += X.behind[q] == r->id; const V3 side{-u.z, 0, u.x}, at = r->p - u * (r->type == robots::Type::Hand ? 1.3f : 1.9f) + side * (before & 1 ? .75f : -.75f); const f32 e = dist(flat(m.p), flat(at)); b.blindT = 0; b.life.hasOut = false; b.inPlace = false;
    if (e > 1.2f) goTo(m, b, standAt(at, .3f), clampf(1.2f + e, 1.5f, 4.2f), .4f); else m.v = ease(m.v, flat(r->v) + flat(at - m.p) * 1.5f, 8, W.dt); m.stance = toward(m.stance, .45f, W.dt * 3); m.aim = toward(m.aim, .7f, W.dt * 3); if (e < 2.5f) turnTo(m, yawTo(m.p, foe), 5); else faceWay(m, 6); return true;
}
// ways out of the house he is in, the one farthest from those who hold him first. No: he is not in a house, or it has no such way
bool houseExit(V3 T, V3 from, u32 i, V3& at, V3& face) {
    if (!farm::room(T + V3{0, 1, 0})) return false; struct Way_ { V3 d, n; f32 v; } w[8]; u32 c = 0; for (auto& q : farm::doors()) { if (c >= 8 || !close(flat(q.at), flat(T), 14) || std::abs(q.at.y - T.y) > 3) continue; V3 n = norm(flat(q.out)); const V3 up{0, 1 + T.y - q.at.y, 0}; bool a = farm::room(q.at + n * 1.2f + up) != nullptr, b = farm::room(q.at - n * 1.2f + up) != nullptr; if (a == b) continue; if (a) n = -n; w[c++] = {q.at, n, dist(flat(q.at), flat(from))}; }
    if (i >= c) return false; std::sort(w, w + c, [](const Way_& a, const Way_& b) { return a.v > b.v; }); const V3 s{-w[i].n.z, 0, w[i].n.x}; at = standAt(w[i].d + w[i].n * 12.f + s * (i & 1 ? 5.f : -5.f), .4f); face = w[i].d; return true;
}
}
