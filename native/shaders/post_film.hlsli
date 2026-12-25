// From the put-together picture to the screen, one triangle at output size: lens, focus, streaks, sharpness, scattered light, local exposure, the print, grain, dither. FULL adds what happens to a hurt, blinded, breathless, wet person and the body camera.
// Reads per pixel, healthy eyes: 5 picture, 1 glare, 1 tile, 1 light grid (T3), 1 wide mean. The curve: 1 log and 2 exp per channel.
#include "post.hlsli"
#include "full.hlsli"
float3 pic(float2 uv) { return T2[tC.w].SampleLevel(sClamp, uv, 0).rgb; }
float3 curve(float3 c) { float3 x = log2(max(c, 1e-6)); return exp2(x * cur.x) / (exp2(x * cur.x * cur.y) * cur.z + cur.w); }
// The print. Each layer of the film sees a little of the others (col.x), gets darker along its own curve, and gives part of the colour back (col.y); fire, evening sun and leaves would turn yellow on the way, so the middle channel goes part of the way back to its place (col.z).
float3 print_(float3 c) { float l = lum(c); float3 a = curve(lerp(c, l, col.x)); a = min(a, 1); float y = lum(a); a = y + (a - y) * col.y;
    float lo = min(c.r, min(c.g, c.b)), hi = max3(c), m = min(a.r, min(a.g, a.b)), M = max3(a); float3 h = m + (M - m) * saturate((c - lo) / max(hi - lo, 1e-5)); h *= lerp(1, y / max(lum(h), 1e-5), .6); a = lerp(a, h, col.z * smoothstep(.03, .2, (hi - lo) / max(hi, 1e-5))); return saturate(y + (a - y) * col.w); }
float3 toSrgb(float3 c) { return select(c < .0031308, c * 12.92, 1.055 * pow(max(c, 1e-6), 1 / 2.4) - .055); }
// Local exposure: among what is about as bright as this point (grid) and in general (wide): what lies in the light is pressed a little, what lies in deep shade is lifted, mild shade hardly.
float localEv(float2 uv, float s, float w, float used, float share) { float2 g = T3[tD.y].SampleLevel(sClamp, float3(uv, binOf(s)), 0).xy; float n = g.y > 1e-3 ? g.x / g.y - 32 : s, b = .6 * n + .4 * w + used + 2.47; return clamp(-(b < 0 ? meter.z * -b / (1.5 - b) : meter.w) * b, -2, 2.2) * share; }
// At the wheel: dash, doors and his arms lie five stops under the road in the sun. An eye that drops to them for a moment sees them; a print shows black. So what is near AND dark is lifted, never the wood outside, never what is lit already.
float cabEv(float2 uv, float s, float used) { float b = s + used + 2.47; return sunGlare.w * saturate((-b - 1.2) / 3.2) * smoothstep(.018, .026, T2[tA.y].SampleLevel(sPoint, inUv(uv), 0).x); }
// What this very pixel does, not the nearest of its nine neighbours: a trunk's neighbour is background and must be smeared like background, or a sharp hair stays along every near edge.
float2 ownMotion(int2 q) { float d = T2[tA.y].Load(int3(q, 0)).x; if (d > 0) return T2[tA.z].Load(int3(q, 0)).xy; float2 u = (q + .5) * inS.zw; float4 w = mul(toPrev, float4(toClip(u), 0, 1)); return fromClip(w.xy / w.w) - (u - jit.xy); }
float3 streak(float3 c, float2 uv, float2 clean, float dither, inout float keen) { // light: only as long as the shutter is open
    float2 m = T2[tE.y].Load(int3(int2(saturate(clean) * (inS.xy - 1)) >> 5, 0)).xy * blur.x, px = m * float2(cam.w, 1) * 1080; float l = length(px); if (l < 1.2) return c; if (l > blur.y) { m *= blur.y / l; l = blur.y; }
    int2 S = int2(inS.xy); int2 here = clamp(int2((clean + jit.xy) * inS.xy), 0, S - 1); float2 own = ownMotion(here) * blur.x; float z0 = zOf(T2[tA.y].Load(int3(here, 0)).x), ro = saturate(length(own * float2(cam.w, 1) * 1080) / l); float3 a = squash(c); float w = 1;
    [loop] for (int i = 0; i < 8; i++) { float2 u = clean + m * ((i + dither) / 8 - .5); if (any(abs(u - .5) > .5)) continue; int3 q = int3(clamp(int2((u + jit.xy) * inS.xy), 0, S - 1), 0); float r = saturate(length(ownMotion(q.xy) * blur.x * float2(cam.w, 1) * 1080) / l), k = r * (zOf(T2[tA.y].Load(q).x) < z0 * .95 ? 1 : ro); a += pic(u) * k; w += k; }
    keen *= saturate(1 - (w - 1) * .5); return unsquash(a / w); }
