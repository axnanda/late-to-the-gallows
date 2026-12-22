// What vehicles look like: all types are built by tools/vehicles and drawn by look-new.js; the van also carries its armoury (bay.js).
import { createBay } from './bay.js'; import { makeNew, loadKit, warmLooks, STYLE } from './look-new.js';
export function createLooks(ctx) {
  const bay = createBay(ctx);
  return { make: (v, host) => STYLE[v.type] ? makeNew(ctx, v, host, bay) : { update() {}, node: () => null, take: () => null }, ready: typeof document === 'undefined' ? Promise.resolve() : Promise.all([loadKit('van'), bay.load()]).then(() => warmLooks(ctx)).catch(e => console.warn('vehicles: model', e.message)) };
}
