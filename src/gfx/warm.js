// Builds every shader and sends every buffer and picture to the graphics chip while the loading screen is up, so that nothing
// stops the game later. Things that are not in the scene yet are handed over with gfx.warm(object).
import * as THREE from 'three';

export function createWarm({ renderer, scene, camera, setup, passes }) {
  const list = [], R = renderer, gl = R.getContext(), out = { done: false, programs: 0, late: [], ms: 0 }, tick = () => new Promise(r => setTimeout(r, 0));
  const drawable = o => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material, each = (o, f) => Array.isArray(o.material) ? o.material.forEach(f) : f(o.material);
  const settle = async (ms = 60000) => { const t0 = performance.now(); let n = 1; while (n && performance.now() - t0 < ms) { n = 0; for (const p of R.info.programs) if (!p.isReady()) n++; if (n) await new Promise(r => setTimeout(r, 15)); } };

  // Shaders of a thing that will appear later (a robot that lands, a wreck): resolves when it can be added without a hitch.
  // Its pictures go over one material a frame.
  const frame = () => new Promise(r => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
  async function prepare(o) { const M = new Set(); o.traverse(m => { if (drawable(m)) each(m, x => M.add(x)); }); for (const m of M) { setup(m); for (const k in m) if (m[k]?.isTexture && !m[k].isRenderTargetTexture && !m[k].isExternalTexture && (m[k].image?.width || m[k].image?.data)) R.initTexture(m[k]); await frame(); } passes.target(() => R.compile(o, camera, scene)); await settle(8000); passes.forget?.(o); return o; }

  // Things that need not be there at the start: later(() => load(...)) runs them one after another once the game is ready.
  // What a job returns (an object, or a list of them) is prepared as above. Resolves with it; first = true jumps the queue.
  const jobs = []; let open = false, busy = false;
  function later(job, { first = false, name = '' } = {}) { return new Promise((ok, no) => { jobs[first ? 'unshift' : 'push']({ job, ok, no, name }); pump(); }); }
  async function pump() { if (!open || busy) return; busy = true; while (jobs.length) { const j = jobs.shift(); try { const r = await j.job(); for (const o of [].concat(r?.scene || r || [])) if (o?.isObject3D) await prepare(o); j.ok(r); } catch (e) { console.warn('later:', j.name, e); j.no(e); } await frame(); } busy = false; }

  // Draws everything once, three corners of each: that sends buffers and pictures and builds the shadow shaders as well.
  function once(objects) {
    const undo = [], group = new THREE.Group(), saw = new Set(); group.name = 'warm';
    for (const o of objects) {
      const g = o.geometry; if (!g) continue; const key = g.uuid + each.length + (Array.isArray(o.material) ? o.material.map(m => m.uuid).join() : o.material.uuid) + (o.isSkinnedMesh ? 's' : '') + (o.isInstancedMesh ? 'i' : '') + (o.castShadow ? 'c' : ''); if (saw.has(key) && !o.isInstancedMesh) continue; saw.add(key);
      const s = { o, g, vis: o.visible, cull: o.frustumCulled, mask: o.layers.mask, start: g.drawRange.start, count: g.drawRange.count, inst: g.instanceCount, n: o.count, before: o.onBeforeRender, shadow: o.onBeforeShadow, up: [] };
      for (let p = o; p; p = p.parent) if (!p.visible) { s.up.push(p); p.visible = true; } undo.push(s);
      o.frustumCulled = false; if (o.material.visible !== false) o.layers.enable(0); g.setDrawRange(g.drawRange.start, 3); if (g.isInstancedBufferGeometry && !(g.instanceCount > 0)) g.instanceCount = 1; if (o.isInstancedMesh && !o.count) o.count = Math.min(1, o.instanceMatrix.count);
      o.onBeforeShadow = o.onBeforeRender = () => {};
    }
    return { undo, back() { for (const s of undo.reverse()) { const { o, g } = s; o.frustumCulled = s.cull; o.layers.mask = s.mask; g.setDrawRange(s.start, s.count); if (g.isInstancedBufferGeometry) g.instanceCount = s.inst; if (o.isInstancedMesh) o.count = s.n; o.onBeforeRender = s.before; o.onBeforeShadow = s.shadow; for (const p of s.up) p.visible = false; } } };
  }

  // The whole world, at the end of loading. tell(share 0..1)
  async function all(tell = () => {}) {
    const t0 = performance.now(), waiting = new THREE.Group(); waiting.name = 'warm'; for (const o of list) if (!o.parent) waiting.add(o); scene.add(waiting); scene.updateMatrixWorld();
    const objects = []; scene.traverse(o => { if (drawable(o)) { each(o, setup); objects.push(o); } });
    try {
      passes.target(() => { R.compile(scene, camera); passes.heat(); }); tell(.1); const total = R.info.programs.length; for (let i = 0; i < 4000; i++) { let n = 0; for (const p of R.info.programs) if (p.isReady()) n++; tell(.1 + .5 * n / Math.max(1, total)); if (n >= R.info.programs.length) break; await new Promise(r => setTimeout(r, 15)); }
      const step = 90; for (let i = 0; i < objects.length; i += step) { const part = objects.slice(i, i + step), set = new Set(part), hide = []; for (const o of objects) if (!set.has(o)) { hide.push(o, o.layers.mask); o.layers.mask = 0; } const w = once(part); try { passes.draw(); } catch (e) { console.warn('warm-up:', e.message); } w.back(); for (let k = 0; k < hide.length; k += 2) hide[k].layers.mask = hide[k + 1]; tell(.6 + .35 * (i + step) / objects.length); await tick(); }
      passes.rest(); gl.finish?.(); await settle(20000);
    } finally { for (const o of [...waiting.children]) waiting.remove(o); scene.remove(waiting); }
    out.done = true; out.programs = R.info.programs.length; out.ms = Math.round(performance.now() - t0); tell(1); return out;
  }
  // Called every frame: remembers shaders that were built in play, with the name of what asked for them, so that we can find who did it.
  let seen = 0; function watch() { const n = R.info.programs.length; if (!out.done) { seen = n; return; } if (n > seen && out.late.length < 80) { const L = R.info.programs.slice(seen), who = new Map(), mark = (o, m) => { const q = m && R.properties?.get(m)?.programs; if (q) for (const p of q.values()) if (L.includes(p) && !who.has(p)) { const l = []; for (let x = o; x && x !== scene; x = x.parent) if (x.name) l.push(x.name); who.set(p, l.slice(0, 3).join(' < ')); } }; scene.traverse(o => { if (o.material) { each(o, m => mark(o, m)); mark(o, o.customDepthMaterial); } }); for (const p of L) out.late.push(`${p.name || p.type || '?'}: ${who.get(p) || 'nobody in the scene'}`); } seen = n; }
  return { all, prepare, later, goOn() { open = true; pump(); }, get left() { return jobs.length + (busy ? 1 : 0); }, watch, list, state: out, add(o) { if (o && !list.includes(o)) list.push(o); return o; } };
}
