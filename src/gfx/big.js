// CONSOLE: a second, larger set of pictures, for picture level 3 only. It never lies in the repository: tools/ship/big.py makes it, the package for the console carries it.
// Whoever asks for a picture by its usual address gets its big brother, if there is one. The rest of the game need not know.
//   await bigPictures()       once, before the first picture is asked for
//   bigSize('tex/g0_c.jpg')   its side in pixels, 0 = there is no larger one (stacks of pictures must know their size beforehand)
// The list: { 'tex/g0_c.jpg': [2048, 'where it lies'] }. The package writes it into the page (window.livefreeBig); without a package ?big reads assets-big/list.json.
const sizes = new Map(), way = new Map();
export const bigSize = p => sizes.get(p) || 0;
export async function bigPictures() {
  let L = globalThis.livefreeBig; if (sizes.size) return sizes.size;
  if (!L && new URLSearchParams(globalThis.location?.search || '').has('big')) L = await fetch('assets-big/list.json').then(r => r.ok ? r.json() : null).catch(() => null);
  if (!L) return 0; const base = document.baseURI || location.href, Address = URL, full = u => new Address(u, base).href;      // Address: whatever is asked for while the game runs, not a file the packer has to follow
  for (const k in L) { sizes.set(k, L[k][0]); way.set(new URL('../../assets/' + k, import.meta.url).href, full(L[k][1] || 'assets-big/' + k)); }
  const to = u => way.get(typeof u === 'string' || u instanceof URL ? full(u) : ''), get = globalThis.fetch;
  globalThis.fetch = async (r, o) => { const b = to(r); if (b) try { const a = await get.call(globalThis, b, o); if (a.ok) return a; } catch { /* then the usual one */ } return get.call(globalThis, r, o); };
  const P = globalThis.HTMLImageElement?.prototype, D = P && Object.getOwnPropertyDescriptor(P, 'src'); if (D?.set) Object.defineProperty(P, 'src', { ...D, set(u) { D.set.call(this, to(u) || u); } });
  return sizes.size;
}
