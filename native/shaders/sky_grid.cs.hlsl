// The light grid: how much sky a place sees and from where, how much sun comes through, and one bounce of ground, bark, boards and leaves. 14 directions are marched through a box model of wood and buildings that the
// processor fills (src/sky/sky_grid.cpp). Two grids: NEAR 64 x 16 x 64 m round the player, cells of half a metre; FAR the whole 2 km, cells of 8 x 4 x 8 m, 64 m up from the ground (its rows follow the land).
// Near: 1/16 a picture into a hidden copy that is then swapped in: 32,768 cells x 14 x 22 reads. Far: 4 of 256 slices a picture: 16,384 cells x 14 x 14 reads.
#include "ambient.hlsli"
cbuffer K : register(b0) { uint toOpen, toLight, first /* slice */, isNear; uint3 n; uint toFrom /* near: where the bounce comes from */; float4 box /* corner of the near model, 1 / size of it in x */; };
struct Air { float ext; float3 color; };
Air mediumAt(SkyInfo s, float3 p) {
    Air a; a.ext = 0; a.color = .15; float2 l = lowLand(s, p.xz); float h = p.y - l.x; float4 m = 0;
    if (s.tab4.x) { float3 q = (p - box.xyz) * box.w * float3(1, 4, 1); if (all(q > .004) && all(q < .996)) { m = T3[s.tab4.x].SampleLevel(sPoint, q, 0) /* no blending: thin walls must stay whole */; a.ext = m.a >= .9 ? 8 : m.a * m.a * 2; a.color = m.rgb * m.rgb; return a; } }
    if (h < 0) { a.ext = 8; a.color = float3(.135, .108, .075); return a; }
    if (s.tab4.y && h < 64) { m = T3[s.tab4.y].SampleLevel(sClamp, float3((p.x + 1024) / 2048, h / 64, (p.z + 1024) / 2048), 0); a.ext = m.a * m.a * 2; a.color = m.rgb * m.rgb; } return a;
}
static const float3 DIRS[14] = { float3(0, 1, 0), float3(1, .05, 0), float3(-1, .05, 0), float3(0, .05, 1), float3(0, .05, -1), float3(0, -1, 0), float3(.577, .577, .577), float3(-.577, .577, .577), float3(.577, .577, -.577), float3(-.577, .577, -.577), float3(.577, -.577, .577), float3(-.577, -.577, .577), float3(.577, -.577, -.577), float3(-.577, -.577, -.577) };
// What stands and is met: its own colour (paint), the sun if the sun maps say so, sky and bounce out of the grid that is shown now: a patch of sun on the floor lights the boards above it
float3 wall(SkyInfo s, float3 q, float3 d, float3 color) { float3 c = floor(q * 2), b = (q * 2 - c - .5) * -sign(noNull(d)), w = abs(d) * .3 + b; uint a = w.x > w.y ? (w.x > w.z ? 0 : 2) : (w.y > w.z ? 1 : 2); if (abs(d[a]) < .05) a = abs(d.x) > .5 ? 0 : abs(d.y) > .5 ? 1 : 2; float3 n = 0; n[a] = -sign(d[a]); float3 at = (c + .5 + n * .52) * .5; return glowOf(s, at, n, paintOf(q, a * 2 + (n[a] < 0), color)); }
float march(SkyInfo s, float3 p, float3 d, bool sun, inout float3 L, float3 onIt) {
    float T = 1, t = isNear ? .3 : 1.5, dt = isNear ? .5 : 3; uint steps = isNear ? 22 : 14; for (uint i = 0; i < steps && T > .02; i++) { float3 q = p + d * (t + dt * .5); if (q.y > p.y + 110) break; Air a = mediumAt(s, q); float st = exp(-a.ext * dt); if (!sun) L += T * (1 - st) * (isNear && a.ext >= 8 && s.gridOn.y > 0 ? wall(s, q, d, a.color) : a.color * onIt); T *= st; t += dt; if (!isNear || i > 14) dt *= isNear ? 1.6 : 1.28; }
    return T;
}
[RootSignature(ROOT)][numthreads(8, 4, 4)] void main(uint3 id : SV_DispatchThreadID) {
    SkyInfo s = skyInfo(); uint3 c = uint3(id.xy, id.z + first); if (c.z >= n.z) return; float3 p; if (isNear) p = box.xyz + (c + .5) / n * float3(1, .25, 1) / box.w; else { p.xz = -1024 + (c.xz + .5) / n.xz * 2048; p.y = lowLand(s, p.xz).x + max((c.y + .5) / n.y * 64, 1.2); }
    float ground = lowLand(s, p.xz).x; torchesToo = false; if (isNear && p.y < ground - 2 && s.tab4.x && T3[s.tab4.x].SampleLevel(sPoint, (p - box.xyz) * box.w * float3(1, 4, 1), 0).a > .9) { W3[toOpen][c] = 0; W3[toLight][c] = 0; W3[toFrom][c] = 0; return; }   // in the middle of the earth
    float3 none = 0; float pass = march(s, p, normalize(sun.xyz + float3(0, .02, 0)), true, none, 0);
    float3 up = shLight(s, float3(0, 1, 0)), onIt;
    { float share = pass; float3 again = 0; if (isNear && s.gridOn.y > 0) { float4 wide = T3[s.tab3.w].SampleLevel(sClamp, float3((p.x + 1024) / 2048, max(p.y - ground, 2) / 64, (p.z + 1024) / 2048), 0); share = lerp(pass, wide.w, .6); again = wide.rgb * 1.2; } else share = lerp(pass, .45, .4);
      onIt = (sunColor.rgb * sunColor.w * max(sun.y, .34) * (.72 * share + .06) + up * .5) / PI + again; }   // what falls on the things around: half this cell's own share of sun, half that of ten metres round it (in the shade of one trunk the next one is lit). Leaves and trunks stand at all angles, so a low sun still lights them. again: the second bounce
    if (isNear && p.y < ground - 1.5) onIt = 0;   // halls under the earth: only what the walls themselves send (lamps, an open shaft)
    float3 L = 0, m = 0, from = 0; float v = 0; for (uint i = 0; i < 14; i++) { float3 d = normalize(DIRS[i]); float had = lum(L), T = march(s, p, d, false, L, onIt); from += d * (lum(L) - had); if (i < 5 || (i > 5 && i < 10)) { float w = i > 0 && i < 5 ? .5 : 1; v += T * w; m += T * w * d; } }
    v /= 7; m /= 7; m.y *= .5 / .4871;   // open sky gives v = 1, m = (0, .5, 0)
    W3[toOpen][c] = float4(m, v); W3[toLight][c] = float4(L / 14, pass); if (isNear) W3[toFrom][c] = float4(from / max(lum(L), 1e-9), 0);
}
