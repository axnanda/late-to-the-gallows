// The list of wounds and its table on the chip. A new wound is added to the table where it is (a few hundred bytes); only when old ones go or a building is drawn by other objects the table is made anew.
#include "wounds.h"
#include "../cars/full.h"
#include "../farm/farm.h"
#include "../matter/inner.h"
#include "../robots/robots.h"
#include "../matter/frame.h"
#include "../anim/people.h"
#include "../mind/mind.h"
#include <bit>
#include <cstring>
namespace fx {
namespace {
constexpr u32 ROWS = 4096, CELLS = 16384, NODES = 32768, HOSTS = 1024; constexpr f32 CELL = .25f; constexpr u32 MOSTOBJ = 12 /* a man is drawn in up to twelve pieces of clothing */;          // shaders/wounds.hlsli has the same numbers
struct Row { V3 p; f32 r; V3 d; f32 thick; V3 e; f32 reach; u32 bits, owner, pad[2]; }; static_assert(sizeof(Row) == 64);
struct Cell { u32 key, head; }; struct Node { u32 row, next; };
struct Kept { Host on; V3 at, dir, line; f32 r, thick, reach; Into in; u8 flags; u16 seed; f32 born = 0; };                // in the frame of the object that carries it
struct OnHost { Host h; u32 count = 0, tears = 0; f32 area = 0; V3 sum{}; draw::Obj obj[MOSTOBJ]{}; u32 objs = 0; Pose in{}; bool turned = false; u32 lost = 0 /* looks without anybody who draws it */; };
Kept kept[MostWounds]; u32 head, count; OnHost hosts[HOSTS]; u32 hostHead; Row rows[ROWS]; u32 nRows; Cell cells[CELLS]; Node nodes[NODES]; u32 nNodes; gpu::Buf buf; bool anew = true; u32 sentRows, sentNodes; u32 dirtyCells[4096]; u32 nDirty; u32 tick;
struct Ring { V3 at; f32 born = -99, strength = 0; } rings[4]; u32 ringHead;

u32 mix(u32 x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ x >> 16; }
u32 keyOf(u32 owner, i32 x, i32 y, i32 z) { u32 k = mix(owner); k = mix(k ^ u32(x + 4096)); k = mix(k ^ u32(y + 4096)); k = mix(k ^ u32(z + 4096)); return k ? k : 1; }
void put(u32 owner, i32 x, i32 y, i32 z, u32 row) {
    if (nNodes >= NODES) return; u32 key = keyOf(owner, x, y, z); for (u32 p = 0; p < 8; p++) { u32 s = (key + p) & (CELLS - 1); auto& c = cells[s]; if (c.key && c.key != key) continue; c.key = key; nodes[nNodes] = {row, c.head}; c.head = nNodes++; if (nDirty < std::size(dirtyCells)) dirtyCells[nDirty++] = s; else anew = true; return; }
}
// who draws it now, and where that object stands
u32 drawnBy(const Host& h, draw::Obj* out, Pose& at, Pose& in, bool& turned) { // in: from the host's frame into the model's, when they differ
    turned = false;
    switch (h.of) {
    case Host::Farm: at = farm::frameOf(h.n); return farm::drawn(h.n, out, 4, at);
    case Host::Node: return matter::partDrawn(h.n, out, at, in, turned);
    case Host::Thing: if (auto* t = matter::find(h.id); t && t->obj) { out[0] = t->obj; at = t->at; return 1; } return 0;
    case Host::Car: { u32 i = 0; auto* f = cars::fullOf(h.id, &i); if (f && f->obj && !f->gone) { out[0] = f->obj; at = f->S.pose(); return 1; } return 0; }
    case Host::Robot: { bool skinned = false; if (draw::Obj o{h.n ? robots::drawnAs(h.id, h.n - 1, at, skinned) : 0}; o) { out[0] = o; return 1; } return 0; }
    case Host::Person: { at = {}; return people::drawnBy(h.n, out, MOSTOBJ); }
    default: return 0; }
}
u16 some[2048]; u32 bin(const Host& h) { return mix(u32(h.of) * 0x9e3779b9u ^ h.n * 31 ^ h.id.v) & 2047; }                                // how many hosts fall into this bin: a falling house asks for thousands of boards that have no hole
void leave(OnHost& h) { if (h.h.of != Host::None) { u32 b = bin(h.h); if (some[b]) some[b]--; } for (u32 k = 0; k < h.objs; k++) { bool other = false; for (auto& q : hosts) if (&q != &h && q.count) for (u32 j = 0; j < q.objs; j++) other |= q.obj[j].id == h.obj[k].id; if (!other) draw::torn(h.obj[k], false); } h.h = {}; h.count = 0; h.objs = 0; }
OnHost* hostOf(const Host& h, bool make) {
    if (some[bin(h)]) for (auto& q : hosts) if (q.h == h) return &q; if (!make || h.of == Host::None) return nullptr; for (u32 k = 0; k < HOSTS; k++) { auto& q = hosts[(hostHead + k) % HOSTS]; if (q.h.of != Host::None && q.count) continue; hostHead = (hostHead + k + 1) % HOSTS; leave(q); q = {}; q.h = h; some[bin(h)]++; return &q; } return nullptr;
}
void addRow(const Kept& k, const OnHost& h) {
    f32 half = k.thick * .5f + .03f; V3 mid = k.at + k.dir * (k.thick * .5f), lo = min3(mid, mid + k.line), hi = max3(mid, mid + k.line); f32 q = k.in == Into::Wood ? k.reach * 2.4f : k.reach; bool tear = k.flags & 2; if (!tear) lo = hi = mid;
    for (u32 o = 0; o < h.objs; o++) {
        auto one = [&](u32 piece, const Pose& in, bool turned) { if (nRows >= ROWS) return; Row& r = rows[nRows]; r = {turned ? in * k.at : k.at, k.r, turned ? rot(in.q, k.dir) : k.dir, k.thick, turned ? rot(in.q, k.line) : k.line, k.reach, u32(k.in) | u32(k.flags) << 4 | u32(k.seed) << 16, (h.obj[o].id & 0xffff) - 1, {std::bit_cast<u32>(k.born), 0}}; V3 a = lo, b = hi; if (turned) { V3 m = in * ((lo + hi) * .5f); f32 e = len(hi - lo) * .5f; a = m - V3{e, e, e}; b = m + V3{e, e, e}; }
            V3 g = {q + std::abs(r.d.x) * half, q + std::abs(r.d.y) * half, q + std::abs(r.d.z) * half}; a = (a - g) / CELL; b = (b + g) / CELL; i32 x0 = (i32)std::floor(a.x), y0 = (i32)std::floor(a.y), z0 = (i32)std::floor(a.z), x1 = std::min((i32)std::floor(b.x), x0 + 5), y1 = std::min((i32)std::floor(b.y), y0 + 5), z1 = std::min((i32)std::floor(b.z), z0 + 5); u32 owner = r.owner | ((piece + 1) & 255) << 16; for (i32 z = z0; z <= z1; z++) for (i32 y = y0; y <= y1; y++) for (i32 x = x0; x <= x1; x++) put(owner, x, y, z, nRows); nRows++; };
        if (k.on.of == Host::Robot) { Pose f; bool skinned = false; if (robots::drawnAs(k.on.id, k.on.n - 1, f, skinned)) one(skinned ? NONE : k.on.n - 1, {}, false); continue; } if (k.on.of != Host::Car) { one(NONE, h.in, h.turned); continue; }
        u32 i = 0; auto* f = cars::fullOf(k.on.id, &i); if (!f || !f->model) continue; auto& m = res::get(f->model); if (m.pieces.empty()) { one(NONE, {}, false); continue; }
        for (u32 p = 0; p < m.pieces.size() && p < 250; p++) { auto& name = m.pieces[p].name; if (name.starts_with("needle") || name.starts_with("steer") || name.starts_with("hub")) continue; Pose in = inverse(draw::pieceAt(h.obj[o], p)); V3 a = in * k.at; auto& b = m.pieces[p].box; f32 g = .04f; if (a.x > b.lo.x - g && a.x < b.hi.x + g && a.y > b.lo.y - g && a.y < b.hi.y + g && a.z > b.lo.z - g && a.z < b.hi.z + g) one(p, in, true); }
    }
}
void makeAnew() { memset(cells, 0, sizeof cells); nRows = 0; nNodes = 1; nDirty = 0; for (u32 i = 0; i < count; i++) { auto& k = kept[(head + MostWounds - count + i) % MostWounds]; if (k.on.of == Host::None) continue; if (auto* h = hostOf(k.on, false)) addRow(k, *h); } }
bool refresh(OnHost& h) { draw::Obj o[MOSTOBJ]{}; Pose at, in; bool turned; u32 n = drawnBy(h.h, o, at, in, turned); bool same = n == h.objs; h.in = in; h.turned = turned; for (u32 k = 0; k < n && same; k++) same = o[k].id == h.obj[k].id; if (same) return false; for (u32 k = 0; k < h.objs; k++) { bool stays = false; for (u32 j = 0; j < n; j++) stays |= o[j].id == h.obj[k].id; if (!stays) { bool other = false; for (auto& q : hosts) if (&q != &h && q.count) for (u32 j = 0; j < q.objs; j++) other |= q.obj[j].id == h.obj[k].id; if (!other) draw::torn(h.obj[k], false); } } h.objs = n; for (u32 k = 0; k < n; k++) { h.obj[k] = o[k]; draw::torn(o[k], true); } return true; }
void forget(Kept& k) { if (k.on.of == Host::None) return; if (auto* h = hostOf(k.on, false)) { if (h->count) h->count--; if (!h->count) leave(*h); } k.on = {}; anew = true; }
void keep(const Kept& k) { Kept& to = kept[head]; if (count == MostWounds) forget(to); auto* h = hostOf(k.on, true); if (!h) return; if (!h->count) { h->objs = 0; refresh(*h); } to = k; head = (head + 1) % MostWounds; count = std::min(count + 1, MostWounds); h->count++; if (!anew) { if (nRows + 8 >= ROWS || nNodes + 512 >= NODES) anew = true; else addRow(k, *h); } }
}
bool wound(const Host& on, const Cut& c) {
    draw::Obj o[MOSTOBJ]{}; Pose at, in_; bool turned; if ((!drawnBy(on, o, at, in_, turned) && !(on.of == Host::Farm && !farm::gone(on.n)) /* a part that stands is there, drawn or not */) || !(c.r > 0) || !isPlace(c.at) || !isPlace(c.dir) || !isPlace(c.normal)) return false; Pose in = inverse(at); static u32 no; u16 seed = u16(mix(++no) & 0xffff); Kept k{on, in * c.at, rot(in.q, norm(c.dir)), {}, c.r, std::min(c.thick, .6f), 0, c.in, u8(c.through ? 1 : 0), seed};
    static constexpr f32 reach[] = {8.0f, 5.0f, 2.4f, 3.6f, 3, 6, 1}; k.reach = std::min(c.r * reach[(int)c.in], .24f); if (c.in == Into::Wood) { V3 g = rot(in.q, len2(c.grain) > .5f ? c.grain : V3{0, 1, 0}); g = g - k.dir * dot(g, k.dir); k.line = norm(g, {0, 1, 0}); }
    f32 best[2] = {1e9f, 1e9f}; V3 to[2]; if (c.in == Into::Sheet && c.through) for (u32 i = 0; i < count; i++) { auto& q = kept[(head + MostWounds - 1 - i) % MostWounds]; if (!(q.on == on) || q.in != Into::Sheet || q.flags != 1) continue; V3 d = q.at - k.at; d = d - k.dir * dot(d, k.dir); f32 l = len(d), most = (q.r + k.r) * 4.2f + .012f; if (l > most || l < (q.r + k.r) * .9f) continue; if (l < best[0]) { best[1] = best[0]; to[1] = to[0]; best[0] = l; to[0] = d; } else if (l < best[1]) { best[1] = l; to[1] = d; } }
    keep(k); auto* h = hostOf(on, false); if (h) { f32 a = PI * sq(c.r * 1.3f) * (c.through ? 1.f : .15f); h->area += a; h->sum += k.at * a; }
    for (int i = 0; i < 2; i++) if (best[i] < 1e8f) { Kept t = k; t.line = to[i]; t.flags = 3; t.r = std::min(k.r * .55f, .02f); t.reach = std::min(t.r * 4, .2f); t.seed = u16(mix(++no) & 0xffff); keep(t); if (h) { h->tears++; f32 a = best[i] * t.r * 2; h->area += a; h->sum += (k.at + to[i] * .5f) * a; } }
    return true;
}
bool soak(::Id who, V3 at, V3 dir, f32 much) { // blood in his clothes: the place lies in the pose they were cut in, so it bends and folds with them. Ten a man
    auto* m = kindOf(who) == Kind::Person ? mind::man(who) : nullptr; if (!m || !m->who || !(much > 0) || !isPlace(at) || !isPlace(dir)) return false; Host on{Host::Person, m->who, {}}; if (woundsOn(on) >= 10) return false; V3 a, d; if (people::onCloth(m->who, at, dir, a, d) == ~0u) return false; d = norm(d, {0, 0, 1}); static u32 no;
    Kept k{on, a - d * .10f, d, {}, .01f, .34f, std::min(.07f + .10f * much, .20f), Into::Blood, 1, u16(mix(++no * 977) & 0xffff)}; k.born = (f32)std::fmod(W.time, 3600); keep(k); return true;
}
bool woundRobot(::Id who, Cut c) {
    u32 k = robots::limbAt(who, c.at); return k != NONE && wound({Host::Robot, k + 1, who}, c);
}
u32 woundsOn(const Host& h) { auto* q = hostOf(h, false); return q ? q->count : 0; }
f32 torn(const Host& on, V3& mid) { auto* h = hostOf(on, false); if (!h || h->area <= 0) return 0; draw::Obj o[MOSTOBJ]{}; Pose at, in; bool turned; drawnBy(on, o, at, in, turned); mid = at * (h->sum / h->area); return h->area; }
f32 nearestHole(const Host& on, V3 at) { draw::Obj o[MOSTOBJ]{}; Pose p, in; bool turned; if (!hostOf(on, false) || !drawnBy(on, o, p, in, turned)) return 1e9f; V3 l = inverse(p) * at; f32 best = 1e9f; for (u32 i = 0; i < count; i++) if (kept[i].on == on) best = std::min(best, dist(kept[i].at, l)); return best; }
void moved(const Host& from, const Host& to, const Pose& t, V3 cutAt, V3 cutDir) {
    if (!hostOf(from, false)) return; OnHost* h = nullptr; bool any = false; for (u32 i = 0; i < count; i++) { auto& k = kept[i]; if (!(k.on == from) || (len2(cutDir) > 0 && dot(k.at - cutAt, cutDir) >= 0)) continue; if (!h) { h = hostOf(to, true); if (!h) return; if (!h->count) h->objs = 0; } any = true; k.at = t * k.at; k.dir = rot(t.q, k.dir); k.line = rot(t.q, k.line); k.on = to; h->count++; if (k.in == Into::Sheet) { f32 a = PI * sq(k.r); h->area += a; h->sum += k.at * a; } }
    if (!any) return; auto* old = hostOf(from, false); u32 left = 0; for (u32 i = 0; i < count; i++) left += kept[i].on == from; if (old) { old->count = left; if (!left) leave(*old); } refresh(*h); anew = true;
}
void healed(const Host& on) { auto* h = hostOf(on, false); if (!h) return; for (u32 i = 0; i < count; i++) if (kept[i].on == on) kept[i].on = {}; leave(*h); anew = true; }
void ripple(V3 at, f32 strength) { rings[ringHead] = {at, (f32)std::fmod(W.time, 3600), std::min(strength, .5f)}; ringHead = (ringHead + 1) % 4; }
void woundsStart() { for (auto& h : hosts) { if (h.count) for (u32 k = 0; k < h.objs; k++) draw::torn(h.obj[k], false); h = {}; } memset(some, 0, sizeof some); head = count = hostHead = 0; anew = true; for (auto& r : rings) r = {}; tick = 0; }
void woundsStep() { // are they still drawn by the same objects? Every host once in half a second
    tick++; for (u32 i = tick % 32; i < HOSTS; i += 32) { auto& h = hosts[i]; if (h.h.of == Host::None || !h.count) continue; if (h.h.of == Host::Farm && farm::gone(h.h.n)) { healed(h.h); continue; } if (h.h.of == Host::Thing && !matter::find(h.h.id)) { healed(h.h); continue; } if (h.h.of == Host::Node && !h.objs && ++h.lost > 4) { healed(h.h); continue; } if (refresh(h)) anew = true; }
}
u32 wounds() { u32 n = 0; for (u32 i = 0; i < count; i++) n += kept[i].on.of != Host::None; return n; } u32 woundRows() { if (anew) { makeAnew(); } return nRows; }
void woundsDraw(gpu::Cmd& c) {
    if (!buf) { buf = gpu::make(gpu::BufDesc{256 + u64(CELLS) * 8 + u64(NODES) * 8 + u64(ROWS) * 64, gpu::Write, "wounds"}); draw::tornTable(buf); anew = true; }
    if (!count && !anew) return; constexpr u64 atCells = 256, atNodes = atCells + CELLS * 8, atRows = atNodes + NODES * 8; auto send = [&](u64 at, const void* p, size_t n) { if (!n) return; auto t = gpu::tmp(n, 16); memcpy(t.p, p, n); c.copyTmp(buf, at, t, n); };
    struct { u32 n, pad[3]; struct { V3 at; f32 strength, born, pad[3]; } r[4]; } ringRow{}; f32 now = (f32)std::fmod(W.time, 3600); static bool hadRings; for (auto& r : rings) if (now - r.born < .8f && now >= r.born) ringRow.r[ringRow.n++] = {r.at, r.strength, r.born, {}}; if (ringRow.n || hadRings || anew) send(0, &ringRow, sizeof ringRow); hadRings = ringRow.n > 0;
    if (anew) { anew = false; makeAnew(); send(atCells, cells, sizeof cells); send(atNodes, nodes, nNodes * sizeof(Node)); send(atRows, rows, nRows * sizeof(Row)); }
    else { send(atRows + sentRows * sizeof(Row), rows + sentRows, (nRows - sentRows) * sizeof(Row)); send(atNodes + sentNodes * sizeof(Node), nodes + sentNodes, (nNodes - sentNodes) * sizeof(Node)); for (u32 i = 0; i < nDirty; i++) send(atCells + dirtyCells[i] * sizeof(Cell), &cells[dirtyCells[i]], sizeof(Cell)); }
    sentRows = nRows; sentNodes = nNodes; nDirty = 0; c.read({buf});
}
}
