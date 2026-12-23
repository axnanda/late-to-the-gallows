// First step of putting pictures together, inner size: for every pixel the motion of the nearest thing among nine (so edges carry their own motion), what was hidden a picture ago, thin bright or dark lines, smoke.
// Ideas: FidelityFX Super Resolution 2 (AMD, MIT): dilation, disocclusion by depth, locks by ridges. Reads: 9 depth, 9 colour, 1 motion, 1 gather. Writes 9 bytes a pixel.
#include "post.hlsli"
cbuffer K : register(b0) { uint oMotion, oNote, oZ; };
[RootSignature(ROOT)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    int2 S = int2(inS.xy), p = int2(id.xy); if (any(p >= S)) return;
    float d0 = 0, near_ = 0, smoke = 0; int2 at = p; float L[9]; int k = 0;
    [unroll] for (int y = -1; y <= 1; y++) [unroll] for (int x = -1; x <= 1; x++, k++) {
        int2 q = clamp(p + int2(x, y), 0, S - 1); float d = T2[tA.y].Load(int3(q, 0)).x; if (d > near_) { near_ = d; at = q; } if (k == 4) d0 = d;
        float4 c = T2[tA.x].Load(int3(q, 0)); L[k] = lum(squash(max(c.rgb, 0))); smoke = max(smoke, c.a * (k == 4 ? 1 : .6)); }
    float2 uv = (p + .5) * inS.zw, clean = uv - jit.xy, m; float4 was = mul(toPrev, float4(toClip(uv), near_, 1));
    if (near_ > 0) m = T2[tA.z].Load(int3(at, 0)).xy; else m = fromClip(was.xy / was.w) - clean;                                            // the sky moves only with the head
    // hidden a picture ago: everything that stood here then was clearly nearer than this
    float2 u0 = clean + m; float z = zOf(near_), gone = any(abs(u0 - .5) > .5) ? 1 : 0;
    { float w = near_ > 0 ? was.w * z : 6e4; float4 g = T2[tC.z].GatherRed(sClamp, inUvPrev(u0 + jit.zw)); float far_ = max(max(g.x, g.y), max(g.z, g.w)); gone = max(gone, smoothstep(.04, .14, 1 - far_ / max(w, .01)) * (near_ > 0 ? 1 : step(far_, 4e4))); }
    // a thin thing: brighter or darker than all that differs from it, and no block of four alike with it in the middle
    float n = L[4], lo = 1e9, hi = 0; uint alike = 16; [unroll] for (k = 0; k < 9; k++) if (k != 4) { if (abs(L[k] - n) < .05 * max(n, .02) + .002) alike |= 1u << k; else { lo = min(lo, L[k]); hi = max(hi, L[k]); } }
    bool ridge = (n > hi || n < lo) && (alike != 16 || n < lo) /* a single bright point is a hole in a crown, not a wire: remembered whole it would stand there as a white pinhole */ && (alike & 27) != 27 && (alike & 54) != 54 && (alike & 216) != 216 && (alike & 432) != 432; float strong = ridge ? saturate((n > hi ? n - hi : lo - n) * 24) : 0;
    W2[oMotion][p] = float4(m, 0, 0); W2[oNote][p] = float4(gone, saturate(smoke) * up.w, strong, 0); W2[oZ][p] = min(z, 6e4); }
