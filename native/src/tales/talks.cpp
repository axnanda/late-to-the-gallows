// Two men who meet stop and talk; one alone is on the phone. Half of it is only October. The other half is true and can be used: a tip counts as learned when you have heard it to the end.
#include "inner.h"
#include "../mind/lines.h"
#include "../snd/words.h"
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
struct Talk { const char* id; u32 when; const char* man; const char* tip; const char* lines; };
static const Talk TALKS[] = {
#include "talks.inc"
};
static const char* const ALONE[] = {
#include "alone.inc"
};
struct Words { u8 who; const char* text; }; static std::vector<std::vector<Words>> talk_; static std::vector<std::vector<const char*>> alone_;   // the rows above, taken apart once
static void takeApart() { if (!talk_.empty()) return; auto each = [](std::string_view s, auto&& f) { while (true) { size_t e = s.find('|'); f(s.substr(0, e)); if (e == s.npos) return; s = s.substr(e + 1); } }; for (auto& t : TALKS) { auto& v = talk_.emplace_back(); each(t.lines, [&](std::string_view l) { if (l.size() > 2) v.push_back({u8(l[0] == '1'), keep(std::string(l.substr(2)))}); }); } for (auto& a : ALONE) { auto& v = alone_.emplace_back(); each(a, [&](std::string_view l) { v.push_back(keep(std::string(l))); }); } }
static const char* const WORDS[] = {"Maple", "Lantern", "Harrow", "Tamarack", "Kettle", "Birch", "Saddle", "Granite"};
constexpr u32 N = sizeof TALKS / sizeof *TALKS;
struct Now { i32 talk = -1, alone = -1; Id a, b; u32 line = 0; f64 next = 12, wait = 0; u32 used[(N + 31) / 32 + 1]{}; f64 lead = -1e9 /* when somebody else chose the last talk */; u32 lonely = 0; u32 heard = 0, parts = 0, said = 0; bool shots = false, rifle = false, stones = false, doors = false, dead = false, scrap = false, fire = false, seen = false, woken = false; Rng r{1}; }; static Now K; static f64 tick;
const char* keep(const std::string& s) { static std::deque<std::string> pool; for (auto& p : pool) if (p == s) return p.c_str(); pool.push_back(s); return pool.back().c_str(); }
const char* word() { return WORDS[hash32(W.seed, 5, 77) % 8]; } u32 heardAll() { return K.heard; } bool talking(Id who) { return (K.talk >= 0 || K.alone >= 0) && (K.a == who || K.b == who); }
void say(Id who, V3 at, const char* words, f32 loud) { ev::send(Said{who, at, words, loud}); }
void talksStart() { takeApart(); K = {}; K.r = Rng(W.seed * 31 + 7); tick = 0; }
static bool free_(const mind::Man& m) { return m.alive && !mind::chatting(m.id) && !m.down && !m.tied && m.knows <= Alarm::Ask && !m.car && m.p.y > -50; }
static u32 evening() {
    u32 q = 0; f32 h = std::fmod(W.hour, 24.f); q |= h > 18 || h < 6 ? Night : Day; if (W.weather.rain > .25f) q |= Rain; if (W.weather.tempC < 3) q |= Cold; if (K.seen && W.alarm <= Alarm::Ask) q |= After; for (auto& r : robots::all()) { if (r.type == robots::Type::Bird) q |= Bird; if (r.type == robots::Type::Thread) q |= Thread; } u32 l = mission::now().legs; if (l & mission::Power) q |= Out; if (K.dead) q |= Lost; if (mission::now().night > 1) q |= Known; if (K.doors) q |= Doors; if (K.stones) q |= Stones; if (K.rifle) q |= Rifle; if (K.woken) q |= Woken; if (K.scrap) q |= Scrap; if (hack::lies() > 0) q |= Rode; if (K.fire) q |= Fire; return q;
}
static void finish(bool hushed) { auto *a = mind::man(K.a), *b = mind::man(K.b); if (hushed && a && b && free_(*a) && free_(*b)) { say(a->id, a->p + V3{0, 1.6f, 0}, "hush", 14); say(b->id, b->p + V3{0, 1.6f, 0}, "hush.what", 13); } K.talk = K.alone = -1; K.a = K.b = {}; K.next = W.time + K.r.range(35, 85); }
static f32 seconds(Id who, const char* s) { return snd::lasts(who, s); }
static const char* filled(const char* s) { if (!strchr(s, '{')) return s; std::string x = s; if (size_t i = x.find("{w}"); i != x.npos) x.replace(i, 3, word()); return keep(x); }
// how well a talk lies in the mouths of these two: every line needs a recording in the voice of the one who says it
static bool fits(u32 i, Id a, Id b) { for (auto& l : talk_[i]) if (!snd::canSay(l.who ? b : a, filled(l.text))) return false; return true; }
static u32 evening();
static bool start(const mind::Man& a, const mind::Man& b) {
    const u32 q = evening(); static i32 fit[N * 2], own[N * 2]; u32 n = 0, k = 0; auto& M = mind::men(); for (u32 i = 0; i < N; i++) { auto& t = TALKS[i]; if (K.used[i >> 5] >> (i & 31) & 1 || (t.when & q) != t.when) continue; if (t.man) { bool here = false; for (auto& m : M) here |= m.alive && m.name && strstr(m.name, t.man) && m.id != a.id && m.id != b.id; /* one does not speak about him to his face */ if (!here) continue; } for (i32 turned = 0; turned < 2; turned++) if (turned ? fits(i, b.id, a.id) : fits(i, a.id, b.id)) { const i32 c = i32(i * 2) + turned; fit[n++] = c; if (t.when) own[k++] = c; } }
    if (!n) for (u32 i = 0; i < N; i++) if (!TALKS[i].when && !TALKS[i].man && !(K.used[i >> 5] >> (i & 31) & 1) && (!snd::clips() || (snd::recorded(filled(talk_[i][0].text)) && snd::recorded(filled(talk_[i].back().text))))) fit[n++] = i32(i * 2); /* not in the voices of these two, then in like ones */
    if (!n) return false; const i32 c = k && K.r.chance(.45f) ? own[K.r.below(k)] : fit[K.r.below(n)]; K.talk = c / 2; K.used[K.talk >> 5] |= 1u << (K.talk & 31); K.a = c & 1 ? b.id : a.id; K.b = c & 1 ? a.id : b.id; K.line = K.parts = K.said = 0; K.wait = W.time + .4; return true;
}
void talksStep() {
    auto& P = player::me(); ev::each<Shot>([](const Shot& s) { if (s.quiet) return; K.shots = true; if (s.by == W.player && s.loud > 600) for (auto& m : mind::men()) if (m.down && far2(m.p, s.from) > 120) K.rifle = true; }); ev::each<Down>([](const Down& d) { if (kindOf(d.who) == Kind::Person) (d.dead ? K.dead : K.woken) = true; else if (kindOf(d.who) == Kind::Robot || kindOf(d.who) == Kind::Drone) K.scrap = true; }); ev::each<Blast>([](const Blast& b) { if (b.fire > 0) K.fire = true; }); ev::each<Noise>([](const Noise& n) { if (n.by == W.player && n.what == Noise::Wood) K.stones = true; }); if (W.alarm >= Alarm::Look) K.seen = true;
    if (W.time < tick) return; tick = W.time + .2;
    if (K.talk < 0 && K.alone < 0) {
        if (W.time < K.next || W.alarm > Alarm::Ask || W.time - K.lead < 300) return; K.next = W.time + 3; const mind::Man *a = nullptr, *b = nullptr; f32 best = 70; auto& M = mind::men();
        for (auto& m : M) if (free_(m)) { f32 d = far2(m.p, P.p); if (d > 70) continue; for (auto& o : M) if (o.id.v > m.id.v && free_(o) && far2(o.p, m.p) < 6.5f && std::abs(o.p.y - m.p.y) < 2 && d < best) { best = d; a = &m; b = &o; } }
        if (a && b) { if (!start(*a, *b)) { K.next = W.time + 40; for (auto& u : K.used) u = 0; } return; }
        for (auto& m : M) if (free_(m) && far2(m.p, P.p) < 55 && K.r.chance(.3f)) { bool r = false; for (auto& o : robots::all()) r |= far2(o.p, m.p) < 4 && std::abs(o.p.y - m.p.y) < 2; if (r) { say(m.id, m.p + V3{0, 1.6f, 0}, "to.robot"); K.next = W.time + 60; return; } if (len(flat(m.goal - m.p)) > 2) continue; { K.alone = -1; const u32 n = (u32)alone_.size(), from = K.r.below(n); for (u32 i = 0; i < n && K.alone < 0; i++) { const u32 c = (from + i) % n; if (!(K.lonely >> c & 1) && snd::canSay(m.id, alone_[c][0])) K.alone = (i32)c; } if (K.alone < 0) { K.lonely = 0; continue; } K.lonely |= 1u << K.alone; } K.a = m.id; K.line = 0; K.wait = W.time + .5; return; } return;
    }
    auto *a = mind::man(K.a), *b = mind::man(K.b); if (!a || !free_(*a) || W.alarm > Alarm::Ask) return finish(false); if (K.talk >= 0 && (!b || !free_(*b) || far2(a->p, b->p) > 12)) return finish(b && a->knows == Alarm::Ask); if (W.time < K.wait) return;
    if (snd::speaking(K.a) || (K.talk >= 0 && snd::speaking(K.b))) { K.wait = W.time + .2; return; } // each lets the other finish
    if (K.alone >= 0) { const char* s = K.line < alone_[K.alone].size() ? alone_[K.alone][K.line] : nullptr; if (!s) return finish(false); say(a->id, a->p + V3{0, 1.6f, 0}, s); K.wait = W.time + seconds(a->id, s) + 1.6; K.line++; return; }
    auto& t = TALKS[K.talk]; auto& words = talk_[K.talk]; if (K.line >= words.size()) { if (K.parts && K.parts * 4 >= K.said * 3) { K.heard++; if (t.tip && !knows(t.id)) { note(std::string(t.tip) + (std::string_view(t.id) == "word" ? std::string(" It is ") + word() + "." : ""), 1, a->p); learn(t.id); } } return finish(false); }
    auto& l = words[K.line++]; auto *m = l.who ? b : a, *o = l.who ? a : b; const char* s = filled(l.text); V3 mouth = m->p + V3{0, 1.6f, 0}; ev::send(Said{m->id, mouth, s, 17, Mood::Plain, o->id, u32(K.talk + 1)}); K.said++; if (snd::audible(mouth, 14, m->id) > .1f || gear::hears(mouth)) K.parts++; K.wait = W.time + seconds(m->id, s) + K.r.range(.12f, .55f);
}
bool converse(Id a, Id b) { K.lead = W.time; auto *x = mind::man(a), *y = mind::man(b); if (K.talk >= 0 || K.alone >= 0 || !x || !y || !free_(*x) || !free_(*y)) return false; return start(*x, *y); } void hushTalk() { if (K.talk >= 0 || K.alone >= 0) finish(false); }
void talksSave(::Out& o) { o.put(K); } void talksLoad(In& i) { K = i.get<Now>(); tick = 0; }
}
