// How they hunt together: what one of them sees all of them know (while the mast carries it), the last place and the way he went are kept for minutes, each comes from a side of its own, they push nearer at the same time, and who has a gun looks for a place that sees him, has a trunk beside it, lies higher and is no doorway. One place is looked at by one machine at a time, a few rays each: cheap.
#include "../deep/deep.h"
#include "unit.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../player/player.h"
namespace robots {
Field F; static std::vector<forest::Tree> stems;
f32 lastSeen() { return f32(std::min(1e6, W.time - F.lastAt)); }
void saw(u32 i, V3 at_, V3 v) { if (us[i].link < .2f) return; F.last = at_; F.lastV = v; F.lastAt = W.time; }
bool narrow(V3 p, f32 yaw, Id self, V3& out) {   // between two walls that stand close: a doorway, a passage; and which way is out of it. Whichever way the body has turned
    V3 c = p + V3{0, 1, 0}; for (u32 k = 0; k < 4; k++) { V3 r = right(yaw + f32(k) * PI / 4); auto a = phys::ray(c, c + r * .95f, phys::World, self); if (!a || kindOf(a.owner) == Kind::Tree) continue; auto b = phys::ray(c, c - r * .95f, phys::World, self); if (!b || kindOf(b.owner) == Kind::Tree) continue;
        V3 f = fwd(yaw + f32(k) * PI / 4); if (dot(f, fwd(yaw)) < -.1f) f = -f; if (phys::ray(c, c + f * 2.8f, phys::World, self)) f = -f; out = onGround(p + f * 2.8f); return true; }
    return false;
}
V3 whereNow(u32 i) {   // the last place, further along his way the longer it is ago, and for each of them another spot round it
    f32 age = lastSeen(); const Unit& u = us[i]; f32 R = age < 3 ? std::min(u.ring, F.ring) * .7f : std::min(55.f, 4 + age * 1.1f); f32 a = u.sector && age < 12 ? u.bear : f32(i) * 2.39996f + std::floor(age / 9) * 1.7f; V3 c = F.last + F.lastV * (std::min(age, 14.f) * .8f); return onGround(c + V3{std::sin(a), 0, std::cos(a)} * (R * (age < 3 ? 1.f : .35f + .65f * f32((i * 7 + u32(age / 9)) % 5) * .25f)));
}
void field(f32 dt) {   // four times a second: who takes which side, and how near they are to come
    if (stems.capacity() < 64) stems.reserve(64); struct One { u32 i; f32 a; }; static One one[64]; u32 n = 0, there = 0; f32 age = lastSeen(); const Level& L = LEVELS[(u32)W.hard & 3];
    for (u32 i = 0; i < ms.size(); i++) { Unit& u = us[i]; const Machine& m = ms[i]; u.sector = false; if (n >= 64 || (m.drive != Drive::Warden && m.drive != Drive::Rider) || m.type == Type::Bird || m.type == Type::Hornet || m.type == Type::Thread || age > 25 || u.link < .2f || u.fall != Fall::No) continue; if (m.does != Does::Hunt && m.does != Does::Go && m.does != Does::Look) continue; V3 d = flat(m.p - F.last); if (len2(d) > 75 * 75) continue; one[n++] = {i, std::atan2(d.x, d.z)}; there += len(d) < F.ring + 7; }
    if (n) { std::sort(one, one + n, [](const One& a, const One& b) { return a.a < b.a || (a.a == b.a && a.i < b.i); }); // counted from behind the widest gap between two of them, so that nobody has to cross another's way
        u32 first = 0; f32 gap = -1; for (u32 k = 0; k < n; k++) { f32 g = k ? one[k].a - one[k - 1].a : one[0].a + TAU - one[n - 1].a; if (g > gap) gap = g, first = k; } auto on = [&](u32 k) { f32 a = one[(first + k) % n].a - one[first].a; return a < 0 ? a + TAU : a; }; f32 step_ = n < 2 ? 0 : n == 2 ? 2.1f : TAU / f32(n), shift = 0; for (u32 k = 0; k < n; k++) shift += on(k) - f32(k) * step_; shift /= f32(n);
        for (u32 k = 0; k < n; k++) { Unit& u = us[one[(first + k) % n].i]; u.bear = wrapAngle(one[first].a + on(k) + clampf(shift + f32(k) * step_ - on(k), -1.6f, 1.6f)); u.sector = true; } }
    // the ring round him closes when enough of them stand on it, or when they have waited long enough: then all at once
    if (age > 20 || W.alarm < Alarm::Look) { F.ring = 26; F.ringAt = W.time; } else if (n && (there * 3 >= n * 2 || W.time - F.ringAt > 9)) F.ring = std::max(age > 2.5f ? 3.f : L.ring, F.ring - (age > 2.5f ? 1.6f : .8f) * dt); if (F.ringAt > W.time) F.ringAt = W.time;
}
void posts(u32 i, f32 dt) {
    Machine& m = ms[i]; Unit& u = us[i]; V3 him = u.seen; u.postT += dt; if (u.posted) { u.postK -= dt * .10f; if (dist2(flat(u.post), flat(him)) > sq(u.ring + 14)) u.postK = -9; if (u.sector) { V3 o = flat(u.post - him); u.postK -= dt * .5f * std::max(0.f, std::abs(wrapAngle(std::atan2(o.x, o.z) - u.bear)) - .4f); } /* on the wrong side by now */ }
    bool sees = u.seenAge < .6f; if (u.posted && !sees && len(flat(u.post - m.p)) < 1.2f && u.postT > 2.2f) u.postK = -9;     // stands there and sees nothing: another one
    u.ring = std::min(F.ring, 26.f); f32 base = u.sector ? u.bear : yawTo(him, m.p) + PI, a = base + u.rng.range(-.55f, .55f), r = std::max(4.f, u.ring + u.rng.range(-3.5f, 5.f)); V3 p = him + V3{std::sin(a), 0, std::cos(a)} * r; f32 k = 0;
    // points a body cannot stand on are no places: a trunk beside it is, a trunk in it is not
    stems.clear(); if (!deep::under(p)) forest::near(onGround(p), 2.6f, stems); f32 beside = 9; for (auto& t : stems) { f32 q = len(flat(t.p - p)) - t.radius; if (q < .42f) { if (!u.posted) u.goal = him; return; } if (t.radius > .09f) beside = std::min(beside, q); } if (beside < 1.1f) k += .8f;
    p = onGround(p); if (!deep::under(p) && land::spot(p.x, p.z).water > .3f) return; k += clampf((p.y - him.y) * .09f, -.5f, .7f) - len(flat(p - m.p)) * .035f - std::abs(wrapAngle(a - base)) * .5f; for (u32 q = 0; q < ms.size(); q++) if (q != i && us[q].posted && ms[q].does == Does::Hunt && dist2(us[q].post, p) < 9) k -= .9f;
    if (u.posted && k + 2 < u.postK + .25f) return; V3 e = p + V3{0, 1.38f, 0}, h = him + V3{0, std::max(.4f, player::signs().height * .6f), 0}; if (phys::clear(e, h, m.id, W.player)) k += 2 * (1 - .6f * forest::cover(e, h));
    if (k <= u.postK + .25f && u.posted) return; V3 s = norm(flat(him - p), {1, 0, 0}), side{-s.z, 0, s.x}; if (phys::ray(p + V3{0, 1, 0}, p + V3{0, 1, 0} + side * .9f, phys::World) && phys::ray(p + V3{0, 1, 0}, p + V3{0, 1, 0} - side * .9f, phys::World)) return; if (phys::ray(p + V3{0, 2.2f, 0}, p + V3{0, .5f, 0}, phys::World)) return;   // in a doorway, or in a wall
    u.post = p; u.postK = k; u.postT = 0; u.posted = true;
}
}
