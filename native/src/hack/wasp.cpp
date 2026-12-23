// Two wasps: your own small flyers. With the Deck lowered in your hands RB sends one up; you see with its eye. Sticks fly and look, A rises, LT sinks, RT dives into something and goes off, B brings you back: it hovers where it is until its pack is empty. Costs radio 6, and it hums.
#include "in.h"
#include "../guns/guns.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include <cstdio>
namespace hack {
struct Fly { V3 p, v, was; f32 yaw = 0, pitch = 0, pack = 1, seen = 1 /* how good the picture is */, hum = 0; bool up = false, dive = false; }; static Fly w[2]; static u32 left_ = 0; static i32 on = -1; static phys::Body body[2]; static draw::Obj obj[2];
bool waspsHere() { return !bare() && mission::loadout().gun[3] == "wasps"; } bool flying() { return on >= 0; } u32 waspsLeft() { return left_; }
void waspStart() { for (int i = 0; i < 2; i++) { w[i] = {}; body[i] = {}; if (obj[i]) draw::drop(obj[i]); obj[i] = {}; } left_ = 2; on = -1; } void waspSave(Out& o) { o.put(w); o.put(left_); } void waspLoad(In& i) { for (auto& x : w) x = i.get<Fly>(); left_ = i.get<u32>(); on = -1; }
static Id idOf(int i) { return makeId(Kind::Drone, 900u + (u32)i); }
static void gone(int i, bool boom) { auto& f = w[i]; f.up = false; if (phys::alive(body[i])) phys::drop(body[i]); body[i] = {}; if (boom) guns::explode(f.p, .15f, .1f, W.player); else ev::send(Noise{idOf(i), f.p, 12, Noise::Fall}); if (on == i) { on = -1; act(boom ? "It went off" : "The picture is gone"); cue(Cue::StandUp, player::me().p); } }
static void solid(int i) { phys::Def b{}; b.shapes = {{phys::Shape::Ball, {}, .14f}}; b.at = {w[i].p, {}}; b.mass = 1.1f; b.mat = phys::Mat::Plastic; b.driven = true; b.owner = idOf(i); body[i] = phys::add(b); }
bool waspUp() {
    if (!waspsHere() || d.dark || on >= 0) return false; for (int i = 0; i < 2; i++) if (w[i].up && dist(w[i].p, player::me().p) < 300) { on = i; cue(Cue::SitDown, w[i].p); act("Back in the wasp"); return true; } if (!left_) { act("No wasp left"); return false; }
    int i = 2 - (int)left_; left_--; auto& f = w[i]; f = {}; f.up = true; Pose e = player::eyes(); f.yaw = player::me().yaw; f.p = f.was = e.p + rot(e.q, {.2f, .3f, -.8f}); f.v = {0, 3, 0}; solid(i); on = i; cue(Cue::SitDown, f.p); act("A wasp is up"); return true;
}
void waspStep(const Controls& k) {
    ev::each<Hit>([](const Hit& h) { for (int i = 0; i < 2; i++) if (w[i].up && h.on == idOf(i)) gone(i, false); });
    if (on >= 0 && (k.crouch.pressed || d.dark)) { on = -1; act("It waits there"); cue(Cue::StandUp, player::me().p); }
    for (int i = 0; i < 2; i++) {
        auto& f = w[i]; if (!f.up) continue; if (!phys::alive(body[i])) solid(i); /* after loading */ f.was = f.p; f32 dt = W.dt; V3 want{}; bool me = on == i; f.pack -= dt / 240;
        if (me) { d.power = std::max(d.power, 6.f); f.yaw = wrapAngle(f.yaw - k.look.x); f.pitch = clampf(f.pitch - k.look.y, -1.45f, .7f); Quat q = yawPitchRoll(f.yaw, 0); want = rot(q, {k.move.x * 13, 0, -k.move.y * 13}); want.y = (k.climb.down ? 5.f : 0) - (k.aim > .3f ? 4.f * k.aim : 0); if (k.fireA.pressed) f.dive = true; if ((int(W.time * 60) % 20) == i) f.seen = through(player::me().p + V3{0, 1.5f, 0}, f.p, 420, 260); if (f.seen < .02f) { gone(i, false); continue; } }
        if (f.dive) want = rot(yawPitchRoll(f.yaw, f.pitch), {0, 0, -30}); V3 a = (want + wind(f.p) * .25f - f.v) * (f.dive ? 4.f : 2.6f); f32 al = len(a); if (al > 22) a = a * (22 / al); f.v += a * dt; V3 to = f.p + f.v * dt; auto h = phys::ray(f.p, to + norm(f.v) * .16f, phys::All, idOf(i)); f32 g = land::height(to.x, to.z) + .15f;
        if (h || to.y < g) { if (f.dive || len(f.v) > 9) { f.p = h ? h.at : V3{to.x, g, to.z}; gone(i, f.dive); continue; } V3 n = h ? h.normal : V3{0, 1, 0}; f.v = (f.v - n * (1.6f * std::min(0.f, dot(f.v, n)))) * .5f; to = f.p + f.v * dt; if (to.y < g) to.y = g; } f.p = to; if (phys::alive(body[i])) phys::drive(body[i], {f.p, yawPitchRoll(f.yaw, 0)});
        if ((f.hum -= dt) <= 0) { f.hum = .5f; ev::send(Noise{W.player, f.p, 45, Noise::Machine}); } if (f.pack <= 0) gone(i, false);
    }
}
void waspShow(f32 part) {
    for (int i = 0; i < 2; i++) { auto& f = w[i]; if (!f.up) { if (obj[i]) draw::show(obj[i], false); continue; } Pose at{mix(f.was, f.p, part), yawPitchRoll(f.yaw, 0) * axisAngle({1, 0, 0}, -clampf(dot(f.v, rot(yawPitchRoll(f.yaw, 0), {0, 0, -1})) * .03f, -.4f, .4f))}; if (!obj[i]) obj[i] = draw::add(res::model("kit/drone"), at); draw::show(obj[i], on != i); draw::move(obj[i], at); }
    if (on < 0) return; auto& f = w[on]; draw::Camera c; c.at = {mix(f.was, f.p, part) + V3{0, .02f, 0}, yawPitchRoll(f.yaw, f.pitch, -dot(f.v, rot(yawPitchRoll(f.yaw, 0), {1, 0, 0})) * .015f)}; c.fovY = 1.25f; c.near_ = .1f; draw::camera(c);
}
bool waspLine(char* o, size_t n) { if (on < 0) return false; auto& f = w[on]; snprintf(o, n, "%.0f m away, %.0f m up, pack %d %%", dist(f.p, player::me().p), f.p.y - land::height(f.p.x, f.p.z), int(f.pack * 100)); return true; }
}
