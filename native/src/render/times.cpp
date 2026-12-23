// The times on the screen, large enough for a photo of the television: chip and processor, picture by picture, pass by pass, part by part. On: options.txt showtimes=1, the menu, or both sticks pressed for a second and a half. Off: costs nothing.
#include "passes.h"
#include "scene.h"
#include "../core/clock.h"
#include "../core/here.h"
#include "../game/game.h"
#include "../player/player.h"
#include "../ui/ui.h"
#include <cstdio>
namespace render {
namespace {
constexpr u32 N = 240; struct One { f32 whole, chip, work, wait; }; One past[N]; u32 at; f64 lastAt, waitedAt; f32 sum[4]; u32 count, late; f32 shown[4], worst, worstShown; u32 lateShown; f64 turnAt;
}
void countPicture() { // once a picture, always: sixteen numbers
    f64 now = clk::now(); if (lastAt > 0) { f32 whole = f32((now - lastAt) * 1e3), wait = f32(here::waited - waitedAt); One o{whole, gpu::frameMs(), std::max(0.f, whole - wait), wait}; past[at++ % N] = o; sum[0] += o.whole; sum[1] += o.chip; sum[2] += o.work; sum[3] += o.wait; count++; worst = std::max(worst, whole); late += whole > 17.5f; } lastAt = now; waitedAt = here::waited;
    if (now - turnAt > 1 && count) { for (int i = 0; i < 4; i++) { shown[i] = sum[i] / f32(count); sum[i] = 0; } worstShown = worst; lateShown = late; worst = 0; late = 0; count = 0; turnAt = now; }
}
void drawTimes() {
    if (!options().showTimes) return; using namespace ui; constexpr V4 INK{.95f, .95f, .92f, 1}, DIM{.95f, .95f, .92f, .62f}, HOT{1, .45f, .25f, 1}, CHIP{.95f, .62f, .25f, .95f}, WORK{.45f, .75f, .95f, .95f}, BACK{0, 0, 0, .72f}; char t[200]; const f32 X = 96, Y = 60; f32 y = Y + 14; auto col = [&](f32 ms, f32 most) { return ms > most ? HOT : INK; };
    rect({X, Y, 1000, 940}, BACK, 8); auto put = [&](f32 x, f32 size, V4 c, Align a = Align::Left) { text({x, y}, t, size, c, Font::Mono, a); };
    snprintf(t, sizeof t, "%.0f pictures/s   worst %.0f ms   %u late", shown[0] > 0 ? 1000 / shown[0] : 0.f, worstShown, lateShown); put(X + 20, 34, col(shown[0], 17.2f)); y += 44;
    snprintf(t, sizeof t, "chip      %5.1f ms   %u x %u", shown[1], view().size.x, view().size.y); put(X + 20, 34, col(shown[1], 15.5f)); y += 44; snprintf(t, sizeof t, "processor %5.1f ms   waits %.1f   step %.1f (worst %.1f)", shown[2], shown[3], game::stepMs(), game::worstStepMs()); put(X + 20, 34, col(shown[2], 14)); y += 52;
    const f32 H = 130, K = H / 33.3f; rect({X + 20, y, 960, H}, {1, 1, 1, .06f}); for (u32 i = 0; i < N; i++) { auto& o = past[(at + i) % N]; f32 x = X + 20 + f32(i) * 4, a = std::min(o.chip * K, H), b = std::min(o.work * K, H); rect({x, y + H - a, 2, a}, CHIP); rect({x + 2, y + H - b, 1.5f, b}, WORK); } line({X + 20, y + H - 16.67f * K}, {X + 980, y + H - 16.67f * K}, 1.5f, INK); y += H + 14;
    f32 top = y; snprintf(t, sizeof t, "pass"); put(X + 20, 22, CHIP); snprintf(t, sizeof t, "chip"); put(X + 330, 22, CHIP, Align::Right); snprintf(t, sizeof t, "worst"); put(X + 420, 22, CHIP, Align::Right); snprintf(t, sizeof t, "proc."); put(X + 510, 22, WORK, Align::Right); y += 27; u32 n = 0;
    for (auto& p : gpu::times()) { if (p.depth < 1 || p.depth > 2 || (p.depth == 2 && p.avg < .6f && p.cpu < .4f) || (p.avg < .05f && p.cpu < .05f) || n++ >= 22) continue; snprintf(t, sizeof t, "%s%.18s", p.depth == 2 ? "  " : "", p.name); put(X + 20, 22, p.depth == 1 ? INK : DIM); snprintf(t, sizeof t, "%.2f", p.avg); put(X + 330, 22, col(p.avg, 2.5f), Align::Right); snprintf(t, sizeof t, "%.1f", p.worst); put(X + 420, 22, DIM, Align::Right); snprintf(t, sizeof t, "%.2f", p.cpu); put(X + 510, 22, col(p.cpu, 1.5f), Align::Right); y += 27; }
    y = top; snprintf(t, sizeof t, "part of the step"); put(X + 560, 22, WORK); snprintf(t, sizeof t, "ms"); put(X + 870, 22, WORK, Align::Right); snprintf(t, sizeof t, "worst"); put(X + 970, 22, WORK, Align::Right); y += 27; n = 0;
    for (auto& c : game::costs()) { if ((c.ms < .03f && c.worst < 2) || n++ >= 15) continue; snprintf(t, sizeof t, "%.18s", c.name); put(X + 560, 22, INK); snprintf(t, sizeof t, "%.2f", c.ms); put(X + 870, 22, col(c.ms, 2), Align::Right); snprintf(t, sizeof t, "%.1f", c.worst); put(X + 970, 22, DIM, Align::Right); y += 27; }
    auto& d = draw::stats(); auto& m = player::me(); y += 12; snprintf(t, sizeof t, "things %u of %u", d.drawn, d.objects); put(X + 560, 22, DIM); y += 27; snprintf(t, sizeof t, "memory %.0f of %.0f MB", f64(plat::memoryUsed()) / 1048576, f64(plat::memoryLimit()) / 1048576); put(X + 560, 22, DIM); y += 27; snprintf(t, sizeof t, "chip memory %.0f MB", f64(gpu::bytesUsed()) / 1048576); put(X + 560, 22, DIM); y += 27; snprintf(t, sizeof t, "at %.0f %.0f %.0f  %02d:%02d", m.p.x, m.p.z, m.yaw * 180 / PI, int(W.hour) % 24, int(W.hour * 60) % 60); put(X + 560, 22, DIM); y += 27; snprintf(t, sizeof t, "seed %u  picture %u", W.seed, view().frame); put(X + 560, 22, DIM);
}
}
