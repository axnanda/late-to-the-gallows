// The picture side of effects: included by fx.cpp (inside namespace fx), so both sides share the lists.
using namespace gpu;
// what keeps the rain off: the twelve nearest rooms and cars as standing boxes. Pairs: middle x z, cos, sin of the yaw | half width, half length, top, bottom. No size = nothing there
static void roofs(V4* out, V3 eye) {
    struct Near { f32 d; V4 a, b; }; Near n[12]; u32 count = 0; auto add = [&](const Pose& at, V3 h) { f32 d = std::max(0.f, std::hypot(at.p.x - eye.x, at.p.z - eye.z) - std::hypot(h.x, h.z)); if (!(d < 32)) return; u32 k = count < 12 ? count++ : 11; if (count == 12 && k == 11 && n[11].d > 0 && n[11].d <= d) return; V3 x = rot(at.q, {1, 0, 0}); f32 l = std::max(1e-4f, std::hypot(x.x, x.z)); n[k] = {d + 1e-3f, {at.p.x, at.p.z, x.x / l, -x.z / l}, {h.x, h.z, at.p.y + h.y, at.p.y - h.y}}; while (k > 0 && n[k - 1].d > n[k].d) { std::swap(n[k - 1], n[k]); k--; } };
    for (auto& n_ : n) n_ = {}; for (auto& r : farm::rooms()) add(r.at, r.half);
    if (auto* c = cars::find(player::me().inCar); c && !cars::seats(c->type).empty()) { V3 m{}; auto& s = cars::seats(c->type); for (auto& q : s) m += q.at * (1.f / f32(s.size())); if (c->type != cars::Type::Atv && c->type != cars::Type::Tractor) add({c->at * (m + V3{0, .2f, 0}), c->at.q}, {.95f, 1.15f, 1.15f}); }   // the cab he sits in
    for (u32 i = 0; i < 12; i++) { out[i * 2] = n[i].a; out[i * 2 + 1] = n[i].b; }
}
struct FxCB { U4 buf, buf2, read, tex; V4 time, cam, up, fwd, half_, lights[32]; U4 at; V4 roofs[24]; };
static Pso pSpawn, pSim, pSort, pHalf, pSoft, pPlume, pMerge, pHeat, pHeatBack, pHard, pMark, pRain; static Buf bPool, bSoft, bKeys, bHard, bArgs, bLooks, bIndex; static Tex tBooks, tMarks, tMarksN, tHalf, tSoft; static U2 made; static Tmp cb; static bool anySoft, anyHard, ready; static u32 maySoft, mayHard; static u32 sortN; static u32 nMarksSeen; static u32 warm = 0;   // warm: the first pictures of a program use every pipeline of ours once, with something that nobody sees: the first shot finds nothing that is new to the chip

