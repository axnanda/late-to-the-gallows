// Skin, hair and cloth in the light: kind 2 of the g-buffer. What of the three it is stands in thru: 0 .. .35 cloth (how much fuzz stands on it), .5 hair, from .7 on skin (1 = thin: ears, nostrils, fingers).
//   A. Estevez, C. Kulla 2017 (sheen of cloth: fibres that stand up), B. Karis 2016 after S. Marschner 2003 (hair: one mirror on the outside of the strand, one coloured by it), J. Jimenez 2015 (oily and dry part of skin: two widths)
// No reads. Counted sums per light: cloth +22, skin +30, hair 45 in place of 60.
#ifndef LIGHT_PEOPLE_HLSLI
#define LIGHT_PEOPLE_HLSLI
#define P_SKIN .65
#define P_HAIR .4
float fuzzOf(Lit s) { return s.kind == 2 && s.thru < P_HAIR ? saturate(s.thru / .35) : 0; }
float3 fuzzColor(Lit s) { return lerp(s.diff, dot(s.diff, .3333).xxx + .02, .2); }                          // stray fibres are the same wool, a little paler
void readyPeople(inout Lit o, Surf s) {                                                                      // wet cloth is dark and heavy, never a mirror; wet skin shines softly
    float w = s.wet; if (s.thru > P_SKIN) { float g = dot(o.diff, float3(.25, .62, .13)); o.diff = max(lerp(g.xxx, o.diff, 1 + .3 * smoothstep(.04, .11, g)), 0) * (g > .11 ? pow(.11 / g, .75) : 1);   // fair skin in the sun came out as chalk
        o.rough = lerp(s.rough, min(s.rough, .34), w * .8); o.mir = 1; o.f0 = .028; } else { o.rough = lerp(s.rough, min(s.rough, s.thru > P_HAIR ? .42 : .62), w * .7); o.thru *= s.thru > P_HAIR ? 1 : 1 - .75 * w; o.f0 = lerp(.04, s.color, s.metal); o.mir = s.thru > P_HAIR ? .35 : lerp(1, .14, smoothstep(.5, .85, o.rough) * (1 - s.metal)); }
    o.a = max(o.rough * o.rough, .002); o.a2 = o.a * o.a; }
float3 strand(float3 n) { float3 t = float3(0, -1, 0) + n * n.y; t.x += 1e-3; return normalize(t); }          // hair falls: along the head, downwards
float3 lightPeople(Lit s, float3 L, float3 e, float shade) {
    float nl0 = dot(s.n, L), nl = saturate(nl0), lv = dot(L, s.v); float3 r = 0, h = normalize(L + s.v); float nh = saturate(dot(s.n, h)), vh = saturate(dot(s.v, h));
    if (s.thru > P_SKIN) {
        float3 w = float3(.14, .06, .035) * (1 + 1.1 * saturate((s.thru - .8) * 5));   // a finger is narrow: light runs round it further than round a cheek
         r = s.diff * saturate((nl0 + w) / ((1 + w) * (1 + w))) / PI; float thin = saturate((s.thru - .8) / .2); r += s.diff * float3(.85, .16, .05) * (thin * saturate(.25 - nl0) * (.5 + .5 * sq(saturate(-lv))) / PI);
        if (nl > 0) { float b = s.a * .42; r += fres(s.f0, vh) * (nl * (.78 * ggx(s.a2, nh) * visSmith(s.a, nl, s.nv) + .22 * ggx(b * b, nh) * visSmith(b, nl, s.nv))); }
    } else if (s.thru > P_HAIR) {
        float3 t = strand(s.n); float sl = dot(t, L), sv = dot(t, s.v), x = sl + sv, front = saturate(nl0 + .35) / 1.35, cp = saturate(.5 + .5 * dot(normalize(L - t * sl + 1e-4), normalize(s.v - t * sv + 1e-4)));
        float a = s.a, one = exp(-sq(x + .10) / (2 * a * a)) / (2.5066 * a), b = a * 1.9, two = exp(-sq(x - .14) / (2 * b * b)) / (2.5066 * b); float3 dye = saturate(s.diff * 2.2 + .015);
        r = s.diff * saturate((nl0 + .35) / sq(1.35)) / PI + front * (one * .25 * sqrt(cp) * fres(.0465, vh) * .55 + two * .11 * cp * dye);
    } else {
        if (nl > 0) { r = eon(s.diff, sq(s.rough), nl, s.nv, lv) * nl + s.mir * fres(s.f0, vh) * s.comp * (ggx(s.a2, nh) * visSmith(s.a, nl, s.nv) * nl); float f = fuzzOf(s); if (f > 0) r += fuzzColor(s) * (f * .8 * (1 - nh * nh) * (.6366 * nl) / (4 * (nl + s.nv - nl * s.nv) + .05) * 4); }
        float f = fuzzOf(s); if (f > .3) r += s.diff * (f * .10 * saturate(.3 - abs(nl0 + .15)));               // light creeps round the edge through standing fibres
    }
    return min(r, 200) * e * shade; }
float3 aroundPeople(Lit s, float ao, float3 irr) { float f = fuzzOf(s); if (f <= 0) return 0; float g = 1 - s.nv; return fuzzColor(s) * irr * (ao * f * .75 * g * g * g); }
#endif
