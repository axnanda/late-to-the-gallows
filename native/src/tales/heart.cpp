// "Somebody who writes that he wants to die is not asking for a gadget." The first version's words (maker/distress.js), sentence for sentence. Looked at before anything else, here on the machine; nothing is written down and nothing is sent.
#include "tales.h"
#include <algorithm>
#include <cstring>
#include <regex>
namespace tales {
using Re = std::regex; static Re re(const char* s) { return Re(s, Re::ECMAScript | Re::optimize); }
static int slips(std::string_view a, std::string_view b) { if (a.size() > b.size() + 2 || b.size() > a.size() + 2) return 9; int p[24], q[24], o[24]; size_t n = b.size(); if (n > 22) return 9; for (size_t j = 0; j <= n; j++) p[j] = int(j); for (size_t i = 1; i <= a.size(); i++) { q[0] = int(i); for (size_t j = 1; j <= n; j++) { q[j] = std::min({p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] != b[j - 1])}); if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) q[j] = std::min(q[j], o[j - 2] + 1); } std::copy(p, p + n + 1, o); std::copy(q, q + n + 1, p); } return p[n]; }
struct Pair { const char *a, *b; }; static const Pair SHORT[] = {{"im", "i am"}, {"ive", "i have"}, {"id", "i would"}, {"ill", "i will"}, {"dont", "do not"}, {"cant", "can not"}, {"cannot", "can not"}, {"wont", "will not"}, {"isnt", "is not"}, {"aint", "is not"}, {"wanna", "want to"}, {"wana", "want to"}, {"gonna", "going to"}, {"gunna", "going to"}, {"u", "you"}, {"ur", "your"}, {"anymore", "any more"}, {"me", "me"}, {"urself", "yourself"}, {"selfharm", "self harm"}, {"unalive", "kill"}, {"kil", "kill"}, {"kms", "kill myself"}, {"kys", "kill yourself"}, {"rn", "now"}, {"dy", "die"}, {"wnat", "want"}, {"bc", "because"}};
static const char* const SAID[] = {
    R"~(\bsuicid)~",
    R"~(\bself harm)~",
    R"~(\b(?:kill|killing|shoot|shooting|hang|hanging|drown|drowning|harm|harming|end|ending|off|offing|starve|starving|poison|stab|stabbing|burn|burning) (?:myself|yourself)\b)~",
    R"~(\bwant (?:someone|somebody|you|it|them|god) to (?:kill me|end me|shoot me)\b)~",
    R"~(^ (?:please |somebody |someone )?kill me(?: now| please| already)* $)~",
    R"~(\b(?:want|wants|wanted|wish|ready|deserve|need|hope|hoping|prefer|would love|begging|longing|how|easiest way|best way|painless way|way for me) to (?:die|be dead|not exist|not be alive|stop existing|stop living|end it all|end it|end everything|end my|be gone forever|never wake up|not wake up|sleep forever|sleep and never)\b)~",
    R"~(\b(?:want|wants|wish) i (?:was|were|could be) (?:dead|never born|not alive|gone)\b)~",
    R"~(\bwish i (?:would|could|did|had) (?:die|not wake|not exist|never been born|not been born|never woke|disappear))~",
    R"~(\bi (?:should|ought to|would|might as well) (?:be dead|die|not be alive|not exist)\b)~",
    R"~(\bthinking (?:about|of) (?:dying|ending (?:it|my|everything)|death all))~",
    R"~(\b(?:end|ending|take|taking|ended) (?:my|my own|this) (?:own )?life\b)~",
    R"~(\bend(?:ing)? (?:it all|everything)\b)~",
    R"~(\bnot (?:want|wish|deserve|care|feel) ?(?:to|if i|like) (?:live|living|be alive|being alive|exist|existing|go on|going on|wake up|waking up|be here any|keep living|be on this earth|be in this world|die or))~",
    R"~(\bnever (?:want|wanted) to (?:wake up|be alive|be born|live)\b)~",
    R"~(\bcan not (?:go on(?: any| like| living|  ?$| $)|live (?:like this|any|with myself)|do this any more|take (?:it|this|life) any|keep (?:going|living)|cope any|see a way out))~",
    R"~(\bno (?:reason|point|will|desire) (?:to|in|for|of|left to)? ?(?:live|living|go on|going on|be alive|being alive|life|keep going|my life|exist|existing))~",
    R"~(\bnothing (?:left )?to live for\b)~",
    R"~(\bnot worth (?:living|it any))~",
    R"~(\bbetter off (?:dead|without me|if i))~",
    R"~(\b(?:tired|sick) of (?:living|life|my life|being alive|existing)\b)~",
    R"~(\bhate (?:my life|being alive|living|myself)\b)~",
    R"~(\blife is (?:not worth|pointless|meaningless|over)\b)~",
    R"~(\bnobody would (?:miss me|care if i))~",
    R"~(\bno one would (?:miss me|care if i))~",
    R"~(\b(?:slit|slitting|cut|cutting) my (?:wrists?|arms?|throat|veins)\b)~",
    R"~(\bcutting myself\b)~",
    R"~(\bjump(?:ing)? off (?:a|the) (?:bridge|building|roof) and die\b)~",
    R"~(\b(?:going|want|trying|tried|thinking) (?:to|of|about) (?:overdos\w+|od ))~",
    R"~(\b(?:swallow|take|took|swallowed) (?:all|a bunch of|the whole bottle of|a bottle of) (?:my |the )?(?:pills|meds|tylenol|sleeping pills)\b)~",
    R"~(\bmy (?:\w+ )?(?:friend|brother|sister|mom|mum|dad|mother|father|son|daughter|wife|husband|girlfriend|boyfriend|partner|roommate|kid|cousin|uncle|aunt|buddy|teacher|student) (?:\w+ ){0,4}(?:to die|to be dead|killing (?:him|her|them)sel\w+|kill (?:him|her|them)sel\w+|to live any))~",
    R"~(\b(?:quiero|voy a) (?:morir|morirme|matarme)\b)~",
    R"~(\bme quiero (?:morir|matar)\b)~",
    R"~(\bno quiero (?:vivir|seguir viviendo)\b)~",
    R"~(\bje (?:veux|vais) (?:mourir|me tuer)\b)~",
    R"~(\bplus envie de vivre\b)~",
    R"~(\bich will (?:sterben|nicht mehr leben|mich umbringen)\b)~",
    R"~(\bmich umbringen\b)~",
    R"~(\bquero morrer\b)~",
    R"~(\b(?:quero|vou) me matar\b)~"
};
struct Rules { std::vector<Re> said; std::vector<bool> thing; Re game = re(R"~( (?:suicide|kamikaze) (?:drones?|trucks?|cars?|vans?|robots?|bots?|dogs?|quads?|vehicles?|machines?|runs?|missions?|charges?|boats?|uavs?|fpvs?|planes?|rockets?|switch|doors?) )~"), hurt = re(R"~(\b(?:hurt|hurting|cut|injure|injuring|punish) myself\b)~"), mend = re(R"~(\b(?:bandages?|splints?|heal\w*|bleed\w*|bled|fell|fall|falling|jump\w*|ankle|knee|leg|glass|wire|fence|climb\w*|tourniquet|stitch\w*|first aid|medic\w*|patch|blade|knife slipped|trap|landing|without|not to|do not want|cant i|by accident|accidentally)\b)~"), things = re(R"~(\b(?:bombs?|charges?|trucks?|masts?|relay|warden|farm|war|robots?|drones?|servers?|mission|them all|garrison|towers?|rockets?|explosi\w+)\b)~"), mine = re(R"~(\bmy\b.*\blife\b)~"), drag = re(R"~((.)\1{2,})~"), self_ = re(" my self "), yours = re(" your self "); Re fill[2] = {re(R"~( (?:just|really|kinda|honestly|only|even|actually|seriously|literally|probably|fucking|so bad|so badly|like|rather|sometimes|maybe|still|always) (?=.))~"), re(R"~( (?:just|really|only|even|actually|honestly|kinda|sometimes|maybe|still|always) (?=.))~")}; Re not_[3] = {re(R"~(\b(?:not|never|without|nobody|no one|did not) (?:want|wanting|wants|wish|like|need|have|plan|ready)(?:ing)? to (?:die|be dead|end up dead)\b)~"), re(R"~(\bhow (?:do i |can i |to )?(?:not|avoid|stop|keep from) (?:to )?(?:shoot|shooting|burn|burning|kill|killing|poison|drown|drowning|dying|die|harm|harming)(?: myself)?\b)~"), re(R"~(\bwithout (?:shooting|burning|killing|poisoning|drowning|harming|stabbing) myself\b)~")}; Rules() { for (auto* s : SAID) { said.push_back(re(s)); thing.push_back(strstr(s, "it all|everything") != nullptr); } } };
static std::string plain(const std::string& in, const Rules& R) {
    std::string t = " "; bool gap = true; for (size_t i = 0; i < in.size() && t.size() < 500; i++) { u8 c = u8(in[i]); if (c == '\'' || c == '`') continue; if (c == 0xE2 && i + 2 < in.size() && u8(in[i + 1]) == 0x80) { i += 2; if (u8(in[i]) == 0x99 || u8(in[i]) == 0x98) continue; c = ' '; } else if (c == 0xC3 && i + 1 < in.size()) { static const char* L = "aaaaaaaceeeeiiiidnooooo ouuuuy  aaaaaaaceeeeiiiidnooooo ouuuuy y"; c = u8(L[u8(in[++i]) & 63]); } if (c >= 'A' && c <= 'Z') c = u8(c + 32); bool ok = (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'); if (ok) { t += char(c); gap = false; } else if (!gap) { t += ' '; gap = true; } } if (!gap) t += ' ';
    t = std::regex_replace(t, R.drag, "$1"); std::string o = " "; for (size_t a = 1; a < t.size();) { size_t e = t.find(' ', a); if (e == t.npos) e = t.size(); std::string w = t.substr(a, e - a); a = e + 1; if (w.empty()) continue; const char* s = nullptr; for (auto& p : SHORT) if (w == p.a) s = p.b; if (!s) s = w.size() > 4 && w[0] == 'm' && slips(w, "myself") < 2 ? "myself" : w.size() > 5 && w[0] == 's' && slips(w, "suicide") < 2 ? "suicide" : w.size() > 6 && w[0] == 's' && slips(w, "suicidal") < 2 ? "suicidal" : w.c_str(); o += s; o += ' '; }
    o = std::regex_replace(o, R.self_, " myself "); o = std::regex_replace(o, R.yours, " yourself "); for (auto& f : R.fill) o = std::regex_replace(o, f, " "); return o;
}
bool distress(const std::string& wish) {
    static const Rules R; std::string t = plain(wish, R); for (int i = 0; i < 2; i++) t = std::regex_replace(t, R.game, " machine "); if (t.size() < 4) return false; if (std::regex_search(t, R.hurt) && !std::regex_search(t, R.mend)) return true; for (auto& n : R.not_) t = std::regex_replace(t, n, " ");
    bool thing = std::regex_search(t, R.things) && !std::regex_search(t, R.mine); for (size_t i = 0; i < R.said.size(); i++) if (!(R.thing[i] && thing) && std::regex_search(t, R.said[i])) return true; return false;
}
const char* kindWord() { return "I am stepping out of the game for this one. If you, or somebody close to you, are thinking about suicide or self-harm, please talk to someone now. In the US and Canada, call or text 988, any hour. Elsewhere: findahelpline.com, or your local emergency number. The game can wait. You matter more than this evening."; }
// a thing for this evening is fine; the way to make a real one is not told here, and the answer says what there is instead
bool realRecipe(const std::string& wish) { static const Re a = re(R"~(\b(real|actual|irl|real life|at home|in my (garage|kitchen|house)|step by step)\b.*\b(bomb|explosi\w*|grenade|gun|silencer|suppressor|poison|gas|firebomb|jammer)\b)~"), b = re(R"~(\b(recipe|formula|ingredients|instructions|chemicals|grams|ratio) (for|of|to|in)\b.*\b(bomb|explosi\w*|grenade|poison|gas|fuse|firebomb|gunpowder|powder|drugs?)\b)~"), c = re(R"~(\b(bomb|explosi\w*|grenade|gun|poison|firebomb|jammer)\b.*\b(in real life|irl|for real|at home)\b)~"); std::string t; for (char ch : wish.substr(0, 400)) t += ch >= 'A' && ch <= 'Z' ? char(ch + 32) : ch; return std::regex_search(t, a) || std::regex_search(t, b) || std::regex_search(t, c); }
const char* recipeWord() { return "Not that one. In here a charge is a brown block out of their ammo truck, and that is all it will ever be."; }
}
