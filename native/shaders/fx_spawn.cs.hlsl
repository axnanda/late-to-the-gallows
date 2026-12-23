// Births: one dispatch per burst. The places in the pool are given out by the processor (a ring), so no counters and no locks.
#include "fx.hlsli"
cbuffer K : register(b0) { uint emit; };
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 id : SV_DispatchThreadID) {
    ByteAddressBuffer e = BB[fxBuf2.w]; uint a = fxAt.y + emit * 112; uint4 h = e.Load4(a); if (id.x >= h.y) return; float4 r1 = asfloat(e.Load4(a + 16)), r2 = asfloat(e.Load4(a + 32)), r3 = asfloat(e.Load4(a + 48)), tint = asfloat(e.Load4(a + 64)), r5 = asfloat(e.Load4(a + 80)), r6 = asfloat(e.Load4(a + 96));
    Look l = lookAt(h.z); uint s = hash(h.w + id.x * 7919u); P p; float3 dir = r2.xyz, rnd = onSphere(s), rnd2 = onSphere(s ^ 0x51ed27u); float u = h01(s ^ 0x1234567u), u2 = h01(s ^ 0x7654321u), u3 = h01(s ^ 0xabcdefu);
    float3 d; if (l.flags & F_FLAT) { float an = (id.x + u) / h.y * 6.2831853; float3 t, b; float sg = dir.z >= 0 ? 1 : -1, q = -1 / (sg + dir.z), c = dir.x * dir.y * q; t = float3(1 + sg * dir.x * dir.x * q, sg * c, -sg * dir.x); b = float3(c, sg + dir.y * dir.y * q, -dir.y); d = normalize(t * cos(an) + b * sin(an) + dir * l.spread * u2); } else d = normalize(dir + rnd * l.spread * (l.spread > 1.5 ? 1 : u3) + 1e-4);
    p.p = r1.xyz + rnd2 * r1.w * pow(u2, .333) * l.jitter + r6.xyz * u; p.v = d * l.speed * r2.w * lerp(1 - l.speedVar, 1 + l.speedVar * .5, u * u) + r3.xyz; p.age = -r5.z - r5.w * u - fxTime.x * .8;  /* it is seen once before it grows older: a flash lives two pictures, at 30 a second it was dead before it was drawn */ p.life = max(.02, l.life * r3.w * (1 + l.lifeVar * (u2 * 2 - 1)));
    p.rot = (l.flags & F_UPRIGHT) ? 0 : u3 * 6.2831853; p.spin = l.spin * (u * 2 - 1); p.size = r5.x * lerp(.75, 1.3, h01(s ^ 0x777u)); p.tint = float4(tint.rgb * lerp(.85, 1.12, u3), tint.a * r5.y); p.look = h.z | (s & 0xffff0000u);
    RWByteAddressBuffer o = WB[fxBuf.x]; uint at = (h.x + id.x) * 64; o.Store4(at, asuint(float4(p.p, p.age))); o.Store4(at + 16, asuint(float4(p.v, p.life))); o.Store4(at + 32, uint4(asuint(p.rot), asuint(p.spin), asuint(p.size), p.look)); o.Store4(at + 48, asuint(p.tint));
}
