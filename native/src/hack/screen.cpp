// What the Deck shows: the links as thin lines in the world with beads running along them, and the small screen on the wrist. Drawn with ui's kit, called by ui inside its own drawing.
#include "in.h"
#include "../player/player.h"
#include "../ui/ui.h"
#include <cstdio>
namespace hack {
static std::vector<Line> out; static V3 ends[MaxLinks][2]; const std::vector<Line>& lines() { return out; }
void linesStep() {
    if (out.capacity() < 96) out.reserve(96); out.clear(); if (!d.hand || d.raise < .1f || d.dark) return; V3 me = player::me().p; auto& ls = mind::links();
    for (auto& l : ls) {
        if (out.size() >= 90 || l.id >= MaxLinks) break; auto& e = ex(l.id); bool mine = l.id == d.link; if (!l.alive || l.type == mind::LinkType::Voice) continue; bool nearby = false; for (u32 i : d.near_) nearby |= i == l.id; bool known = W.time - e.heard < 240; if (!mine && !(nearby && e.reach > .03f) && !(known && dist(node(far_(l)).at, me) < 160)) continue;
        Line x{}; x.link = l.id; x.mine = mine; x.quality = mine ? e.reach : e.reach * .7f; if (e.w.n > 1) { x.pts = e.w.p; x.count = e.w.n; } else { u32 f = far_(l), o = l.a == f ? l.b : l.a; ends[l.id][0] = pointAt(l.id); ends[l.id][1] = node(o).at; x.pts = ends[l.id]; x.count = 2; }
        bool fed = false; for (auto& p : t.plays) fed |= p.link == l.id && p.left > 0; bool heldNow = false; for (auto& b : l.beads) { heldNow |= b.held; if (x.beads < 4) x.bead[x.beads++] = b.c.teller == far_(l) || b.c.says != mind::Says::Order ? clampf(b.t) : 1 - clampf(b.t); }
        x.state = e.burnt > W.time ? LineState::Burnt : node(far_(l)).state == mind::NodeState::Asked ? LineState::Asked : fed ? LineState::Fed : heldNow || (mine && d.holding) ? LineState::Held : (mine && d.lock >= 1) || nearby ? LineState::Heard : LineState::Dim; out.push_back(x);
        if (l.beads.size() > e.lastBeads && (mine || nearby)) cue(Cue::Tick, pointAt(l.id), l.id, mine ? 1.f : .4f); e.lastBeads = (u32)l.beads.size();
    }
}
static V3 along(const Line& l, f32 k) { f32 all = 0; for (u32 i = 1; i < l.count; i++) all += dist(l.pts[i - 1], l.pts[i]); f32 want = k * all; for (u32 i = 1; i < l.count; i++) { f32 q = dist(l.pts[i - 1], l.pts[i]); if (want <= q || i + 1 == l.count) return mix(l.pts[i - 1], l.pts[i], q > 0 ? clampf(want / q) : 0); want -= q; } return l.pts[0]; }
void drawLines() {
    f32 a = d.raise; if (a < .3f) return; f32 now = (f32)std::fmod(W.time, 1000.);
    for (auto& l : out) {
        V4 c; f32 w = 1.5f, dash = 0; switch (l.state) { case LineState::Dim: c = {.62f, .72f, .70f, .16f}; w = 1.2f; break; case LineState::Heard: c = {.72f, .86f, .82f, .42f}; break; case LineState::Held: c = {.95f, .74f, .36f, .85f}; dash = 1; w = 2.2f; break; case LineState::Fed: c = {.80f, .92f, .88f, .75f}; break; case LineState::Asked: c = {.98f, .56f, .20f, std::fmod(now * 5, 1.f) < .55f ? .85f : .25f}; w = 2; break; default: c = {.60f, .34f, .30f, .45f}; dash = 2; break; }
        if (l.mine && l.state == LineState::Heard) c.w = .8f, w = 2.2f; c.w *= a * mix(.45f, 1, l.quality);
        const int steps = l.count > 2 ? 24 : 32; V2 last; bool had = false; for (int i = 0; i <= steps; i++) { V2 p; bool ok = ui::toScreen(along(l, f32(i) / steps), p); bool gap = (dash == 1 && (i & 1)) || (dash == 2 && i % 3 != 0); if (ok && had && !gap) { ui::line(last, p, w, c); if (l.state == LineState::Fed) ui::line({last.x, last.y + 5}, {p.x, p.y + 5}, w, c); } last = p; had = ok; }
        for (u32 i = 0; i < l.beads; i++) { V2 p; if (!ui::toScreen(along(l, l.bead[i]), p)) continue; f32 r = l.mine ? 7.f : 4.5f; if (l.state == LineState::Held) r += 2 * std::sin(now * mix(24.f, 8.f, d.patience)); ui::rect({p.x - r, p.y - r, 2 * r, 2 * r}, {.96f, .93f, .82f, .95f * a}, r); }
        if (l.mine) { V2 p; if (ui::toScreen(l.pts[0], p)) ui::arc(p, 16, -PI / 2, -PI / 2 + TAU * std::max(.02f, d.lock), 2, {.9f, .95f, .9f, .8f * a}); }
    }
}
static const char* kindName(Tape k) { static const char* n[] = {"empty", "SCENE", "SCENE", "HELP", "CLEAR", "ORDER", "VOICE", "NOISE"}; return n[(int)k & 7]; }
void drawWrist(f32 x, f32 y, f32 w, f32 h) {
    f32 u = w / 420, a = clampf(d.raise * 1.5f + (d.hand ? .55f : 0)); if (a <= 0 || (!d.hand && !d.wedged)) return; V4 ink{.80f, .90f, .84f, a}, dim{.50f, .60f, .56f, a}, warm{.95f, .72f, .36f, a}, red{.92f, .42f, .30f, a}; ui::rect({x, y, w, h}, {.035f, .05f, .047f, .82f * a}, 10 * u); f32 px = x + 18 * u, py = y + 14 * u, in = w - 36 * u; char b[96];
    if (d.dark) { ui::text({px, py + 20 * u}, "Off", 34 * u, dim); return; }
    ui::text({px, py}, d.link != NONE ? wr_().name : "Nothing in reach", 30 * u, d.link != NONE ? ink : dim, ui::Font::Bold); { f32 q = d.link != NONE ? wr_().quality : 0; for (int i = 0; i < 5; i++) ui::rect({x + w - (18 + 12 * (5 - i)) * u, py + (24 - 5 * i) * u, 8 * u, (6 + 5 * i) * u}, q * 5 > i + .3f ? ink : V4{.2f, .25f, .23f, a}); }
    ui::text({px, py + 38 * u}, wr_().act[0] && !wr_().what[0] ? wr_().act : wr_().what, 26 * u, ink, ui::Font::Body, ui::Align::Left, in); if (wr_().also[0]) ui::text({px, py + 98 * u}, wr_().also, 26 * u, warm);
    if (d.holding || d.playing > 0) { f32 k = d.holding ? d.patience : clampf(d.playing / 40); ui::rect({px, py + 132 * u, in, 8 * u}, {.16f, .2f, .18f, a}, 4 * u); ui::rect({px, py + 132 * u, in * k, 8 * u}, d.holding && k < .35f ? red : d.holding ? warm : ink, 4 * u); } else if (wr_().act[0] && wr_().what[0]) ui::text({px, py + 124 * u}, wr_().act, 24 * u, dim);
    f32 ry = py + 148 * u, rw = (in - 6 * u * f32(d.slots)) / f32(d.slots + 1); for (u32 i = 0; i <= d.slots; i++) { bool noise = i == d.slots, sel = i == d.now; auto kind = noise ? Tape::Noise : d.reel[i].kind; f32 rx = px + f32(i) * (rw + 6 * u); ui::rect({rx, ry, rw, 46 * u}, sel ? V4{.16f, .24f, .21f, a} : V4{.08f, .11f, .10f, a}, 6 * u); if (sel) ui::frame({rx, ry, rw, 46 * u}, ink, 2 * u, 6 * u); f32 life = noise ? 1 : d.reel[i].life; if (kind != Tape::None) ui::rect({rx + 6 * u, ry + 38 * u, (rw - 12 * u) * life, 3 * u}, dim); ui::text({rx + rw / 2, ry + 9 * u}, kind == Tape::None ? "-" : kindName(kind), std::min(22.f, rw / u / 4.2f) * u, kind == Tape::None ? dim : ink, ui::Font::Body, ui::Align::Mid); }
    const char* label = d.now < d.slots ? d.reel[d.now].label.c_str() : "Noise: blind while it plays"; ui::text({px, ry + 54 * u}, label, 24 * u, dim, ui::Font::Body, ui::Align::Left, in);
    snprintf(b, sizeof b, "%d %%   sends %.0f   clips %u", int(d.battery * 100 + .5f), d.power, d.clips); ui::text({px, y + h - 32 * u}, b, 22 * u, dim, ui::Font::Mono); if (d.clicks) ui::text({x + w - 18 * u, y + h - 32 * u}, d.clicks > 1 ? "THEY HAVE A PLACE" : "one bearing", 22 * u, d.clicks > 1 ? red : warm, ui::Font::Bold, ui::Align::Right);
}
}