float4 main_(Full i) {
    float2 uv = i.uv, asp = float2(cam.w, 1), c0 = uv - .5; float rr = dot(c0 * asp, c0 * asp) * 4 / (cam.w * cam.w + 1); c0 *= (1 + lens.x * rr) / (1 + lens.x); float4 noise = noiseAt(uint2(i.pos.xy)); float rnd = noise.a;
#ifdef FULL
    if (wet.z > .003) { float2 w = float2(vn(c0 * asp * 5 + float2(time.x * .35, time.x * .2)), vn(c0 * asp * 5 + float2(9 - time.x * .28, 5 + time.x * .3))) - .5; c0 += w * .02 * wet.z; }
    if (body2.w > .003) { float r = length(c0 * asp); c0 += c0 * body2.w * .014 * sin(r * 26 - time.x * 95); }                                                // pressure runs through you
#endif
    uv = .5 + c0; float3 s = pic(uv), c; float keen = 1; float used = BB[tD.z].Load<float>(EYE_NOW), wideness = BB[tD.z].Load<float>(EYE_WIDE);
#ifdef FULL
    if (body.z > .01) { float2 e = float2(sin(time.x * 1.7), cos(time.x * 1.3) * .6) * .011 * body.z; s = lerp(pic(uv + e), pic(uv - e), .5); keen = 0; }        // a blow to the head: one sees double
#endif
    { // sharpen, as far as the neighbours leave room (idea of CAS and RCAS, AMD, MIT)
        float3 n = pic(uv + float2(0, outS.w)), o = pic(uv - float2(0, outS.w)), e = pic(uv + float2(outS.z, 0)), w = pic(uv - float2(outS.z, 0)), lo = min(s, min(min(n, o), min(e, w))), hi = max(s, max(max(n, o), max(e, w)));
        float a = sqrt(saturate(min(max3(lo), 1 - max3(hi)) / max(max3(hi), 1e-3))); float3 around = max(max(n, o), max(e, w)), sh = clamp(s + (s * 4 - n - o - e - w) * a * time.z * keen * .25, lo * .85, hi + (1 - hi) * .03);
        float alone = max3(s), beside = max3(around); if (alone > beside && alone < .97) sh = min(sh, lerp(sh, around + .25 * (s - around), smoothstep(1.1, 1.6, alone / max(beside, 1e-3)))); s = sh; }   // no lens draws a hole of one pixel at full strength: gaps in far crowns stood there as white pinholes. Lamps (far over white) stay
    c = unsquash(s);
#ifdef FULL
    if (eye.y > .5 && rr > .02) { float2 e = c0 * rr * .0042; c.r = lerp(c.r, unsquash(pic(uv + e)).r, .9); c.b = lerp(c.b, unsquash(pic(uv - e)).b, .9); }                         // a cheap wide lens breaks red and blue apart towards the corners (body camera only)
#endif
    if (tE.x) { float4 q = T2[tE.x].SampleLevel(sClamp, uv, 0); c = lerp(c, q.rgb, smoothstep(.02, .7, q.a)); }
    if (blur.x > .001) c = streak(c, uv, uv, rnd, keen);
    float3 bl = T2[tD.x].SampleLevel(sClamp, uv, 0).rgb;
#ifdef FULL
    float out_ = saturate(body.y), far_ = length(c0 * float2(1, .8)); c = lerp(c, bl, saturate(max(out_ * smoothstep(.12, .55, far_ + out_ * .2) * .8, wet.z * .55)));   // sight goes from the edge inward
#endif
    // local exposure, for the picture and for its scattered light each by its own brightness
    float iE = 1 / expo.x, st = log2(max(lum(c), 1e-7) * iE), share = saturate((wideness - .9) / 1.0), ga = 0, gb = 0; if (share > .003) { float w = T2[tE.z].SampleLevel(sClamp, uv, 0).x; ga = localEv(uv, st, w, used, share); gb = localEv(uv, log2(max(lum(bl), 1e-7) * iE), w, used, share); } if (sunGlare.w > 0) ga += cabEv(uv, st, used);
    { float rods = saturate((-.3 - st) * .15) * .78 * (1 - .85 * smoothstep(.45, .92, 1 - 2.2 * c.b / max(c.r, 1e-6))); c = lerp(c, dot(c, float3(.06, .56, .38)) * float3(.76, .98, 1.30), rods); }          // under a few nits the eye sees with its rods: little colour, a little blue; what a lamp lights keeps its colour, and firelight stays orange down into the dark
    float3 spread = bl * exp2(gb);
    c = lerp(c * exp2(ga), spread, lens.y) * (exp2(used) / expo.x);
#ifdef FULL
    { float a = T2[tD.w].SampleLevel(sClamp, i.uv, 0).x; if (a > .003) { float3 veil = float3(.30, .34, .22); c = c * (1 - a * .86) + veil * a * a * .16; } }                                          // the place where the flash burned: dark, with a dull glow of its own
    if (wet.x > .004) [loop] for (int k = 0; k < 2; k++) { float n = k ? 11 : 6; float2 g = (i.uv * asp + k * .37) * n; float col_ = floor(g.x); if (k) g.y -= wet.y * .05 * (.4 + h01(uint(col_) + 77)) * n; int2 id = int2(floor(g)); uint h = pcg(uint3(id.x + 991, id.y + 5007, k)); float r0 = h01(h), born = frac(h01(h + 1) * 7.31 + wet.y * (.05 + .07 * h01(h + 2))); float2 q = frac(g) - .5 - (float2(h01(h + 3), h01(h + 4)) - .5) * .8;
        float R = (.09 + .25 * r0 * r0) * (1 - .35 * born), m = smoothstep(R, R * .55, length(q)) * smoothstep(1, .75, born) * smoothstep(0, .04, born) * step(1 - wet.x * .6, h01(h + 5)); if (m > .003) c = lerp(c, T2[tD.x].SampleLevel(sClamp, clamp(uv - q / R * float2(.16, .22), .01, .99), 0).rgb * (exp2(used) / expo.x) * (1.08 - .5 * smoothstep(.4, 1, length(q) / R)), m * .86); }
    if (dirt.x > .01) { float2 m0 = i.uv * asp; float all_ = 0; float3 tone = 0; [loop] for (int q0 = 0; q0 < 3; q0++) { float n = q0 == 0 ? 3.1 : q0 == 1 ? 6.7 : 15; float2 g = m0 * n + q0 * 3.7; int2 id = int2(floor(g)); uint h = pcg(uint3(id.x + 311, id.y + 877, q0 + 40)); float2 at0 = frac(g) - .5 - (float2(h01(h), h01(h + 1)) - .5) * .5; float an0 = atan2(at0.y, at0.x), R = (.10 + .20 * h01(h + 2)) * (1 + .22 * sin(an0 * 3 + h01(h + 6) * 6) + .16 * sin(an0 * 7 + h01(h + 7) * 6)); float there = step(1 - dirt.x * (q0 == 0 ? .35 : .55), h01(h + 5)); all_ = max(all_, there * smoothstep(R, R * .45, length(at0)) * (q0 == 2 ? .95 : .80)); }   // mud on the lens: out of focus, dark with light that creeps round its edges
        c = lerp(c, c * float3(.10, .075, .05) + float3(.05, .038, .026) * lum(T2[tD.x].SampleLevel(sClamp, i.uv, 0).rgb) * (exp2(used) / expo.x), all_); }
    if (wet.z > .003) { c *= lerp(1, float3(.36, .62, .52), wet.z * smoothstep(-.4, .5, c0.y + .35)); }
    if (body2.x > .001) { float open = 1 - body2.x, e = abs(c0.y + .03) + c0.x * c0.x * .35; c *= lerp(1, smoothstep(open * .62 + .16 * open, open * .62 - .10, e), saturate(body2.x * 6)); }          // lids
    c *= 1 - saturate(smoothstep(.62 - out_ * .5, .82 - out_ * .36, far_ + body2.y * .02) * min(out_ * out_ * 1.5, 1)) * .97;                                                                                   // tunnel
#endif
    // The sun in the picture: its light is thousands of times that of the sky, and what glass and dust in a good lens spread of it (about an eighth of what the eye does: 10 lux-degrees squared, CIE 1999) drowns the sky a few degrees round it. The disc in the picture is held far below its true light, so this is worked out, not blurred.
    if (sunAt.w > 0) { float s_ = BB[tD.z].Load<float>(EYE_SUN); if (s_ > .002) { float2 q = (uv - sunAt.xy) * sunAt.z * asp; float t2 = dot(q, q); c += sunGlare.rgb * s_ * exp2(used) * (1 / (1 + t2) + .003 * exp(-t2 / 900)); } }
    c *= 1 - dot(c0 * float2(1, .85), c0 * float2(1, .85)) * lens.z; c *= asfloat(BB[tD.z].Load3(EYE_TINT));
#ifdef FULL
    if (eye.y > .5) { c *= 1.18; c = lerp(c, min(select(c > .7, .7 + .3 * (1 - exp(-(c - .7) / .3)), c), 1), 1); float l = lum(c); c = saturate(l + (c - l) * .86); c = c * c * (3 - 2 * c) * .3 + c * .7; } else c = print_(c);
    { float g = lum(c); c = lerp(c, g, saturate(body.x * .75 + body.y * .35)); c *= lerp(1, float3(.95, .985, 1.04), body2.z * .5); c = lerp(c, c * float3(1.10, .82, .78), body.w * (.10 + .25 * body2.y) * smoothstep(.2, .6, far_)); }
#else
    c = print_(c);
#endif
    c = toSrgb(c);
    // grain: soft, coarser than a pixel, only where it is dim, never in the lights. Then half a step of noise, so that no sky shows bands
    float2 gp = i.pos.xy * (1080 * outS.w / 128) + float2(h01(hash(uint(time.y))), h01(hash(uint(time.y) + 9))); float l1 = lum(c), g = T2[tE.w].SampleLevel(sWrapSoft, gp * .62, 0).r + T2[tE.w].SampleLevel(sWrapSoft, gp.yx * .37 + .31, 0).g - 1; c += g * lens.w * smoothstep(0, .12, l1) * (1 - smoothstep(.25, .75, l1)) * (l1 + .15);
    return float4(saturate(c + tpdf(noise.rgb) / time.w), 1); }
