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

  // LOADING: 240 shaders in all, 78 of them in the first picture and in the van. On a console each takes a second or so to translate, and whoever draws with one that is not ready stands still until it is.
  // So: first those of the first picture, all handed over at once, so that the browser works on several beside each other; the game takes each over when it is ready. The rest comes behind the title and the van
  // (more(), one small job before a picture). A thing whose shader is not there yet is left out of the picture for that long, instead of stopping it.
  const some = L => ({ traverse: f => L.forEach(f), traverseVisible() {} }), held = new Map(), now = () => performance.now();
  // Hands over the shaders of these things and says which are new.
  const order = f => { const old = new Set(R.info.programs); f(); return R.info.programs.filter(p => !old.has(p)); }, build = L => order(() => passes.target(() => R.compile(some(L), camera, scene)));
  // Takes over what is ready, for at most `most` ms; gives back what is still missing. Taking over is what stands still where a browser cannot build shaders beside the game: therefore one at a time.
  const take = (P, most, tell) => { const t = now(), rest = []; let any = false; for (const p of P) { if (any && now() - t > most || !p.isReady()) { rest.push(p); continue; } any = true; try { p.getUniforms(); } catch { /* let go of meanwhile */ } tell?.(p); } return rest; };
  async function takeAll(P, tell, ms = 600000) { const t = now(); let L = P; while (L.length && now() - t < ms) { const n = L.length; L = take(L, 30, tell); if (L.length) await (L.length < n ? tick() : new Promise(r => setTimeout(r, 15))); } }
  const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return !(o.isInstancedMesh && !o.count); };
  function draw(part, objects) { const set = new Set(part), hide = []; for (const o of objects) if (!set.has(o)) { hide.push(o, o.layers.mask); o.layers.mask = 0; } const w = once(part); try { passes.draw(); } catch (e) { console.warn('warm-up:', e.message); } w.back(); for (let k = 0; k < hide.length; k += 2) hide[k].layers.mask = hide[k + 1]; }

  // The same for the shaders of the shadow maps: three makes them only while it draws a shadow. So once without drawing: who would be drawn, with what? Then those are ordered like the others.
  function shades(part, objects) {
    const real = R.renderBufferDirect, saw = new Set(), L = [], lit = []; for (const o of part) each(o, m => { if (held.has(m)) { m.visible = true; lit.push(m); } });
    R.renderBufferDirect = (cam, sc, g, m, o) => { if (sc || m === o.material || Array.isArray(o.material) && o.material.includes(m)) return; const k = [m.uuid, m.side, m.map?.uuid, m.alphaMap?.uuid, m.alphaTest, m.alphaHash].join() + (o.isInstancedMesh ? 'i' + !!o.instanceColor : '') + (o.isSkinnedMesh ? 's' : '') + (o.isBatchedMesh ? 'b' : '') + Object.keys(g.attributes) + Object.keys(g.morphAttributes); if (!saw.has(k)) { saw.add(k); L.push(Object.create(o, { material: { value: Object.assign(Object.create(Object.getPrototypeOf(m)), m, { _listeners: undefined }) } })); } };      // a copy as it is now: three uses one shadow material for many things and turns it round in between
    try { draw(part, objects); } finally { R.renderBufferDirect = real; for (const m of lit) if (held.has(m)) m.visible = false; } if (!L.length) return []; const fog = scene.fog; scene.fog = null; try { return build(L); } finally { scene.fog = fog; }      /* shadows know no haze */
  }

  // The first picture, at the end of loading. tell(share 0..1, 'shader 12 of 78')
  let left = [], looks = [], pend = null, objects = [], hall = null;
  async function all(tell = () => {}) {
    const t0 = now(), first = []; scene.updateMatrixWorld(); scene.traverse(o => { if (drawable(o) && shown(o)) first.push(o); });
    hall = new THREE.Group(); hall.name = 'warm'; hall.visible = false; for (const o of list) if (!o.parent) hall.add(o); scene.add(hall); scene.updateMatrixWorld(); objects = []; scene.traverse(o => { if (drawable(o)) { each(o, setup); objects.push(o); } });
    const P = [...build(first), ...shades(first, objects)], total = Math.max(1, P.length); let n = 0; tell(0, `shader 1 of ${total}`); await tick(); await takeAll(P, () => { n++; tell(.8 * n / total, `shader ${Math.min(total, n + 1)} of ${total}`); });
    const step = 60; for (let i = 0; i < first.length; i += step) { draw(first.slice(i, i + step), objects); tell(.8 + .1 * Math.min(1, (i + step) / first.length), 'light and shade'); await tick(); }
    const Q = order(() => passes.dry(() => passes.look())); n = 0; await takeAll(Q, () => { n++; tell(.9 + .1 * n / Math.max(1, Q.length), 'the eye'); }); passes.look(); passes.clean(); gl.finish?.();
    // what is left: things that will be needed first come first (what somebody handed over: guns, hands, wrecks), then the hidden and far ones
    const done = new Set(first), rank = o => { for (let p = o; p; p = p.parent) if (p === hall) return 0; return 1; }; left = objects.filter(o => !done.has(o)).sort((a, b) => rank(a) - rank(b)); looks = passes.looks();
    const used = new Set(); for (const o of first) each(o, m => used.add(m)); for (const o of left) each(o, m => { if (!used.has(m) && m.visible && !held.has(m)) { held.set(m, 1); m.visible = false; } });
    out.first = R.info.programs.length; out.ms = Math.round(now() - t0); out.left = left.length; tell(1, ''); return out;
  }
  const free = o => each(o, m => { if (held.delete(m)) m.visible = true; });
  // One small job, called before a picture is drawn. calm: nobody aims at anything now (title, van): larger pieces. Returns what is still to do.
  let wait = 0; function more(calm = true) {
    if (out.done || !hall) return 0; if (!calm && wait-- > 0) return left.length + looks.length; wait = 20;
    try {
      if (pend) { pend.P = take(pend.P, calm ? 24 : 6); if (pend.P.length && now() - pend.t < 60000) { wait = 0; return left.length + looks.length + 1; } const p = pend; pend = null; if (p.part) { p.part.forEach(free); const L = p.part.filter(o => o.parent); if (L.length) draw(L, objects); } else p.look(); shadeAgain(); return left.length + looks.length + 1; }
      if (left.length) { const part = left.splice(0, calm ? 24 : 8), L = part.filter(o => o.parent); pend = { t: now(), part, P: L.length ? [...build(L), ...shades(L, objects)] : [] }; return left.length + looks.length + 1; }
      if (looks.length) { const look = looks.shift(); pend = { t: now(), look, P: order(() => passes.dry(look)) }; return looks.length + 1; }
    } catch (e) { console.warn('warm-up:', e.message); pend = null; }
    for (const m of held.keys()) m.visible = true; held.clear(); for (const o of [...hall.children]) hall.remove(o); scene.remove(hall); hall = null; objects = []; passes.clean(); out.done = true; out.programs = R.info.programs.length; return 0;
  }
  const shadeAgain = () => passes.again();
  // Everything now, for tests and pictures (?warm): nothing is left for later.
  async function rest() { for (let i = 0; i < 1e5 && !out.done; i++) { more(true); if (i % 4 === 3) await tick(); } return out; }
  // Called every frame: remembers shaders that were built in play, with the name of what asked for them, so that we can find who did it.
  let seen = 0; function watch() { const n = R.info.programs.length; if (!out.done) { seen = n; return; } if (n > seen && out.late.length < 80) { const L = R.info.programs.slice(seen), who = new Map(), mark = (o, m) => { const q = m && R.properties?.get(m)?.programs; if (q) for (const p of q.values()) if (L.includes(p) && !who.has(p)) { const l = []; for (let x = o; x && x !== scene; x = x.parent) if (x.name) l.push(x.name); who.set(p, l.slice(0, 3).join(' < ')); } }; scene.traverse(o => { if (o.material) { each(o, m => mark(o, m)); mark(o, o.customDepthMaterial); } }); for (const p of L) out.late.push(`${p.name || p.type || '?'}: ${who.get(p) || 'nobody in the scene'}`); } seen = n; }
  return { all, more, rest, prepare, later, goOn() { open = true; pump(); }, get left() { return jobs.length + (busy ? 1 : 0); }, watch, list, state: out, add(o) { if (o && !list.includes(o)) list.push(o); return o; } };
}