static Tex texFile(const char* name, const char* what, Fmt otherwise, u32 layers) { // our own textures, straight from the pack
    if (auto f = pack::find(std::string("tex/") + name + ".lft"); f && f.bytes.size() > 32 && !memcmp(f.bytes.data(), "LFT1", 4)) { u32 h[7]; memcpy(h, f.bytes.data() + 4, 28); u32 d = h[5] & 4 ? h[3] : 1; Tex t = make(TexDesc{h[1], h[2], d, h[4], Fmt(h[0]), 0, {}, what}); u64 one = h[6] / d; if (32 + u64(h[6]) <= f.bytes.size()) for (u32 i = 0; i < d; i++) fill(t, f.bytes.subspan(32 + i * one, one), i); return t; }
    WARN("fx: %s is not in the packs, a plain stand-in is used", name); Tex t = make(TexDesc{256, 256, layers, 1, otherwise, 0, {}, what}); std::vector<u8> p(256 * 256 * 4); for (u32 l = 0; l < layers; l++) { for (u32 y = 0; y < 256; y++) for (u32 x = 0; x < 256; x++) { f32 u = ((x & 31) + .5f) / 16 - 1, v = ((y & 31) + .5f) / 16 - 1, r = std::sqrt(u * u + v * v), a = clampf(1 - r) ; u8* q = &p[(y * 256 + x) * 4]; q[0] = q[1] = q[2] = 160; q[3] = u8(l & 1 ? (l > 1 ? a * 200 : 0) : a * 255); } fill(t, p, l); } return t;
}
void startDraw() {
    bPool = make(BufDesc{POOL * 64, Write, "fx pool"}); bSoft = make(BufDesc{SOFT * 112, Write, "fx soft"}); bKeys = make(BufDesc{SOFT * 4, Write, "fx keys"}); bHard = make(BufDesc{QUADS * 64, Write, "fx hard"}); bArgs = make(BufDesc{256, Write, "fx counts"});
    std::vector<u32> q(QUADS * 6); for (u32 i = 0; i < QUADS; i++) { u32 k[6] = {0, 1, 2, 2, 1, 3}; for (int j = 0; j < 6; j++) q[i * 6 + j] = i * 4 + k[j]; } bIndex = makeFilled({(const u8*)q.data(), q.size() * 4}, "fx quads"); bLooks = makeFilled({(const u8*)looks, sizeof looks}, "fx looks");
    tBooks = texFile("fx_books", "fx books", Fmt::RGBA8, 6); tMarks = texFile("fx_marks", "fx marks", Fmt::RGBA8s, 1); tMarksN = texFile("fx_marks_n", "fx marks n", Fmt::RGBA8, 1);
    pSpawn = pso("fx_spawn.cs"); pSim = pso("fx_sim.cs"); pSort = pso("fx_sort.cs");
    GfxDesc d; d.vs = "full.vs"; d.ps = "fx_half.ps"; d.ds = Fmt::D32; d.depth = Cmp::Always; d.cull = Cull::None; d.name = "fx half depth"; pHalf = pso(d);
    GfxDesc s; s.vs = "fx_soft.vs"; s.ps = "fx_soft.ps"; s.rt[0] = Fmt::RGBA16f; s.ds = Fmt::D32; s.depthWrite = false; s.cull = Cull::None; s.blend[0] = Blend::Premul; s.name = "fx smoke"; pSoft = pso(s); GfxDesc pl = s; pl.vs = "fx_plume.vs"; pl.ps = "fx_plume.ps"; pl.name = "fx plume"; pPlume = pso(pl);
    GfxDesc m; m.vs = "full.vs"; m.ps = "fx_merge.ps"; m.rt[0] = Fmt::RGBA16f; m.ds = Fmt::D32; m.depth = Cmp::Off; m.depthWrite = false; m.cull = Cull::None; m.blend[0] = Blend::Premul; m.name = "fx merge"; pMerge = pso(m); GfxDesc he = m; he.ps = "fx_heat.ps"; he.name = "fx heat back"; pHeatBack = pso(he); he.ds = Fmt::None; he.blend[0] = Blend::Off; he.name = "fx heat"; pHeat = pso(he);
    GfxDesc h = s; h.vs = "fx_hard.vs"; h.ps = "fx_hard.ps"; h.name = "fx hard"; pHard = pso(h); h.vs = "fx_rain.vs"; h.name = "fx rain"; pRain = pso(h);
    GfxDesc k; k.vs = "fx_decal.vs"; k.ps = "fx_decal.ps"; k.rt[0] = Fmt::RGBA8; k.rt[1] = Fmt::RGB10A2; k.rt[2] = Fmt::RGBA8; k.ds = Fmt::D32; k.depth = Cmp::LessEqual; k.depthWrite = false; k.cull = Cull::Front; for (int i = 0; i < 3; i++) k.blend[i] = Blend::Alpha; k.mask = 7; k.name = "fx marks"; pMark = pso(k); ready = true;
}
static void targetsFor(U2 full) { U2 h{(full.x + 1) / 2, (full.y + 1) / 2}; if (h.x == made.x && h.y == made.y) return; if (tHalf) { drop(tHalf); drop(tSoft); } tHalf = make(TexDesc{h.x, h.y, 1, 1, Fmt::D32, Depth, {}, "fx half depth"}); tSoft = make(TexDesc{h.x, h.y, 1, 1, Fmt::RGBA16f, Target, {}, "fx smoke"}); made = h; }

