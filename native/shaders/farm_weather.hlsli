// Weather on what people built (materials with the flag MatBuilt = 2048, field wrap = kind). It lies over a whole wall or roof, not board by board: paint that is lost at the foot and where sun and rain drive, silver boards,
// rust in sheets and runs, earth thrown up at the foot, green on the north side. Everything in the frame of the building, metres; the ground is y = 0. All noise by number, one picture (skin): for wood r = lightness of the paint, g = how well it holds; for tin rgb = the rust, a = how early it comes.
// kinds: 1 painted wood, 2 bare wood outside, 3 zinc and tin, 4 painted metal, 5 stone brick concrete, 6 wood that never saw rain, 7 shingles, 8 and 9 are 3 and 4 on flat sheets whose ribs are drawn here (from a few metres on)
// fresh: the material has its scans in true scale (assets/surface): spec = metres per tile, uv.v of a sheet = metres from its lower end. Old packs come without and look as before.
#ifndef FARM_WEATHER_HLSLI
#define FARM_WEATHER_HLSLI
float fwH(int2 p) { uint n = uint(p.x) * 73856093u ^ uint(p.y) * 19349663u; n = (n ^ (n >> 15)) * 0x2c1b3c6du; n = (n ^ (n >> 12)) * 0x297a2d39u; return float((n ^ (n >> 15)) & 0xffffff) / 16777215.; }
float fwN(float2 p) { float2 i = floor(p), f = p - i; f = f * f * (3 - 2 * f); int2 k = int2(i); return lerp(lerp(fwH(k), fwH(k + int2(1, 0)), f.x), lerp(fwH(k + int2(0, 1)), fwH(k + int2(1, 1)), f.x), f.y); }
float fwL(float3 c) { return dot(c, float3(.3, .59, .11)); }
struct Weather { float3 col; float rough, metal, occl; float3 n; };
// a step of h metres on the face, for example the edge of a coat of paint: bends the normal by the slope seen between neighbouring pixels. um: metres on the board along t and b
float3 fwStep(float3 n, float2 um, float3 t, float3 b, float h) { float2 x = ddx(um), y = ddy(um), d = float2(ddx(h), ddy(h)); float k = x.x * y.y - x.y * y.x; return abs(k) < 1e-14 ? n : normalize(n - t * clamp((d.x * y.y - d.y * x.y) / k, -.8, .8) - b * clamp((d.y * x.x - d.x * y.x) / k, -.8, .8)); }
// w: the surface from its own pictures; paintCol: colour of the paint (kinds 1, 4); g: world normal of the face; t, b: world directions of u and v; local: place in the building; age: how much paint is left (1) or how rusty (kinds 3, 4); dirt: 0 = stands inside; seed of the board; tile: metres per tile; high: height in the picture 0 .. 1
void builtWeather(inout Weather w, uint kind, float3 paintCol, uint skin, float2 uv, float3 g, float3 t, float3 b, float3 local, float age, float dirt, float seed, bool fresh, float tile, float high) {
    float3 ox = ddx(local), oy = ddy(local), nl = cross(ox, oy); nl /= max(length(nl), 1e-9); float mpp = max(length(ox), length(oy)); float up = local.y; bool outside = dirt > .012, wall = abs(g.y) < .5; float2 um = uv * tile;   // um: metres on the board
    bool ribs = kind >= 8; if (ribs) kind -= 5; bool turned = false;
    if (kind == 1 && outside && wall && dot(local.xz, nl.xz) > 1.2) { kind = 6; outside = false; dirt = .3; turned = true; }         // nobody painted the inside of barn walls: a face that looks at the middle of its building (nl points away from the eye) is dry brown wood
    float2 al = abs(nl.y) > (outside ? .96 : .5) /* inside: folds of a blanket stay on one side of this, else each face of it had a shade of its own */ ? float2(1, 0) : normalize(float2(-nl.z, nl.x) + 1e-4), wt = float2(dot(local.xz, al), dot(local.xz, float2(-al.y, al.x)) * .31 + up); float nearK = smoothstep(.16, .03, mpp);
    float wF = fwN(wt * float2(.47, .40) + 3.1) * .62 + fwN(wt * float2(1.25, .8) + 11.) * .38 - .5, wS = (fwN(wt * float2(7.3, .42) + 5.) - .5) * nearK, wM = fwN(wt * float2(2.6, 2.1) + 23.) - .5, north = smoothstep(.15, .8, -g.z), sunny = smoothstep(0., .9, g.z);
    float n1 = fwN(um * 8. + seed * 91.), n2 = lerp(.5, fwN(um * 43. + seed * 53.), smoothstep(.025, .005, mpp)); if (!outside) { wF *= .35; wS = 0; wM *= .4; north = sunny = 0; }
    float lw = fwL(w.col);
    if (kind == 6) { if (!fresh) w.col = lerp(lw.xxx, w.col, .35) * float3(1.0, .72, .47) * (.80 + .3 * n1); else { if (turned) w.col = lerp(lw.xxx, w.col, .5) * float3(.86, .62, .41); else { float grey = saturate(1.3 - 2.4 * (1 - min(w.col.r, w.col.b) / max(w.col.r, 1e-3))); w.col *= lerp(float3(.86, .92, 1.), float3(1.04, .86, .67), grey); } w.col *= .86 + .22 * n1 + .5 * wF; if (g.y > .6 && up > 1.2) { float du = .45 + .3 * n1; w.col = lerp(w.col, float3(.20, .17, .13), du); w.rough = lerp(w.rough, .96, du); } } }   // dry wood stays brown, dust lies on beams and shelves
    if (kind == 6 && nl.y < -.8) {                                      // a floor people and cattle walked for a hundred years: dark in the middle of the way, dust and chaff in drifts, never washed by rain
        float way = smoothstep(.75, .25, fwN(local.xz * .42 + 7.)), cf = smoothstep(.45, .8, fwN(local.xz * 1.7 + 31.) * .7 + n1 * .4); w.col *= lerp(.62, .92, way * .5 + n1 * .5); w.col = lerp(w.col, float3(.17, .135, .085) * (.7 + .5 * n2), cf * .38); w.rough = max(w.rough, lerp(.9, .72, fresh ? way * .7 : 0));
    }
    if (kind == 1 || kind == 2) { if (outside) w.col = lerp(w.col, lw * float3(1.06, 1.02, .95), fresh ? .25 : .55) * (1. + .20 * wF + .24 * wS + .10 * sunny - .12 * north); }   // silver grey
    if (kind == 1) {
        float2 p = T2[NU(skin)].Sample(sWrap, fresh ? um * 1.05 + float2(seed, seed * 3.7) : uv * .72).rg; float K = lerp(.52, .86, saturate(age)) + (fresh ? .045 : 0) + .26 * (1 - w.occl) * step(1., up) - .30 * smoothstep(1.3, .1, up) * outside - .08 * sunny + .07 * north + wF * .66 + wS * .36 + wM * .20 + (seed - .5) * .10; K += .5 * smoothstep(.9, 1., age); if (!outside) K = max(K, .8);
        float grain = fresh ? saturate((high - .5) * .55 + (lw - .16) * 1.4) : 0, hold = smoothstep(fresh ? .40 : .33, fresh ? .54 : .60, K + (p.g - .62) * (fresh ? .42 : .55) + (n1 - .5) * .30 + (fresh ? (grain - .12) * 1.5 : 0)); float3 pc = paintCol * (.90 + .16 * p.r + .22 * (n1 - .5) + .16 * wF);
        pc = lerp(pc, fwL(pc) * 1.25, .08 + .14 * sunny + .2 * saturate(.62 - K)); if (fresh) { pc *= .66 + .5 * saturate(lw * 2.2); hold *= .80 + .20 * smoothstep(.55, .85, K + (p.g - .62) * .4); }                             // old paint is thin: the grain shows through
        w.col = lerp(w.col, pc, hold); w.rough = lerp(w.rough, fresh ? .70 + .16 * p.r : .62, hold); w.n = normalize(lerp(w.n, g, hold * .45)); if (fresh && mpp < .003) w.n = fwStep(w.n, um, t, b, hold * .0003); w.metal = 0;
    }
    if (kind == 3 || kind == 4) {
        float rq, ru; float3 rc;
        if (fresh) {                                                    // rust starts where water stands: under the lap at the lower end of a sheet, round the nails, along the valleys; from there it runs down
            float4 k = T2[NU(skin)].Sample(sWrap, um * .93 + float2(seed * 3.1, 0)); float2 fk = um * float2(3.9, 3.1) + seed * 7.3; float4 k4 = T2[NU(skin)].Sample(sWrap, fk); if (kind == 4) k.a = k.a * .42 + k4.a * .50 + .04;   // paint gives way in pits and chips that stand together, not in one piece like camouflage
            float d = um.y, rib = um.x / .076, valley = .5 - .5 * cos(rib * 6.2832), nails = abs(frac(d / .61 + .5) - .5) * .61, run = fwN(float2(rib * .5 + seed * 40, d * .7)) * .6 + fwN(float2(rib * 2.1, d * 1.6 + seed * 9)) * .4;
            rq = outside ? age * .30 + wF * (kind == 3 ? .8 : .45) + wM * .22 + .34 * smoothstep(.30, .02, d) + .12 * smoothstep(.10, .01, nails) + (run - .45) * (kind == 3 ? .85 : .5) + .10 * valley * (kind == 3) + (kind == 3) * ((seed - .5) * .12 + .06) - (kind == 4 ? .16 : .14) : age * .35 - .1; rq *= step(.01, age);
            ru = smoothstep(1 - rq, 1.28 - rq, k.a + .10 + (n2 - .5) * .12); rc = lerp(k.rgb, fwL(k.rgb) * float3(1.80, .78, .36), .55) * (.75 + .5 * run);
            float halo = smoothstep(.75 - rq, 1.2 - rq, k.a) * (1 - ru) * step(.01, age); if (kind == 3) w.col *= (.88 + .10 * n1 - .16 * north + .10 * frac(seed * 13.7)) * (outside ? 1 - .5 * smoothstep(.02, .004, d) : 1);   // all from one year, a dark line under its lap
             w.col = lerp(w.col, w.col * float3(.86, .66, .46), halo * .7); w.rough = lerp(w.rough, .8, halo * .6);          // a brown stain round it
            if (outside && kind == 4) { float ch = fwL(w.col); w.col = lerp(w.col, ch * 1.2 + .01, .10 + .16 * saturate(g.y)); w.rough = saturate(w.rough + .12 * saturate(g.y) + .08 * n1); }                                                    // chalk
            if (kind == 3 && mpp < .004) { float2 q = float2((frac(rib / 4 + .5) - .5) * .304, (frac(d / .61 + .5) - .5) * .61); float r = length(q); if (r < .02) { float cap = smoothstep(.0065, .0050, r); w.col *= 1 - .45 * smoothstep(.016, .008, r) * (1 - cap); w.col = lerp(w.col, float3(.17, .10, .07), cap * .7); w.metal *= 1 - cap; } }   // heads of the nails, dark round them
        } else {
            rq = outside ? saturate(kind == 3 ? .34 + (age - .5) * .16 + wF * 1.0 + wS * .6 + wM * .25 : age * .55 + wF * .5 + wS * .35) * step(.01, age) : age * .4; ru = smoothstep(.70 - rq * .75, .86 - rq * .6, n1 * .7 + n2 * .3); if (kind == 3) w.col *= .80 + .16 * n1; rc = float3(.155, .066, .032) * (.55 + .95 * n2) * (.8 + .4 * n1);
        }
        w.col = lerp(w.col, rc, ru); w.rough = lerp(w.rough, .92, ru); w.metal *= 1 - ru; if (fresh && mpp < .003) w.n = fwStep(w.n, um, t, b, ru * .0004);
        if (outside && wall) { float run = smoothstep(-.02, .40, wS + wF * .55 + wM * .2); w.col = lerp(w.col, w.col * float3(.62, .60, .52), run * .6); w.rough = lerp(w.rough, .8, run * .4); }
        if (ribs && fresh) { float ph = um.x * 82.673, k = .62 * saturate(1.6 - mpp * 34.); w.n = normalize(w.n + t * sin(ph) * k); w.occl *= 1 - .22 * (.5 - .5 * cos(ph)) * saturate(1.6 - mpp * 34.); w.rough = lerp(max(w.rough, .74), w.rough, saturate(1.6 - mpp * 34.)); }   // 76 mm from rib to rib, 17 mm deep; too far to be seen they only make it duller
    }
    if (kind == 7 && fresh) { float s = um.y / .305 + seed * 7, k = frac(s) - .5, id = fwH(int2(floor(s), int(seed * 977))), slot = smoothstep(.022, .012, .5 - abs(k)) * saturate(1.5 - mpp * 60.); w.col *= (.72 + .56 * id) * (1 - .75 * slot); w.rough = max(w.rough, .88); w.occl *= 1 - .6 * slot; }   // tabs a foot wide with a slot between them, no two of one batch
    if (outside && wall) {                                              // rain throws earth at the foot, damp climbs behind it, the north side goes green
        float ft = up + wM * .45 + wS * .30; w.col = lerp(w.col, float3(.112, .088, .060) * (.72 + .55 * n2), smoothstep(.75, .03, ft) * .62); w.col *= 1. - .30 * smoothstep(.32, 0., ft); w.rough = lerp(w.rough, .95, smoothstep(.7, .1, ft)); w.metal *= 1 - .8 * smoothstep(.75, .03, ft);
        float gr = north * smoothstep(2.3, .2, up + wF * 1.8) * smoothstep(-.12, .30, wM + wF); w.col = lerp(w.col, float3(.060, .070, .034) * (.7 + .6 * n2), gr * .5);
    }
    if (outside && !wall && (kind == 7 || kind == 5 || kind == 2)) { w.col *= 1. + .5 * wF + .45 * wS; float ms = (kind == 5 ? .6 : north * .9 + .12) * smoothstep(.06, .34, wF + wM * .8 + (kind == 5 ? .12 : 0) + (fresh ? (high - .5) * .4 : 0)); w.col = lerp(w.col, float3(.055, .064, .026) * (.7 + .7 * n2), ms * .8); w.rough = lerp(w.rough, .96, ms); }
    if (fresh) { float q = saturate((outside ? .10 + dirt * .35 + .35 * saturate(wF + wM) : dirt * .22) * (.55 + .7 * n1) + (1 - w.occl) * .55 + (.5 - high) * .25) * .55; w.col = lerp(w.col, w.col * .35 + float3(.034, .026, .018), q); w.rough = lerp(w.rough, .95, q); w.metal *= 1 - q; }   // earth and soot sit in the low places and corners, without edges of their own
    else { float d = outside ? dirt * .35 + .08 + .3 * saturate(wF + wM) : dirt * .3, q = smoothstep(.84 - d * .7, 1.10 - d * .35, n1 * .75 + n2 * .35 + (1 - w.occl) * .35); w.col = lerp(w.col, float3(.052, .037, .024) * (.7 + n2 * .8), q * .7); w.rough = lerp(w.rough, .96, q * .8); w.metal *= 1 - q * .8; }
}
#endif
