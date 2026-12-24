// What a shot looks like where it leaves and where it arrives. Included by fx.cpp (inside namespace fx), so it uses its births and lamps.
// The flash: one or two pictures long, never twice the same, its form by what sits on the muzzle: a bare barrel throws one tongue ahead, a flash hider a star of prongs, a brake two sheets to the sides, a revolver also fire out of the gap before its drum. The shapes are worked out in fx_hard.ps, at full size.
// The gas: a thin fast jet that is torn into shreds, widens and goes with the wind. Drawn long in its own direction and torn by noise (Shred), so it never hangs there as balls.
static f32 firing;   // how many shots a second there are around: with automatic fire each one gives fewer grains, the cloud over the yard is the same
enum class Mouth : u8 { Bare, Hider, Brake, Wide, Gap, Can, Tube };
static Mouth mouthOf(const guns::Spec& g, const Shot& s) {
    if (s.quiet) return Mouth::Can; u32 z = g.muzzle; if (s.by == W.player) { auto& r = guns::mine(); z = r.slot[r.now & 3].muzzle; } std::string_view k = g.key; if (z == 1) return Mouth::Can; if (z == 2 || k == "at20") return Mouth::Brake;
    if (g.launcher) return Mouth::Tube; if (k == "revolver") return Mouth::Gap; if (k == "pump" || k == "dshot" || k == "auto12") return Mouth::Wide; return k == "m4" || k == "smart" || k == "dmr" || k == "belt" || k == "guard" || k == "machine" ? Mouth::Hider : Mouth::Bare;
}
static f32 daylight() { return W.sunLux + W.skyLux; }
// f: 1 = rifle. back: does the drum have a gap (revolver)
static void flash(V3 at, V3 d, f32 f, Mouth m, V3 vel) {
    V3 a, b; frameOf(d, a, b); if (std::abs(d.y) < .95f) { a = norm(cross(d, {0, 1, 0})); b = cross(a, d); } /* a = to the right, b = up */ f32 dark = 1 - smooth(20, 4000, daylight()), z = f * (.92f + .18f * dark) * clampf(dist(at, player::eyes().p) / 45, 1, 2.2f); /* who fires at him from the wood is seen to fire */
    auto tongue = [&](V3 dir, f32 l, f32 wide, f32 bright = 1, V3 from = {}) { l *= z * rng.range(.8f, 1.2f); emit(FlashTongue, at + from + norm(dir) * (.012f * l), 1, {.dir = dir, .radius = 0, .speed = l, .size = wide * l, .tint = {bright, 1, 1, 1}}); };
    auto star = [&](f32 w, f32 bright = 1) { emit(FlashStar, at + d * (.05f * w * z), 1, {.dir = d, .radius = 0, .speed = 0, .size = w * z, .vel = vel, .tint = {bright, 1, 1, 1}}); };
    auto prongs = [&](u32 n, f32 lean, f32 l, f32 wide, f32 bright) { f32 turn = rng.f() * TAU; for (u32 i = 0; i < n; i++) { f32 g = turn + (f32(i) + rng.range(-.28f, .28f)) * TAU / f32(n), c = lean * rng.range(.75f, 1.25f); tongue(d * std::cos(c) + (a * std::cos(g) + b * std::sin(g)) * std::sin(c), l * rng.range(.6f, 1.35f), wide, bright); } };
    switch (m) {
    case Mouth::Bare: star(.42f); tongue(d, .52f, .42f); prongs(2 + rng.below(2), .55f, .22f, .34f, .8f); break;
    case Mouth::Hider: star(.34f); tongue(d, .30f, .46f, .9f); prongs(3 + rng.below(3), .80f, .26f, .30f, .9f); break;
    case Mouth::Brake: star(.34f); tongue(d, .26f, .5f, .8f); for (f32 s : {-1.f, 1.f}) { tongue(a * s - d * rng.range(-.05f, .30f) + b * rng.range(-.12f, .15f), .50f, .40f); tongue(a * s + d * rng.range(.25f, .5f) + b * rng.range(-.1f, .25f), .34f, .34f, .85f, d * -.03f); } break;
    case Mouth::Wide: star(.50f, .9f); tongue(d, .62f, .58f); prongs(2, .35f, .34f, .42f, .7f); break;
    case Mouth::Gap: star(.44f); tongue(d, .34f, .55f); prongs(2, .6f, .2f, .35f, .8f); for (f32 s : {-1.f, 1.f}) tongue(a * s + b * rng.range(.1f, .5f), .15f, .30f, .8f, d * -.155f); break;
    case Mouth::Can: if (dark > .3f && rng.chance(.5f)) star(.09f, .35f); return;
    case Mouth::Tube: star(.46f, .7f); tongue(d, .4f, .6f, .6f); break; }
}
// what leaves the muzzle beside the light. s: 1 = rifle, .5 = pistol, 2 = heavy
static void gas(V3 at, V3 d, f32 s, Mouth m, f32 bright, V3 vel) {
    f32 ss = std::sqrt(std::max(s, .01f)), sky_ = daylight(); bool quiet = m == Mouth::Can, fast = firing > 3; firing += 1; V3 a = std::abs(d.y) < .95f ? norm(cross(d, {0, 1, 0})) : V3{1, 0, 0};
    f32 thin = quiet ? .75f : 1; emit(GasJet, at, fast ? 2 : 5, {.dir = d, .radius = .006f, .speed = ss * (quiet ? .5f : 1), .life = .8f + .25f * s, .size = ss * (quiet ? .7f : 1), .alpha = thin, .vel = vel, .line = d * (.22f * ss)});
    if (m == Mouth::Brake) for (f32 q : {-1.f, 1.f}) emit(GasJet, at, fast ? 1 : 3, {.dir = a * q - d * .1f, .radius = .01f, .speed = .75f * ss, .life = .9f, .size = .9f * ss, .vel = vel, .line = a * (q * .2f * ss)});
    emit(GasCloud, at + d * .1f, fast ? 1 : 5, {.dir = d, .speed = ss * (quiet ? .55f : 1), .life = quiet ? .8f : 1, .size = ss * (quiet ? .6f : 1), .alpha = thin * (fast ? 1.25f : 1), .delayVar = .05f, .vel = vel, .line = d * (.8f * ss)});
    f32 g = land::height(at.x, at.z), h = at.y - g; if (!quiet && s > .3f && h > -.2f && h < 2.1f && d.y < .4f) { // the blast sweeps the ground before the muzzle: strongly when he lies, still seen when he stands
        V3 q = at + d * (.6f + .5f * h); q.y = land::height(q.x, q.z) + .05f; auto k = land::spot(q.x, q.z); f32 near_ = clampf(1.1f - h / 2.4f) * std::min(s, 1.6f); if (k.water <= 0 && at.y - q.y > -.3f) { u32 n = fast ? 1 : 2 + u32(2 * s);
            emit(HitDust, q, n, {.dir = norm(d + V3{0, .3f, 0}), .radius = .3f + .3f * h, .speed = .7f * ss, .life = 1, .size = (.45f + .35f * near_) * ss, .alpha = .7f * dryness() * near_, .delay = .012f * h, .delayVar = .05f, .tint = {.95f, .92f, .88f, 1}});
            if (k.kind == land::Leaves || k.kind == land::Moss) emit(LeafDead, q, u32((fast ? 3 : 9) * near_) + 1, {.dir = norm(d + V3{0, .8f, 0}), .radius = .4f + .3f * h, .speed = 1.5f * ss * near_, .life = .3f, .delay = .012f * h}); else if (k.kind == land::Needles || k.kind == land::Grass || k.kind == land::Field) emit(NeedleBit, q, u32((fast ? 3 : 8) * near_) + 1, {.dir = norm(d + V3{0, .7f, 0}), .radius = .35f + .3f * h, .speed = 1.6f * near_, .life = .4f, .size = .8f}); } }
    if (bright < .02f) return; flash(at, d, std::sqrt(bright) * ss, m, vel); if (quiet && bright < .1f && sky_ > 60) return;
    if (!quiet && rng.chance(fast ? .3f : .8f)) emit(Spark, at + d * .05f, 2 + u32(3 * s), {.dir = d, .speed = 1.7f, .life = .16f, .size = .7f, .vel = vel});   // grains of powder that burn outside
    light(at + d * .12f, V3{1, .66f, .34f} * (clampf(sky_ * 2.6f, 70, 30000) * std::min(s, 2.f) * bright), 7 + 6 * ss, .055f, .036f);   // as bright as the day it stands in: hands, gun, ground, smoke and the wood beside him light up, at noon and at night, and the eye is not blinded
}
// a round that has passed the player: the air it tore, a short pale streak beside him
static void whizz(V3 at, V3 d, f32 speed) { f32 v = clampf(speed * .35f, 90, 260); emit(Whiz, at - d * (v * .022f), 1, {.dir = d, .radius = 0, .speed = v}); }