void simulate(Cmd& c, const View& v) {
    woundsDraw(c);
    static const bool off = plat::option("nofx") != ""; if (off) ready = false; if (!ready) return; Shots& S = render::shots(); targetsFor({desc(S.color).w, desc(S.color).h}); f32 dt = clampf(f32(W.time - drawnAt), 0, .1f); drawnAt = W.time; now = W.time;
    u32 list[BLOCKS], n = 0, soft = 0; if (warm < 12) { warm++; V3 ahead{-v.view.c[0].z, -v.view.c[1].z, -v.view.c[2].z}, at = v.eye + ahead * 3; emit(GunGas, at, 1, {.speed = .01f, .size = .05f, .alpha = .012f}); emit(Grit, at, 1, {.speed = .01f, .size = .05f, .alpha = .01f}); } for (u32 b = 0; b < BLOCKS; b++) if (blockEnd[b] > now) { list[n++] = b; soft += b < SOFT / 64; } anySoft = soft > 0; anyHard = n > soft; maySoft = std::min(soft * 64, SOFT); mayHard = std::min((n - soft) * 64, QUADS); sortN = 1024; while (sortN < soft * 64) sortN *= 2;
    FxCB f{}; bool last = S.depth && !v.cut && v.frame > 1; Tmp lt = tmp(std::max(n, 1u) * 4, 16), em = tmp(std::max(nEmits, 1u) * sizeof(Emit), 16); memcpy(lt.p, list, n * 4); memcpy(em.p, emits, nEmits * sizeof(Emit));
    f.buf = {uav(bPool), uav(bSoft), uav(bKeys), uav(bArgs)}; f.buf2 = {uav(bHard), srv(bLooks), lt.srv, em.srv}; f.read = {srv(bSoft), srv(bKeys), srv(bHard), srv(tBooks)}; f.tex = {S.depth ? srv(S.depth) : 0, S.normal ? srv(S.normal) : 0, srv(tHalf), srv(tSoft)}; f.at = {lt.at, em.at, srv(bArgs), 0};
    u32 nl = 0; for (auto& g : glows) if (g.seconds > 0 && now - g.born < g.seconds && nl < 16) { f32 k = f32(now - g.born) / g.seconds, a = (1 - k) * (1 - k); f.lights[nl * 2] = v4(g.p, g.range); f.lights[nl * 2 + 1] = v4(g.color * a, g.radius); nl++; }
    for (auto& s : srcs) if (s.on && s.b.what == Flame && nl < 16) { f32 z = s.b.size; f.lights[nl * 2] = v4(s.b.at + V3{0, .4f * z, 0}, 8 + 9 * z); f.lights[nl * 2 + 1] = v4(V3{1, .47f, .16f} * (48 * z * z * s.strength)   /* only what lights the smoke: more makes it a second flame */, .2f * z); nl++; }
    M4 w = v.view; V3 R{w.c[0].x, w.c[1].x, w.c[2].x}, U{w.c[0].y, w.c[1].y, w.c[2].y}, F{-w.c[0].z, -w.c[1].z, -w.c[2].z}; V2 h{std::ceil(v.size.x * .5f), std::ceil(v.size.y * .5f)}; f32 sec = f32(std::fmod(now, 3600));
    f.time = {dt, sec, .5f / 60, f32(nl)}; f.cam = v4(R, 2 * std::tan(v.fovY * .5f) / f32(v.size.y)); f.up = v4(U, last ? 1.f : 0.f); f.fwd = v4(F, W.weather.rain); f.half_ = {h.x, h.y, 1.f / f32(std::max(made.x, 1u)), 1.f / f32(std::max(made.y, 1u))};   /* the targets have the size for 1440 lines, the picture is often smaller */ roofs(f.roofs, v.eye); cb = tmp(f); c.pass(cb);
    if (!n) { nEmits = 0; return; }
    DrawRow a[2] = {{0, 1, 0, 0, 0}, {0, 1, 0, 0, 0}}; Tmp at = tmp(std::span<const DrawRow>(a, 2)); c.copyTmp(bArgs, 0, at, sizeof a); if (anySoft) { c.write({bKeys}); c.use(pSort); struct { u32 b, n, h, m; } k{uav(bKeys), SOFT, 0, 4}; c.push(k); c.dispatch(SOFT / 512); c.again(bKeys); }
    if (last) c.read({S.depth, S.normal}); GPU_PASS(c, "particles"); c.write({bPool, bSoft, bKeys, bHard, bArgs}); if (nEmits) { c.use(pSpawn); for (u32 i = 0; i < nEmits; i++) { c.push(i); c.dispatch((emits[i].count + 63) / 64); } c.again(bPool); nEmits = 0; }
    c.use(pSim); c.dispatch(n);
    if (anySoft) { c.again(bKeys); c.use(pSort); auto run = [&](u32 mode, u32 hh) { struct { u32 b, n, h, m; } k{uav(bKeys), sortN, hh, mode}; c.push(k); c.dispatch(mode == 0 || mode == 3 ? sortN / 1024 : (sortN / 2 + 511) / 512); c.again(bKeys); }; run(0, 0); for (u32 hh = 2048; hh <= sortN; hh *= 2) { run(1, hh); for (u32 k = hh / 2; k > 1024; k /= 2) run(2, k); run(3, 0); } }
}

