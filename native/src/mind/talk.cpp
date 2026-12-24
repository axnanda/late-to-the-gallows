// Who talks with whom about what. A conversation is a row of lines from chatter.inc; it needs people who stand together, a reason (cold, a fire, a relief, a friend who fell), and it breaks off when somebody hears something.
// VOICE makes them audible (ev::Said: key, mood, to, talk); here is only the occasion, the order and the pauses.
#include "crew.h"
#include "../land/land.h"
#include "../snd/snd.h"
#include "../snd/words.h"
#include "../tales/tales.h"
#include "../mission/mission.h"
#include "../snd/snd.h"
#include "../tales/tales.h"
namespace mind {
namespace {
struct Spoken { std::string_view key; const char* text; Mood mood; u8 by; }; struct TalkDef { const char* id; const char* who[3]; u32 when; u16 first; u8 n, people; i16 after; }; struct Family { std::string_view id; u16 first; u8 n; };
#include "chatter.inc"
constexpr u32 DEFS = (u32)std::size(talkDefs); static_assert(DEFS <= 128);
struct Going { i16 def = -1; u8 at = 0; i32 who[3] = {-1, -1, -1}; f64 next = 0, idle = 0; u32 no = 0; };
struct TalkState { Going go[4]; u64 told[2] = {}; f64 toldAt[DEFS] = {}; u32 no = 0; f64 last = -99; u8 lastOf[64] = {}; } T;
const Spoken* find(std::string_view key) { if (key.size() < 5) return nullptr; for (auto& s : spoken) if (s.key == key) return &s; return nullptr; }
f32 loudOf(Mood m) { switch (m) { case Mood::Quiet: return 9; case Mood::Shout: return 60; case Mood::Angry: return 45; case Mood::Afraid: return 22; case Mood::Hurt: return 35; case Mood::Joke: return 17; default: return 14; } }
f32 secondsOf(const Spoken& s) { f32 pace = s.mood == Mood::Tired || s.mood == Mood::Sad || s.mood == Mood::Bored ? .075f : s.mood == Mood::Quiet ? .068f : .060f; f32 t = .5f + pace * f32(strlen(s.text)); for (const char* c = s.text; *c; c++) if (*c == '.' || *c == '?' || *c == '!') t += .16f; else if (*c == ',') t += .08f; return t; }
bool can(const Man& m) { auto& b = brainOf(m); return fit(m) && !tales::talking(m.id) && !gone(m) && !m.phone && m.calling <= 0 && b.life.wary < 2 && m.sure < .3f && (m.doing == Do::Routine || m.doing == Do::Sit || m.doing == Do::Post) && W.alarm <= Alarm::Ask; }
// have these three recorded what they would have to say?
bool voiced(const TalkDef& d, const Man& a, const Man& b, const Man* c) { for (u32 i = 0; i < d.n; i++) { auto& s = spoken[d.first + i]; const Man* m = s.by == 0 ? &a : s.by == 1 || !c ? &b : c; if (!snd::canSay(m->id, s.key.data())) return false; } return true; }
bool named(const char* want, const Man& m) { return !want || (m.name && !strcmp(want, m.name)); }
u32 now(u32 place) { u32 f = place; if (W.weather.tempC < 9) f |= F_Cold; if (W.weather.rain > .15f) f |= F_Rain; f |= W.sunLux < 60 ? F_Dark : F_Day; if (known()) f |= F_After; if (!mast()) f |= F_Nomast; if (!mission::now().power) f |= F_Nopower; for (auto& m : crew()) if (!m.alive && brainOf(m).bodyT > 0) f |= F_Lost; return f; }
}
const char* spokenText(std::string_view key) { auto* s = find(key); return s ? s->text : nullptr; } const char* spokenKey(std::string_view key) { auto* s = find(key); return s ? s->key.data() : nullptr; }
Mood moodOf(std::string_view key) {
    if (auto* s = find(key)) return s->mood; auto in = [&](std::initializer_list<std::string_view> l) { for (auto& x : l) if (key == x) return true; return false; };
    if (in({"stop", "sign", "radio.dead", "shout", "shout.contact", "shout.look", "take", "hold", "go", "cork", "challenge", "challenge.gun", "runs", "again", "reload", "suppress", "closer", "nothere", "fallback", "flash", "smoke", "undercover", "cover.me", "tree", "back", "search.end", "mastdown", "body", "tech.back", "winded"})) return Mood::Shout;
    if (in({"afraid", "sign.afraid", "anyone", "alone.no", "home", "giveup"})) return Mood::Afraid; if (in({"hurt", "gasp", "trip.1", "trip.2"})) return Mood::Hurt; if (in({"calling", "contact", "report", "here"})) return Mood::Radio; if (in({"whatwas", "steps", "huh", "blood", "door.again", "stone", "post.empty", "where.he"}) || key.substr(0, 6) == "where.") return Mood::Tense;
    if (in({"carry", "bind", "wake", "untied"})) return Mood::Warm; if (key.substr(0, 5) == "went." || key.substr(0, 3) == "by.") return Mood::Shout; if (in({"spent", "up", "woke"})) return Mood::Tired; return Mood::Plain;
}
bool sayAny(Man& m, const char* family, f32 gap, f32 loud, Id to) {
    for (u32 i = 0; i < std::size(families); i++) if (families[i].id == family) { if (!may(families[i].id.data(), m.id, gap)) return false; auto& f = families[i]; u32 q = dice().below(f.n); for (u32 t = 0; t < f.n && !snd::canSay(m.id, spoken[f.first + q].key.data()); t++) q = (q + 1) % f.n; /* what stands in his own voice first */ if (i < 64) { if (f.n > 1 && q + 1 == T.lastOf[i]) q = (q + 1) % f.n; T.lastOf[i] = u8(q + 1); } auto& s = spoken[f.first + q]; ev::send(Said{m.id, m.p + V3{0, 1.6f, 0}, s.key.data(), loud > 0 ? loud : loudOf(s.mood), s.mood, to, 0}); return true; }
    return false;
}
bool chatting(Id who) { for (auto& g : T.go) if (g.def >= 0) for (i32 w : g.who) if (w >= 0 && (size_t)w < crew().size() && crew()[(size_t)w].id == who) return true; return false; }
constexpr u32 TALES = 1u << 31; /* one of the finished conversations of tales/, begun by the man whose number stands under this */
bool talking(u32 no) { if (no & TALES) { u32 k = no & 255; return k < crew().size() && tales::talking(crew()[k].id); } if (no) for (auto& g : T.go) if (g.no == no && g.def >= 0) return true; return false; }
void talkEnd(u32 no) { if (no & TALES) { u32 k = no & 255; if (k < crew().size() && tales::talking(crew()[k].id)) tales::hushTalk(); for (auto& m : crew()) if (brainOf(m).life.talk == no) brainOf(m).life.talk = 0, brainOf(m).life.talkGest = Gest::None; return; } for (auto& g : T.go) if (g.no == no && g.def >= 0) { for (i32 w : g.who) if (w >= 0 && (size_t)w < crew().size()) { auto& L = brainOf(crew()[(size_t)w]).life; L.talk = 0; L.talkGest = Gest::None; L.talkT = 0; } g = {}; } }
u32 talkBegin(u32 a, u32 b, i32 c, u32 place) {
    auto& M = crew(); if (a >= M.size() || b >= M.size() || a == b || !can(M[a]) || !can(M[b]) || brainOf(M[a]).life.talk || brainOf(M[b]).life.talk) return 0; if (c >= 0 && ((size_t)c >= M.size() || !can(M[(size_t)c]) || brainOf(M[(size_t)c]).life.talk)) c = -1; Going* g = nullptr; for (auto& q : T.go) if (q.def < 0) { g = &q; break; } if (!g) return 0;
    const u32 f = now(place | (M[a].p.y < YARD - 2.8f && land::height(M[a].p.x, M[a].p.z) > M[a].p.y + 1.8f ? u32(F_Deep) : 0u)); f32 best = -99; i32 pick = -1; bool turn = false; for (u32 i = 0; i < DEFS; i++) {
        auto& d = talkDefs[i]; if ((d.when & ~f) || (d.people == 3 && c < 0)) continue; const u32 special = F_Relief | F_Cards | F_Deep; if ((f & special) && !(d.when & (f & special)) && (f & (F_Relief | F_Deep))) continue; if ((f & F_After) && !(d.when & (F_After | F_Lost | F_Nomast | F_Nopower | F_Relief | F_Deep))) continue; /* nobody talks about fish when somebody walks about with a rifle */
        const bool was = T.told[i >> 6] >> (i & 63) & 1; if (was && W.time - T.toldAt[i] < 1500) continue; if (d.after >= 0 && !(T.told[d.after >> 6] >> (d.after & 63) & 1)) continue; bool x = named(d.who[0], M[a]) && named(d.who[1], M[b]), y = named(d.who[0], M[b]) && named(d.who[1], M[a]); if (!x && !y) continue; const Man* third = d.people == 3 && c >= 0 ? &M[(size_t)c] : nullptr; const bool vx = x && voiced(d, M[a], M[b], third), vy = y && voiced(d, M[b], M[a], third), voice = vx || vy; if (voice) x = vx, y = vy;
        f32 v = (voice ? 0.f : -9.f) + dice().f() + (d.who[0] ? 1.6f : 0) + (d.when & (F_Lost | F_Nomast | F_Nopower) ? 1.2f : 0) + (d.when & (F_Fire | F_Rain | F_Cards | F_Inside) ? .6f : 0) + (d.after >= 0 ? .5f : 0) - (was ? 1.5f : 0); if (v > best) best = v, pick = (i32)i, turn = x && y ? !(f & F_Relief) && dice().chance(.5f) : y; }
    if (!(f & (F_Relief | F_Cards | F_Deep | F_Lost | F_After)) && (pick < 0 || dice().chance(.35f)) && tales::converse(M[a].id, M[b].id)) { const u32 no = TALES | a; brainOf(M[a]).life.talk = brainOf(M[b]).life.talk = no; return no; }
    if (pick < 0) return 0; *g = {}; g->def = (i16)pick; g->who[0] = turn ? (i32)b : (i32)a; g->who[1] = turn ? (i32)a : (i32)b; g->who[2] = talkDefs[pick].people == 3 ? c : -1; g->no = ++T.no; g->next = W.time + .5; T.told[pick >> 6] |= u64(1) << (pick & 63); T.toldAt[pick] = W.time; T.last = W.time; for (i32 w : g->who) if (w >= 0) brainOf(M[(size_t)w]).life.talk = g->no; return g->no;
}
void talkStep() {
    auto& M = crew(); for (auto& m : M) if (auto& L = brainOf(m).life; L.talk & TALES) if (!talking(L.talk)) L.talk = 0, L.talkGest = Gest::None;
    for (auto& g : T.go) { if (g.def < 0) continue; auto& d = talkDefs[g.def]; bool stays = true; V3 mid{}; u32 n = 0; for (i32 w : g.who) if (w >= 0) { if ((size_t)w >= M.size() || !can(M[(size_t)w])) { stays = false; break; } mid += M[(size_t)w].p; n++; } if (stays && n) { mid = mid * (1.f / f32(n)); for (i32 w : g.who) if (w >= 0 && !close(M[(size_t)w].p, mid, 6.5f)) stays = false; }
        if (!stays) { talkEnd(g.no); continue; } if (W.time < g.next) { for (i32 w : g.who) if (w >= 0) { auto& L = brainOf(M[(size_t)w]).life; if (L.talkT > 0 && (L.talkT -= W.dt) <= 0) L.talkGest = Gest::None; } continue; } if (g.at >= d.n) { talkEnd(g.no); continue; }
        auto& s = spoken[d.first + g.at]; i32 w = g.who[std::min<u32>(s.by, d.people - 1)], to = g.who[g.at ? spoken[d.first + g.at - 1].by == s.by ? (s.by + 1u) % d.people : spoken[d.first + g.at - 1].by : (s.by + 1u) % d.people]; if (w < 0) { talkEnd(g.no); continue; } if (to < 0 || to == w) to = g.who[0] == w ? g.who[1] : g.who[0];
        auto& m = M[(size_t)w]; auto& o = M[(size_t)to]; f32 sec = snd::clips() ? snd::lasts(m.id, s.key.data()) : secondsOf(s); /* as long as the recording is */ ev::send(Said{m.id, m.p + V3{0, 1.6f, 0}, s.key.data(), loudOf(s.mood), s.mood, o.id, g.no}); g.at++;
        f32 rest = s.mood == Mood::Joke ? .75f : s.mood == Mood::Sad ? 1.3f : s.mood == Mood::Quiet ? .7f : .35f; rest += dice().f() * .5f; g.next = W.time + sec + rest; if (s.text[0] == '.') g.next += .5;
        auto& L = brainOf(m).life; L.talkT = sec; static constexpr Gest G[] = {Gest::Tell, Gest::Tell, Gest::Shrug, Gest::Tell, Gest::Point}; L.talkGest = s.mood == Mood::Shout ? Gest::Point : s.mood == Mood::Quiet || s.mood == Mood::Cold ? Gest::None : G[dice().below(s.text[strlen(s.text) - 1] == '?' ? 3 : 4)];
        for (i32 q : g.who) if (q >= 0) { auto& p = M[(size_t)q]; auto& pb = brainOf(p); V3 at = q == w ? o.p : m.p; if (q != w || dice().chance(.7f)) { pb.lookT = sec + rest * .8f; pb.lookYaw = yawTo(p.p, at); } if (q != w) { char c = s.text[0]; (void)c; if (s.mood == Mood::Joke && dice().chance(.4f)) pb.life.shake = 1.1f; else if (dice().chance(.55f)) pb.life.nod = .9f; } else if (std::string_view(s.text).substr(0, 2) == "No") pb.life.shake = 1.2f; else if (std::string_view(s.text).substr(0, 4) == "Yeah") pb.life.nod = 1; }
    }
}
void talkStart() { T = {}; } void talkSave(Out& o) { o.put((u32)sizeof T); o.put(T); } void talkLoad(In& i) { if (i.bad || i.get<u32>() != sizeof T) { i.bad = true; return; } T = i.get<TalkState>(); }
}
