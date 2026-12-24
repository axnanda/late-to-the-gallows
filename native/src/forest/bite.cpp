// What blades, bullets and bumpers take out of a trunk before it falls. Each tree keeps a few bites: how deep, how high, on which side, clean (saw, axe) or torn (everything else). The bark shader
// (shaders/forest_bite.hlsli) looks into them: a wedge or a hole full of torn fibres, through which one sees the wood behind when the trunk is nearly gone. So the trunk itself says how far it is.
// Work is counted in stems of 30 cm: 1 cuts one of them through. A stem twice as thick wants 2.7 times as much.
#include "wood.h"
#include "../fx/fx.h"
#include "../guns/guns.h"
#include "../land/land.h"
#include "../platform/platform.h"
#include "../player/player.h"
#include "../snd/snd.h"
#include <algorithm>
namespace forest {
Tree& treeOf_(u32 id); u32 treeCount();
namespace {
constexpr u32 BITES = 160, PER_TREE = 4; constexpr f32 NEAR_ = .5f /* metres up and down that count as one place */;
struct Bite { u32 tree = NONE; V3 out /* the frame the tree stood in: where its mouth looks */; f32 y = 0, share = 0; bool clean = false; f64 at = 0; V3 push; };
Bite bites[BITES]; f64 creaks = -9; Rng R(5);
void hear(const char* n, V3 at, f32 gain, f32 pitch = 1, f32 delay = 0) { snd::Play p; p.at = at; p.gain = gain; p.pitch = pitch; p.delay = delay; p.vary = .08f; snd::play(n, p); }
void flag(u32 id, bool on) { auto& w = wood(); auto& c = w.plants[id].c; u32 f = u32(Hurt) << 16, n = on ? c | f : c & ~f; if (n != c) { c = n; w.dirty.push_back(id); } }
void forget(Bite& b) { u32 id = b.tree; b = {}; if (id == NONE || id >= treeCount()) return; for (auto& q : bites) if (q.tree == id) return; flag(id, false); }
}
f32 stemWork(f32 r) { return std::pow(std::max(r, .03f) / .15f, 1.45f); }
f32 shotWork(u32 gun, f32 joule) { // one round: its push through the wood times its width. A shot of many small ones by what they leave in it
    auto& all = guns::all(); if (joule < 60 || gun >= all.size()) return 0; auto& s = all[gun]; if (s.pellets > 1 && joule < 700) return joule * 1.0e-4f; f32 bore = clampf(s.bore, 4, 20), e = s.bore >= 15 ? joule : .0005f * s.gram * sq(s.speed); return 4.6e-4f * std::sqrt(e) * bore * clampf(joule / 300, .2f, 1);
}
f32 blowWork(f32 joule) { return joule < 100 ? 0 : .0101f * std::sqrt(joule); }     // axe .25, bar .21, sledge .36
f32 bitten(u32 id, f32 y) { f32 n = 0; for (auto& b : bites) if (b.tree == id && std::abs(b.y - y) < NEAR_) n += b.share; return n; }
bool bite(u32 id, V3 at, V3 dir, f32 work, bool clean, Id by) {
    if (id >= treeCount() || !(work > 0)) return false; auto& w = wood(); auto& t = treeOf_(id); if (!w.loaded) return false; Pose f{t.p, {}}; const Plant* p = &w.plants[id]; bool up = t.standing; Down* log = nullptr;
    if (!up) { log = logAt(id, at); if (log) { f = log->at; p = &log->plant; } else if (at.y > t.p.y + 2.6f || p->s <= 0) return false; }
    V3 q = inverse(f) * at, d = rot(conj(f.q), dir); f32 y = clampf(q.y, .1f, t.height * .92f), r = stemThick(t, y); V3 in = flat(q - stemAt(*p, t.height, y)), out = norm(norm(in, -d) - flat(d) * .8f, norm(flat(-d), {1, 0, 0}));
    if (log && !clean && work < .04f) work = .04f; f32 gain = work / stemWork(r);
    Bite* b = nullptr; u32 have = 0; Bite* old = nullptr; for (auto& c : bites) if (c.tree == id) { have++; if (std::abs(c.y - y) < NEAR_ * .9f && dot(c.out, out) > .1f && (!b || std::abs(c.y - y) < std::abs(b->y - y))) b = &c; if (!old || c.share < old->share) old = &c; }
    if (!b) { if (have >= PER_TREE) b = old; else { b = bites; for (auto& c : bites) if (c.tree == NONE) { b = &c; break; } else if (c.at < b->at) b = &c; if (b->tree != NONE) forget(*b); } *b = {id, out, y, 0, clean, W.time, {}}; if (up) flag(id, true); }
    f32 k = gain / (b->share + gain + .05f); b->out = norm(mix(b->out, out, k * .5f), out); b->y = mix(b->y, y, k * .6f); b->share += gain; b->at = W.time; b->push += flat(dir) * gain; if (gain > .04f || !clean) b->clean = clean; f32 all = bitten(id, y);
    // what one sees and hears of a blow: pale chips, bark, leaves that come down later, and from half way on the wood speaks
    f32 big = clampf(.45f + 1.9f * std::sqrt(work), .5f, 2.4f); V3 skin = at + rot(f.q, out) * .03f, away = norm(rot(f.q, out) + V3{0, .35f, 0}); f32 far_ = dist2(at, player::me().p);
    if (!clean || work > .1f || R.chance(.35f)) { fx::burst({fx::Splinters, skin, away, big, 0, {}, (u32)phys::Mat::WoodLive}); if (work > .1f) fx::burst({fx::Splinters, skin, norm(away - dir * .5f + V3{0, .5f, 0}), big * .6f, 0, {.17f, .13f, .10f, 1}, (u32)phys::Mat::WoodLive}); }
    if (up) { f32 shake = clampf(work * 1.6f / std::max(.4f, stemWork(t.radius)), .1f, 1); rub(t.p + V3{0, 1.2f, 0}, 2.2f, shake); if (!t.evergreen && far_ < 60 * 60 && (work > .06f || R.chance(.12f))) fx::burst({fx::Leaves, t.p + V3{R.range(-1, 1), std::min(t.height * .55f, 7.f), R.range(-1, 1)}, {0, -1, 0}, 1 + 2 * shake}); }
    if (up && y > w.variants[std::min<size_t>((p->b >> 16) & 255, w.variants.size() - 1)].lo * p->s && R.chance(.6f)) dropBough(id, at + rot(f.q, out) * .3f, d * 1.5f + out * 1.2f, clampf(t.crown * R.range(.4f, .9f), .6f, 2.4f));
    if (work > .1f) hear(R.chance(.5f) ? "break_wood_s" : "green_m", at, clampf(.4f + work, .5f, 1.1f), R.range(.8f, 1.05f));
    if (all > .45f && W.time - creaks > .7) { creaks = W.time; hear(all > .75f ? "creak_big" : "trunk_creak", at, all > .75f ? 1.f : .7f, clampf(1.25f - t.radius, .75f, 1.15f), .12f); if (all > .75f && up) ev::send(Noise{by, at, 90, Noise::Wood}); }
    if (all < 1) return true; V3 push = flat(rot(f.q, b->push)); bool torn = !b->clean; f32 cut = b->y;
    if (up) { fell(id, norm(push, dir) * (t.radius * 900), clampf(cut, .15f, t.height * .8f), by); if (!torn) cleanCut(id); } else if (log) { if (!breakLog(*log, cut, dir, torn, by)) b->share = .9f; } else b->share = std::min(b->share, .95f); return true;
}
void shake(u32 id, f32 much) {
    if (id >= treeCount() || much < .05f) return; auto& t = treeOf_(id); auto& w = wood(); if (!t.standing || !w.loaded) return; auto& p = w.plants[id]; f32 lo = std::clamp(w.variants[std::min<size_t>((p.b >> 16) & 255, w.variants.size() - 1)].lo * p.s, 1.5f, std::max(1.6f, t.height * .7f)); rub(t.p + V3{0, 1.5f, 0}, 2.5f, clampf(much)); hear("trunk_knock", t.p + V3{0, 1, 0}, clampf(.5f + much), .8f);
    for (u32 i = 0, n = 2 + u32(5 * clampf(much)); i < n; i++) fx::burst({fx::Leaves, t.p + V3{R.range(-1, 1) * t.crown * .7f, mix(lo, t.height, R.f() * .5f), R.range(-1, 1) * t.crown * .7f}, {0, -1, 0}, 1.5f + 2 * much, 0, {}, 0, 6}); for (u32 i = 0, n = u32(much * 3.4f + .5f * R.f()); i < n; i++) { f32 a = R.f() * TAU, y = mix(lo, t.height, R.f() * .4f); dropBough(id, t.p + V3{std::cos(a) * t.crown * .4f, y, std::sin(a) * t.crown * .4f}, V3{std::cos(a), 0, std::sin(a)} * R.f(), clampf(t.crown * R.range(.4f, 1.f), .7f, 2.4f)); }
}
u32 biteRows(BiteRow* o, u32 most, V3 eye) { // for the bark shader, in rows of one plant after the other
    u32 n = 0; auto* d = downs(); u32 first = (u32)wood().plants.size(); static struct { f32 d; u32 i; } near_[BITES]{}; u32 m = 0; for (u32 i = 0; i < BITES; i++) if (bites[i].tree != NONE) { V3 p = treeOf_(bites[i].tree).p; near_[m++] = {dist2(p, eye), i}; } std::sort(near_, near_ + m, [](auto& a, auto& b) { return a.d < b.d; });
    static u32 done[BITES]{}; u32 trees = 0; for (u32 a = 0; a < m && n < most; a++) { u32 id = bites[near_[a].i].tree; if (near_[a].d > sq(160.f)) break; bool had = false; for (u32 k = 0; k < trees; k++) had |= done[k] == id; if (had) continue; done[trees++] = id; auto& t = treeOf_(id);
        auto put = [&](u32 plant, const Plant& p, const Pose& f, f32 lo, f32 hi) { for (auto& b : bites) if (b.tree == id && n < most) { f32 r = stemThick(t, b.y), s = clampf(b.share), high = b.clean ? r * 2 : .07f + .26f * std::sqrt(s) * clampf(r / .12f, .6f, 1.4f); if (b.y + high < lo || b.y - high > hi) continue; auto& q = o[n++]; q.at = f * stemAt(p, t.height, b.y); q.r = r; q.up = rot(f.q, norm(stemAt(p, t.height, b.y + .2f) - stemAt(p, t.height, std::max(0.f, b.y - .2f)), {0, 1, 0})); q.high = high; V3 out = rot(f.q, b.out); q.out = norm(out - q.up * dot(out, q.up), out); q.deep = r * 2 * clampf(b.clean ? .10f + .80f * s : .16f + .76f * s, .1f, .94f); q.plant = plant; q.wide = b.clean ? 9 : std::max(.045f, r * (.42f + 1.25f * s)); q.seed = f32((id * 7919 + u32(&b - bites) * 131) % 977); q.kind = b.clean; } };
        if (!t.standing || t.p.y > -1e6f) put(id, wood().plants[id], {t.p, {}}, 0, t.standing ? t.height : wood().plants[id].c >> 8 & 255 ? f32(wood().plants[id].c >> 8 & 255) * .1f : t.height); if (!t.standing) for (u32 i = 0; i < DOWNS; i++) if (d[i].state && d[i].tree == id && !d[i].bough) put(first + i, d[i].plant, d[i].shown, d[i].cut, d[i].top); } return n;
}
// rounds that go through a crown: leaves come down, now and then a bough
void crownStep() {
    static std::vector<Tree> v; if (v.capacity() < 1024) v.reserve(1024); auto& w = wood(); if (!w.loaded) return; u32 left = 5; /* boughs in one step */
    ev::each<Shot>([&](const Shot& s) {
        if (!left || s.gun >= guns::all().size() || dist2(s.from, player::me().p) > 2500) return; auto& g = guns::all()[s.gun]; if (g.speed < 100 || g.launcher) return; V3 f = flat(s.dir); f32 ff = len2(f); if (ff < .02f || s.dir.y < -.25f) return; auto h = phys::ray(s.from, s.from + s.dir * 45, phys::World, s.by); f32 end = h ? h.dist : 45.f; v.clear(); near(s.from + s.dir * (end * .5f), end * .5f + 3, v); u32 n = 0;
        for (auto& t : v) { f32 k = dot(flat(t.p - s.from), f) / ff; if (k < 1.5f || k > end || n >= 2 || !left) continue; V3 p = s.from + s.dir * k; auto& q = w.plants[t.id]; f32 y = p.y - t.p.y, lo = w.variants[std::min<size_t>((q.b >> 16) & 255, w.variants.size() - 1)].lo * q.s; if (y < std::max(lo, 1.6f) || y > t.height * .93f) continue; f32 wide = t.crown * (1 - .7f * (y - lo) / std::max(1.f, t.height - lo)), d = len(flat(p - t.p)); if (d > wide) continue;
            n++; fx::burst({fx::Leaves, p, s.dir, 1.4f}); if (!R.chance(g.pellets > 1 || g.bore > 10 ? .85f : g.automatic ? .3f : .55f)) continue; left--; dropBough(t.id, p, s.dir * 2.5f + V3{R.range(-1, 1), .8f, R.range(-1, 1)}, clampf(wide * R.range(.6f, 1.1f), .7f, 2.6f)); rub(p, 1.5f, .6f); hear("branch", p, .8f, R.range(1, 1.3f)); } });
}
void biteStart() { for (auto& b : bites) if (b.tree != NONE) forget(b); creaks = -9; R = Rng(W.seed * 17 + 5); }
}
