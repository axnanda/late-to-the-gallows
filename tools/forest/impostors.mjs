// node tools/forest/impostors.mjs <port of dev/serve.mjs> <raw output folder> [first variant] [last variant]
// Saves raw tiles; tools/forest/impostors.py then packs them.
import { createRequire } from 'node:module'; import { writeFileSync, mkdirSync } from 'node:fs'; const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/')(process.env.PLAYWRIGHT || 'playwright'); }
const [port, out, a = 0, b = 99] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const br = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await br.newPage(); p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(`http://localhost:${port}/tools/forest/impostors.html`); await p.waitForFunction(() => window.ok, null, { timeout: 60000 }); const names = await p.evaluate(() => names); writeFileSync(out + '/sizes.json', JSON.stringify(await p.evaluate(() => sizes)));
for (let i = +a; i <= Math.min(+b, names.length - 1); i++) { const t = Date.now(); for (let e = 0; e < 2; e++) for (let z = 0; z < 6; z++) for (let m = 0; m < 2; m++) writeFileSync(`${out}/${i}_${e}_${z}_${m}.raw`, Buffer.from(await p.evaluate(([i, z, e, m]) => tile(i, z, e, m), [i, z, e, m]), 'base64')); console.log(names[i], Date.now() - t, 'ms'); }
await br.close();