// Where it arrives: one look tells what was hit. Earth throws a dark spout of dirt, wood pale splinters and a little dust, steel a white star, hard sparks and a scar that glows for a moment, stone pale dust and chips, water a column; flesh next to nothing.
static void impact(V3 at, V3 n, V3 in, Mat m, f32 s, f32 joule) {
    V3 out = norm(n * 1.2f + (in - n * (2 * dot(in, n))) * .55f, n), eye = player::eyes().p; f32 dry = dryness(), ss = std::sqrt(s), away = dist(at, eye), k = std::min(s, 1.7f) * clampf(away / 28, 1, 2.2f) /* far off it is drawn larger than it is, or a true puff has six pixels there */, big = std::sqrt(k); V4 t = v4(tintOf((u32)m), 1); bool bullet = joule > 250; u32 few = firing > 4 ? 1 : 0;
    auto dust = [&](u32 c, f32 size, f32 alpha, V4 tint, f32 speed = 1, V3 dir = {}) { emit(HitDust, at, few ? 1 + c / 2 : c, {.dir = len2(dir) > 0 ? dir : out, .radius = .03f * k, .speed = speed * big, .life = .75f + .25f * big, .size = size * k, .alpha = alpha, .line = out * (.22f * k), .tint = tint}); };
    switch (m) {
    case Mat::Wood: case Mat::Board: case Mat::WoodLive: { V4 pale = m == Mat::WoodLive ? V4{1.55f, 1.55f, 1.45f, 1} : V4{1.25f, 1.25f, 1.2f, 1}; f32 f = std::min(big, 1.4f);
        emit(SplinterWood, at, u32(7 * s) + 3, {.dir = out, .speed = 1.1f * ss, .size = .85f * f, .tint = pale}); if (s > .5f) emit(SplinterWood, at, 2 + u32(2 * s), {.dir = out, .speed = .85f * ss, .size = 2.2f * f, .tint = pale}); emit(ChipWood, at, u32(8 * s) + 3, {.dir = out, .speed = 1.2f * ss, .size = .9f * f, .tint = pale}); if (bullet) dust(3, .42f, .5f, {1.5f, 1.35f, 1.1f, 1}, .9f); break; }
    case Mat::Metal: case Mat::Sheet: { f32 hard = m == Mat::Metal ? 1.f : .6f; emit(Spark, at, u32(22 * s * hard) + 4, {.dir = out, .speed = 1.25f * ss, .life = .9f, .size = 1.3f * big}); if (bullet) { emit(FlashStar, at + n * .015f, 1, {.dir = n, .radius = 0, .speed = 0, .size = .17f * k * hard, .tint = {.8f, 1, 1.5f, 1}}); /* the blow itself: white */ emit(Ember, at, 3, {.dir = out, .radius = .01f, .speed = .5f, .life = .22f, .size = 1.6f}); dust(1, .26f, .35f, {1.6f, 1.8f, 2.1f, 1}, .7f);
            light(at + n * .06f, V3{1, .74f, .45f} * (clampf(daylight() * .9f, 25, 9000) * std::min(s, 1.5f) * hard), 5, .06f, .02f); } emit(MetalBit, at, 1 + u32(2 * s), {.dir = out, .size = .6f}); break; }
    case Mat::Rock: case Mat::Brick: case Mat::Concrete: emit(Grit, at, u32(18 * s) + 5, {.dir = out, .speed = 1.1f * ss, .size = big, .tint = t}); emit(ChipWood, at, u32(5 * s) + 2, {.dir = out, .speed = 1.2f * ss, .size = .9f * big, .tint = {t.x * .8f, t.y, t.z * 1.5f, 1}}); dust(bullet ? 5 : 2, .60f, .35f + .65f * dry, t, 1.15f); if (m == Mat::Rock && rng.chance(.5f)) emit(Spark, at, 4, {.dir = out, .speed = .9f, .life = .4f}); break;
    case Mat::Glass: case Mat::Ice: emit(ShardGlass, at, u32(14 * s) + 8, {.dir = out, .radius = .06f}); emit(ShardGlass, at, u32(10 * s) + 6, {.dir = in, .radius = .06f, .speed = 1.6f, .size = .7f}); dust(1, .22f, .22f, t, .5f); break;
    case Mat::Flesh: emit(BloodMist, at, 2, {.dir = in, .speed = ss, .size = .6f * ss, .alpha = .5f}); emit(BloodDrop, at, u32(7 * s) + 3, {.dir = norm(in + V3{0, .25f, 0}), .speed = ss}); emit(BloodDrop, at, 2, {.dir = out, .speed = .5f}); break;
    case Mat::Water: emit(WaterDrop, at, u32(34 * s) + 10, {.dir = {0, 1, 0}, .speed = 1.7f * ss, .size = 1.5f}); emit(Spout, at, 5, {.dir = {0, 1, 0}, .radius = .04f, .speed = 1.1f * big, .life = .9f, .size = .7f * big, .alpha = .8f, .line = V3{0, .5f * big, 0}, .tint = {6.2f, 7.4f, 9.6f, 1}}); emit(SplashMist, at, 3, {.dir = {0, 1, 0}, .radius = .15f, .speed = .8f, .size = .8f * big, .alpha = .6f}); break;
    case Mat::Cloth: case Mat::Paper: emit(PaperBit, at, 3 + u32(3 * s), {.dir = out, .size = .5f}); dust(1, .28f, .35f, t, .5f); break;
    case Mat::Hay: emit(NeedleBit, at, 10 + u32(10 * s), {.dir = out, .speed = 1.5f, .tint = {3.4f, 3, 2.6f, 1}}); dust(3, .5f, .5f, t); break;
    case Mat::Rubber: case Mat::Plastic: emit(ChipWood, at, 5, {.dir = out, .size = .6f, .tint = {.2f, .25f, .4f, 1}}); break;
    default: { // the ground: a spout of dirt that stands up and falls back, clods, leaves, then pale dust that drifts off
        land::Spot sp = land::spot(at.x, at.z); bool leaves = sp.kind == land::Leaves || sp.kind == land::Needles || sp.kind == land::Moss, stony = sp.kind == land::Gravel || sp.kind == land::Asphalt; if (sp.kind == land::Water || sp.water > .05f) { impact(at, {0, 1, 0}, in, Mat::Water, s, joule); return; }
        V3 up = norm(out * .45f + V3{0, 1.5f, 0}); emit(Clod, at, u32(14 * s) + 5, {.dir = up, .speed = 1.35f * ss, .size = 1.15f * big}); emit(Clod, at, u32(12 * s) + 3, {.dir = up, .speed = .95f * ss, .size = .5f * big, .tint = {1.5f, 1.5f, 1.5f, 1}});
        if (leaves) emit(sp.kind == land::Needles ? NeedleBit : LeafDead, at, u32(4 * s) + 2, {.dir = up, .radius = .15f, .speed = 1.4f * ss, .life = .35f, .size = .9f}); else if (sp.kind == land::Grass || sp.kind == land::Field) emit(NeedleBit, at, 6, {.dir = up, .speed = 1.4f, .life = .5f, .size = .8f, .tint = {1, 1.2f, 1, 1}});
        if (!bullet) { emit(Spout, at, 2, {.dir = up, .speed = .5f * ss, .life = .6f, .size = .35f * ss}); break; } emit(Spout, at, few ? 3 : 9, {.dir = up, .radius = .04f * k, .speed = big, .life = .8f + .2f * big, .size = .85f * big, .line = up * (.55f * k), .tint = stony ? V4{2, 2.2f, 2.6f, 1} : V4{1, 1, 1, 1}}); dust(3, .62f, .22f + .58f * dry, stony ? V4{1.2f, 1.3f, 1.5f, 1} : V4{.92f, .88f, .82f, 1}, .8f); } }
}
