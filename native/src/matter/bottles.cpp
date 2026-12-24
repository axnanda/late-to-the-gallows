// A gas bottle with a hole in it: the jet drives it about, it spins and howls, the gas may take fire, and then it is over at once. Furniture that loses a leg before it falls apart is here too.
#include "inner.h"
#include "bits.h"
#include "mesh.h"
#include "../fx/fx.h"
#include "../guns/guns.h"
#include "../player/player.h"
#include "../snd/snd.h"
namespace matter {
namespace {
struct Jet { Id of, by; V3 at, out; f32 left = 0, howl = 0; bool lit = false; } jets[8]; u32 nextJet;
}
void bottlesStart() { for (auto& j : jets) j = {}; nextJet = 0; }
static bool bottle(const Thing& t) { return t.kind == "propane"; }
void bottleShot(u32 i, V3 at, V3 dir, f32 joule, Id by) {
    auto& t = T[i]; if (!bottle(t) || t.fuel < .2f || joule < 300) return; for (auto& j : jets) if (j.of == t.id) { if (j.lit || R.chance(.35f)) j.left = std::min(j.left, .15f), j.lit = true; return; } if (!t.body) return;
    Pose in = inverse(t.at); V3 l = in * at, out = flat(rot(in.q, -dir)); auto& j = jets[nextJet++ % std::size(jets)]; j = {t.id, by, l, norm(norm(V3{l.x, 0, l.z}, {1, 0, 0}) * .8f + norm(out, {}) * .4f + V3{0, R.range(-.3f, .5f), 0}), R.range(3.f, 6.5f), 0, R.chance(clampf(.18f + joule / 16000, 0, .6f))}; phys::moves(t.body, true); phys::wake(t.body); X[i].is = Is::Loose; X[i].asleep = false;
}
void bottlesStep() {
    ev::each<Hit>([](const Hit& h) { if (h.gun && kindOf(h.on) == Kind::Thing) if (i32 i = idxOf(h.on); i >= 0) bottleShot((u32)i, h.at, h.dir, h.joule, h.by); });
    for (auto& j : jets) if (j.of) { i32 i = idxOf(j.of); if (i < 0) { j = {}; continue; } auto& t = T[(size_t)i]; if (!t.body || X[(size_t)i].is == Is::Held) { j = {}; continue; } Pose p = phys::pose(t.body); V3 at = p * j.at, out = rot(p.q, j.out); f32 k = clampf(j.left / 2.5f, .15f, 1); j.left -= W.dt; t.fuel = std::max(0.f, t.fuel - W.dt * 1.3f); phys::wake(t.body); phys::push(t.body, out * (-430 * k * W.dt), at + V3{0, .02f, 0}); if (V3 v = phys::vel(t.body); len(v) > 15) phys::setVel(t.body, v * (15 / len(v)), phys::spin(t.body));
        u32 step = (u32)(W.time * 60); if (step % 3 == 0) fx::burst({j.lit ? fx::Flame : fx::Steam, at, out, j.lit ? .9f : .7f, 0, {}, 0}); if (step % 6 == 0 && j.lit) ignite(at + out * .5f, .5f, .4f); if ((j.howl -= W.dt) <= 0) { j.howl = .5f; snd::Play s; s.at = at; s.gain = .9f * k; s.pitch = 1.2f + .4f * k; s.vary = .1f; snd::play("scrape_metal", s); ev::send(Noise{j.by, at, 80, Noise::Metal}); }
        if (heatAt(p.p) > 9000) j.lit = true; if (j.lit && (j.left <= 0 || R.chance(W.dt * .22f))) { V3 q = p.p; Id by = j.by; f32 kg = .35f + .06f * t.fuel; j = {}; for (int n = 0; n < 4; n++) scrap(q + V3{R.gauss(), R.f(), R.gauss()} * .15f, {R.range(.06f, .15f), .003f, R.range(.05f, .12f)}, V3{R.gauss(), .6f + R.f(), R.gauss()} * 9.f, R.u()); drop(t.id); guns::explode(q, kg, 1, by); continue; } if (j.left <= 0) { t.fuel = 0; j = {}; } }
}
// ---- furniture: the leg that was struck goes first. true: it stands on without it
bool losesPart(u32 i, V3 at, V3 dir, f32 joule) {
    auto& t = T[i]; auto& x = X[i]; auto& k = kinds()[t.row]; const size_t n = k.solid.size(); if (n < 4 || n > 16 || (x.made && !x.lost) || !roomForMade() || !t.body) return false; const V3 s{t.size.x / std::max(k.size.x, 1e-4f), t.size.y / std::max(k.size.y, 1e-4f), t.size.z / std::max(k.size.z, 1e-4f)}; const V3 l = inverse(t.at) * at; f32 all = 0, best = 1e9f; u32 pick = NONE, left = 0; auto vol = [](const phys::Shape& q) { return q.half.x * q.half.y * q.half.z * 8; };
    for (u32 q = 0; q < n; q++) all += vol(k.solid[q]); for (u32 q = 0; q < n; q++) { if (x.lost >> q & 1) continue; left++; auto& o = k.solid[q]; if (vol(o) > all * .34f) continue; V3 d = l - o.at.p * s; for (int a = 0; a < 3; a++) d[a] = std::max(0.f, std::fabs(d[a]) - o.half[a] * s[a]); if (f32 e = len(d); e < best) best = e, pick = q; } if (pick == NONE || left <= 2) return false;
    const u32 look = stuffLook(t.mat); auto put = [&](const phys::Shape& o, const Pose& p) { V3 h = o.half * s; if (o.t == phys::Shape::Cylinder) h = {o.r * s.x * .86f, o.half.y * s.y, o.r * s.z * .86f}; boxInto(max3(h, {.004f, .004f, .004f}), p, {p.p.x, p.p.z}); }; M.clear(1); for (u32 q = 0; q < n; q++) if (q != pick && !(x.lost >> q & 1)) put(k.solid[q], {k.solid[q].at.p * s, k.solid[q].at.q}); const u32 model = finish(look); if (!model) return false; auto o = k.solid[pick]; const f32 m = t.mass * clampf(vol(o) / std::max(all, 1e-6f), .02f, .4f); const Pose was = t.at * Pose{o.at.p * s, o.at.q}; const Mat mat = t.mat; const V3 v = phys::vel(t.body), w = phys::spin(t.body);
    hide(i); if (x.made) dropMade(x.made); x.made = model; x.lost |= u16(1u << pick); t.mass = std::max(.3f, t.mass - m); unhide(i); giveBody(i, v + dir * std::min(2.f, std::sqrt(joule * .08f / t.mass)), w); V3 z = (o.t == phys::Shape::Cylinder ? V3{o.r * 2, o.half.y * 2, o.r * 2} : o.half * 2) * s; int a; longAxis(z, a); const f32 other = std::max(z[(a + 1) % 3], z[(a + 2) % 3]); u32 pm = stuff(mat).how == Stuff::Splinter ? board(z, a, .02f + other * .5f, 0, R.u(), R.u(), look) : boxModel(z * .5f, look); Thing* q = pm ? make((u32)kindRow("slat"), was, {}, z, pm, false) : nullptr;
    if (q) { u32 j = indexOf(q->id); q->mat = mat; q->mass = std::max(m, .05f); X[j].piece = true; giveBody(j, v + dir * R.range(1.5f, 4.f), V3{R.gauss(), R.gauss(), R.gauss()} * 5.f); } else if (pm) dropMade(pm); bitsOf(mat, was.p, dir, 2.5f, 8, z * .4f, was.q); snd::Play p; p.at = was.p; p.vary = .1f; snd::play("break_wood_s", p); return true;
}
}
