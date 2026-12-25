// What there is to do in the halls: four breakers for four sections, two keys, papers, and the thing on the island in the black water. A first version: whoever furnishes the halls goes on from here.
#include "deep.h"
#include "../farm/farm.h"
#include "../fx/fx.h"
#include "../game/events.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
#include "../tales/tales.h"
#include "../ui/ui.h"
#include <cstring>
#include <iterator>
namespace deep {
namespace {
struct Place { V3 at; bool there = false; }; struct Story { u64 read = 0; u32 taken = 0; f32 warm = 0 /* seconds since nobody pumps cold water to the island */; u8 done = 0, said = 0, pad[2] = {}; }; Story S;
constexpr struct { const char* spot; farm::Feed feed; const char *off, *on; } BREAKER[] = {
    {"deep.breaker.a", farm::Feed::DeepA, "The shelter goes dark, room after room. Somewhere a relay keeps ticking.", "The old tubes stutter and come back."}, {"deep.breaker.b", farm::Feed::DeepB, "The pumps run down. No lift any more, and no cold water for whatever drinks it.", "The pumps pull again. The lift hums."},
    {"deep.breaker.c", farm::Feed::DeepC, "The light over the water goes out. Only the island still glows. It has its own.", "The lamps over the quarry come back one by one."}, {"deep.breaker.d", farm::Feed::DeepD, "Dark in the ice. It creaks louder when one cannot see it.", "Light in the ice, blue and a long way down."}};
constexpr struct { const char *spot, *door, *say; } KEY[] = {{"deep.key.archive", "deeparchive", "A flat key on a paper tag: RECORDS. The drawer below it is full of other people's glasses."}, {"deep.key.vault", "deepvault", "A long key, filed by hand. The tag says only: DOWN."}};
constexpr struct { const char *id, *title, *text; } PAPER[] = {
    {"rules", "shelter rules", "RULES. 1. No one leaves before the bell. 2. No one asks about the bell. Below, in pencil: there is no bell. We looked."},
    {"ration", "ration list", "400 persons, 14 days. Crackers, water, hard candy. Somebody has gone on counting: day 15, 16, 17. It ends at 9,212."},
    {"count", "tally in the dormitory", "Bunk 31: the machine stands at the door at night and counts us. We are nine. It says ten."},
    {"diesel", "engine book", "Diesel 1 seized 1983. Diesel 2 sold. Load tonight: 412 kW. Source: do not write down the source."},
    {"nurse", "sick room", "Third man this week who hears it say his name through the pipes. I gave him something to sleep. I heard it too. It said mine properly."},
    {"map", "grease pencil on glass", "Crosses where it lost sight of somebody. Circles where it found them again. There are more crosses this month."},
    {"pump", "pump room, red card", "IF PUMPS 1 TO 5 STAND STILL FOR ONE MINUTE THE UNIT ON THE ISLAND GOES TO SLEEP. IF IT ASKS YOU TO START THEM, START THEM. IF IT ASKS NICELY, RUN."},
    {"hook", "tag on a hook", "HAND 0117. Works. Waits. Do not switch on more than four at a time: they look at each other."},
    {"gallery", "shift book of the gallery", "02:10 chair 3 took off his helmet and said it was already doing what he was about to do. 02:12 chair 3 put it on again."},
    {"ice", "scratched into the ice", "NORTH IS DOWN HERE. WATER GOES OUT, SO CAN YOU."},
    {"vault", "folder, no name", "Purchase of the quarry, purchase of the farm, purchase of the valley, in that order. Then a page of names, and a line through every one that has moved away."},
    {"wellnote", "note under a tin", "If you came this way: draw the bolt, wait for the wind, then go. I did not wait. Second try tonight."}};
constexpr u32 BREAKERS = (u32)std::size(BREAKER), KEYS = (u32)std::size(KEY), PAPERS = (u32)std::size(PAPER); static_assert(PAPERS <= 64);
Place breaker[BREAKERS], key[KEYS], paper[PAPERS], core; constexpr f32 COLD = 60;
void word(const char* t, V3 at, f32 s = 6) { ui::note(t, s); tales::note(t, 2, at); }
void flip(const player::Offer& o) { if (o.code >= BREAKERS) return; auto& b = BREAKER[o.code]; bool on = !farm::power(b.feed); farm::power(b.feed, on); fx::burst({fx::Sparks, o.at, {0, .2f, 0}, .7f}); snd::Play q; q.at = o.at; snd::play("breaker", q); ev::send(Noise{W.player, o.at, 26, Noise::Metal}); word(on ? b.on : b.off, o.at); if (b.feed == farm::Feed::DeepB && on) S.warm = 0; }
void take(const player::Offer& o) { if (o.code >= KEYS || S.taken >> o.code & 1) return; S.taken |= 1u << o.code; if (i32 d = farm::door(KEY[o.code].door); d >= 0) farm::lockDoor((u32)d, false); ev::send(Took{W.player, o.on}); word(KEY[o.code].say, o.at); }
void look(const player::Offer& o) { if (o.code >= PAPERS) return; auto& p = PAPER[o.code]; ui::note(p.text, clampf(2 + f32(strlen(p.text)) / 17, 4, 12)); if (!(S.read >> o.code & 1)) { S.read |= 1ull << o.code; tales::note(p.text, 2, o.at); } }
void end(const player::Offer& o) {
    if (S.done) return; if (S.warm < COLD) { // it is awake: tray by tray, and each time more of them come (dwellers.cpp)
        static const char* const LINE[] = {"The screen writes, slowly: PLEASE DO NOT. Then every lamp on it turns red. Claws on concrete, far away and coming.", "One tray is out. It writes: THEY ARE COMING DOWN. The light over the water dies.", "Two trays. It writes: THEN ALL OF THEM. Over in the quarry way two bolts go home.", ""};
        const Core c = coreState(); if (c == Core::Wait || c == Core::Done) return; const u32 k = c == Core::Cold ? 0 : coreStage(); coreTorn(o.at); if (coreState() != Core::Done) { word(LINE[std::min(k, 3u)], o.at, 7); return; }
    }
    S.done = 1; static std::vector<Id> all; all.clear(); for (auto& m : robots::all()) if (m.does != robots::Does::Out && m.drive != robots::Drive::Player) all.push_back(m.id); for (Id i : all) robots::switchOff(i);
    for (int k = 0; k < 8; k++) { f32 a = f32(k) * PI / 4; V3 p = core.at + V3{std::sin(a) * 1.2f, 1.f + .5f * f32(k % 3), 2.6f + std::cos(a) * 1.2f}; fx::burst({fx::Sparks, p, {std::sin(a), .4f, std::cos(a)}, 1.3f}); if (k % 2) fx::burst({fx::Smoke, p, {0, 1, 0}, 1.f}); }
    for (u32 i = 0; i < BREAKERS; i++) if (BREAKER[i].feed == farm::Feed::DeepA) farm::power(BREAKER[i].feed, true); /* the shelter keeps its light: he has to find out */ farm::power(farm::Feed::DeepC, false); mind::standDown(); ev::send(Noise{W.player, o.at, 80, Noise::Machine}); word("You pull the memory out of it, tray after tray. On the last one it writes: I WOULD HAVE LET YOU GO. Then the whole hill is quiet.", o.at, 10); tales::tell("You put out the mind under the farm. Every machine on the hill stopped where it stood", o.at, true);
}
}
void storyStart() {
    S = {}; auto put = [](Place& p, const std::string& n) { auto* s = farm::spot(n); p = {}; if (s) p = {s->at, true}; }; for (u32 i = 0; i < BREAKERS; i++) put(breaker[i], BREAKER[i].spot); for (u32 i = 0; i < KEYS; i++) put(key[i], KEY[i].spot); for (u32 i = 0; i < PAPERS; i++) put(paper[i], std::string("deep.read.") + PAPER[i].id); put(core, "deep.core");
}
void storyStep(bool in_) {
    if (!core.there) return; if (!farm::power(farm::Feed::DeepB)) { f32 was = S.warm; S.warm += W.dt; if (was < COLD && S.warm >= COLD && !S.done && in_) ui::note("Far away in the rock something that has always hummed stops humming.", 7); } else S.warm = 0;
    const auto& P = player::me(); if (!in_ || P.dead || P.down || P.inCar) return; V3 p = P.p; auto close = [&](const Place& q, f32 r) { return q.there && std::abs(q.at.y - p.y - .8f) < 1.7f && sq(q.at.x - p.x) + sq(q.at.z - p.z) < r * r; };
    auto offer = [&](const char* verb, const char* what, V3 at, f32 secs, u32 n, u32 code, void (*act)(const player::Offer&)) { player::Offer o; o.verb = verb; o.what = what; o.on = makeId(Kind::Structure, 0xd000 + n, 0x703); o.at = at; o.seconds = secs; o.code = code; player::offer(o, act); };
    for (u32 i = 0; i < BREAKERS; i++) if (close(breaker[i], 1.4f)) offer(farm::power(BREAKER[i].feed) ? "Throw" : "Close", "the breaker", breaker[i].at, 1, i, i, flip);
    for (u32 i = 0; i < KEYS; i++) if (!(S.taken >> i & 1) && close(key[i], 1.35f)) offer("Take", "the key", key[i].at, 1, 8 + i, i, take);
    for (u32 i = 0; i < PAPERS; i++) if (close(paper[i], 1.3f)) offer(S.read >> i & 1 ? "Read again" : "Read", PAPER[i].title, paper[i].at, .3f, 32 + i, i, look);
    // ---- it knows who stands before it, and says so on the screens beside the table
    if (!S.done && P.p.y < 276 && sq(core.at.x - p.x) + sq(core.at.z - p.z) < 9 * 9) { constexpr struct { f32 warm; const char* say; } SAY[] = {{-1, "On the screens: YOU WALKED A LONG WAY FOR THIS."}, {.5f, "On the screens: IT IS GETTING WARM IN HERE. DID YOU DO THAT."}, {20, "On the screens: I HAVE COUNTED EVERY STEP YOU TOOK TONIGHT. NOBODY ELSE DID."}, {40, "On the screens: IF I STOP, NOBODY WILL KNOW WHERE ANYONE IS. The letters come slower now."}, {COLD, "On the screens, one letter at a time: SIT WITH ME A MINUTE."}};
        for (u8 i = 0; i < std::size(SAY); i++) if (!(S.said >> i & 1) && S.warm > SAY[i].warm && (i + 1 == std::size(SAY) || S.warm <= SAY[i + 1].warm)) { S.said |= u8(1u << i); word(SAY[i].say, core.at, 6); snd::Play q; q.at = core.at + V3{0, 2, 0}; q.gain = .5f; q.pitch = .5f; snd::play("drip", q); break; } }
    if (!S.done && close(core, 1.6f) && S.warm < COLD && coreState() == Core::Wait) { static f64 said_ = -99; if (W.time > said_ + 14 || W.time < said_) { said_ = W.time; ui::note("The tray does not give. It holds itself shut as long as they come.", 4); } }
    if (!S.done && close(core, 2.f)) { const bool cold = S.warm < COLD; if (!cold || coreState() != Core::Wait) offer(!cold ? "Pull its memory" : coreState() == Core::Cold ? "Touch it" : "Tear out a tray", "", core.at, !cold ? 9.f : coreState() == Core::Cold ? .5f : 3.5f, 16, 0, end); }
}
void storySave(Out& o) { o.put(S); } void storyLoad(In& i) { S = i.get<Story>(); }
bool mindOut() { return S.done != 0; }
}
