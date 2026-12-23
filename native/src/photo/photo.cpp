// A camera on a long arm from the player's head: it does not go through ground, and never further than nine metres. The row at the bottom says what the D-pad changes now.
#include "photo.h"
#include "../land/land.h"
#include "../player/player.h"
#include "../post/post.h"
#include "../render/draw.h"
#include "../snd/snd.h"
#include "../ui/ui.h"
#include <cstdio>
namespace photo {
enum Row : u32 { Lens, Focus, Opening, Light, Roll, Rows }; struct Cam { V3 p, home; f32 yaw = 0, pitch = 0, fov = .9f /* rad, high */, focus = 0, opening = 0, light = 0, roll = 0; }; static Cam K; static bool open_ = false, words = true, first = false; static u32 row = 0; static f32 both = 0, wait = 0, flash_ = 0; static u32 was = 0; static std::bitset<256> keysWas; static post::Look before; static Look L;
constexpr f32 ARM = 9; bool on() { return open_; } const Look& look() { return L; }
void open() { if (open_ || !game::running()) return; auto c = draw::camera(); V3 f = c.at.q.x == c.at.q.x ? player::aimDir() : V3{0, 0, -1}; K = {}; K.home = player::eyes().p; K.p = c.at.p; K.yaw = std::atan2(-f.x, -f.z); K.pitch = std::asin(clampf(f.y, -1, 1)); K.fov = clampf(c.fovY, .3f, 1.2f); open_ = true; words = true; first = true; row = 0; wait = .3f; before = post::look(); snd::pause(true); }
void close() { if (!open_) return; open_ = false; post::look() = before; L = {}; snd::pause(false); auto c = draw::camera(); c.cut = true; draw::camera(c); }
static f32 dead(f32 v) { f32 a = std::abs(v); return a < .15f ? 0 : (v < 0 ? -1.f : 1.f) * sq((a - .15f) / .85f); }
bool step(const Input& in, f64 dt_) {
    f32 dt = std::min(f32(dt_), .05f); auto& p = in.pad; u32 b = p.on ? p.buttons : 0; auto hit = [&](u32 m, u8 key) { return ((b & m) && !(was & m)) || (in.keys[key] && !keysWas[key]); }; auto done = [&](bool r) { was = b; keysWas = in.keys; return r; };
    if (!open_) { bool two = (b & PadL3) && (b & PadR3); both = two && ui::screen() == ui::Screen::None ? both + dt : 0; if (both > .7f) { both = 0; open(); } return done(open_); }
    if ((wait -= dt) > 0) return done(true); flash_ = std::max(0.f, flash_ - dt * 5); if (hit(PadB, KeyEsc) || hit(PadMenu, 'P')) { close(); return done(true); } if (hit(PadX, 'H')) words = !words; if (hit(PadUp, 'I')) row = (row + Rows - 1) % Rows; if (hit(PadDown, 'K')) row = (row + 1) % Rows;
    f32 lx = dead(p.on ? p.l.x : 0) + f32(in.keys['D']) - f32(in.keys['A']), ly = dead(p.on ? p.l.y : 0) + f32(in.keys['W']) - f32(in.keys['S']), rx = dead(p.on ? p.r.x : 0), ry = dead(p.on ? p.r.y : 0), up = (p.on ? p.rt - p.lt : 0) + f32(in.keys['E']) - f32(in.keys['Q']), zoom = K.fov / 1.f; K.yaw -= rx * 1.9f * dt * zoom + in.mouse.x * .0018f * zoom; K.pitch = clampf(K.pitch + ry * 1.4f * dt * zoom - in.mouse.y * .0018f * zoom, -1.45f, 1.45f);
    f32 step_ = (b & PadRight || in.keys['L'] ? 1.f : 0.f) - (b & PadLeft || in.keys['J'] ? 1.f : 0.f); if (step_ != 0) switch (row) { case Lens: K.fov = clampf(K.fov * (1 - step_ * dt * .7f), .12f, 1.45f); break; case Focus: K.focus = K.focus <= 0 ? (step_ > 0 ? .6f : 0.f) : K.focus * (1 + step_ * dt * 1.1f); if (K.focus < .5f) K.focus = 0; K.focus = std::min(K.focus, 300.f); break; case Opening: K.opening = clampf(K.opening + step_ * dt * .5f); break; case Light: K.light = clampf(K.light + step_ * dt * 1.2f, -3, 3); break; case Roll: K.roll = clampf(K.roll - step_ * dt * .5f, -.8f, .8f); break; }
    V3 f{-std::sin(K.yaw) * std::cos(K.pitch), std::sin(K.pitch), -std::cos(K.yaw) * std::cos(K.pitch)}, r{std::cos(K.yaw), 0, -std::sin(K.yaw)}; f32 v = 2.6f * dt * ((b & PadLB) || in.keys[KeyShift] ? .25f : 1.f); V3 q = K.p + (f * ly + r * lx + V3{0, up, 0}) * v, arm = q - K.home; if (f32 l = len(arm); l > ARM) q = K.home + arm * (ARM / l); q.y = std::max(q.y, land::height(q.x, q.z) + .12f); K.p = q; if (hit(PadA, KeySpace)) { flash_ = 1; snd::Play s; s.inHead = true; s.bus = 1; snd::play("camera", s); }
    L = {K.focus, K.opening, K.light}; auto& o = post::look(); o.focus = K.focus > 0 ? K.focus : K.opening > 0 ? 4.f : before.focus; o.aperture = K.opening > 0 ? 16 * std::pow(.0875f, K.opening) : 0; o.stops = K.light; first = false; return done(true);
}
void show() { if (!open_) return; draw::Camera c = draw::camera(); c.at = {K.p, yawPitchRoll(K.yaw, K.pitch) * axisAngle({0, 0, 1}, K.roll)}; c.fovY = K.fov; draw::camera(c); }
void draw() {
    if (!open_) return; if (flash_ > 0) ui::rect({0, 0, 1920, 1080}, {0, 0, 0, flash_ * .8f}); if (!words) return; static const char* const NAME[] = {"Lens", "Focus", "Opening", "Light", "Roll"}; char s[5][32]; snprintf(s[0], 32, "%.0f mm", double(12.f / std::tan(K.fov * .5f))); if (K.focus > 0) snprintf(s[1], 32, "%.1f m", double(K.focus)); else snprintf(s[1], 32, "by itself"); if (K.opening > 0) snprintf(s[2], 32, "f/%.1f", double(16 * std::pow(.0875f, K.opening))); else snprintf(s[2], 32, "closed"); snprintf(s[3], 32, "%+.1f", double(K.light)); snprintf(s[4], 32, "%.0f", double(K.roll * -57.3f));
    f32 x = 1920 * .5f - 5 * 230 * .5f; ui::rect({x - 30, 946, 5 * 230 + 60, 78}, {0, 0, 0, .55f}, 10); for (u32 i = 0; i < Rows; i++, x += 230) { V4 c = i == row ? V4{1, 1, 1, 1} : V4{.62f, .64f, .66f, 1}; ui::text({x + 115, 954}, NAME[i], 26, c, i == row ? ui::Font::Bold : ui::Font::Body, ui::Align::Mid); ui::text({x + 115, 986}, s[i], 26, c, ui::Font::Body, ui::Align::Mid); }
}
}
