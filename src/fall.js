// How hard this evening pulls everything down, in m/s2. A live binding: `import { G } from './fall.js'` is always the number of now. Set by src/mission/evening.js alone.
export let G = 9.81; export const setFall = k => { G = 9.81 * k; };
