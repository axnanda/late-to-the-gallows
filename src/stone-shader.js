// The one material of everything LAND puts on the ground: granite with its lichens and moss, earth, roots, driftwood, sedge.
// Where it meets the forest floor it wears the floor's own leaves, read from the ground's pictures, so nothing looks set down.
// Instance colour carries: r moss 0..1, g tone (.5 = as it is), b height of the water over the foot of the thing, in halves of a metre (0 = dry).
export const SIZES = [1, 1, .8, 1.6, .45, 2, 1, .8];                                     // metres one picture covers: see tools/land/tex.py for the order

const VERT_PARS = `
attribute vec2 aU; attribute vec4 aS; varying vec3 vWp, vWn, vOp, vOn, vTi; varying vec2 vU; varying vec4 vS; varying vec2 vG; flat varying ivec2 vLK;
uniform highp sampler2D uHeight;
float lndH(vec2 p) { p = clamp(p + 1024., 0., 2047.99); ivec2 i = ivec2(p); vec2 f = fract(p); return mix(mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x), f.y); }
`;
const VERT = `
#include <begin_vertex>
{ mat4 im = modelMatrix;
#ifdef USE_INSTANCING
  im = im * instanceMatrix;
#endif
  vec3 sc = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz)); vWp = (im * vec4(position, 1.)).xyz; vWn = normalize(mat3(im) * (normal / (sc * sc))); vOp = position * sc + fract(im[3].xzx * .37) * 7.; vOn = normal; vU = aU; vS = aS / 255.; vLK = ivec2(aS.x + .5, aS.w + .5);
  vTi = vec3(.4, .5, 0.);
#ifdef USE_INSTANCING_COLOR
  vTi = instanceColor;
#endif
  vG.x = vWp.y - lndH(vWp.xz); vG.y = vTi.z > .001 ? vWp.y - im[3].y - vTi.z * 2. : 9.; }
`;
const FRAG_PARS = `
varying vec3 vWp, vWn, vOp, vOn, vTi; varying vec2 vU; varying vec4 vS; varying vec2 vG; flat varying ivec2 vLK;
uniform highp sampler2DArray uSt, uSn, uCol, uNrm; uniform sampler2D uNoise; uniform float uWetS;
vec3 sN; float sR = .9, sA = 1., sSun = 1., sW = 0.;
vec3 bend(vec3 N, vec3 p1, vec3 p2, vec2 ux, vec2 uy, vec2 n) { vec3 a = cross(p2, N), b = cross(N, p1), T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y; float k = max(dot(T, T), dot(B, B)); return k < 1e-20 ? vec3(0.) : (T * n.x - B * n.y) / sqrt(k); }
float lum3(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
`;
const FRAG = `
{
  int L = vLK.x, K = vLK.y; vec3 N = normalize(vWn), P = vWp, dpx = dFdx(P), dpy = dFdy(P); if (!gl_FrontFacing) N = -N; float D = distance(cameraPosition, P), near = smoothstep(26., 9., D), ao = vS.y, tone = vS.z * 2. * (.4 + vTi.y * 1.2);
  if (K == 3) { diffuseColor.rgb = vec3(vU, vS.z) * (.55 + .45 * ao); sN = N; sR = .95; sA = ao; }
  else {
    vec4 n1 = texture(uNoise, P.xz / 23. + P.y * .031), n2 = texture(uNoise, (P.xy + P.z * .7) / 3.1 + .3), n3 = texture(uNoise, (P.zy + P.x * .6) / .83 + .7);
    vec3 o = vOp, ox = dFdx(o), oy = dFdy(o), fc = cross(ox, oy); float fl = dot(fc, fc), dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; vec3 a = (fl > 1e-22 ? abs(fc) / sqrt(fl) : abs(vOn)) + (n2.rgb - .5) * .30 + (n3.rgb - .5) * .22 + vec3(dith, -dith, dith * .5) * .10;      // the plane the skin is laid on: the true face's, its seams torn by noise
     int ax = a.x > a.y && a.x > a.z ? 0 : a.y > a.z ? 1 : 2; vec2 q = ax == 0 ? o.zy : ax == 1 ? o.xz : o.xy, qx = ax == 0 ? ox.zy : ax == 1 ? ox.xz : ox.xy, qy = ax == 0 ? oy.zy : ax == 1 ? oy.xz : oy.xy;
    float sizes[8] = float[8](1., 1., .8, 1.6, .45, 2., 1., .8), sz = sizes[L]; bool own = L < 2 || K != 0; vec2 uv = own ? vU / sz : q / sz, ux = own ? dFdx(vU / sz) : qx / sz, uy = own ? dFdy(vU / sz) : qy / sz;       // stones that were stretched to fit read their skin by place, not by their own map
    vec4 c = textureGrad(uSt, vec3(uv, float(L)), ux, uy); vec2 t = textureGrad(uSn, vec3(uv, float(L)), ux, uy).rg * 2. - 1.; vec3 add = bend(N, dpx, dpy, ux, uy, t) * (L < 2 ? .9 : 1.1);
    float moss = 0., rough = .86, cav = c.a; vec3 col = c.rgb;
    if (K == 0) {
      col = mix(vec3(lum3(col)), col, .85);
      // crusts of lichen: pale grey ones everywhere, yellow-green map lichen where light falls
      float up = N.y * .5 + .5, li = smoothstep(.44, .62, n1.g * .55 + n2.r * .45 + (up - .5) * .16); vec2 u3 = q / 1.6 + .31, u5 = q / 2.; vec4 g3 = textureGrad(uSt, vec3(u3, 3.), qx / 1.6, qy / 1.6), g5 = textureGrad(uSt, vec3(u5, 5.), qx / 2., qy / 2.);
      float kind = smoothstep(.40, .60, n1.r + (n3.g - .5) * .2); vec4 g = mix(g5, g3, kind); float m = li * (L < 2 ? .62 : .80); m = clamp(m + (g.a - .5) * .9 * m * (1. - m) * 4., 0., 1.); col = mix(col, g.rgb, m); cav = mix(cav, g.a, m);
      vec2 g3n = textureGrad(uSn, vec3(kind > .5 ? u3 : u5, kind > .5 ? 3. : 5.), kind > .5 ? qx / 1.6 : qx / 2., kind > .5 ? qy / 1.6 : qy / 2.).rg * 2. - 1.; add += bend(N, dpx, dpy, qx, qy, g3n) * m * .8;
      // the grain of the granite itself, at arm's length
      if (near > .01) { vec2 u2 = q / .8; vec4 r = textureGrad(uSt, vec3(u2, 2.), qx / .8, qy / .8); vec2 rn = textureGrad(uSn, vec3(u2, 2.), qx / .8, qy / .8).rg * 2. - 1.; float k = near * (1. - m * .55); col *= mix(vec3(1.), r.rgb / vec3(.223, .217, .202), .88 * k); add += bend(N, dpx, dpy, qx, qy, rn) * 1.0 * k; cav = mix(cav, cav * (.55 + .75 * r.a), .6 * k); col *= 1. + (r.a - .5) * .7 * k; }
      col *= tone * (1.12 + .56 * n1.b); col = mix(col, col * vec3(1.10, .97, .80), smoothstep(.5, .8, n2.b) * .5);                      // a little iron
      // where water runs down after rain black algae live: streaks below every edge
      float st = texture(uNoise, vec2((P.x * .8 + P.z * .6) * .37 + n2.r * .05, P.y * .05 + n1.r * .1)).g * .6 + texture(uNoise, vec2((P.x * .8 + P.z * .6) * 1.9, P.y * .06)).b * .4; col *= mix(vec3(1.), vec3(.40, .41, .42), smoothstep(.50, .70, st) * smoothstep(.75, .25, abs(N.y)) * smoothstep(.40, .62, n1.b) * .62);
      col *= .60;                                                                                    // weathered granite in a wood is no brighter than the bark beside it
    } else if (K == 1) { col *= tone * (.75 + .5 * n2.g); rough = .97; if (near > .01) { vec2 u6 = q / .37 + .5; vec4 r = textureGrad(uSt, vec3(u6, 6.), qx / .37, qy / .37); vec2 rn = textureGrad(uSn, vec3(u6, 6.), qx / .37, qy / .37).rg * 2. - 1.; col *= mix(vec3(1.), r.rgb / .062, .35 * near); add += bend(N, dpx, dpy, qx, qy, rn) * .7 * near; } }
    else if (K == 2) { col *= tone; rough = .95; } else { col = mix(vec3(lum3(col)), col, .30) * tone * 1.55; rough = .85; }
    vec3 Nb = normalize(N + add); float wetS = smoothstep(.16, .0, vG.y + (n3.r - .5) * .14), under = smoothstep(.02, -.10, vG.y);
    // moss: on what looks up and north, in the creases, thick low down; never under fast water
    if (K != 4) { float want = vTi.x * 1.5 * (K == 0 ? 1. : K == 1 ? .55 : .8) + (N.y - .30) * .62 - N.z * .20 + (.62 - ao) * .5 + (n1.b - .5) * 1.1 + (n2.g - .5) * .75 + smoothstep(.5, .0, vG.x) * .12 - .93; moss = smoothstep(.0, .22, want + (n3.b - .5) * .30) * smoothstep(0., .25, vTi.x) * (1. - under);
      if (moss > .004) { vec2 u4 = q / .45; vec4 r = textureGrad(uSt, vec3(u4, 4.), qx / .45, qy / .45); vec2 rn = textureGrad(uSn, vec3(u4, 4.), qx / .45, qy / .45).rg * 2. - 1.; float e = clamp(moss * 1.9 - .45 + (r.a - .5) * 1.1, 0., 1.); e = mix(moss, e, near * .8 + .2); vec3 mc = mix(vec3(lum3(r.rgb)), r.rgb, .80) * mix(vec3(.72, .78, .62), vec3(1.22, 1.08, .74), n1.r) * (.55 + .85 * n2.b) * (.45 + .75 * r.a); col = mix(col * mix(1., .55, moss * (1. - e) * 2. * near), mc, e); Nb = normalize(mix(Nb, normalize(N + bend(N, dpx, dpy, qx, qy, rn) * mix(.45, 1.1, near) + (n3.rgb - .5) * .5), e)); rough = mix(rough, 1., e); cav = mix(cav, .5 + .4 * r.a, e); moss = e; } }
    // leaves: a drift against the foot, more on the uphill side, and a few that lie on the flat tops
    float foot = vG.x - .035 - .16 * n1.g * n1.g * (K == 1 ? .4 : 1.) - .10 * (n2.a > 0. ? n2.g : 0.), dry = 1. - smoothstep(.0, -.2, -vG.y + .0); float lie = max(smoothstep(.05, -.05, foot), smoothstep(.80, .93, N.y) * smoothstep(.50, .74, n2.r * .5 + n1.b * .5 + (1. - ao) * .5) * .95) * (vG.y < 8. ? smoothstep(.0, .1, vG.y) : 1.) * smoothstep(-.35, .15, N.y + .3);
    if (lie > .01) { float ne = smoothstep(.54, .70, texture(uNoise, P.xz / 190.).r + (n2.b - .5) * .25); vec3 wa = abs(N); vec2 w = wa.y > .45 ? P.xz : wa.x > wa.z ? P.zy + P.xx * .3 : P.xy + P.zz * .3, wx = wa.y > .45 ? dpx.xz : wa.x > wa.z ? dpx.zy : dpx.xy, wy = wa.y > .45 ? dpy.xz : wa.x > wa.z ? dpy.zy : dpy.xy; float ly = ne > n3.g ? 1. : 0., kk = 1. / (ly > .5 ? 2. : 1.55); vec4 lc = textureGrad(uCol, vec3(w * kk, ly), wx * kk, wy * kk), ln = textureGrad(uNrm, vec3(w * kk, ly), wx * kk, wy * kk);
      float e = clamp((lie * 1.7 - .7 + (ln.b - .45) * 1.5) * 3., 0., 1.); e = mix(lie, e, smoothstep(40., 12., D)); vec3 lcol = lc.rgb * (.66 + .42 * n1.b) * (.5 + .6 * ln.b); col = mix(col * (1. - .45 * smoothstep(.05, .5, lie) * (1. - e)), lcol, e); Nb = normalize(mix(Nb, normalize(mix(N, vec3(0., 1., 0.), .5) + vec3(ln.r * 2. - 1., 0., 1. - ln.g * 2.) * 1.0), e)); rough = mix(rough, .92, e); cav = mix(cav, .6, e); moss *= 1. - e; }
    // the dark line where rock meets ground, and the brook's own dark skin
    float gap = K == 1 ? 1. : mix(1., .42, smoothstep(.10, -.02, vG.x) * smoothstep(.9, .3, N.y)); ao *= gap;
    float w = max(wetS, uWetS * smoothstep(-.2, .6, N.y)); vec3 slime = vec3(.030, .032, .016); col = mix(col, mix(col * .68, slime * (.6 + cav), under * .65), w); rough = mix(rough, mix(.36 + .22 * n3.g, .62, moss), w * .9); Nb = normalize(mix(Nb, N, w * .12 * (1. - moss)));
    diffuseColor.rgb = clamp(col, 0., .85); sN = Nb; sW = w; sR = rough; sA = ao * mix(1., smoothstep(-.15, .75, cav), .8 * near + .15);
  }
}
`;
// uniforms: { uSt, uSn, uWetS } of the stones and those of the ground (uHeight, uCol, uNrm, uNoise)
export function dress(material, uniforms) {
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', VERT).replace('#include <color_vertex>', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <map_fragment>', FRAG).replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sR;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = material.specularColorBlended = vec3(mix(.032, .022, sW)); material.specularF90 = mix(.45, .30, sW);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(sN, 0.)).xyz);').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= sA; reflectedLight.indirectSpecular *= sA * sA; reflectedLight.directDiffuse *= mix(1., sA, .55); reflectedLight.directSpecular *= sA;');
  };
  material.customProgramCacheKey = () => 'land'; return material;
}
