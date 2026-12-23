// Voices. The words are in the subtitles; what you hear is who, how far, how upset, and through what.
#include "desk.h"
#include "../mind/mind.h"
#include "../mind/lines.h"
#include <string>
namespace snd {
struct Line { const char *key, *text; char how; }; // how: s shout, t talk, m murmur, r radio, w WARDEN over the horns, x robot's speaker
static const Line LINES[] = {
#include "lines.inc"
};
static const Line* lineOf(std::string_view k) { for (auto& l : LINES) if (k == l.key) return &l; return nullptr; }
static const char* const RIDER[][2] = {{"jump", "Hold on, changing machines."}, {"clear", "Nothing on my picture."}, {"contact", "I see him! I see him!"}, {"thrown", "I am out. It threw me out."}, {"lost", "No picture. I have no picture."}, {"warn", "Stay where you are. I mean it."}, {"busy", "Not now."}, {"bored", "Long day. Trees, trees, trees."}};
static const char* riderText(std::string_view key) { size_t dot = key.rfind('.'); if (dot == key.npos || key.substr(0, 6) == "warden") return nullptr; for (auto& r : RIDER) if (key.substr(dot + 1) == r[0]) return r[1]; return nullptr; }
const char* text(std::string_view key) { if (auto* m = mind::line(key)) return m; if (auto* l = lineOf(key)) return l->text; if (auto* r = riderText(key)) return r; static char own[8][240]; static u32 turn = 0; if (key.empty() || !(key[0] >= 'A' && key[0] <= 'Z')) return ""; char* o = own[turn++ & 7]; size_t n = std::min<size_t>(key.size(), 239); memcpy(o, key.data(), n); o[n] = 0; return o; } // a key that begins with a capital letter is its own words
static const char* const SHOUTS[][2] = {{"reload", "shout_reload"}, {"sniper", "shout_sniper"}, {"cover", "shout_cover"}, {"medic", "shout_medic"}, {"down", "shout_down"}, {"backup", "shout_backup"}, {"help", "shout_backup"}, {"flank", "shout_flank"}, {"go", "shout_go"}, {"fire", "shout_fire"}, {"contact", "shout_contact"}, {"hold", "shout_hold"}, {"stop", "shout_hold"}, {"there", "shout_contact"}};
struct Busy { u32 who = 0; f64 until = 0; }; static Busy busy[32]; static f64 airBusy = 0;
static void speak(Id who, V3 at, std::string_view key, f32 gain, f32 loud) {
    const Line* l = lineOf(key); const char* t = text(key); if (!*t) t = "some words"; f32 T = clampf(.4f + f32(strlen(t)) * .055f, .5f, 7); for (auto& b : busy) if (b.who == who.v && who && b.until > W.time + .4) return; Busy* f = &busy[0]; for (auto& b : busy) if (b.until < f->until) f = &b; *f = {who.v, W.time + T}; bool machine = kindOf(who) == Kind::Robot || kindOf(who) == Kind::Drone; char how = machine ? 'x' : !who ? (loud > 0 && loud < 100 ? 'r' : l ? l->how : 'w') /* nobody: the horns, or, if it is not loud, the radio at your ear */ : loud >= 45 ? 's' : loud > 0 && loud < 7 ? 'm' : l ? l->how : 't'; f32 pitch = .92f + f32(hash32(who.v) % 100) / 620; Play p; p.at = at; p.by = who; p.gain = gain; p.vary = .02f; p.pitch = pitch; p.bus = 3; p.pri = 1;
    if (how == 's') { const char* n = "shout_contact"; for (auto& s : SHOUTS) if (key.find(s[0]) != key.npos) { n = s[1]; break; } p.wet = 1.4f; play(n, p); return; }
    if (how == 'r' || how == 'w') { f64 w = std::max(0., airBusy - W.time); if (w > 5) return; airBusy = W.time + w + T * .8; p.delay = f32(w); p.pitch = 1; Play q = p; q.gain = gain * .7f; play("squelch", q); if (how == 'w') { p.delay += .08f; p.near_ = 14; p.db = -20; p.cut = 4200; p.thin = 420; p.wet = 2; play("warden", p); if (T > 2.6f) { p.delay += 1.9f; play("warden", p); } return; } f32 a = .1f; p.pitch = pitch; p.thin = 380; p.cut = 3400; for (int n = 0; a < T && n < 3; n++) { p.delay = f32(w) + a; play("radio_chat", p); a += 1.7f; } q.delay = f32(w) + std::min(a, T) + .05f; q.gain = gain * .6f; play("radio_key", q); return; }
    f32 a = 0; for (int n = 0; a < T && n < 4; n++) { p.delay = a; if (how == 'x') { p.cut = 3000; p.thin = 350; p.db = -28; } play(how == 'm' || how == 'x' ? "murmur" : "talk", p); a += std::min(T - a, 2.2f) + R.range(.05f, .3f); }
}
void say(Id who, V3 at, std::string_view key, f32 gain) { speak(who, at, key, gain, 0); }
void voices(f32) { ev::each<Said>([](const Said& s) { speak(s.who, s.at, s.key ? s.key : "", clampf(.6f + s.loud / 60, .6f, 1.5f), s.loud); }); ev::each<Down>([](const Down& d) { if (kindOf(d.who) == Kind::Person) { Play p; p.at = d.at + V3{0, 1.2f, 0}; p.by = d.who; p.bus = 3; p.gain = 1.1f; play(d.dead ? "groan" : "hurt", p); hear("body_l", d.at, 1, 1, .35f, d.who); hear("gear_heavy", d.at, 1.4f, 1, .4f, d.who); } }); ev::each<Took>([](const Took& t) { if (t.by == W.player) { self("grab", .8f); } }); }
}
