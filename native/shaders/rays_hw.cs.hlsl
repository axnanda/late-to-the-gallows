// shader model 6_5
// Ray tracing in hardware: the same three questions as in software, asked of the real triangles round the player (src/rhi/accel.cpp keeps them, src/render/rays.cpp gathers them). Leaves and all that is far still come from the box model (tracePart): a ray that meets a wall
// first asks whether a leaf stood in its way. Runs only where the machine says at the start that it can (tier 1.1, shader model 6.5).
//   mode 0  light from around: one ray per pixel of half size, spread like the light arrives        mode 1  mirrors: one ray per pixel of half size, spread by the roughness; nothing on what is rougher than .5
//   mode 2  the sun: one ray per pixel towards a random point of its disc, sharp at the foot, soft far off; the darker of this and the sun maps counts, because leaves are only in the maps
#include "light.hlsli"
#include "mirror.hlsli"
#include "mesh.hlsli"
#define ROOT_RAYS ROOT ", SRV(t0, space=7)"
RaytracingAccelerationStructure solids : register(t0, space7);
cbuffer K : register(b0) { float2 n; uint mode, metres, normal, misc, dst, mask, things /* rows: first geometry, kind (0 thing, 1 trunk, 2 ground, 3 somebody) */, thingsAt, geos /* first corner, material */, geosAt; };
struct Met { float far; float3 at, n, color, glow; };
bool meets(float3 p, float3 d, float most, uint which, out Met m) {
    m = (Met)0; RayDesc r; r.Origin = p; r.Direction = d; r.TMin = .001; r.TMax = most; RayQuery<RAY_FLAG_FORCE_OPAQUE> q; q.TraceRayInline(solids, RAY_FLAG_CULL_BACK_FACING_TRIANGLES /* only the ground has a back */, which, r); q.Proceed(); if (q.CommittedStatus() != COMMITTED_TRIANGLE_HIT) return false;
    m.far = q.CommittedRayT(); m.at = p + d * m.far; uint2 t = BB[things].Load2(thingsAt + q.CommittedInstanceID() * 8); if (t.y == 3) { m.n = -d; m.color = .05; return true; }
    if (t.y == 2) { m.n = float3(0, 1, 0); m.color = paintOf(m.at - float3(0, .1, 0), 2, float3(.135, .108, .075)); return true; }
    uint2 g = BB[geos].Load2(geosAt + (t.x + q.CommittedGeometryIndex()) * 8); uint3 i = BB[mesh.y].Load3((g.x + q.CommittedPrimitiveIndex() * 3) * 4); Vtx a = vertexAt(i.x), b = vertexAt(i.y), c = vertexAt(i.z); float2 w = q.CommittedTriangleBarycentrics(); float3x4 at = q.CommittedObjectToWorld3x4();
    m.n = normalize(mul((float3x3)at, cross(b.p - a.p, c.p - a.p))); if (dot(m.n, d) > 0) m.n = -m.n; if (t.y == 1) { m.color = float3(.11, .095, .08); return true; }
    float2 uv = a.uv * (1 - w.x - w.y) + b.uv * w.x + c.uv * w.y; Mat k = materialAt(g.y); m.color = toLin(rgba8(k.tint).rgb); if (k.color) m.color *= T2[NU(k.color)].SampleLevel(sWrapSoft, uv * k.uvScale, clamp(log2(m.far + 1) + 2, 2, 7)).rgb; if (k.flags & MAT_GLOW) m.glow = m.color * k.glowPower;
    float3 e = abs(m.n); uint ax = e.x > e.y ? (e.x > e.z ? 0 : 2) : (e.y > e.z ? 1 : 2); m.color = paintOf(m.at - m.n * .02, ax * 2 + (m.n[ax] < 0), m.color * (k.flags & 2048 ? .5 : 1)); return true;   // what the eye saw there counts: weather, dirt and paint are made in the pixel shaders of the picture. Not seen yet: the material, and half of it on buildings, whose boards are darker than their pictures
}
float3 lightAlong(float3 p, float3 d, float3 r, out float far) {        // nits exposed
    Met m; float soft; if (meets(p, d, 150, 7, m)) { float3 l = tracePart(p, d, r, 32, m.far, false, soft); far = soft < 0 ? m.far : soft; return soft < 0 ? (glowOf(skyInfo(), m.at, m.n, m.color) + m.glow) * light.x : l; }
    float3 l = tracePart(p, d, r, 20, 1e6, false, soft); far = soft; return l;
}
[RootSignature(ROOT_RAYS)][numthreads(8, 8, 1)] void main(uint3 id : SV_DispatchThreadID) {
    if (any(id.xy >= uint2(n))) return;
    if (mode == 2) {
        float lit = T2[mask][id.xy].x, z = T2[metres].Load(int3(id.xy, 0)).x; if (lit < .02 || z > 120) { W2[dst][id.xy] = lit; return; } float4 g = T2[normal][id.xy]; if (uint(g.a * 3 + .5) == 1) { W2[dst][id.xy] = lit; return; } float3 nn = octDec(g.xy * 2 - 1), p = worldAt((id.xy + .5) * size.zw, lens.x / z);
        float2 u = blue(id.xy).xy; float a = u.x * 2 * PI, k = sqrt(u.y) * sun.w, sn, cs; sincos(a, sn, cs); float3 x = normalize(cross(sun.xyz, abs(sun.y) > .9 ? float3(1, 0, 0) : float3(0, 1, 0))), y = cross(x, sun.xyz); RayDesc r; r.Origin = p + nn * (.05 + z * .0015); r.Direction = normalize(sun.xyz + (x * cs + y * sn) * k); r.TMin = .01; r.TMax = 80;
        RayQuery<RAY_FLAG_FORCE_OPAQUE | RAY_FLAG_ACCEPT_FIRST_HIT_AND_END_SEARCH> q; q.TraceRayInline(solids, RAY_FLAG_NONE, 1, r); q.Proceed(); W2[dst][id.xy] = q.CommittedStatus() == COMMITTED_TRIANGLE_HIT ? 0 : lit; return;
    }
    uint2 at = min(id.xy * 2 + uint2(count.x & 1, count.x >> 1 & 1), uint2(size.xy) - 1); float z = T2[metres].Load(int3(at, 0)).x; if (z > (mode ? 160 : 250)) { W2[dst][id.xy] = 0; return; } float2 uv = (at + .5) * size.zw; float3 p = worldAt(uv, lens.x / z), v = normalize(eye.xyz - p); float4 g = T2[normal][at], r = blue(id.xy); float3 nn = octDec(g.xy * 2 - 1), d; if (uint(g.a * 3 + .5) == 1 && dot(nn, v) < 0) nn = -nn;
    float a = r.y * 2 * PI, sn, cs; sincos(a, sn, cs);
    if (mode == 0) { float y = r.x * 2 - 1, k = sqrt(saturate(1 - y * y)); d = normalize(nn * 1.001 + float3(k * cs, y, k * sn)); }
    else { float4 wm = T2[misc][at]; float rough = max(filmRough(g.z, wm.b, wm.r), .045); if (rough > .5) { W2[dst][id.xy] = 0; return; } float al = rough * rough, c2 = (1 - r.x * .9) / (1 + (al * al - 1) * r.x * .9), s2 = sqrt(saturate(1 - c2)); float3 x = normalize(cross(nn, abs(nn.y) > .9 ? float3(1, 0, 0) : float3(0, 1, 0))), y = cross(x, nn), h = normalize(nn * sqrt(c2) + (x * cs + y * sn) * s2); d = reflect(-v, h); if (dot(d, nn) < .02) d = normalize(d + nn * (.04 - dot(d, nn))); }
    float far = 0, side = 0; float4 m = mode == 1 || z < 90 ? screenHit(p + nn * (.004 + z * .0015), d, r.z, 8, mode ? 4 : clamp(z * .06, .5, 3), far) : 0; float3 L = m.rgb; if (m.a < 1) { float3 w = lightAlong(p + nn * (.02 + z * .0015), d, r.zwx, side); if (mode == 0 && side > 9999) w *= skyGives(); L = lerp(w, L, m.a); far = lerp(side, far, m.a); }
    float b = lum(L); L *= min(1, (mode ? 30 : 10) / max(b, 1e-4)); if (any((asuint(L) & 0x7f800000) == 0x7f800000)) L = 0; W2[dst][id.xy] = float4(L, min(far, 1000));
}
