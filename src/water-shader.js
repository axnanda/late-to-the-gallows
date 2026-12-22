// Water of brooks, pond, bog and puddles. An ordinary lit material (so sun, shadow, lamps and the wood's own darkness come for free);
// what lies under the surface is read from the picture drawn so far, bent by the ripples and stained brown by the peat.
export const WATER_PARS_V = `
attribute vec4 aF; attribute vec4 aW; varying vec3 vWp; varying vec4 vF; varying vec4 vW4; varying float vMud; uniform float uT; uniform vec4 uSurge; uniform float uDrop;
`;
export const WATER_V = `
vec3 transformed = position; vF = aF; vW4 = aW;                                            // aF: across m, along m, speed, white; aW: flow x, flow z, half width, kind (0 brook, 1 still)
vMud = 0.;
{ if (aW.w < .5) { float front = smoothstep(uSurge.x + 3., uSurge.x - 6., aF.y) * uSurge.z, on = uSurge.y * front; if (aW.w > .2) { on = max(on, uSurge.w * .4 * front); transformed.y -= (1. - on) * .9; } transformed.y += on * (.42 + .10 * sin(aF.y * 1.3 - uT * 7.) + .05 * sin(aF.y * 3.1 + aF.x * 2. - uT * 11.)); vMud = on; vF.w = max(vF.w, on * .72); vF.z += on * 2.2; float f = aF.w * .035; transformed.y += f * (sin(aF.y * 9. - uT * 13. + aF.x * 4.) + sin(aF.x * 11. + uT * 9.)); } else transformed.y -= uDrop * step(1.5, aW.w); }
vWp = (modelMatrix * vec4(transformed, 1.)).xyz;
`;
export const WATER_PARS_F = `
varying vec3 vWp; varying vec4 vF; varying vec4 vW4; varying float vMud; uniform float uT, uRain, uStrong, uFrz; uniform sampler2D uWave, uScene, uNoise; uniform highp sampler2D uDepth; uniform vec2 uSize; uniform mat4 uProj, uViewM; uniform vec4 uRing[12];
vec3 wN, wUnder; float wFoam = 0., wEdge = 1., wRough = .06, wHit = 0.; vec3 wHitC = vec3(0.);
float viewZ(float d) {
#ifdef WREV
  return -uProj[3][2] / (d + uProj[2][2]);
#else
  return -uProj[3][2] / (d * 2. - 1. + uProj[2][2]);
#endif
}
float zAt(vec2 uv) { return viewZ(texelFetch(uDepth, ivec2(clamp(uv, vec2(0.), vec2(.9999)) * uSize), 0).r); }
// ripples carried along: two copies that take turns, so they never stretch (flow map)
vec4 carried(vec2 p, vec2 v, float tile, float beat) { float a = fract(uT / beat), b = fract(uT / beat + .5); vec2 u = p / tile; vec4 x = texture(uWave, u - v * a * beat / tile + .13), y = texture(uWave, u - v * b * beat / tile + .61); return mix(x, y, abs(a * 2. - 1.)); }
`;
export const WATER_F = `
{
  vec3 P = vWp, V = normalize(cameraPosition - P); float D = distance(cameraPosition, P), still = step(.5, vW4.w), sp = vF.z, white = vF.w; vec2 fl = vW4.xy;
  if (vMud > .01) { float m1 = texture(uNoise, vec2(vF.x * .23, vF.y * .06 - uT * .16)).g, m2 = texture(uNoise, vec2(vF.x * .7 + .3, vF.y * .19 - uT * .42)).b; white *= mix(1., clamp((m1 * .65 + m2 * .55 - .42) * 3.2, .12, 1.15), vMud); }     // the flood is brown, with rags of foam
  vec2 q = mix(vF.xy, P.xz, still), v = mix(vec2(0., sp), fl * sp + uWindF.xy * .05, still);
  float fine = smoothstep(38., 8., D), chop = mix(clamp(.07 + sp * .25, 0., .8), (.05 + .26 * uWindF.z * smoothstep(.38, .68, texture(uNoise, P.xz / 61. + uT * .006).r * .6 + texture(uNoise, P.xz / 17. - uT * .011).g * .4)) * step(1.5, vW4.w) + .035 + .05 * uWindF.z, still);     // the bog lies still between its sedges, the pond has cat's-paws
  vec4 a = carried(q * vec2(1., mix(.72, 1., still)), v, mix(.62, 1.3, still), 1.7), b = still > .5 ? carried(mat2(.80, .60, -.60, .80) * q * .83 + 3.7, mat2(.80, .60, -.60, .80) * v * 1.07, 4.7, 2.9) : carried(q.yx * .83 + 3.7, v.yx * 1.07, 1.9, 2.9); vec2 n = (a.rg - .5) * 1.5 * mix(.25, 1., fine) + (b.rg - .5) * 1.5; n *= chop * 1.25 * mix(1., mix(.30, 1., smoothstep(130., 18., D)) * (.55 + .9 * texture(uNoise, P.xz / 9.7 + .4).r), still);        // far off the picture's own repeat would show
  vec2 along = normalize(fl + 1e-4), acr = vec2(-along.y, along.x); n = mix(acr * n.x + along * n.y, n, still);
  // rings of feet, drops and things that fell in
  float ring = 0.; for (int i = 0; i < 12; i++) { vec4 r = uRing[i]; float t = uT - r.z; if (t < 0. || t > 4. || r.w <= 0.) continue; vec2 e = P.xz - r.xy; float d = length(e), c = t * .62, w = d - c, k = r.w * exp(-t * 1.15) * exp(-w * w * mix(90., 22., clamp(t / 2., 0., 1.))) * smoothstep(0., .12, d + .06); float s = cos(w * 42.) * k; n += e / max(d, .02) * s * .55; ring += abs(s); }
  if (uRain > .01 && D < 26.) { vec2 g = P.xz * 5.5; for (int i = 0; i < 2; i++) { vec2 c = floor(g), f = fract(g) - .5; float h = fract(sin(dot(c + float(i) * 17., vec2(12.9898, 78.233))) * 43758.5453), t = fract(uT * (.7 + h * .5) + h), d = length(f - (vec2(fract(h * 71.), fract(h * 193.)) - .5) * .4), w = d - t * .5; n += normalize(f + 1e-4) * cos(w * 60.) * exp(-w * w * 500.) * (1. - t) * step(h, uRain) * .8; g = g * 1.37 + 5.3; } }
  vec3 up = normalize(vWnG); wN = normalize(up + vec3(n.x, 0., n.y)); if (dot(wN, V) < .02) wN = normalize(wN + V * (.03 - dot(wN, V)));
  // under the surface
  vec2 uv = gl_FragCoord.xy / uSize; float z0 = -vViewPosition.z, zs = zAt(uv), thick = max(z0 - zs, 0.), slant = 1. / max(dot(V, uViewDir), .2); vec2 bendUv = (uViewM * vec4(wN - up, 0.)).xy * vec2(uProj[0][0], uProj[1][1]) * min(thick, .9) * .14 / max(-z0, .3); vec2 u2 = clamp(uv + bendUv, vec2(.001), vec2(.999)); float z2 = zAt(u2); if (z2 > z0 - .01) { u2 = uv; z2 = zs; } float path = max(z0 - z2, 0.) * slant; vec3 bed = texture(uScene, u2).rgb;
  float deep = path; vec3 clear = exp(-deep * (vec3(1.05, 1.75, 3.7) + vMud * vec3(9., 10., 12.))); vec3 stain = mix(vec3(.030, .0185, .0075), vec3(.062, .041, .022), vMud);
  float lap = (texture(uNoise, P.xz / 2.3).g - .5) * .05 + (texture(uNoise, P.xz / .71).b - .5) * .03; wEdge = smoothstep(.0, .03, thick * slant * max(V.y, .15) + lap * smoothstep(.14, .02, thick * slant * max(V.y, .15)) - .012);
  // foam: where the water breaks, torn into threads and carried off; a rim of bubbles where it touches stone
  float thin = thick * slant * max(V.y, .15), rim = smoothstep(.055, .012, thin) * smoothstep(.15, .7, sp) * .5, wm = max(white, rim), steep = smoothstep(.03, .30, 1. - up.y);
  if (wm > .01) { // falling water hangs in threads with dark glass between them; where it lands it boils
    vec2 g1 = mix(vec2(2.1, .75), vec2(3.4, .24), steep), g2 = mix(vec2(1.3, .5), vec2(1.7, .16), steep); vec2 vv = v * (1. + steep * 1.6);
    vec4 f1 = carried(q * g1, vv * g1, .55, .9), f2 = carried(q * g2 + 1.7, vv * g2, 1.1, 1.5); float t = f1.b * .6 + f2.b * .55 + (texture(uWave, q * mix(vec2(6.), vec2(9., 1.1), steep) - vv * uT * vec2(0., mix(6., 1.1, steep))).b - .5) * .30 * fine;
    float hang = smoothstep(.36, .70, texture(uNoise, vec2(q.x * .41, q.y * .03 + .3)).g * .7 + texture(uNoise, vec2(q.x * 1.7, q.y * .11)).b * .3), lace = texture(uWave, q * vec2(14., 3.2) - vec2(0., uT * 3.1)).b * .5 + texture(uWave, q.yx * vec2(5.3, 23.) - vec2(uT * 4.3, 0.)).g * .5;     // the curtain is torn: wide dark gaps, thin threads, beads
    float k = wm * mix(1., .34 + .56 * hang, steep); wFoam = clamp(smoothstep(1.06 - k * .92, 1.36 - k * .62 + steep * .18, t + k * .20 + (lace - .5) * steep * .55 * fine) * smoothstep(0., .12, wm), 0., 1.) * mix(.6, 1., fine) * mix(1., .78, steep); }
  if (still > .5) { float sc = texture(uNoise, P.xz / 7.3 + uT * .003).g * .6 + texture(uNoise, P.xz / 1.9).b * .4; wFoam = max(wFoam, smoothstep(.05, .02, thin) * smoothstep(.62, .75, sc) * .35); }
  vec3 foamC = mix(vec3(.50, .45, .36), mix(vec3(.66, .65, .61), vec3(.50, .43, .33), vMud), wFoam) * (.72 + .40 * a.b);
  wRough = mix(mix(.045, .16, smoothstep(6., 70., D) * (.4 + chop)), .75, wFoam); diffuseColor.rgb = mix(stain * (1. - clear.g) * 1.6, foamC, wFoam); wUnder = bed * clear * (1. - wFoam * .92);
#if SSR_STEPS
  { vec3 Rr = reflect(-V, normalize(mix(wN, up, .35))); vec3 r = (uViewM * vec4(Rr, 0.)).xyz, p = -vViewPosition; if (r.z < .25) { float len = .25, prev = 0., j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); float t = .08 + .25 * j; for (int i = 0; i < SSR_STEPS; i++) { vec3 s = p + r * t; if (s.z > -.05) break; vec4 c = uProj * vec4(s, 1.); vec2 w = c.xy / c.w * .5 + .5; if (w.x < 0. || w.x > 1. || w.y < 0. || w.y > 1.) break; float zz = zAt(w), dz = zz - s.z; if (dz > .0 && dz < max(.35, t * mix(.30, .55, still))) { float lo = prev, hi = t; for (int k = 0; k < 4; k++) { float m = (lo + hi) * .5; vec3 s2 = p + r * m; vec4 c2 = uProj * vec4(s2, 1.); vec2 w2 = c2.xy / c2.w * .5 + .5; if (zAt(w2) > s2.z) { hi = m; w = w2; } else lo = m; } vec2 e = smoothstep(vec2(0.), vec2(.08), w) * smoothstep(vec2(1.), vec2(.92), w); wHit = e.x * e.y; wHitC = min(texture(uScene, w).rgb, vec3(6.)); break; } prev = t; t = t * mix(1.32, 1.60, still) + .10; }                        // a pond mirrors its far shore, a brook the stones beside it
    } }
#endif
}
`;