struct MarkRow { V4 at, x, y; u32 tile, mark, seed, pad; };
void decals(Cmd& c, const View& v, Shots& s) {
    nMarksSeen = 0; if (!ready || (!markCount && warm >= 12)) return; Tmp t = tmp((markCount + 1) * sizeof(MarkRow), 16); auto* r = t.as<MarkRow>(); f32 k = f32(v.size.y) / (2 * std::tan(v.fovY * .5f));
    for (u32 i = 0; i < markCount; i++) { MarkAt& m = marks[(markHead + MARKS - markCount + i) % MARKS]; if (m.on) { Pose p; if (!poseOf(m.on, p, true)) { m.size = 0; m.on = {}; } else { m.at = p * m.inAt; m.n = rot(p.q, m.inN); } } if (m.size <= 0) continue; f32 d = dist(m.at, v.eye), px = m.size * k / std::max(d, .1f); if (px < 1.2f || !v.frustum.sees({m.at, m.size * 1.5f})) continue; V3 a, b; frameOf(m.n, a, b); f32 co = std::cos(m.turn), si = std::sin(m.turn); V3 x = a * co + b * si, y = cross(m.n, x); r[nMarksSeen++] = {v4(m.at, m.size), v4(x, std::max(.03f, m.size * .45f)), v4(y, m.strength * smooth(1.2f, 3.f, px)), m.tile, m.mark, i, 0}; }
    if (warm < 12) { V3 ahead{-v.view.c[0].z, -v.view.c[1].z, -v.view.c[2].z}; r[nMarksSeen++] = {v4(v.eye + ahead * 3, .05f), v4(V3{1, 0, 0}, .05f), v4(V3{0, 0, 1}, 0), 0, 0, 0, 0}; }
    if (!nMarksSeen) return; c.targets({s.color, s.normal, s.misc}, s.depth, 0, true); c.viewport(0, 0, (f32)v.size.x, (f32)v.size.y); c.scissor(0, 0, (i32)v.size.x, (i32)v.size.y); c.pass(cb); c.use(pMark); struct { u32 list, a, b, at; } q{t.srv, srv(tMarks), srv(tMarksN), t.at}; c.push(q); c.draw(36, nMarksSeen);
}

