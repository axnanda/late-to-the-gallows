// Small things that last between visits. A hosted page may refuse storage: then they last until the page is closed. Never throws.
const mem = new Map(); let ls = null; try { const s = globalThis.localStorage; if (s) { s.setItem('livefree.try', '1'); s.removeItem('livefree.try'); ls = s; } } catch { ls = null; }
export const store = {
  lasts: !!ls,
  get(k, d = null) { try { const v = mem.has(k) ? mem.get(k) : ls?.getItem('livefree.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { let t; try { t = JSON.stringify(v); } catch { return false; } mem.set(k, t); try { ls?.setItem('livefree.' + k, t); return !!ls; } catch { return false; } },
  del(k) { mem.delete(k); try { ls?.removeItem('livefree.' + k); } catch { /* fine */ } },
};
