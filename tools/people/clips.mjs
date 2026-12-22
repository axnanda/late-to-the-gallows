// Step 3. Turns the raw clip dumps into one small pack (clips.json + clips.bin): 22 body bones, rotations
// stored as change from the bind pose relative to the parent bone, facing -Z, metres, root travel removed.
// Usage: node clips.mjs <raw dir> <out dir>
import fs from 'fs'; import path from 'path';
const [,, RAW, OUT] = process.argv;
export const BONES = ['pelvis', 'spine', 'spine1', 'spine2', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR', 'thighL', 'calfL', 'footL', 'toeL', 'thighR', 'calfR', 'footR', 'toeR'];
const RB = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0'].map(x => 'Bip01_' + x);

const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20], N = 22;
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = q => [-q[0], -q[1], -q[2], q[3]], norm = q => { const l = Math.hypot(...q); return q.map(x => x / l); };
const rot = (q, v) => { const r = mul(mul(q, [...v, 0]), inv(q)); return [r[0], r[1], r[2]]; };
const arc = (a, b) => { const la = Math.hypot(...a), lb = Math.hypot(...b); a = a.map(x => x / la); b = b.map(x => x / lb); return norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]]); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function raw(f) { const b = fs.readFileSync(f), n = b.readUInt32LE(0), h = JSON.parse(b.slice(4, 4 + n)), r = { h }; for (const [k, [t, o, c]] of Object.entries(h.arrays)) { const s = 4 + n + o, C = globalThis[t]; r[k] = new C(b.buffer.slice(b.byteOffset + s, b.byteOffset + s + c * C.BYTES_PER_ELEMENT)); } return r; }

const av = raw(path.join(RAW, 'Delivery_Male_01.raw')), B = RB.map(n => av.h.bones.find(b => b.name === n)); B[0] = B[0] || { bind: [0, 89.52, 0], q: null };
// the pelvis is not always a skinned bone; take its bind from the node
const bindQ = RB.map((n, i) => B[i].nq), bindP = RB.map((n, i) => B[i].node);
const HIP = bindP[0][1] / 100;
const out = {}, chunks = []; let off = 0; const debug = {};
// D: per frame world rotation change per bone; P: pelvis position in metres
function emit(name, D, P, fps, o = {}) {
  let F = D.length, travel = [P[F - 1][0] - P[0][0], P[F - 1][2] - P[0][2]]; if (!o.travel) travel = [0, 0];
  if (o.loop) F--; // the last frame repeats the first
  let start = 0; const foot = (f, s) => { const c = 14 + s * 4; let p = P[f].slice(); for (const k of [c, c + 1, c + 2, c + 3]) { const pa = PAR[k], d = sub(bindP[k], bindP[pa]).map(x => x / 100); const r = rot(D[f][pa], d); p = [p[0] + r[0], p[1] + r[1], p[2] + r[2]]; } return p; };
  const con = [[], []]; if (o.loop && Math.hypot(...travel) > .1) { // start on the left foot's landing, list the time each foot is planted
    const T = [0, 1].map(s => [...Array(F)].map((_, f) => foot(f, s))), low = T.map(t => Math.min(...t.map(p => p[1])));
    // planted = toe near its lowest and moving slowly over the ground
    const pl = T.map((t, s) => t.map((p, f) => { const a = t[(f + F - 1) % F], b = t[(f + 1) % F], w = f === 0 || f === F - 1 ? 0 : 1; const v = w ? Math.hypot(b[0] - a[0], b[2] - a[2]) * fps / 2 : 0; return p[1] - low[s] < .035 && (!w || v < Math.hypot(...travel) / (F / fps) * .35); }));
    for (let f = 0; f < F; f++) if (pl[0][f] && !pl[0][(f + F - 1) % F]) { start = f; break; }
    for (const s of [0, 1]) con[s] = [...Array(F)].map((_, f) => pl[s][(f + start) % F] ? 1 : 0).join('');
  }
  const q = new Int16Array(F * N * 4), p = new Float32Array(F * 3);
  for (let f = 0; f < F; f++) { const g = (f + start) % F, w = P[g]; for (let i = 0; i < N; i++) { let l = PAR[i] < 0 ? D[g][i] : mul(inv(D[g][PAR[i]]), D[g][i]); l = [-l[0], l[1], -l[2], l[3]]; if (f) { const b = (f * N - N + i) * 4; if (l[0] * q[b] + l[1] * q[b + 1] + l[2] * q[b + 2] + l[3] * q[b + 3] < 0) l = l.map(x => -x); } else if (l[3] < 0) l = l.map(x => -x); for (let k = 0; k < 4; k++) q[(f * N + i) * 4 + k] = Math.round(l[k] * 32767); }
    const t = g / F; p[f * 3] = -(w[0] - (P[0][0] + travel[0] * t)); p[f * 3 + 1] = w[1]; p[f * 3 + 2] = -(w[2] - (P[0][2] + travel[1] * t)); }
  if (o.loop) { let mx = 0, mz = 0; for (let f = 0; f < F; f++) { mx += p[f * 3] / F; mz += p[f * 3 + 2] / F; } if (!o.keepZ) for (let f = 0; f < F; f++) { p[f * 3] -= mx; p[f * 3 + 2] -= mz; } }
  const bq = Buffer.from(q.buffer), bp = Buffer.from(p.buffer); out[name] = { fps, frames: F, loop: !!o.loop, dist: +Math.hypot(...travel).toFixed(4), speed: +(Math.hypot(...travel) / (F / fps)).toFixed(3), q: off, p: off + bq.length, con }; chunks.push(bq, bp); off += bq.length + bp.length;
  console.log(name, F, 'frames', (F / fps).toFixed(2) + 's', out[name].speed, 'm/s', 'pelvis', p[1].toFixed(2), con);
}
function rocket(file, name, o = {}) {
  const a = raw(path.join(RAW, file + '.anim')), ix = RB.map(n => a.h.names.indexOf(n)), M = a.h.names.length, step = o.step || 1, D = [], P = [], to = Math.min(a.h.frames, o.to || 1e9);
  for (let f = o.from || 0; f < to; f += step) { D.push(ix.map((k, i) => norm(mul([...a.q.slice((f * M + k) * 4, (f * M + k) * 4 + 4)], inv(bindQ[i]))))); P.push([...a.p.slice((f * M + ix[0]) * 3, (f * M + ix[0]) * 3 + 3)].map(x => x / 100)); }
  emit(name, D, P, 30 / step, o);
}
rocket('m_walk_slow_01', 'walk0', { loop: 1, travel: 1 }); rocket('m_walk_neutral', 'walk1', { loop: 1, travel: 1 }); rocket('m_walk_fast_02', 'walk2', { loop: 1, travel: 1 });
rocket('m_run_slow_01', 'run0', { loop: 1, travel: 1 }); rocket('m_run_neutral', 'run1', { loop: 1, travel: 1 }); rocket('m_run_fast_01', 'run2', { loop: 1, travel: 1 });
rocket('m_walk_bruised', 'hurt', { loop: 1, travel: 1 });
rocket('m_idle_neutral_02', 'idle2', { loop: 1, step: 3 });
fs.writeFileSync(path.join(OUT, 'clips.json'), JSON.stringify({ bones: BONES, parents: PAR, hip: HIP, clips: out })); fs.writeFileSync(path.join(OUT, 'clips.bin'), Buffer.concat(chunks)); console.log('bytes', off);
