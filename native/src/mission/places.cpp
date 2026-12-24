// Where things are, six ways in, ways out of the valley, and the weather of the evening. Lines measured on the map of the first version.
#include "mission.h"
#include <algorithm>
#include <cmath>
#include "inside.h"
#if __has_include("../farm/farm.h")
#include "../farm/farm.h"
#endif
#include "../land/land.h"
#include "../sky/sky.h"
namespace mission {
static std::vector<Place> pl; static std::vector<Way> wy; static std::vector<V3> ex; static bool rumour[32];
struct P0 { const char *key, *name; f32 x, z, r; u32 color; bool known; };
static const P0 raw[] = {
    {"van", "The van", 20, -315, 8, 0xffd0d0d0, true}, {"cairn", "Summit cairn", -5, -311, 5, 0xffa0a0a0, true}, {"tow", "Rope-tow engine shed", -22, -322, 9, 0xffa0a0a0, true}, {"farm", "WARDEN's farm", -80, 400, 60, 0xff5050e0, true}, {"mast", "The mast", -131, 403, 6, 0xff4040ff, true}, {"barn", "Barn", -95, 385, 11, 0xff4040ff, true}, {"generator", "Generator shed", -86.5f, 367.3f, 4, 0xff50a0ff, false}, {"trailer", "Riders' trailer", -35, 394, 6, 0xff50a0ff, false},
    {"fuse", "Fuse pole", -397, 363, 4, 0xff50a0ff, false}, {"landing", "Log landing", 160, 250, 24, 0xff50a0ff, false}, {"split", "Split Rock", -70, 120, 8, 0xffa0c0a0, false}, {"sugar", "Sugarhouse", -392, 172, 17, 0xffa0c0a0, false}, {"dam", "Beaver dam", -340, 268, 14, 0xffa0c0a0, false}, {"narrows", "The Narrows", -505, 347, 10, 0xffa0c0a0, false}, {"blowdown", "The Blowdown", -30, 250, 38, 0xffa0c0a0, false}, {"camp", "Hunting camp", -429, -9, 14, 0xffa0c0a0, false}, {"cellar", "Cellar hole", 74, 464, 9, 0xffa0c0a0, false},
    {"shelf", "The Shelf", -162, -186, 8, 0xffa0a0a0, true}, {"lonepine", "Lone pine", -122, 341, 8, 0xffa0a0a0, true}, {"burying", "Burying ground", 134, 360, 12, 0xffa0a0a0, false}, {"bridge", "Covered bridge", -808, 420, 16, 0xffa0a0a0, false}, {"truck", "The old truck", -30, 524, 6, 0xffa0a0a0, false}, {"tower", "Fire tower", 542, -188, 12, 0xffa0a0a0, true}, {"heap", "The stone heap", -61, 465, 8, 0xffa0a0a0, false}, {"gate", "Checkpoint", -78, 398, 6, 0xff5050e0, false}};
struct W0 { const char *key, *name; f32 minutes; const char *hides, *pass, *watched; std::vector<V2> line; V2 van{}; };
static const std::vector<W0>& rawWays() { static const std::vector<W0> w = {
    {"park", "West road", 0, "The ditch, the stems, your own van", "The fuse pole, 80 metres on", "One man at the pole", {{-474, 357}, {-446, 360}, {-418, 358}, {-390, 357}, {-363, 362}, {-337, 371}, {-285, 393}, {-232, 413}, {-171, 430}, {-123, 428}}, {-474, 357}},
    {"landing", "Log landing", 0, "Log piles and the bank", "The pads of their drones, 60 metres on", "The machines that sleep there", {{195, 270}, {173, 287}, {148, 301}, {122, 310}, {95, 319}, {40, 323}, {13, 332}, {-12, 344}, {-35, 360}, {-57, 378}}, {195, 270}},
    {"tow", "Tow Slope", 3, "Juniper and Split Rock", "A lookout with a radio", "The mast camera, 8 seconds in 30", {{6, -303}, {-5, -278}, {-5, -233}, {-33, -164}, {-43, 0}, {-61, 31}, {-63, 101}, {-84, 152}, {-87, 201}, {-118, 322}}},
    {"gully", "The Gully", 5, "The brook and dark hemlock", "Two culverts", "Pressure pads", {{34, -297}, {27, -282}, {54, -264}, {104, -240}, {144, -237}, {186, -209}, {229, -161}, {232, -145}, {160, -62}, {78, 6}, {86, 22}, {69, 38}, {90, 78}, {51, 98}, {65, 122}, {63, 146}, {18, 193}, {-24, 212}, {-66, 214}, {-111, 200}, {-139, 260}, {-146, 316}}},
    {"west", "West Gap", 6, "The hill itself", "The camp, the dam, the fuse pole", "Two men, and wires", {{6, -330}, {-117, -375}, {-165, -413}, {-209, -476}, {-308, -473}, {-339, -462}, {-358, -439}, {-365, -408}, {-408, -359}, {-387, -265}, {-386, -220}, {-398, -174}, {-421, -148}, {-428, -1}, {-399, 65}, {-396, 155}, {-398, 258}, {-404, 352}, {-325, 297}, {-200, 358}}},
    {"power", "Power Line", 7, "Its hum", "The log landing", "The Big Bird", {{60, -322}, {74, -339}, {102, -350}, {177, -349}, {241, -333}, {377, -348}, {412, -302}, {434, -288}, {430, -121}, {397, -61}, {392, 66}, {357, 110}, {369, 142}, {328, 191}, {284, 200}, {255, 220}, {255, 246}, {240, 259}, {177, 247}}},
    {"postroad", "Old Post Road", 4, "Its banks and double walls", "The burying ground", "One trail camera", {{60, -322}, {102, -350}, {241, -333}, {377, -348}, {434, -288}, {430, -121}, {392, 66}, {369, 142}, {284, 200}, {207, 238}, {233, 281}, {205, 392}, {155, 495}, {132, 512}, {64, 527}, {4, 523}, {-50, 528}, {-66, 460}}},
    {"road", "Town Road", 2.5f, "Speed, or their own truck", "The gate", "The checkpoint", {{19, -312}, {206, -289}, {314, -294}, {350, -280}, {367, -254}, {362, -220}, {341, -196}, {295, -173}, {285, -154}, {293, -133}, {353, -68}, {361, -26}, {349, 7}, {320, 41}, {242, 79}, {188, 70}, {77, 13}, {33, 13}, {34, 28}, {54, 53}, {134, 106}, {161, 135}, {202, 208}, {207, 251}, {189, 276}, {152, 299}, {107, 316}, {13, 332}, {-78, 398}}}}; return w; }
static const V2 exits0[] = {{-851, 444}, {300, 760}, {-60, 760}, {-800, 424}, {20, -315}, {440, -300}}, westRoad0[] = {{-957, 518}, {-851, 444}, {-774, 403}, {-574, 331}, {-462, 359}, {-371, 360}, {-171, 430}, {-123, 428}, {-83, 402}};
V3 ground(f32 x, f32 z) { return {x, land::height(x, z), z}; }
#if __has_include("../farm/farm.h")
V3 spotOr(const char* name, V3 mine, f32 most) { auto* s = farm::spot(name); if (!s) return mine; if (sq(s->at.x - mine.x) + sq(s->at.z - mine.z) > most * most) { WARN("mission: spot %s is %.0f m from where the design has it", name, std::sqrt(sq(s->at.x - mine.x) + sq(s->at.z - mine.z))); } return s->at; }
static i32 look[8]; static const char* names[8]; static u32 looked;
bool fallen(const char* n) { for (u32 i = 0; i < looked; i++) if (names[i] == n) return look[i] >= 0 && !farm::standing((u32)look[i]); if (looked == 8) return false; names[looked] = n; look[looked++] = farm::structure(n); return false; }
void feeds() { bool line = S.grid && X.dim <= 0; if (farm::power(farm::Feed::Line) != line) farm::power(farm::Feed::Line, line); if (farm::power(farm::Feed::Generator) != S.generator) farm::power(farm::Feed::Generator, S.generator); bool b = S.mastBattery > 0 && !S.power; if (farm::power(farm::Feed::Battery) != b) farm::power(farm::Feed::Battery, b); }
void farmStart() { looked = 0; }
#else
V3 spotOr(const char*, V3 mine, f32) { return mine; } bool fallen(const char*) { return false; } void feeds() {} void farmStart() {}
#endif
void placesStart(Rng& r, bool keepFound) {
    std::vector<bool> was; if (keepFound) for (auto& p : pl) was.push_back(p.found); pl.clear(); for (auto& p : raw) pl.push_back({p.key, p.name, ground(p.x, p.z), p.r, p.known, p.color}); if (was.size() == pl.size()) for (size_t i = 0; i < pl.size(); i++) pl[i].found = pl[i].found || was[i];
    wy.clear(); for (auto& w : rawWays()) { Way q{w.key, w.name, w.minutes, w.hides, w.pass, w.watched, {}, w.van}; for (auto p : w.line) q.line.push_back(ground(p.x, p.y)); wy.push_back(std::move(q)); } ex.clear(); for (auto p : exits0) ex.push_back(ground(p.x, p.y));
    for (auto& b : rumour) b = false; const char* seven[] = {"split", "sugar", "dam", "narrows", "blowdown", "camp", "cellar"}; u32 n = 0; while (n < 4) { u32 k = r.below(7); for (size_t i = 0; i < pl.size(); i++) if (pl[i].key == seven[k] && !rumour[i]) { rumour[i] = true; pl[i].found = true; n++; } }   // four of seven are live each evening
}
void placesStep(V3 me) { static u32 at; if (pl.empty()) return; at = (at + 1) % (u32)pl.size(); auto& p = pl[at]; if (!p.found && dist2(flat(p.at), flat(me)) < sq(p.r + 25)) p.found = true; }   // one a step is enough
bool live(std::string_view k) { for (size_t i = 0; i < pl.size(); i++) if (pl[i].key == k) return rumour[i]; return false; }
u32 foundBits() { u32 b = 0; for (size_t i = 0; i < pl.size() && i < 32; i++) b |= u32(pl[i].found) << i; return b; } void foundBits(u32 b) { for (size_t i = 0; i < pl.size() && i < 32; i++) pl[i].found = b >> i & 1; }
void placeAdd(const char* k, const char* name, V3 at, f32 r) { for (auto& p : pl) if (p.key == k) { p.at = at; p.r = r; p.found = false; return; } pl.push_back({k, name, at, r, false, 0}); } void placeFound(std::string_view k) { for (auto& p : pl) if (p.key == k) p.found = true; }
const std::vector<Place>& places() { return pl; } const Place* place(std::string_view k) { for (auto& p : pl) if (p.key == k) return &p; return nullptr; } const std::vector<Way>& ways() { return wy; } const Way* way(std::string_view k) { for (auto& w : wy) if (w.key == k) return &w; return nullptr; } const std::vector<V3>& exits() { return ex; }
const std::vector<V3>& westRoad() { // the road as it lies on the ground, from the covered bridge's far side to the yard. My own few points cut its corners: their truck stood in the trees at (-713, 381) every evening, and nobody ever came
    static std::vector<V3> r; if (r.empty()) { for (auto& l : land::roads()) if (l.line.size() > 20 && l.width > 4.5f) { V3 a = l.line.front(), b = l.line.back(); if (a.x > b.x) std::swap(a, b); if (a.x < -900 && std::hypot(b.x - FARM.x, b.z - FARM.z) < 60) { r = l.line; if (l.line.front().x > l.line.back().x) std::reverse(r.begin(), r.end()); break; } } if (r.empty()) for (auto p : westRoad0) r.push_back({p.x, 0, p.y}); } for (auto& p : r) p.y = land::height(p.x, p.z); return r; }

// ---- weather: one of four evenings, and what it turns into
struct Sky { const char* says; Weather now, later; f32 at; };
static const Sky skies[] = {
    // cloud, rain, fog, wet, wind, blows towards, degrees, ice at 8.5 km, small heaps at 4 km. No evening has an empty sky, none a plain one
    {"Fair weather clouds, mares' tails high over them. No wind: sound carries tonight, and so does warmth.", {.24f, 0, .08f, .05f, 1, .8f, 7, .85f, 0}, {.14f, 0, .25f, .1f, .6f, .8f, 1, .5f, 0}, 22},
    {"The rain went through at three, big clouds and sun behind it. Gusts out of the north-west: move when the leaves move.", {.42f, 0, .05f, .38f, 5, .8f, 9, .5f, 0}, {.27f, 0, .1f, .25f, 1.6f, .7f, 4, .6f, .15f}, 20},
    {"Broken cloud in two layers, and gusts. Rain at seven.", {.52f, 0, .08f, .1f, 4, .9f, 8, .3f, .62f}, {.95f, .35f, .3f, .8f, 2.5f, .8f, 6, 0, 0}, 19},
    {"Drizzle and low cloud. Wet leaves hold their tongue. Around ten it gives up, and the moon looks through.", {.93f, .3f, .42f, .8f, 1.5f, .6f, 6, 0, 0}, {.45f, 0, .3f, .7f, 1.5f, .7f, 4, .4f, .3f}, 22}};
static u32 kind; static bool turned; const char* forecast() { return skies[kind].says; }
void weatherStart(u32 seed) { kind = hash32(seed, 77) % 4; if (seed == 1) kind = 1 /* the first evening ever: low sun, everything wet, wind to move with */; turned = false; sky::setWeather(skies[kind].now, 0); }
void weatherStep() { f32 h = W.hour < 12 ? W.hour + 24 : W.hour; if (!turned && h >= skies[kind].at) { turned = true; sky::setWeather(skies[kind].later, 180); } }
Weather evening() { return turned ? skies[kind].later : skies[kind].now; }
void weatherSave(Out& o) { o.put(kind); o.put(turned); } void weatherLoad(In& i) { kind = i.get<u32>() % 4; turned = i.get<bool>(); }
}
