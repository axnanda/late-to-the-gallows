// How the eye, or the camera, gets used to the light: reads the counters, remembers, and says what the picture must be multiplied with. Into the light in .4 s; into the dark the pupil gives 1.2 stops in a second and a half, the rest takes ten seconds.
// A dark place stays darker in the picture than a bright one (curve below), as one sees it. The brightest parts pull it down, so windows and sky are not blown without reason.
#include "post.hlsli"
cbuffer K : register(b0) { uint oBuf; };
float wish(float s) { // stops below middle grey at which a place of mean light 2^s nits is shown: a third of a stop by day (a print, not a screen turned up), a stop less in the evening, 2 stops less by moonlight
    return s > 8 ? -.3 : s > 0 ? -.3 - .7 * (8 - s) / 8 : -1.0 - 1.0 * saturate(-s / 9); }
[RootSignature(ROOT)][numthreads(1, 1, 1)] void main() { RWByteAddressBuffer B = WB[oBuf]; uint n[BINS], all_ = 0; uint i; for (i = 0; i < BINS; i++) { n[i] = B.Load(HISTO + i * 4); all_ += n[i]; }
    float lo = all_ * meter.x, hi = all_ * meter.y, top = all_ * .975, run = 0, s = 0, w = 0, q = 0, high = LOW; for (i = 0; i < BINS; i++) { float a = run, b = run + n[i], t = LOW + (i + .5) * STOPS / BINS, k = max(0, min(b, hi) - max(a, lo)); s += k * t; q += k * t * t; w += k; if (a < top) high = t; run = b; }
    float mean = w > 0 ? s / w : 0, wide = w > 0 ? sqrt(max(q / w - mean * mean, 0)) * 2.4 : 0; float goal = log2(.18) - mean + wish(mean) + eye.x;
    { float peak = high + goal, room = 2.1; if (peak > room) goal -= min((peak - room) * .5, 1.4); }                                                 // the brightest fortieth of the picture: more than 2.1 stops over 1 costs half of what is too much
    goal = clamp(goal, -18, 9.5); bool fresh = expo.w > .5 || B.Load(EYE_OK) != 1; float now = asfloat(B.Load(EYE_NOW)), slow = asfloat(B.Load(EYE_SLOW)), v = asfloat(B.Load(EYE_SPEED)), hunt = asfloat(B.Load(EYE_HUNT)), dt = expo.z; if (!(abs(now) < 40) || !(abs(slow) < 40)) fresh = true;
    if (fresh) { now = slow = goal; v = 0; hunt = 1; }
    else if (eye.y > .5) { float off = goal - now; bool on = hunt > 1.5 ? !(abs(off) < .06 && abs(v) < .2) : abs(off) > .35; if (on) v += (46 * off - 7 * v) * dt; else v *= exp(-9 * dt); v = clamp(v, -3.4, 3.4); now += v * dt; slow = now; hunt = on ? 2 : 1; }   // a camera waits until it is a third of a stop wrong, then runs there and a little too far
    else { float fast = now - slow; slow += (goal - slow) * (1 - exp(-dt * (goal < slow ? 2.5 : .10 * eye.z))); float g = clamp(goal - slow, 0, 1.2); fast += (g - fast) * (1 - exp(-dt * (g < fast ? 2.5 : .67))); now = slow + fast; }
    B.Store<float>(EYE_NOW, now); B.Store<float>(EYE_SLOW, slow); B.Store<float>(EYE_MEAN, mean); B.Store<float>(EYE_WIDE, wide); B.Store<float>(EYE_SPEED, v); B.Store<float>(EYE_HUNT, hunt); B.Store<float>(EYE_HIGH, high); B.Store(EYE_OK, 1);
    B.Store(EYE_LAST_BLEACH, B.Load(EYE_BLEACH)); B.Store(EYE_LAST_SMOKE, B.Load(EYE_SMOKE)); B.Store(EYE_BLEACH, 0); B.Store(EYE_SMOKE, 0); for (i = 0; i < BINS; i += 4) B.Store4(HISTO + i * 4, 0); }
