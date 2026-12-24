// FELL: what blades, bullets and bumpers have taken out of a trunk (src/forest/bite.cpp). The surface stays where it is; behind it the eye's ray goes on into a wedge or a torn hole until it meets wood, or leaves on the far side: then one sees through.
#ifndef FOREST_BITE_HLSLI
#define FOREST_BITE_HLSLI
struct Bite { float3 at; float r; float3 up; float high; float3 mouth; float deep; uint plant; float wide, seed; uint clean; };
Bite biteAt(uint i) { ByteAddressBuffer b = BB[hurt.x]; uint o = hurt.y + i * 64; uint4 x = b.Load4(o), y = b.Load4(o + 16), z = b.Load4(o + 32), w = b.Load4(o + 48); Bite q; q.at = asfloat(x.xyz); q.r = asfloat(x.w); q.up = asfloat(y.xyz); q.high = asfloat(y.w); q.mouth = asfloat(z.xyz); q.deep = asfloat(z.w); q.plant = w.x; q.wide = asfloat(w.y); q.seed = asfloat(w.z); q.clean = w.w; return q; }
uint biteOf(uint plant) { for (uint i = 0; i < min(hurt.z, 96u); i++) if (BB[hurt.x].Load(hurt.y + i * 64 + 48) == plant) return i; return 999; }   // only plants with the flag ask
struct Inside { uint what; /* 0 bark, 1 wood inside, 2 through */ float3 n, c; float occl, rim; };
static const float3 SAP = float3(.56, .425, .255), HEART = float3(.40, .245, .135);
Inside lookInto(uint first, uint plant, float3 p, float3 v) {
    Inside o = (Inside)0; o.occl = 1; float best = 1e9;
    for (uint k = 0; k < 4 && first + k < hurt.z; k++) {
        Bite b = biteAt(first + k); if (b.plant != plant) break; float3 rel = p - b.at, side = cross(b.up, b.mouth); float y = dot(rel, b.up); if (abs(y) > b.high * 2.4 + .1) continue;
        float x = dot(rel, b.mouth), z = dot(rel, side), s = b.r / max(length(float2(x, z)), 1e-3); x *= s; z *= s; float vx = dot(v, b.mouth) * s, vz = dot(v, side) * s, vy = dot(v, b.up);   /* the trunk one sees is not quite as round and thick as the one the numbers know: taken as if it were */
        float a = vx * vx + vz * vz, end = max(-2 * (x * vx + z * vz) / max(a, 1e-6), 0), arc = atan2(z, x) * b.r, t; float3 n;
        if (b.clean) { float x0 = b.r - b.deep, d = x - x0; if (d <= 0 || y > d * .72 || y < -d * .10 - .003) { float gap = d > 0 ? max(y - d * .72, -y - d * .10) : 1; o.rim = max(o.rim, saturate(1 - gap / .012) * .7); continue; }
            float ku = vy - .72 * vx, kd = -vy - .10 * vx, tu = ku > 1e-5 ? (d * .72 - y) / ku : 1e9, td = kd > 1e-5 ? (d * .10 + .003 + y) / kd : 1e9; t = min(tu, td); n = tu < td ? normalize(b.mouth * .72 - b.up) : normalize(b.mouth * .10 + b.up); }
        else { float fang = vnoise(float2(arc * 95 + b.seed * 3.1, 3.5)), lump = vnoise(float2(arc * 34 + b.seed, y * 9 + 40)), hy = b.high * (.62 + .95 * fang * fang), px = min(x - b.r, 0) / b.deep, py = y / hy, pz = z / b.wide, e = px * px + py * py + pz * pz; float edge = .72 + .56 * lump;
            if (e > edge) { o.rim = max(o.rim, saturate(1.35 - (e - edge) * 1.5 - .9 * vnoise(float2(arc * 60, y * 22 + b.seed)))); continue; } float ux = vx / b.deep, uy = vy / hy, uz = vz / b.wide, A = max(ux * ux + uy * uy + uz * uz, 1e-6), B = px * ux + py * uy + pz * uz; t = (-B + sqrt(max(B * B - A * (e - edge), 0))) / A;
            float3 q = float3(px + ux * t, py + uy * t, pz + uz * t); n = -normalize(b.mouth * (q.x / b.deep) + b.up * (q.y / hy) + side * (q.z / b.wide) + b.mouth * 1e-3); }
        if (t >= best) continue; best = t; if (t > end) { o.what = 2; continue; } o.what = 1; float qx = x + vx * t, qz = z + vz * t, qy = y + vy * t, rad = saturate(length(float2(qx, qz)) / b.r), in_ = saturate((b.r - qx) / (2 * b.r));
        float fibre = vnoise(float2(qz * 170 + qx * 60 + b.seed, qy * (b.clean ? 60 : 9))), fine = vnoise(float2(qz * 420 + qx * 300, qy * 26 + b.seed)); float3 c = lerp(HEART, SAP, smoothstep(.25, .75, rad + .16 * (fibre - .5)));
        if (b.clean) c *= (.88 + .16 * sin(rad * b.r * 1300 + 2 * fibre)) * (.86 + .24 * fine); else c *= .50 + .62 * fibre + .30 * fine; c = lerp(c, float3(.075, .055, .042), smoothstep(.93, .97, rad));
        o.c = c; o.n = normalize(n + (side * (fibre - .5) * 1.1 + b.up * (fine - .5) * .35) * (b.clean ? .22 : 1)); o.occl = lerp(.95, b.clean ? .55 : .34, in_) * (b.clean ? 1 : .62 + .38 * fibre); }
    return o; }
#endif
