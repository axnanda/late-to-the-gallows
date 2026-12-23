// The air: S. Hillaire 2020; constants from his published code (MIT, Copyright (c) 2020 Epic Games, Inc.). The same as src/sky/air.cpp. Kilometres.
#ifndef SKY_AIR_HLSLI
#define SKY_AIR_HLSLI
#include "ambient.hlsli"
static const float BOTTOM = 6360, TOP = 6460, EYE = 6360.35; static const float3 RAY = float3(.0066, .0136, .0308), OZONE = float3(.0022, .0019, .0001); static const float MIE_S = .003996, MIE_E = .00444;
float toSphere(float r, float mu, float R) { float d = r * r * (mu * mu - 1) + R * R; if (d < 0) return -1; d = sqrt(d); float a = -r * mu - d, b = -r * mu + d; return a > 0 ? a : b > 0 ? b : -1; }
float toTop(float r, float mu) { return max(0, -r * mu + sqrt(max(0, r * r * (mu * mu - 1) + TOP * TOP))); }
float3 through(uint t, float r, float mu) { if (toSphere(r, mu, BOTTOM) > 0) return 0; float H = sqrt(TOP * TOP - BOTTOM * BOTTOM), rho = sqrt(max(0, r * r - BOTTOM * BOTTOM)), d = toTop(r, mu), lo = TOP - r, hi = rho + H; float2 uv = float2((d - lo) / (hi - lo), rho / H); return T2[t].SampleLevel(sClamp, (uv * float2(255, 63) + .5) / float2(256, 64), 0).rgb; }
float3 manyAt(uint t, float r, float mu) { float2 uv = float2(mu * .5 + .5, (r - BOTTOM) / (TOP - BOTTOM)); return T2[t].SampleLevel(sClamp, (saturate(uv) * 31 + .5) / 32, 0).rgb; }
float phaseRay(float c) { return 3 / (16 * PI) * (1 + c * c); } float phaseMie(float c) { return 3 / (8 * PI) * (1 - .64) / 2.64 * (1 + c * c) / pow(max(1.64 - 1.6 * c, 1e-3), 1.5); }
#endif
