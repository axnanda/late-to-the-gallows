// The real ground in node: the 1 m heights of the terrain bake with LAND's edits (dev/land-bake.mjs). LANDDIR=/path/to/another/copy takes the bake from there.
import { existsSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const own = new URL('../../dev/land-bake.mjs', import.meta.url), url = process.env.LANDDIR ? pathToFileURL(process.env.LANDDIR + '/dev/land-bake.mjs') : own; if (!existsSync(url)) throw new Error('no dev/land-bake.mjs: ' + url);
const { bake } = await import(url), o = bake(process.env.LANDEDIT !== '0'), H = o.H, N = 2049;
export const land = o.land, info = o.info, bed = (x, z) => { const u = Math.max(0, Math.min(N - 1.01, x + 1024)), v = Math.max(0, Math.min(N - 1.01, z + 1024)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b; };
export const height = (x, z) => land?.deck?.(x, z) ?? bed(x, z);
