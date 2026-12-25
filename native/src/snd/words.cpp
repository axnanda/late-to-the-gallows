#include "words.h"
#include "bank.h"
#include "spoken.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../mind/crew.h"
#include <deque>
#include <string>
#include <unordered_map>
namespace snd {
namespace {
const Person CAST[] = {
#include "words/cast.inc"
};
struct Raw { const char* key; char how; const char* ways; };
const Raw RAW[] = {
#include "words/barks.inc"
#include "words/warden.inc"
#include "words/people.inc"
#include "words/small.inc"
};
// what hangs on what they do all night stands beside it (mind/chatter.inc); here it is only read once more, for its sound
namespace chatter { using namespace mind; struct Spoken { std::string_view key; const char* text; Mood mood; u8 by; }; struct TalkDef { const char* id; const char* who[3]; u32 when; u16 first; u8 n, people; i16 after; }; struct Family { std::string_view id; u16 first; u8 n; };
#include "../mind/chatter.inc"
}
std::unordered_map<u64, Row> rows; std::deque<std::string> kept; bool ready = false;
struct Entry { u64 key; u32 at, bytes, frames, mouthAt; u16 mouths, pad; u32 pad2; }; static_assert(sizeof(Entry) == 32); std::vector<u8> mem; const Entry* entries = nullptr; u32 count = 0;
u64 number(const char* base, char how, std::string_view t) { u64 h = 0xcbf29ce484222325ull; auto add = [&](std::string_view s) { for (char c : s) h = (h ^ u8(c)) * 0x100000001b3ull; }; add(base); add("/"); add({&how, 1}); add("/"); add(t); return h; }
void build() {
    if (ready) return; ready = true; (void)chatter::talkDefs; (void)chatter::families; for (auto& c : chatter::spoken) rows.emplace(nameOf(c.key), Row{c.key.data(), howOf(c.mood), {{c.text, nullptr, -1e9}}}); for (auto& r : RAW) {
        Row row{r.key, r.how, {}}; std::string_view s = r.ways; while (true) { size_t e = s.find('|'); std::string_view w = s.substr(0, e); const char* only = nullptr; if (!w.empty() && w[0] == '@') { size_t c = w.find(':'); kept.emplace_back(w.substr(1, c - 1)); only = kept.back().c_str(); w = w.substr(c + 1); } kept.emplace_back(w); row.ways.push_back({kept.back().c_str(), only}); if (e == s.npos) break; s = s.substr(e + 1); }
        rows.emplace(nameOf(r.key), std::move(row)); } }
bool mine(const char* only, const Person* p) { if (!only) return true; if (!p) return false; std::string_view o = only, n = p->name; auto same = [&](std::string_view a) { if (a.size() != o.size()) return false; for (size_t i = 0; i < a.size(); i++) if ((a[i] | 32) != (o[i] | 32)) return false; return true; }; return same(n) || (o == "tech" && n == "the technician") || (o == "hunter" && n == "Old man") || (o == "deputy" && n == "Deputy") || (o == "jun" && n == "Boy") || (o == "joy" && n == "Girl") || (o == "you" && n == "You"); }
}
char howOf(Mood m) { switch (m) { case Mood::Quiet: case Mood::Sad: return 'm'; case Mood::Afraid: return 'f'; case Mood::Angry: return 'r'; case Mood::Hurt: return 'p'; case Mood::Shout: return 's'; case Mood::Radio: return 'c'; default: return 't'; } }
const Person* personOf(const char* name) { if (!name) return nullptr; for (auto& p : CAST) if (!strcmp(p.name, name)) return &p; return nullptr; }
const Person* personOf(Id who) {
    if (kindOf(who) == Kind::Player) return personOf("You"); if (kindOf(who) != Kind::Person) return personOf("WARDEN"); auto* m = mind::man(who); if (!m) return &CAST[0]; if (auto* p = personOf(m->name)) return p;
    static const char* const strangers[] = {"Voss", "Lamb", "Teague", "Burke", "Grady", "Reese"}; return personOf(strangers[hash32(who.v, 3) % 6]); }   // a new man without a voice of his own gets one, and keeps it
Row* rowOf(std::string_view key) { build(); auto i = rows.find(nameOf(key)); return i == rows.end() ? nullptr : &i->second; }
const char* firstWay(std::string_view key) { Row* r = rowOf(key); return r ? r->ways[0].text : nullptr; } const char* keyOf(std::string_view key) { Row* r = rowOf(key); return r ? r->key : nullptr; }
void wordsStart() { build(); for (auto& [k, r] : rows) for (auto& w : r.ways) w.last = -1e9; }
bool clip(const char* base, char how, std::string_view text, Clip& out) {
    if (!count) return false; u64 k = number(base, how, text); u32 a = 0, z = count; while (a < z) { u32 m = (a + z) / 2; if (entries[m].key < k) a = m + 1; else z = m; } if (a >= count || entries[a].key != k) return false;
    out.id = SPOKEN | a; out.frames = entries[a].frames; out.mouth = mem.data() + entries[a].mouthAt; out.mouths = entries[a].mouths; out.seconds = f32(out.frames) / spoken::RATE; return true; }
u32 clips() { return count; }
bool nearClip(const Person* p, char how, std::string_view text, Clip& out) { const u32 n = sizeof CAST / sizeof *CAST, from = nameOf(p->name) % n; for (u32 turn = 0; turn < 2; turn++) for (u32 i = 0; i < n; i++) { auto& x = CAST[(from + i) % n]; if ((x.woman == p->woman) == !turn && strcmp(x.base, "warden") && clip(x.base, how, text, out)) return true; } return false; }
bool recorded(const char* text) { Clip c; for (auto& x : CAST) for (char h : {'t', 'm', 'r'}) if (clip(x.base, h, text, c)) return true; return false; }
Way* choose(Row& r, char how, const Person* p, Clip& c, f64 now) {
    Way* best = nullptr; f64 score = 1e18; Clip got; for (auto& w : r.ways) { if (!mine(w.only, p)) continue; if (p && std::strstr(w.text, p->name)) continue; Clip q; bool have = p && clip(p->base, how, w.text, q); Clip o; const f64 ago = now - w.last; /* the one line his voice has recorded, twice in ten seconds, is worse than another one from a voice like his */ f64 s = (ago >= 0 && ago < 40 ? 2000 - ago : std::max(w.last - now, -900.)) + (have ? 0 : p && !w.only && nearClip(p, how, w.text, o) ? 1500 : 1e6) + (hash32(u32(now * 7), u32(&w - r.ways.data())) % 1000) * .12; if (s < score) { score = s; best = &w; got = have ? q : Clip{}; } }
    if (!best) for (auto& w : r.ways) if (!w.only) { best = &w; break; } if (!best) best = &r.ways[0]; if (!got.id && !best->only && p) nearClip(p, how, best->text, got); /* his own voice has not recorded this: the next one like his */
    if (score > 1e17 && best->only) for (auto& x : CAST) if (mine(best->only, &x) && clip(x.base, how, best->text, got)) break; best->last = now; c = got; return best; }
void loadSpeech() {
    count = 0; auto f = pack::find("speech/bank"); if (!f || f.bytes.size() < 16 || memcmp(f.bytes.data(), "LFV1", 4)) { WARN("nobody speaks: speech/bank is missing (tools/speech)"); return; } mem.assign(f.bytes.begin(), f.bytes.end()); u32 n; memcpy(&n, mem.data() + 4, 4); if (16ull + 32ull * n > mem.size()) { WARN("speech/bank is broken"); return; }
    entries = (const Entry*)(mem.data() + 16); static std::vector<Sound> heads; heads.assign(n, {}); for (u32 i = 0; i < n; i++) { auto& e = entries[i]; if (u64(e.at) + e.bytes > mem.size() || u64(e.mouthAt) + e.mouths > mem.size()) { WARN("speech/bank is broken"); return; } auto& s = heads[i]; s.at = e.at; s.frames = e.frames; s.rate = spoken::RATE; s.channels = 1; s.format = 9; s.loops = 0; s.level = -20; s.peak = e.bytes; } bank.spoken = heads.data(); bank.nSpoken = n; bank.spokenData = mem.data(); count = n; f64 sec = 0; for (auto& h : heads) sec += h.frames / f64(h.rate); LOG("speech: %u recordings, %.0f minutes, %.0f MB", n, sec / 60, mem.size() / 1048576.); }
}
