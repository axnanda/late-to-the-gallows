// Moves the living blocks of 64 particles, lights each one ONCE (not each pixel) and writes what is to be drawn.
// Soft ones (smoke, dust, fire) get six colours: the light that comes from the right, left, above, below, front, behind of the picture, sun, sky and any number of lamps summed. The pixel only mixes them with the six pictures of its book.
// Hard ones (sparks, chips, leaves, drops) are lit as small plates and drawn at full size.
#include "fx.hlsli"
#include "ambient.hlsli"
float3 airAt(float3 p, float t) { return float3(wind.x, 0, wind.y) * gustAt(p); }   // the same gusts as in leaves, sound and scent
float3 whirl(float3 p, float t) { float3 a = p + float3(0, -t * .6, t * .2); return float3(sin(a.y * 1.7 + 2.1 * sin(a.z * .9)) - cos(a.z * 1.3 + 1.0), sin(a.z * 1.5 + 1.7 * sin(a.x * 1.1)) - cos(a.x * 1.9 + 2.0), sin(a.x * 1.6 + 1.9 * sin(a.y * .8)) - cos(a.y * 1.4 + 4.0)) * .5; }
float4 haze_(float3 p, float4 clip) { return tabF.w ? hazeAt(saturate(toUv(clip)), lens.x / max(clip.w, .05)) : float4(0, 0, 0, 1); }   // what the air between does to it (already exposed)
struct Six { float3 c[6]; };
void add(inout Six s, float3 dir, float3 R, float3 U, float3 F, float3 e, float through) { float3 d = float3(dot(dir, R), dot(dir, U), dot(dir, F)), w = d * d; s.c[d.x > 0 ? 0 : 3] += e * w.x; s.c[d.y > 0 ? 1 : 4] += e * w.y; s.c[d.z > 0 ? 2 : 5] += e * w.z * (d.z > 0 ? 1 : through); }
uint pk2(float a, float b) { return f32tof16(a) | f32tof16(b) << 16; }
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 g : SV_GroupID, uint gi : SV_GroupIndex) {
    uint slot = BB[fxBuf2.z].Load(fxAt.x + g.x * 4) * 64 + gi, at = slot * 64; RWByteAddressBuffer pool = WB[fxBuf.x]; uint4 a0 = pool.Load4(at), a1 = pool.Load4(at + 16), a2 = pool.Load4(at + 32), a3 = pool.Load4(at + 48);
    P p; p.p = asfloat(a0.xyz); p.age = asfloat(a0.w); p.v = asfloat(a1.xyz); p.life = asfloat(a1.w); p.rot = asfloat(a2.x); p.spin = asfloat(a2.y); p.size = asfloat(a2.z); p.look = a2.w; p.tint = asfloat(a3);
    if (!(p.age < p.life)) return; float dt = fxTime.x, t = fxTime.y; p.age += dt; if (p.age < 0) { pool.Store(at + 12, asuint(p.age)); return; }
    Look l = lookAt(p.look & 255); uint seed = p.look >> 16; bool hard = l.flags & F_HARD, rest = (p.look >> 8) & 1; float k = saturate(p.age / p.life);
    float size = p.size * lerp(l.size0, l.size1, pow(k, l.grow));
    if (!rest && dt > 0) {
        float3 air = airAt(p.p, t) * l.windShare + whirl(p.p * l.turbScale + seed * .01 * hard, t) * l.turb * (1 + .15 * length(wind.xy)); air.y += l.lift * (1 - k * .75) - l.sink; p.v = air + (p.v - air) * exp(-l.drag * dt * (hard ? 1 : 1 + .25 * length(p.v - air))); p.v.y -= l.gravity * dt;
        if (l.flags & F_LEAF) { float w = t * (2.2 + (seed & 7) * .3) + seed; p.v += float3(sin(w), 0, cos(w * .83)) * 2.2 * dt; }
        float3 to = p.p + p.v * dt; bool touched = false; float3 n = float3(0, 1, 0);
        if (hard && l.bounce >= 0 && fxUp.w > 0) { // the last picture knows where surfaces are
            float4 c = mul(prevViewProj, float4(to, 1)); if (c.w > .05) { float2 uv = c.xy / c.w * float2(.5, -.5) + .5; if (all(uv > 0) && all(uv < 1)) { int2 px = int2(uv * ::size.xy); float z = viewZ(T2[fxTex.x].Load(int3(px, 0)).x), deep = c.w - z; if (deep > 0 && deep < .25 + length(p.v) * dt * 1.5) { n = octDec(T2[fxTex.y].Load(int3(px, 0)).xy * 2 - 1); touched = true; } } } }
        if (!touched && tabE.x) { float2 q = (to.xz - landMap.xy) * landMap.z; if (all(q > 0) && all(q < 1)) { float y = T2[tabE.x].SampleLevel(sClamp, q, 0).x + (hard ? .01 : (l.flags & F_UPRIGHT) ? -.05 : size * .22); if (to.y < y) { if (hard) { touched = true; } else { to.y = lerp(to.y, y, .35); p.v.y = max(p.v.y, 0); } } } }
        if (touched) { float vn = dot(p.v, n); if (vn < 0) { float3 along = p.v - n * vn; p.v = along * (.45 + .3 * l.bounce) - n * vn * l.bounce * lerp(.6, 1.1, h01(seed + uint(p.age * 60))); p.spin *= -.6; } to = p.p + p.v * dt; if (l.bounce == 0 || (dot(p.v, p.v) < .16 && n.y > .4)) { if (l.flags & F_REST) { p.look |= 256; p.v = 0; } else p.age = max(p.age, p.life * .9); } }
        p.p = to; p.rot += p.spin * dt * (hard ? 1 : exp(-k * 2));
    }
    pool.Store4(at, asuint(float4(p.p, p.age))); pool.Store4(at + 16, asuint(float4(p.v, p.life))); pool.Store4(at + 32, uint4(asuint(p.rot), asuint(p.spin), asuint(p.size), p.look));
    // ---- is it seen?
    k = saturate(p.age / p.life); float fade = saturate(k / max(l.fadeIn, 1e-4)) * saturate((1 - k) / max(1 - l.fadeOut, 1e-4)), alpha = fade * l.alpha * p.tint.a; if (alpha < .003 && !(l.flags & F_GLOW) && l.glow <= 0) return;   // the flame before a muzzle is light only: no body, so no alpha
    float4 c = mul(viewProj, float4(p.p, 1)); float z = c.w, reach = size * ((l.flags & F_SHRED) ? .75 + .5 * l.stretch : .75) + (hard ? length(p.v) * l.stretch : 0); if (z < -reach || z < .02 + (hard ? 0 : -reach)) return; if (any(abs(c.xy) > z * 1.02 + reach * float2(proj[0][0], proj[1][1]))) return;
    float3 V = normalize(p.p - eye.xyz); RWByteAddressBuffer args = WB[fxBuf.w];
    if (hard) {
        float px = fxCam.w * max(z, .1), w = size, shape = l.shape; float3 X, Y, col; float al = alpha;
        if (l.shape >= 7) { // the fire at a muzzle: a tongue from where it was born to as far as its speed says, or a star that faces the eye. Its picture is worked out in fx_hard.ps; here only how bright: like film it stops at some times white, at night the eye is a thousand times wider open
            float most = l.glow * light.x * (k < .5 ? 1 : .42) * p.tint.r; col = float3(most, p.tint.g, p.tint.b); col.x /= sqrt(1 + sq(most / 13)); al = 0;
            if (l.shape == 7) { float len = max(length(p.v), 1e-3) * (k < .5 ? 1 : 1.2); float3 dir = p.v / max(length(p.v), 1e-3); X = normalize(cross(dir, V) + 1e-5) * size * .5; Y = dir * len * .5; p.p += Y; }
            else { float3 r = normalize(cross(V, fxUp.xyz)), u = cross(r, V); float a = p.rot; X = (r * cos(a) + u * sin(a)) * size * .5; Y = (u * cos(a) - r * sin(a)) * size * .5; } }
        else if (l.stretch > 0) { // a streak: as long as it moves while the shutter is open, never thinner than a pixel
            float3 way = p.v * min(l.stretch, max(p.age, .004)); float len = length(way); float3 dir = len > 1e-4 ? way / len : float3(0, 1, 0); X = normalize(cross(dir, V) + 1e-5) * .5; float wide = max(w, px * 1.1); al *= saturate(w / wide * 1.2) * ((l.flags & F_GLOW) ? saturate(w / max(len, 1e-4)) : saturate(1.6 * w / max(len, 1e-4)));   // what moves fast is spread over its way
            Y = dir * .5 * max(len, wide); p.p -= way * .5; X *= wide; }
        else { float a = p.rot, b = seed * .37 + p.rot * .7; if (rest) b = 1.4 + .3 * frac(seed * .13); float3 nn = rest ? normalize(float3(cos(seed) * .25, 1, sin(seed) * .25)) : normalize(float3(sin(b) * cos(a * .31 + seed), cos(b), sin(b) * sin(a * .31 + seed))); float3 t1 = normalize(cross(nn, float3(.31, .2, .93))), t2 = cross(nn, t1); X = (t1 * cos(a) + t2 * sin(a)) * size * .5; Y = (t2 * cos(a) - t1 * sin(a)) * size * .5 * l.thick; float wide = max(size, px * 1.3); X *= wide / size; Y *= wide / size; al *= saturate(sq(size / wide) * 1.4); }
        if (l.shape >= 7) {} else if (l.flags & F_GLOW) { float q = exp(-k * l.cool); col = heatColor(q) * p.tint.rgb * l.color * l.glow * q * fade * light.x * al / max(alpha, 1e-3); al = 0; col *= saturate(alpha); }
        else { float3 n = l.stretch > 0 ? -V : normalize(cross(X, Y)); float3 L = sun.xyz; float nl = dot(n, L) * (dot(n, V) < 0 ? 1 : -1); float3 e = sunColor.rgb * sunColor.w * sunAt(p.p) / PI; float s = (l.flags & F_LEAF) ? saturate(nl) + .45 * saturate(-nl) : l.stretch > 0 ? .35 : saturate(nl) * .85 + .1; col = e * s + lerp(skyDown.rgb, skyUp.rgb, saturate(abs(n.y) * .4 + .4)) * .8;
            for (uint i = 0; i < uint(fxTime.w); i++) { float3 d = fxLights[i * 2].xyz - p.p; float dd = dot(d, d), ra = fxLights[i * 2].w; col += fxLights[i * 2 + 1].rgb / (dd + .02) * sq(saturate(1 - sq(dd / (ra * ra)))) * .5 / PI; } col *= l.color * p.tint.rgb * light.x; }
        uint n0; args.InterlockedAdd(20, 6, n0); if (n0 / 6 >= QUADS) return; uint o = n0 / 6 * 64; RWByteAddressBuffer h = WB[fxBuf2.x]; h.Store4(o, asuint(float4(p.p, asfloat(l.shape | uint(k * 255) << 8 | seed << 16)))); h.Store4(o + 16, asuint(float4(X, al))); h.Store4(o + 32, asuint(float4(Y, z))); h.Store4(o + 48, asuint(float4(col, k)));
        return;
    }
    // ---- soft: light from six sides
    float cr = cos(p.rot), sr = sin(p.rot); bool upright = l.flags & F_UPRIGHT; float3 camR = fxCam.xyz, camU = fxUp.xyz; float3 F = -V; camR = normalize(cross(V, upright ? float3(0, 1, 0) : camU)); camU = cross(camR, V); if (upright) camU = normalize(lerp(float3(0, 1, 0), camU, saturate(abs(V.y) * 1.5 - .5)));
    float longer = 1; if (l.flags & F_SHRED) { float2 way = float2(dot(p.v, camR), dot(p.v, camU)); float w2 = dot(way, way); if (w2 > .5) { p.rot = atan2(-way.x, way.y); pool.Store(at + 32, asuint(p.rot)); cr = cos(p.rot); sr = sin(p.rot); } longer = 1 + l.stretch * exp(-k * 2.2) * saturate(sqrt(w2 / max(dot(p.v, p.v), .05))); }
    if (l.book == BOOK_FLAMES) camU = normalize(camU + airAt(p.p, t) * .055);   // the wind leans on it
    float3 R = camR * cr + camU * sr, U = camU * cr - camR * sr; Six s = (Six)0; float3 body = l.color * p.tint.rgb;
    float off = size * .3, lit = (sunAt(p.p) * 2 + sunAt(p.p + sun.xyz * off) + sunAt(p.p + R * off) + sunAt(p.p - R * off)) / 5; float toSun = saturate(dot(V, sun.xyz)); add(s, sun.xyz, R, U, F, sunColor.rgb * sunColor.w * lit / PI * .9, 1 + 3.5 * pow(toSun, 6));
    { float3 up = skyUp.rgb, dn = skyDown.rgb; if (tabF.w) { Open o = openAt(skyInfo(), p.p); up *= o.v; dn = o.bounce * 2; } float3 side = (up + dn) * .5; float3 ax[3] = {R, U, F}; for (uint i = 0; i < 3; i++) { float y = ax[i].y; s.c[i] += lerp(side, y > 0 ? up : dn, abs(y)) / 6; s.c[i + 3] += lerp(side, y > 0 ? dn : up, abs(y)) / 6; } }
    for (uint i = 0; i < uint(fxTime.w); i++) { float3 d = fxLights[i * 2].xyz - p.p; float dd = dot(d, d), ra = fxLights[i * 2].w + size; if (dd > ra * ra) continue; float in_ = saturate(1 - sqrt(dd) / (size * .6)); float3 e = fxLights[i * 2 + 1].rgb / (dd + size * size * .08 + .01) * sq(saturate(1 - sq(dd / (ra * ra)))) / PI; float3 dn = d / max(sqrt(dd), 1e-3); add(s, dn, R, U, F, e * (1 - .5 * in_), 1.5); for (uint j = 0; j < 6; j++) s.c[j] += e * in_ * .09; }
    float near_ = saturate((z - .15) / max(.35 * size, .25)), al = alpha * near_; if (al < .003 && l.glow <= 0) return; float gl = l.glow * fade * near_ * light.x * (l.cool > 0 ? exp(-k * l.cool) : 1);
    uint n0; args.InterlockedAdd(0, 6, n0); uint idx = n0 / 6; if (idx >= SOFT) return; uint o = idx * 112; RWByteAddressBuffer w = WB[fxBuf.y]; float fr = (l.flags & F_ONCE) ? k * 62.99 * l.frames : frac(h01(seed) + p.age * l.frames / 64) * 64; if (l.book == BOOK_FLAMES && !(l.flags & F_HARD)) fr = min(h01(seed) * 25 + p.age * l.frames / sqrt(max(p.size, .05)), 62.9); /* a small flame is quicker */ if (l.flags & F_ONCE) fr = min(fr + h01(seed * 3) * 3, 62.9); float lod = clamp(log2(256 * fxCam.w * 2 * max(z, .1) / max(size, .01)), 0, 4);
    w.Store4(o, asuint(float4(p.p, size))); w.Store4(o + 16, asuint(float4(R, fr))); w.Store4(o + 32, asuint(float4(U * longer, al))); float3 q[6]; for (uint m = 0; m < 6; m++) q[m] = min(s.c[m] * body * light.x, 6e4);
    float4 hz = haze_(p.p, c); for (uint m2 = 0; m2 < 6; m2++) q[m2] *= hz.a; gl *= hz.a; w.Store4(o + 96, asuint(float4(hz.rgb, 0)));
    w.Store4(o + 48, uint4(pk2(q[0].x, q[0].y), pk2(q[0].z, q[1].x), pk2(q[1].y, q[1].z), pk2(q[2].x, q[2].y))); w.Store4(o + 64, uint4(pk2(q[2].z, q[3].x), pk2(q[3].y, q[3].z), pk2(q[4].x, q[4].y), pk2(q[4].z, q[5].x))); w.Store4(o + 80, uint4(pk2(q[5].y, q[5].z), pk2(min(gl * p.tint.r, 6e4), lod), l.book | (seed & 1) << 8 | upright << 9 | ((l.flags & F_SHRED) ? 1024 | seed << 16 : 0), asuint(l.thick)));
    uint key = uint(saturate(1 - log2(1 + max(z, 0)) / 12) * 524287); WB[fxBuf.z].Store(idx * 4, key << 13 | idx);
}
