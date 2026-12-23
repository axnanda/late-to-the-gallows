// Two men who meet stop and talk; one alone is on the phone. Half of it is only October. The other half is true and can be used: a tip counts as learned when you have heard it to the end.
#include "inner.h"
#include "gear.h"
#include "../fx/fx.h"
#include "../hack/hack.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../robots/robots.h"
#include <deque>
namespace tales {
enum When : u32 { Any_ = 0, Bird = 1, Thread = 2, Rain = 4, Gen = 8, Cold = 16, Day = 32, Night = 64, After = 128, Out_ = 256, Lost = 512, Known = 1024, Doors = 2048, Stones = 4096, Rifle = 8192, Woken = 16384, Spared = 32768, Scrap = 65536, Rode = 131072, Fire = 262144 };
constexpr u32 Out = Out_;   // the name is taken outside
struct Words { u8 who; const char* text; }; struct Talk { const char* id; u32 when; const char* man; const char* tip; Words l[5]; };
static const Talk TALKS[] = {
#include "talks.inc"
};
static const char* const ALONE[][2] = {
#include "alone.inc"
};
static const char* const HUSH[] = {"Shh. You hear that?", "Hold on.", "Quiet a second."}; static const char* const WHAT[] = {"What?", "I did not hear anything.", "Hear what?"}; static const char* const ROBOT[] = {"Morning, sunshine.", "After you. ... No, after you.", "Do not look at me like that.", "You and me both, pal.", "I had a truck that sounded like you. I sold it.", "Blink if you want out."};
static const char* const WORDS[] = {"Maple", "Lantern", "Harrow", "Tamarack", "Kettle", "Birch", "Saddle", "Granite"};
constexpr u32 N = sizeof TALKS / sizeof *TALKS;
struct Now { i32 talk = -1, alone = -1; Id a, b; u32 line = 0; f64 next = 12, wait = 0; u64 used = 0; u32 heard = 0, parts = 0, said = 0; bool shots = false, rifle = false, stones = false, doors = false, dead = false, scrap = false, fire = false, seen = false, woken = false; Rng r{1}; }; static Now K; static f64 tick;
const char* keep(const std::string& s) { static std::deque<std::string> pool; for (auto& p : pool) if (p == s) return p.c_str(); pool.push_back(s); return pool.back().c_str(); }
const char* word() { return WORDS[hash32(W.seed, 5, 77) % 8]; } u32 heardAll() { return K.heard; } bool talking(Id who) { return (K.talk >= 0 || K.alone >= 0) && (K.a == who || K.b == who); }
void say(Id who, V3 at, const char* words, f32 loud) { ev::send(Said{who, at, words, loud}); }
void talksStart() { K = {}; K.r = Rng(W.seed * 31 + 7); tick = 0; }
static bool free_(const mind::Man& m) { return m.alive && !m.down && !m.tied && m.knows <= Alarm::Ask && !m.car && m.p.y > -50; }
static u32 evening() {
    u32 q = 0; f32 h = std::fmod(W.hour, 24.f); q |= h > 18 || h < 6 ? Night : Day; if (W.weather.rain > .25f) q |= Rain; if (W.weather.tempC < 3) q |= Cold; if (K.seen && W.alarm <= Alarm::Ask) q |= After; for (auto& r : robots::all()) { if (r.type == robots::Type::Bird) q |= Bird; if (r.type == robots::Type::Thread) q |= Thread; } u32 l = mission::now().legs; if (l & mission::Power) q |= Out; if (K.dead) q |= Lost; if (mission::now().night > 1) q |= Known; if (K.doors) q |= Doors; if (K.stones) q |= Stones; if (K.rifle) q |= Rifle; if (K.woken) q |= Woken; if (K.scrap) q |= Scrap; if (hack::lies() > 0) q |= Rode; if (K.fire) q |= Fire; return q;
}
static void finish(bool hushed) { auto *a = mind::man(K.a), *b = mind::man(K.b); if (hushed && a && b && free_(*a) && free_(*b)) { say(a->id, a->p + V3{0, 1.6f, 0}, HUSH[K.r.below(3)], 14); } K.talk = K.alone = -1; K.a = K.b = {}; K.next = W.time + K.r.range(35, 85); }
static f32 seconds(const char* s) { return 1.7f + .058f * f32(strlen(s)); }
void talksStep() {
    auto& P = player::me(); ev::each<Shot>([](const Shot& s) { if (s.quiet) return; K.shots = true; if (s.by == W.player && s.loud > 600) for (auto& m : mind::men()) if (m.down && far2(m.p, s.from) > 120) K.rifle = true; }); ev::each<Down>([](const Down& d) { if (kindOf(d.who) == Kind::Person) (d.dead ? K.dead : K.woken) = true; else if (kindOf(d.who) == Kind::Robot || kindOf(d.who) == Kind::Drone) K.scrap = true; }); ev::each<Blast>([](const Blast& b) { if (b.fire > 0) K.fire = true; }); ev::each<Noise>([](const Noise& n) { if (n.by == W.player && n.what == Noise::Wood) K.stones = true; }); if (W.alarm >= Alarm::Look) K.seen = true;
    if (W.time < tick) return; tick = W.time + .2;
    if (K.talk < 0 && K.alone < 0) {
        if (W.time < K.next || W.alarm > Alarm::Ask) return; K.next = W.time + 3; const mind::Man *a = nullptr, *b = nullptr; f32 best = 70; auto& M = mind::men();
        for (auto& m : M) if (free_(m)) { f32 d = far2(m.p, P.p); if (d > 70) continue; for (auto& o : M) if (o.id.v > m.id.v && free_(o) && far2(o.p, m.p) < 6.5f && std::abs(o.p.y - m.p.y) < 2 && d < best) { best = d; a = &m; b = &o; } }
        if (a && b) { u32 q = evening(); i32 fit[N], own[N]; u32 n = 0, k = 0; for (u32 i = 0; i < N; i++) { auto& t = TALKS[i]; if (K.used >> i & 1 || (t.when & q) != t.when) continue; if (t.man) { bool here = false; for (auto& m : M) here |= m.alive && m.name && strstr(m.name, t.man); if (!here) continue; } fit[n++] = (i32)i; if (t.when) own[k++] = (i32)i; } if (!n) { K.used = 0; return; } K.talk = k && K.r.chance(.55f) ? own[K.r.below(k)] : fit[K.r.below(n)]; K.used |= 1ull << K.talk; if (K.r.chance(.5f)) std::swap(a, b); K.a = a->id; K.b = b->id; K.line = K.parts = K.said = 0; K.wait = W.time + .5; return; }
        for (auto& m : M) if (free_(m) && far2(m.p, P.p) < 55 && K.r.chance(.3f)) { const char* r = nullptr; for (auto& o : robots::all()) if (far2(o.p, m.p) < 4) r = ROBOT[K.r.below(6)]; if (r) { say(m.id, m.p + V3{0, 1.6f, 0}, r); K.next = W.time + 60; return; } if (len(flat(m.goal - m.p)) > 2) continue; K.alone = (i32)K.r.below(sizeof ALONE / sizeof *ALONE); K.a = m.id; K.line = 0; K.wait = W.time + .5; return; } return;
    }
    auto *a = mind::man(K.a), *b = mind::man(K.b); if (!a || !free_(*a) || W.alarm > Alarm::Ask) return finish(false); if (K.talk >= 0 && (!b || !free_(*b) || far2(a->p, b->p) > 12)) return finish(b && a->knows == Alarm::Ask); if (W.time < K.wait) return;
    if (K.alone >= 0) { const char* s = K.line < 2 ? ALONE[K.alone][K.line] : nullptr; if (!s) return finish(false); say(a->id, a->p + V3{0, 1.6f, 0}, s); K.wait = W.time + seconds(s) + 2.5; K.line++; return; }
    auto& t = TALKS[K.talk]; if (K.line >= 5 || !t.l[K.line].text) { if (K.parts && K.parts * 4 >= K.said * 3) { K.heard++; if (t.tip && !knows(t.id)) { note(std::string(t.tip) + (std::string_view(t.id) == "word" ? std::string(" It is ") + word() + "." : ""), 1, a->p); learn(t.id); } } return finish(false); }
    auto& l = t.l[K.line++]; auto* m = l.who ? b : a; const char* s = l.text; if (strchr(s, '{')) { std::string x = s; for (auto [k, v] : {std::pair<const char*, const char*>{"{w}", word()}, {"{o}", (l.who ? a : b)->name ? (l.who ? a : b)->name : "man"}}) if (size_t i = x.find(k); i != x.npos) x.replace(i, 3, v); s = keep(x); }
    V3 mouth = m->p + V3{0, 1.6f, 0}; say(m->id, mouth, s); f32 d = dist(mouth, P.p + V3{0, P.eye, 0}); K.said++; if (d < 24 * (1 - .6f * snd::masking(P.p)) * (1 - .8f * clampf(P.deaf)) || gear::hears(mouth)) K.parts++; K.wait = W.time + seconds(s) + .3;
}
void talksSave(::Out& o) { o.put(K); } void talksLoad(In& i) { K = i.get<Now>(); tick = 0; }
}
