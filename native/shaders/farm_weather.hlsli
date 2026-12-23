// Weather on what people built (materials with the flag MatBuilt = 2048, field wrap = kind). It lies over a whole wall or roof, not board by board: paint that is lost at the foot and where sun and rain drive, silver boards,
// rust in sheets and runs, earth thrown up at the foot, green on the north side. Everything in the frame of the building, metres; the ground is y = 0. All noise by number, one picture (paint: r light, g how well it holds).
// kinds: 1 painted wood, 2 bare wood outside, 3 zinc and tin, 4 painted metal, 5 stone brick concrete, 6 wood that never saw rain, 7 shingles
#ifndef FARM_WEATHER_HLSLI
#define FARM_WEATHER_HLSLI
float fwH(int2 p) { uint n = uint(p.x) * 73856093u ^ uint(p.y) * 19349663u; n = (n ^ (n >> 15)) * 0x2c1b3c6du; n = (n ^ (n >> 12)) * 0x297a2d39u; return float((n ^ (n >> 15)) & 0xffffff) / 16777215.; }
float fwN(float2 p) { float2 i = floor(p), f = p - i; f = f * f * (3 - 2 * f); int2 k = int2(i); return lerp(lerp(fwH(k), fwH(k + int2(1, 0)), f.x), lerp(fwH(k + int2(0, 1)), fwH(k + int2(1, 1)), f.x), f.y); }
float fwL(float3 c) { return dot(c, float3(.3, .59, .11)); }
struct Weather { float3 col; float rough, metal, occl; float3 n; };
// w: the surface from its own pictures; paintCol: colour of the paint (kinds 1, 4); g: world normal of the face; local: place in the building; age: how much paint is left (1) or how rusty (kinds 3, 4); dirt: 0 = stands inside; seed of the board
void builtWeather(inout Weather w, uint kind, float3 paintCol, uint paint, float2 uv, float3 g, float3 local, float age, float dirt, float seed) {
    float3 ox = ddx(local), oy = ddy(local), nl = cross(ox, oy); nl /= max(length(nl), 1e-9); float mpp = max(length(ox), length(oy)); float up = local.y; bool outside = dirt > .012, wall = abs(g.y) < .5;
    if (kind == 1 && outside && wall && dot(local.xz, nl.xz) > 1.2) { kind = 6; outside = false; dirt = .3; }                       // nobody painted the inside of barn walls: a face that looks at the middle of its building (nl points away from the eye) is dry brown wood
    float2 al = abs(nl.y) > .96 ? float2(1, 0) : normalize(float2(-nl.z, nl.x) + 1e-4), wt = float2(dot(local.xz, al), dot(local.xz, float2(-al.y, al.x)) * .31 + up); float nearK = smoothstep(.16, .03, mpp);
    float wF = fwN(wt * float2(.47, .40) + 3.1) * .62 + fwN(wt * float2(1.25, .8) + 11.) * .38 - .5, wS = (fwN(wt * float2(7.3, .42) + 5.) - .5) * nearK, wM = fwN(wt * float2(2.6, 2.1) + 23.) - .5, north = smoothstep(.15, .8, -g.z), sunny = smoothstep(0., .9, g.z);
    float n1 = fwN(uv * 5. + seed * 91.), n2 = lerp(.5, fwN(uv * 27. + seed * 53.), smoothstep(.04, .008, mpp)); if (!outside) { wF *= .35; wS = 0; wM *= .4; north = sunny = 0; }
    if (kind == 6) { float l = fwL(w.col); w.col = lerp(l.xxx, w.col, .35) * float3(1.0, .72, .47) * (.80 + .3 * n1); }                      // dry wood stays brown
    if (kind == 6 && nl.y < -.8) {                                      // a floor people and cattle walked for a hundred years: dark in the middle of the way, dust and chaff in drifts, never washed by rain
        float way = smoothstep(.75, .25, fwN(local.xz * .42 + 7.)), cf = smoothstep(.45, .8, fwN(local.xz * 1.7 + 31.) * .7 + n1 * .4); w.col *= lerp(.62, .92, way * .5 + n1 * .5); w.col = lerp(w.col, float3(.17, .135, .085) * (.7 + .5 * n2), cf * .38); w.rough = max(w.rough, .9);
    }
    if (kind == 1 || kind == 2) { float l = fwL(w.col); if (outside) w.col = lerp(w.col, l * float3(1.06, 1.02, .95), .55) * (1. + .20 * wF + .24 * wS + .10 * sunny); }   // silver grey
    if (kind == 1) {
        float2 p = T2[NU(paint)].Sample(sWrap, uv * .72).rg; float K = lerp(.52, .86, saturate(age)) + .26 * (1 - w.occl) * step(1., up) - .30 * smoothstep(1.3, .1, up) * outside - .08 * sunny + .07 * north + wF * .66 + wS * .36 + wM * .20 + (seed - .5) * .10; K += .5 * smoothstep(.9, 1., age); if (!outside) K = max(K, .8);
        float hold = smoothstep(.33, .60, K + (p.g - .62) * .55 + (n1 - .5) * .30); float3 pc = paintCol * (.90 + .16 * p.r + .22 * (n1 - .5) + .16 * wF); pc = lerp(pc, fwL(pc) * 1.25, .08 + .14 * sunny + .2 * saturate(.62 - K));
        w.col = lerp(w.col, pc, hold); w.rough = lerp(w.rough, .62, hold); w.n = normalize(lerp(w.n, g, hold * .45)); w.metal = 0;
    }
    if (kind == 3 || kind == 4) {
        float rq = outside ? saturate(kind == 3 ? .34 + (age - .5) * .16 + wF * 1.0 + wS * .6 + wM * .25 : age * .55 + wF * .5 + wS * .35) * step(.01, age) : age * .4, ru = smoothstep(.70 - rq * .75, .86 - rq * .6, n1 * .7 + n2 * .3);
        if (kind == 3) w.col *= .80 + .16 * n1; float3 rc = float3(.155, .066, .032) * (.55 + .95 * n2) * (.8 + .4 * n1); w.col = lerp(w.col, rc, ru); w.rough = lerp(w.rough, .92, ru); w.metal *= 1 - ru;
        if (outside && wall) { float run = smoothstep(-.02, .40, wS + wF * .55 + wM * .2); w.col = lerp(w.col, w.col * float3(.62, .60, .52), run * .6); w.rough = lerp(w.rough, .8, run * .4); }
    }
    if (outside && wall) {                                              // rain throws earth at the foot, damp climbs behind it, the north side goes green
        float ft = up + wM * .45 + wS * .30; w.col = lerp(w.col, float3(.112, .088, .060) * (.72 + .55 * n2), smoothstep(.75, .03, ft) * .62); w.col *= 1. - .30 * smoothstep(.32, 0., ft); w.rough = lerp(w.rough, .95, smoothstep(.7, .1, ft)); w.metal *= 1 - .8 * smoothstep(.75, .03, ft);
        float gr = north * smoothstep(2.3, .2, up + wF * 1.8) * smoothstep(-.12, .30, wM + wF); w.col = lerp(w.col, float3(.060, .070, .034) * (.7 + .6 * n2), gr * .5);
    }
    if (outside && !wall && (kind == 7 || kind == 5 || kind == 2)) { w.col *= 1. + .5 * wF + .45 * wS; float ms = (kind == 5 ? .6 : north * .9 + .12) * smoothstep(.06, .34, wF + wM * .8 + (kind == 5 ? .12 : 0)); w.col = lerp(w.col, float3(.055, .064, .026) * (.7 + .7 * n2), ms * .8); w.rough = lerp(w.rough, .96, ms); }
    float d = outside ? dirt * .35 + .08 + .3 * saturate(wF + wM) : dirt * .3, q = smoothstep(.84 - d * .7, 1.10 - d * .35, n1 * .75 + n2 * .35 + (1 - w.occl) * .35); w.col = lerp(w.col, float3(.052, .037, .024) * (.7 + n2 * .8), q * .7); w.rough = lerp(w.rough, .96, q * .8); w.metal *= 1 - q * .8;
}
#endif
