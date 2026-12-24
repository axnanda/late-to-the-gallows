#include "../deep/deep.h"
#include "desk.h"
#include "words.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include "../ui/ui.h"
#include <atomic>
#include <mutex>
#include <unordered_map>
namespace snd {
Ears E; Rng R{77}; mixer::Room roomNow; const char* roomName = "wood"; mixer::All desk; static bool cans = false; static f32 volAll = 1, volMusic = 1; static std::atomic<bool> paused{false}; static std::atomic<u32> stepped{0};
constexpr f32 SOUND = 343; constexpr u32 MANY = 320;
struct One { u32 gen = 0; bool used = false, loop = false, placed = false, stopping = false; u32 sound = 0, fam = NONE; Play p; V3 vel; f32 gain = 1, pitch = 1, near_ = 2, far_ = 90, dull = .8f, pri = 3, wet = 1, dop = 0, level = 1 /* loudness of the recording taken out */, occ = 0, loud = -99, a = 0, b = 0, c = 0; f64 occAt = -9, ends = 0, quietSince = 0; i32 slot = -1; u32 slotGen = 0; f64 stamp = 0; };
static One ones[MANY]; static u32 slotGens[mixer::SLOTS]; static i32 slotOf[mixer::SLOTS]; static std::mutex door; static u32 asked, dropped, rays, last[1024], turn; static f64 clockNow = 0;
static One* of(Voice v) { u32 i = v.v & 511; return v && i < MANY && ones[i].used && ones[i].gen == v.v >> 9 ? &ones[i] : nullptr; }
f32 between(V3 p, Id by) { // rays are few: asked in turn, remembered
    V3 a = E.at.p, d = p - a; f32 l = len(d); if (l < 1.5f) return 0; rays++; f32 o = 0; V3 q = p + V3{0, .25f, 0};
    const bool ia = deep::under(a), ib = deep::under(q); if (ia != ib && l > 4) return .93f; /* rock between the halls and the day */
    if (l > 14 && !ia) { u32 n = std::min(14u, 3 + u32(l / 24)); f32 up = 0; for (u32 i = 1; i <= n; i++) { f32 t = f32(i) / f32(n + 1); V3 m = mix(a, q, t); up = std::max(up, land::height(m.x, m.z) - m.y); } if (up > .3f) o = clampf(.3f + up * .055f, .3f, .95f); } // just over the brow sound bends down to you, behind a real hill little is left
    if (o < .6f && l < 160) { V3 stop = q - d * (std::min(.5f, l * .3f) / l); if (!phys::clear(a, stop, W.player, by)) { auto h = phys::ray(a, stop, phys::World | phys::Moving, W.player); f32 w = !h ? .3f : h.mat == phys::Mat::Glass ? .3f : h.mat == phys::Mat::Metal || h.mat == phys::Mat::Sheet || h.mat == phys::Mat::Board ? .5f : h.mat == phys::Mat::WoodLive ? .12f : .55f; if (h && h.owner == by && by) w = 0; o = std::max(o, w); } }
    if (o < .5f && l > 15 && l < 320 && !ia) o = std::max(o, .32f * forest::cover(a, q)); return o;
}
static f32 locate(const One& v, mixer::Where& w) { // -> dB at the ear
    w.a = v.a; w.b = v.b; w.c = v.c; w.thin = v.p.thin; w.grit = v.p.grit; f32 g = v.gain * v.level; w.pitch = v.pitch;
    if (!v.placed) { f32 p = clampf(v.p.pan, -1, 1); w.left = g * std::cos((p + 1) * PI / 4); w.right = g * std::sin((p + 1) * PI / 4); if (v.fam != NONE && bank.sounds[v.sound].channels > 1) w.left = g * std::min(1.f, 1 - p), w.right = g * std::min(1.f, 1 + p); w.cut = v.p.cut > 0 ? v.p.cut : 20000; w.wet = v.p.bus == 1 || v.p.bus == 2 || v.p.bus == 5 ? 0 : .35f * v.p.wet * v.wet * g; return 20 * std::log10(g / std::max(v.level, 1e-9f) + 1e-9f); }
    V3 d = v.p.at - E.at.p; f32 l = std::max(len(d), .001f); V3 n = d / l; f32 fall = (l < v.near_ ? 1 : v.near_ / l) * clampf((v.far_ - l) / (v.far_ * .3f)), o = v.p.bus == mixer::Bang ? v.occ * .45f /* a bang goes over the brow and round the trunk */ : v.occ; g *= fall * (1 - .62f * o);
    f32 air = std::max(0.f, l - v.near_ * .5f) * v.dull * .0013f; w.cut = std::min(20000.f, 1000 * std::pow(3 / (3.7f * air + 1e-6f), .602f)) * std::pow(.09f, o * (l < 12 ? .6f : 1)); w.cut = std::max(w.cut, 180.f); if (v.p.cut > 0) w.cut = std::min(w.cut, v.p.cut);
    f32 nearby = clampf(l / 1.1f, .1f, 1), x = dot(n, E.right) * nearby, z = dot(n, E.ahead), y = dot(n, E.up); f32 back = clampf(-z) * nearby;
    if (cans) { f32 th = std::asin(clampf(x, -1, 1)), itd = .0875f / SOUND * 48000 * (th + x), right = std::acos(clampf(x, -1, 1)), left = PI - right; w.lateL = 2 + std::max(0.f, itd); w.lateR = 2 + std::max(0.f, -itd); w.sideL = 1.05f + .95f * std::cos(left * 1.2f); w.sideR = 1.05f + .95f * std::cos(right * 1.2f); w.left = g * .72f * (1 - .18f * std::max(0.f, x)); w.right = g * .72f * (1 - .18f * std::max(0.f, -x)); w.back = back; w.notch = z > -.3f ? 6800 + 2600 * y : 0; }
    else { f32 p = clampf(x * .92f, -1, 1); w.lateL = w.lateR = 2; w.sideL = w.sideR = 1; w.left = g * std::cos((p + 1) * PI / 4); w.right = g * std::sin((p + 1) * PI / 4); w.back = back * .55f; w.notch = 0; }
    w.wet = v.wet * v.p.wet * g * clampf(.5f + l / 30, .5f, 1.6f); if (v.dop > 0) { f32 vr = clampf(dot(v.vel - E.vel, n), -90, 90); w.pitch *= 1 + (SOUND / (SOUND + vr) - 1) * v.dop; } return 20 * std::log10(g / std::max(v.level, 1e-9f) + 1e-9f);
}
static void silence(One& v, f32 fade) { if (v.slot >= 0) { mixer::Cmd c; c.op = mixer::Stop; c.slot = (u16)v.slot; c.gen = v.slotGen; c.fade = fade; if (mixer::post(c)) { slotOf[v.slot] = -2; v.slot = -1; } } }
static bool begin(One& v, f32 fade) {
    i32 s = -1; u32 busy = 0; for (u32 i = 0; i < mixer::SLOTS; i++) { if (slotOf[i] != -1 && mixer::over(i, slotGens[i])) { if (slotOf[i] >= 0 && ones[slotOf[i]].slot == (i32)i) { ones[slotOf[i]].slot = -1; if (!ones[slotOf[i]].loop) ones[slotOf[i]].used = false; } slotOf[i] = -1; } if (slotOf[i] == -1) { if (s < 0) s = (i32)i; } else if (slotOf[i] >= 0) busy++; }
    if (busy >= mixer::VOICES || s < 0) { One* w = nullptr; f32 worst = v.pri + (v.loud + 40) * .12f; for (auto& o : ones) if (o.used && o.slot >= 0 && !o.stopping) { f32 q = o.pri + (o.loud + 40) * .12f; if (q < worst) { worst = q; w = &o; } } if (!w) { dropped++; return false; } silence(*w, .015f); if (!w->loop) w->used = false; if (s < 0) { dropped++; return false; } }
    mixer::Cmd c; c.op = mixer::Start; c.slot = (u16)s; c.gen = ++slotGens[s]; c.sound = v.sound; c.bus = (u8)v.p.bus; c.stamp = clockNow; c.fade = fade; c.from = v.p.from; f32 l = v.placed ? dist(v.p.at, E.at.p) : 0; c.delay = v.p.delay + (v.placed && v.p.lag && !v.loop && l > 8 ? l / SOUND : 0); locate(v, c.w); if (!mixer::post(c)) return false; slotOf[s] = i32(&v - ones); v.slot = s; v.slotGen = c.gen; return true;
}
static Voice enter(u32 sound, u32 fam, const Play& p, f32 db, f32 nr, f32 fr, f32 dull, f32 pri, f32 wet, f32 dop, bool placed, f32 seconds) {
    asked++; One* v = nullptr; for (u32 i = 0; i < MANY && !v; i++) { One& o = ones[(turn + i) % MANY]; if (!o.used) { v = &o; turn = u32(&o - ones) + 1; } } if (!v) { dropped++; return {}; }
    u32 gen = (v->gen + 1) & 0x7fffff; if (!gen) gen = 1; *v = One{}; v->gen = gen; if (sound == mixer::SynthEngine) v->a = 700; v->sound = sound; v->fam = fam; v->p = p; v->loop = p.loop; v->placed = placed; v->gain = p.gain; v->pitch = std::max(.02f, p.pitch * (1 + (R.f() * 2 - 1) * p.vary)); v->near_ = nr; v->far_ = fr; v->dull = dull; v->pri = pri + p.pri; v->wet = wet; v->dop = dop; v->level = lin((p.db != 0 ? p.db : db) - (sound & 0x80000000u ? -12 : bank.of(sound).level)); v->ends = clockNow + p.delay + seconds / v->pitch + 12;
    if (placed && !p.open) { f32 l2 = dist2(p.at, E.at.p); if (l2 < sq(fr)) v->occ = l2 < 4 ? 0 : rays < 6 ? between(p.at, p.by) : .2f; v->occAt = clockNow; }
    mixer::Where w; f32 raw = locate(*v, w); v->loud = raw; v->used = true; if (raw < -70) { if (!p.loop) { v->used = false; return {}; } v->quietSince = clockNow - 9; return {v->gen << 9 | u32(v - ones)}; } // loops may become loud later
    if (!begin(*v, p.loop && p.fade == 0 ? .05f : p.fade) && !p.loop) { v->used = false; return {}; } return {v->gen << 9 | u32(v - ones)};
}
static u32 chooseTake(u32 f) { const Family& g = bank.families[f]; if (g.count == 1) return g.first; u32 i = R.below(g.count); if (f < 1024) { if (last[f] == i) i = (i + 1) % g.count; last[f] = i; } return g.first + i; }
static std::vector<u8> isBang; // families that are bangs, by their names
bool has(std::string_view n) { return bank.family(n) != NONE || bank.take(n) != NONE; }
extern bool animalsElsewhere; std::string_view handling(std::string_view name); static bool within = false;
Voice play(std::string_view name, const Play& p) {
    if (!within && !animalsElsewhere) for (auto a : {"jay", "crow", "owl", "chickadee", "squirrel_chuck", "nuthatch"}) if (name.substr(0, strlen(a)) == a) animalsElsewhere = true;
    if (name.substr(0, 6) == "synth.") { struct S { const char* n; u32 kind; f32 make, db, nr, fr; }; static const S made[] = {{"v8", mixer::SynthEngine, 0, -24, 5, 900}, {"atv", mixer::SynthEngine, 1, -19, 4, 800}, {"tractor", mixer::SynthEngine, 2, -23, 5, 900}, {"truck", mixer::SynthEngine, 3, -21, 6, 1100}, {"saw", mixer::SynthEngine, 4, -18, 4, 1300}, {"rotor", mixer::SynthRotor, 0, -25, 6, 500}, {"motor", mixer::SynthMotor, 0, -34, 3, 90}}; for (auto& m : made) if (name.substr(6) == m.n) { Voice v = synth(m.kind, p, m.db, m.nr, m.fr); tune(v, 0, m.kind == mixer::SynthEngine ? 700.f : 60.f, .1f, m.make); return v; } }
    if (p.inHead) name = handling(name);
    f32 bend = 1; { struct Same { const char *a, *b; f32 pitch; }; static const Same SAME[] = {{"ui.move", "ui_tick", 1}, {"ui.ok", "ui_ok", 1}, {"ui.back", "ui_off", 1}, {"ui.no", "ui_no", 1}, {"ui.page", "map_open", 1.1f}, {"ui.pencil", "pencil", 1}, {"ui.test", "shot_bolt", 1}, {"swing", "whizz", .55f}, {"swing_1", "whizz", .55f}, {"place", "mag_in_big", .9f}, {"hen", "squirrel_chuck", .62f}, {"hens", "squirrel_chuck", .7f}}; for (auto& x : SAME) if (name == x.a) { name = x.b; bend = x.pitch; break; } }
    if (!bank.nSounds) return {}; std::lock_guard l(door); u32 f = bank.family(name), s; if (f != NONE) s = chooseTake(f); else { s = bank.take(name); if (s == NONE) { static u32 told = 0; if (told < 40) { told++; WARN("no sound '%.*s'", (int)name.size(), name.data()); } return {}; } f = bank.sounds[s].family; }
    const Family& g = bank.families[f]; Play q = p; q.pitch *= bend; if (!p.bus && g.bus) q.bus = g.bus == 1 ? 1 : 2; if ((p.bus == 0 || p.bus == 4) && f < isBang.size() && isBang[f]) q.bus = mixer::Bang; bool placed = g.placed && !p.inHead && q.bus != 1 && q.bus != 2; if (q.loop && !bank.sounds[s].loops) q.loop = false;
    return enter(s, f, q, g.db, std::max(p.near_, g.nearM), p.near_ > g.nearM ? g.farM * p.near_ / g.nearM : g.farM, g.dull, g.pri, g.wet, g.doppler, placed, f32(bank.sounds[s].frames) / bank.sounds[s].rate);
}
Voice synth(u32 kind, const Play& p, f32 db, f32 nr, f32 fr, f32 dull, f32 dop) { std::lock_guard l(door); Play q = p; q.loop = true; return enter(kind, NONE, q, db, nr, fr, dull, 6, 1, dop, !p.inHead, 1e9f); }
void move(Voice h, V3 at, V3 vel) { std::lock_guard l(door); if (One* v = of(h)) { v->p.at = at; v->vel = vel; } }
void set(Voice h, f32 gain, f32 pitch) { std::lock_guard l(door); if (One* v = of(h)) { v->gain = gain; v->pitch = std::max(pitch, .02f); } }
void tune(Voice h, f32 cut, f32 a, f32 b, f32 c) { std::lock_guard l(door); if (One* v = of(h)) { v->p.cut = cut; v->a = a; v->b = b; v->c = c; } }
void stop(Voice h, f32 fade) { std::lock_guard l(door); if (One* v = of(h)) { if (v->slot >= 0) { v->stopping = true; silence(*v, fade); if (v->slot >= 0) return; } v->used = false; } }
bool playing(Voice h) { std::lock_guard l(door); One* v = of(h); return v && !v->stopping; }
Voice hear(std::string_view n, V3 at, f32 gain, f32 pitch, f32 delay, Id by) { Play p; p.at = at; p.gain = gain; p.pitch = pitch; p.delay = delay; p.by = by; return play(n, p); }
Voice self(std::string_view n, f32 gain, f32 pitch, f32 delay, f32 pan) { Play p; p.inHead = true; p.gain = gain; p.pitch = pitch; p.delay = delay; p.pan = pan; p.bus = 4; return play(n, p); }
void Keep::play(const char* n, V3 at, V3 vel, f32 gain, f32 pitch, Id by, u32 bus) { u32 h = (u32)nameOf(n); if (h != name || !v || !playing(v)) { off(.15f); name = h; Play p; p.at = at; p.gain = gain; p.pitch = pitch; p.loop = true; p.vary = 0; p.by = by; p.bus = bus; p.inHead = bus == 5 || bus == 4; p.fade = .12f; if (bank.nSounds) { u32 f = bank.family(n); u32 s = f != NONE ? bank.families[f].first : bank.take(n); if (s != NONE) p.from = R.f() * f32(bank.sounds[s].frames) / bank.sounds[s].rate * .95f; } v = snd::play(n, p); } move(v, at, vel); set(v, gain, pitch); }
// ---- your ears: a bang makes quiet things quieter for a while, a near one makes them ring
static f32 dull_ = 0, ringing = 0; void bang(f32 k) { dull_ = std::max(dull_, clampf(k)); } f32 dazed() { return ringing; }
void ring(f32 k) { k = clampf(k); ringing = std::max(ringing, k); bang(k); if (k > .45f) self("ring", k * k * 1.2f); }
void ears(const Pose& h, V3 vel, f32 deaf, f32 under, f32 indoors) { E.at = h; E.vel = vel; E.deaf = deaf; E.under = under; E.closed = indoors; E.set = true; }
void headphones(bool on) { cans = on; } void volume(f32 a, f32 m) { volAll = clampf(a); volMusic = clampf(m); } void pause(bool on) { paused.store(on); }
Voice sentence(u32 id, const Play& p, f32 db, f32 nr, f32 fr, f32 dull) { if (!bank.there(id)) return {}; std::lock_guard l(door); return enter(id, NONE, p, db, nr, fr, dull, 7, 1, 0, !p.inHead, f32(bank.of(id).frames) / bank.of(id).rate); }
void load() { bank.load(); loadSpeech(); isBang.assign(bank.nFamilies, 0); for (u32 i = 0; i < bank.nFamilies; i++) { std::string_view n = bank.nameOfFamily(i); for (std::string_view b : {"shot_", "tail_", "mid_", "far_", "blast_", "crack", "crash_l", "crash_m", "bang", "hit_", "ricochet", "whizz", "tree_"}) if (n.substr(0, b.size()) == b && n != "hit_leaves" && n != "mid_quiet" && n != "shot_bow" && n != "shot_xbow" && n != "shot_sling") isBang[i] = 1; } for (auto& s : slotOf) s = -1; }
void startGame() {
    { std::lock_guard l(door); mixer::Cmd c; c.op = mixer::Silence; mixer::post(c); for (auto& o : ones) { o.used = false; o.slot = -1; } for (u32 i = 0; i < mixer::SLOTS; i++) slotOf[i] = slotOf[i] == -1 ? -1 : -2; } E = {}; dull_ = ringing = 0; desk = {}; startWorld(); startThings(); startYou(); startMusic();
}
void voices(f32 dt);
void step() {
    f32 dt = W.dt > 0 ? W.dt : 1.f / 60; clockNow += dt; rays = 0; if (!E.set) { E.at = player::eyes(); E.vel = player::me().v; E.deaf = player::me().deaf; } E.right = rot(E.at.q, {1, 0, 0}); E.up = rot(E.at.q, {0, 1, 0}); E.ahead = rot(E.at.q, {0, 0, -1});
    dull_ = std::max(0.f, dull_ - dt * (dull_ > .6f ? .45f : .22f)); ringing = std::max(0.f, ringing - dt * .22f); if (bank.nSounds) { within = true; stepWorld(dt); stepThings(dt); stepYou(dt); stepMusic(dt); within = false; } else voices(dt); /* without any sound there is still what people say, written */
    std::lock_guard l(door); One* oldest[4]{}; for (auto& v : ones) if (v.used && v.placed && !v.p.open && v.slot >= 0) { for (int k = 0; k < 4; k++) if (!oldest[k] || v.occAt < oldest[k]->occAt) { for (int j = 3; j > k; j--) oldest[j] = oldest[j - 1]; oldest[k] = &v; break; } }
    for (auto* v : oldest) if (v && clockNow - v->occAt > .15) { f32 o = dist2(v->p.at, E.at.p) > sq(v->far_) ? 0 : between(v->p.at, v->p.by); v->occ += (o - v->occ) * .7f; v->occAt = clockNow; }
    for (u32 i = 0; i < mixer::SLOTS; i++) if (slotOf[i] == -2 && mixer::over(i, slotGens[i])) slotOf[i] = -1;
    for (auto& v : ones) if (v.used) {
        if (v.slot >= 0 && mixer::over((u32)v.slot, v.slotGen)) { slotOf[v.slot] = -1; v.slot = -1; if (!v.loop || v.stopping) { v.used = false; continue; } } if (v.stopping) { silence(v, .03f); if (v.slot < 0) v.used = false; continue; } if (!v.loop && clockNow > v.ends) { silence(v, .02f); if (v.slot < 0) v.used = false; continue; }
        mixer::Cmd c; c.op = mixer::Set; v.loud = locate(v, c.w); if (v.loop) { if (v.loud > -66) v.quietSince = clockNow; if (v.slot < 0) { if (v.loud > -64) begin(v, .15f); continue; } if (clockNow - v.quietSince > 1.5) { silence(v, .2f); continue; } } if (v.slot < 0) { v.used = false; continue; } c.slot = (u16)v.slot; c.gen = v.slotGen; mixer::post(c);
    }
    static f32 deafNow = 0; { f32 want = clampf(std::max(E.deaf, ringing * 1.1f)); deafNow = want > deafNow ? std::min(want, deafNow + dt * 2.2f) : want; } const f32 lost = deafNow; /* the ears go after the bang, not in it: the shot that deafens is still heard whole */ desk.deaf = lost; desk.under = E.under; desk.indoors = E.closed; desk.air = 1 - dull_ * .85f; desk.world = 1; desk.body = 1 - lost * .3f; desk.voice = 1; desk.music = .7f * volMusic * (1 - dull_ * .5f); desk.all = .9f * volAll; desk.room = roomNow; desk.stopped = false; mixer::post(desk); E.set = false; stepped.fetch_add(1);
}
void mix(f32* s, u32 n) { // the game stands still (menu, a hitch): the world grows quiet, the interface stays
static u32 seen = 0, wait = 0; static f32 g = 1; u32 k = stepped.load(); wait = k != seen ? 0 : std::min(wait + n, 480000u); seen = k; mixer::hush(wait > 19200 && k ? .1f : 1.f); mixer::run(s, n); { f32 to = paused.load() ? 0.f : 1.f, d = (to - g) / f32(std::max(n, 1u)); d = clampf(d, -1 / 960.f, 1 / 960.f); for (u32 i = 0; i < n; i++) { g = clampf(g + d); s[i * 2] *= g; s[i * 2 + 1] *= g; } }
}
State state() { auto& m = mixer::meter(); return {m.ms, m.worst, m.peak, m.squeeze, m.voices, asked, dropped, roomName}; }
}