void shine(Cmd& c, const View& v, Shots& s) {
    if (!ready) return; c.pass(cb); auto over = [&] { c.targets({s.hdr}, s.depth, 0, true); c.viewport(0, 0, (f32)v.size.x, (f32)v.size.y); c.scissor(0, 0, (i32)v.size.x, (i32)v.size.y); };
    if (W.weather.rain > .02f) { GPU_PASS(c, "rain"); over(); c.use(pRain); u32 k = 0; c.push(k); u32 drops = u32(9000 * clampf(W.weather.rain)); c.index(bIndex); c.drawIndexed(drops * 6); }
    if (anyHard) { GPU_PASS(c, "sparks, chips"); c.read({bHard, bArgs}); over(); c.index(bIndex); c.use(pHard); c.drawIndexed(mayHard * 6); }
    PlumeRow rows[PLUMES_SEEN]; u32 plumes_ = plumeRows(rows, v); if (!plumes_ && warm < 12) { rows[0] = {}; plumes_ = 1; }   // the first pictures use this pipeline too, with a rectangle of no size
    if (anySoft || plumes_) {
        GPU_PASS(c, "smoke, fire"); c.read({s.depth}); if (anySoft) c.read({bSoft, bKeys, bArgs}); c.clear(tHalf); c.targets({}, tHalf); c.viewport(0, 0, (f32)((v.size.x + 1) / 2), (f32)((v.size.y + 1) / 2)); c.scissor(0, 0, (i32)(v.size.x + 1) / 2, (i32)(v.size.y + 1) / 2); c.use(pHalf); struct { u32 src, w, h; } k{srv(s.depth), v.size.x, v.size.y}; c.push(k); c.draw(3);
        c.targets({tSoft}, tHalf, 0, true); c.clear(tSoft, {0, 0, 0, 0}); c.viewport(0, 0, (f32)((v.size.x + 1) / 2), (f32)((v.size.y + 1) / 2)); c.scissor(0, 0, (i32)(v.size.x + 1) / 2, (i32)(v.size.y + 1) / 2); 
        if (plumes_) { Tmp t = tmp(std::span<const PlumeRow>(rows, plumes_)); c.use(pPlume); struct { u32 rows, from; } q{t.srv, t.at}; c.push(q); c.draw(6, plumes_); }   // behind the flames and sparks
        if (anySoft) { c.use(pSoft); c.index(bIndex); c.drawIndexed(maySoft * 6); }
        c.read({tSoft, tHalf}); over(); c.use(pMerge); c.draw(3); }
    if (bool warm_ = warm < 12; warm_ || (hotAt.w > .02f && render::options().fine && !v.cut)) { // waves of hot air, last of all: only the rectangle over the muzzle, about a tenth of the picture; not on the lowest steps of quality
        V3 a = point(v.view, hotAt.xyz()); f32 z = -a.z, half = f32(v.size.y) * .5f / std::tan(v.fovY * .5f); if (warm_ || z > .1f) { z = std::max(z, .1f); V2 p{f32(v.size.x) * .5f + a.x / z * half, f32(v.size.y) * .5f - a.y / z * half}; f32 r = std::min(.45f * half / z, f32(v.size.y) * .5f), W_ = f32(v.size.x), H_ = f32(v.size.y); i32 x0 = i32(clampf(p.x - r * .6f, 0, W_)) & ~1, y0 = i32(clampf(p.y - r, 0, H_)) & ~1, x1 = i32(clampf(p.x + r * .6f, 0, W_)) & ~1, y1 = i32(clampf(p.y + r * .3f, 0, H_)) & ~1; if (warm_ && hotAt.w <= .02f) x0 = y0 = 0, x1 = y1 = 2;
            if (x1 > x0 && y1 > y0) { GPU_PASS(c, "hot air"); struct { V4 at; u32 back, hdr; } k{hotAt, 0, srv(s.hdr)}; c.read({s.hdr, s.depth}); c.targets({tSoft}); c.viewport(0, 0, (f32)((v.size.x + 1) / 2), (f32)((v.size.y + 1) / 2)); c.scissor(x0 / 2, y0 / 2, x1 / 2, y1 / 2); c.use(pHeat); c.push(k); c.draw(3); k.back = 1; c.read({tSoft}); over(); i32 in = x1 - x0 > 8 && y1 - y0 > 8 ? 2 : 0; c.scissor(x0 + in, y0 + in, x1 - in, y1 - in) /* the old smoke beside the rectangle must not bleed in */; c.use(pHeatBack); c.push(k); c.draw(3); } } }
}
