// The sound store: a few .bin files of short mp3s and one index (assets/audio/bank.json, made by tools/audio/pack.py).
// Files come one after another, the ones needed first first; single sounds are decoded when somebody wants them and forgotten again when memory runs short.
// Nothing here ever throws or waits: a sound that is not there yet is simply not played.
export function createBank(M) {
  const base = new URL('../../assets/audio/', import.meta.url), S = new Map(), fam = new Map(), last = new Map(), packs = [], warned = new Set(), LIMIT = 100e6;
  let used = 0, tick = 0, queue = [], busy = false, all = 0, got = 0, onGot = () => {};
  const warn = m => { if (!warned.has(m) && warned.size < 40) { warned.add(m); console.warn('audio: ' + m); } };

  async function open(progress) {                                       // reads the index, then starts on the files; resolves when the first two are there
    onGot = progress || onGot; let j; try { const r = await fetch(new URL('bank.json', base), { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); j = await r.json(); } catch (e) { warn('no sound index, staying silent (' + e.message + ')'); return false; }
    j.packs.forEach(([file, bytes], i) => packs.push({ i, file, bytes, data: null, state: 0, tries: 0, wait: [] })); all = packs.slice(0, 2).reduce((a, p) => a + p.bytes, 0);
    for (const name in j.sounds) { const [pack, off, len, loop, lev] = j.sounds[name]; S.set(name, { name, pack: packs[pack], off, len, loop, lev, buf: null, busy: null, t: 0, skip: 0 }); const f = name.replace(/_\d+$/, ''); if (!fam.has(f)) fam.set(f, []); fam.get(f).push(name); if (f !== name && !fam.has(name)) fam.set(name, [name]); }
    queue = packs.slice(0, 2); next(); await Promise.all(packs.slice(0, 2).map(ready)); return true;
  }
  const ready = p => p.state > 1 ? Promise.resolve() : new Promise(f => p.wait.push(f));
  async function next() {
    if (busy || !queue.length) return; busy = true; const p = queue.shift(); p.state = 1;
    try {
      const r = await fetch(new URL(p.file + '?' + p.bytes, base)); if (!r.ok) throw new Error(r.status); const d = new Uint8Array(p.bytes); let n = 0;
      if (r.body?.getReader) { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; d.set(value.subarray(0, p.bytes - n), n); n += value.length; if (p.i < 2) { got += value.length; onGot(Math.min(got, all), all); } } } else d.set(new Uint8Array(await r.arrayBuffer()).subarray(0, p.bytes));
      p.data = d; p.state = 2;
    } catch (e) { if (++p.tries < 2) { p.state = 0; queue.push(p); } else { p.state = 3; warn(p.file + ' did not come: ' + e.message); } }
    busy = false; if (p.state > 1) { for (const f of p.wait) f(); p.wait.length = 0; } next();
  }
  // the other files come when the game says so (audio.js: gfx.later), or at once when a sound in them is wanted
  const hurry = p => { if (p.state === 0) { const k = queue.indexOf(p); if (k !== 0) { if (k > 0) queue.splice(k, 1); queue.unshift(p); } next(); } };
  const bring = file => { const p = packs.find(p => p.file === file); if (!p) return Promise.resolve(); hurry(p); return ready(p); };

  // Decoders leave different amounts of silence in front of an mp3: start where the sound starts.
  function onset(b) { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * .09 | 0); let pk = 0; for (let i = 0; i < d.length; i += 5) { const v = Math.abs(d[i]); if (v > pk) pk = v; } for (let i = 0; i < n; i++) if (Math.abs(d[i]) > pk * .012) return Math.max(0, i / b.sampleRate - .001); return 0; }
  const decode = a => new Promise((ok, no) => { const p = M.ac.decodeAudioData(a, ok, no); p?.then?.(ok, no); });
  function load(name) {
    const s = S.get(name); if (!s || !M.ac) return Promise.resolve(null); s.t = ++tick; if (s.buf) return Promise.resolve(s.buf); if (s.busy) return s.busy; if (s.pack.state === 3) return Promise.resolve(null); hurry(s.pack);
    return s.busy = ready(s.pack).then(() => s.pack.data ? decode(s.pack.data.slice(s.off, s.off + s.len).buffer) : null).then(b => { s.busy = null; if (!b) return null; s.skip = s.loop ? 0 : onset(b); s.buf = b; used += b.length * b.numberOfChannels * 4; if (used > LIMIT) forget(); return b; }).catch(e => { s.busy = null; s.pack = { state: 3 }; warn('cannot decode ' + name + ' ' + e); return null; });
  }
  function forget() { const a = [...S.values()].filter(s => s.buf && tick - s.t > 12 && !(M.playing?.(s.name))).sort((a, b) => a.t - b.t); for (const s of a) { if (used < LIMIT * .8) break; used -= s.buf.length * s.buf.numberOfChannels * 4; s.buf = null; } }

  return {
    open, load, bring, warn, has: n => S.has(n) || fam.has(n), family: n => fam.get(n), info: n => S.get(n), get families() { return [...fam.keys()]; }, get names() { return [...S.keys()]; },
    get(name) { const s = S.get(name); if (!s) return null; s.t = ++tick; if (!s.buf && !s.busy) load(name); return s.buf ? s : null; },
    // one of step_leaves_1..8, never the same twice running; ready ones first, so the first shot of a new gun is not silent
    pick(f) { const g = fam.get(f); if (!g) return null; if (g.length === 1) return g[0]; let i = Math.random() * g.length | 0; if (last.get(f) === i) i = (i + 1) % g.length; if (!S.get(g[i]).buf) for (let k = 1; k < g.length; k++) { const j = (i + k) % g.length; if (S.get(g[j]).buf && j !== last.get(f)) { load(g[i]); i = j; break; } } last.set(f, i); return g[i]; },
    // get things ready before they are needed: 'shot_m4 step_leaves ...'; a family name stands for all its takes
    async prime(list) { const n = []; for (const f of typeof list === 'string' ? list.split(/\s+/) : list) if (fam.has(f)) n.push(...fam.get(f)); let i = 0; const work = async () => { while (i < n.length) await load(n[i++]); }; await Promise.all([work(), work(), work()]); return n.length; },
    get stats() { let d = 0; for (const s of S.values()) if (s.buf) d++; return { sounds: S.size, decoded: d, MB: +(used / 1e6).toFixed(1), packs: packs.map(p => p.file + ' ' + ['waiting', 'loading', 'here', 'missing'][p.state]) }; },
  };
}
