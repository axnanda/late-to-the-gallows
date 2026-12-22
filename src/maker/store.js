// What you keep: creations, notes, marks on the map, the talk so far, settings. One entry in localStorage, versioned, and fine without it.
const KEY = 'livefree.maker', V = 1;
const EMPTY = () => ({ v: V, items: [], notes: [], marks: [], path: [], chat: [], photos: [], set: { sandbox: false, tool: '', bright: 1, theme: 'auto', air: false, lastApp: '' } });
export function createStore({ storage, now = () => Date.now() } = {}) {
  let box = storage; if (box === undefined) try { box = globalThis.localStorage; box?.getItem(KEY); } catch { box = null; }
  const S = { data: EMPTY(), ok: !!box, full: false, note: '' }; let timer = 0;
  const list = a => Array.isArray(a) ? a : [], obj = a => a && typeof a === 'object' && !Array.isArray(a) ? a : {};
  function read() {
    let raw = null; try { raw = box?.getItem(KEY); } catch { S.ok = false; } if (!raw) return; let d;
    try { d = JSON.parse(raw); if (!d || typeof d !== 'object') throw 0; } catch { try { box.setItem(KEY + '.bad', raw.slice(0, 200000)); } catch { /* no room for the wreck either */ } S.note = 'Your saved notes were damaged. They start empty.'; return; }
    if (d.v > V) { S.note = 'Your notes come from a newer version of the game. They are left alone.'; S.ok = false; return; }
    const e = EMPTY(); S.data = { ...e, items: list(d.items).filter(i => i && i.mod && typeof i.mod === 'object' && i.id).slice(0, 80), notes: list(d.notes).slice(-200), marks: list(d.marks).filter(m => Number.isFinite(m?.x) && Number.isFinite(m?.z)).slice(-120), path: list(d.path).filter(m => Number.isFinite(m?.x)).slice(0, 60), chat: list(d.chat).slice(-24), photos: [], set: { ...e.set, ...obj(d.set) } };
  }
  const text = drop => { const d = { ...S.data, photos: undefined }; if (drop > 0) d.chat = []; if (drop > 1) d.notes = d.notes.slice(-40); if (drop > 2) d.items = d.items.slice().sort((a, b) => (b.used || b.at || 0) - (a.used || a.at || 0)).slice(0, Math.max(4, d.items.length >> 1)); return JSON.stringify(d); };
  // No room: first the talk goes, then old notes; creations are only ever dropped from the file, never from the running game.
  S.write = () => { timer = 0; if (!S.ok || !box) return false; for (let drop = 0; drop < 4; drop++) try { box.setItem(KEY, text(drop)); S.full = drop > 2; return true; } catch (e) { if (!/quota|full|exceed/i.test(`${e?.name} ${e?.message}`) && e?.code !== 22) { S.ok = false; return false; } } S.full = true; return false; };
  S.save = () => { if (!timer) timer = setTimeout(S.write, 400); };
  S.flush = () => { if (timer) { clearTimeout(timer); S.write(); } };
  S.find = id => S.data.items.find(i => i.id === id) || null;
  S.keep = e => { const i = S.data.items.findIndex(x => x.id === e.id), old = i >= 0 ? S.data.items[i] : null, n = { used: 0, on: true, at: now(), from: 'claude', ...old, ...e }; if (old) S.data.items[i] = n; else S.data.items.push(n); while (S.data.items.length > 80) { const k = S.data.items.findIndex(x => !x.on); S.data.items.splice(k < 0 ? 0 : k, 1); } S.save(); return n; };
  S.forget = id => { const i = S.data.items.findIndex(x => x.id === id); if (i < 0) return null; const [e] = S.data.items.splice(i, 1); S.save(); return e; };
  read(); return S;
}
