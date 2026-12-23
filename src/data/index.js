// Our own content, all in the matter language (see docs/ in src/matter/docs.js). Each file is one pack: {items, recipes, verbs, rules, materials}.
import { createRegistry } from './registry.js';
import stock from './stock.js'; import tools from './tools.js'; import fire from './fire.js'; import build from './build.js'; import traps from './traps.js'; import power from './power.js'; import care from './care.js'; import gunparts from './gunparts.js'; import guns from './guns.js';          // (guns: MENDER)
export const PACKS = [stock, tools, fire, build, traps, power, care, gunparts, guns];
export function createData(M) { const D = createRegistry(M?.warn); for (const p of PACKS) D.add(p, 'game'); return D; }
