// The package the player gets: one command, one folder.
//   node tools/ship/build.mjs OUT [--kit=DIR] [--quick] [--plain] [--big=DIR] [--report=FILE.json] [--calls=FILE.json]
// --big=DIR (CONSOLE): the package inside the console app also gets the larger pictures that tools/ship/big.py put into DIR, for picture level 3 (src/gfx/big.js). Not for the web: the limits of files and sizes do not count then.
// OUT is emptied and filled with index.html, js/ (all code, bundled and minified), css/ and a/ (pictures, shapes, sounds), each name with a hash of its content.
// DIR holds node_modules with esbuild, meshoptimizer and @gfx/zopfli, and the cache of finished pictures (default: $SHIPKIT). --quick packs less tightly (3 % larger, minutes faster the first time); --hurry takes only what the cache already has (for a test of the code); --plain leaves every asset as it is (for a before / after table).
// What is left out, made smaller or packed is written in assets.mjs. The build stops when something points outside, is missing, too big, or tells about this machine.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { prepare, group } from './assets.mjs';
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const [k, v = '1'] = a.slice(2).split('='); return [k, v]; })), OUT = path.resolve(args.find(a => !a.startsWith('--')) || 'ship'), KIT = path.resolve(opt.kit || process.env.SHIPKIT || '.');
const ROOT = path.resolve(fileURLToPath(import.meta.url), '../../..'), req = createRequire(KIT + '/x.js'), esbuild = req('esbuild'), hash = b => createHash('sha256').update(b).digest('hex').slice(0, 10), MB = n => (n / 1e6).toFixed(2), stop = m => { console.error('STOPPED: ' + m); process.exit(1); };
if (path.dirname(OUT) === '/' || OUT === ROOT || ROOT.startsWith(OUT + '/')) stop('OUT must be a folder of its own, not right under /'); if (fs.existsSync(OUT) && !fs.existsSync(OUT + '/index.html') && fs.readdirSync(OUT).length) stop(OUT + ' is not empty and is not a package');

// 1. The pictures, shapes and sounds
const files = [], walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() || fs.statSync(d + '/' + e.name).isDirectory() ? walk(d + '/' + e.name) : files.push(path.relative(ROOT, d + '/' + e.name)); }; walk(ROOT + '/assets'); files.push('vendor/rapier/rapier.wasm');
const source = []; { const w = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? w(d + '/' + e.name) : /\.js$/.test(e.name) && !/credits/.test(e.name) && source.push(fs.readFileSync(d + '/' + e.name, 'utf8')); }; w(ROOT + '/src'); } const words = source.join('\n');
const T0 = Date.now(), made = await prepare({ ROOT, KIT, req, files, words, plain: !!opt.plain, quick: !!(opt.quick || opt.hurry), hurry: !!opt.hurry }), names = {}, table = [], write = new Map();
for (const { from, body, packed, why, was, type, flag } of made) {
  if (!body) { table.push({ from, was, now: 0, why }); continue; }
  const e = path.extname(from), stem = path.basename(from, e).replace(/[^\w-]/g, '-'), name = packed ? `a/${stem}.${type || e.slice(1)}.${hash(body)}${flag ? '.' + flag : ''}.z.bin` : `a/${stem}.${hash(body)}${e}`;
  names[from] = name; write.set(name, body); table.push({ from, was, now: body.length, name, why });
}

/* CONSOLE: the larger pictures go in as they are: size does not matter inside the app, the time to open them does */
const BIG = {}; if (opt.big) { const B = path.resolve(opt.big), l = JSON.parse(fs.readFileSync(B + '/list.json', 'utf8')); for (const k in l) { const body = fs.readFileSync(`${B}/${k}`), e = path.extname(k), name = `a/big-${path.basename(k, e)}.${hash(body)}${e}`; if (!names['assets/' + k]) stop(`--big: no picture of the game is called assets/${k}`); write.set(name, body); BIG[k] = [l[k][0], name]; table.push({ from: 'big/' + k, was: body.length, now: body.length, name }); } }

// 2. Style sheets: fonts by their new names
const css = async (list, name) => { let t = list.map(f => fs.readFileSync(`${ROOT}/${f}`, 'utf8').replace(/url\((['"]?)([^)'"]+)\1\)/g, (m, q, u) => { if (/^data:/.test(u)) return m; const f2 = path.posix.normalize(path.posix.join(path.posix.dirname(f), u)); if (!names[f2]) stop(`${f} wants ${f2}`); return `url(../${names[f2]})`; })).join('\n'); t = Buffer.from((await esbuild.transform(t, { loader: 'css', minify: true, legalComments: 'none' })).code); const n = `css/${name}.${hash(t)}.css`; write.set(n, t); return n; };
const sheet = await css(['css/style.css', 'css/phone.css'], 'live-free'); names['css/loadout.css'] = await css(['css/loadout.css'], 'van');

// 3. The code. Every `new URL(x, import.meta.url)` becomes a look-up in the table of names; import('./' + file) in main.js gets the list of files it can mean.
const NOT = [/\/maker\/fake\.js$/, /\/dev\//, /\/tools\//], used = new Set();
const plugin = { name: 'ship', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: ROOT + '/vendor/three/three.module.js' })); b.onResolve({ filter: /^three\/addons\// }, a => ({ path: ROOT + '/vendor/three/addons/' + a.path.slice(13) }));
  b.onResolve({ filter: /^ship:names$/ }, () => ({ path: 'names', namespace: 'ship' }));
  b.onLoad({ filter: /.*/, namespace: 'ship' }, () => ({ loader: 'js', contents: `const N = ${JSON.stringify(names)}, base = document.baseURI || location.href;
export function shipFile(dir, rel) { const p = new URL(rel, 'https://x/' + dir).pathname.slice(1), n = N[p]; if (!n) console.error('not in the package: ' + p); return new URL(n || p, base); }` }));
  b.onLoad({ filter: /\/src\/.*\.js$/ }, a => { let t = fs.readFileSync(a.path, 'utf8'); const rel = path.relative(fs.realpathSync(ROOT), fs.realpathSync(a.path)); used.add(rel); if (NOT.some(r => r.test(a.path))) return { errors: [{ text: rel + ' must not be in the package' }] };
    if (rel === 'src/main.js') { const parts = [...new Set([...t.matchAll(/\bpart\('([^']+)'/g)].map(m => m[1]))]; if (!t.includes("import('./' + file)")) return { errors: [{ text: 'main.js: part() has changed, see build.mjs' }] }; t = t.replace("import('./' + file)", `({ ${parts.map(p => `'${p}': () => import('./${p}')`).join(', ')} })[file]()`); }
    if (t.includes('import.meta.url')) { t = t.replaceAll(', import.meta.url)', ')').replace(/new URL\((?=['"]\.\.?\/)/g, `__shipFile('${path.posix.dirname(rel)}/', `); const n = (t.match(/__shipFile\(/g) || []).length; t = `import { shipFile as __shipFile } from 'ship:names'; ` + t; if (!n || t.includes('import.meta')) return { errors: [{ text: `${rel}: an import.meta.url that build.mjs does not understand` }] }; }
    const lost = /new URL\((?!import\.meta)[^;\n]{0,80}|['"`](?:\.?\.?\/)*(?:assets|vendor)\/[^;\n]{0,60}/.exec(t.replace(/__shipFile\([^;\n]*?\)|(?:\bimport\s*\(?|\bfrom)\s*['"][^'"\n]+['"]/g, '').replace(/^\s*\/\/.*$/gm, '')); if (lost) return { errors: [{ text: `${rel}: "${lost[0]}": build.mjs can only follow new URL('../path' + name, import.meta.url)` }] };          // anything else would be asked for under its old name, and missing
    return { contents: t, loader: 'js' }; }); } };
const r = await esbuild.build({ entryPoints: [ROOT + '/src/main.js'], bundle: true, format: 'esm', target: ['es2022', 'chrome111', 'safari16.4', 'firefox115'], minify: true, legalComments: 'none', charset: 'utf8', write: false, outfile: 'live-free.js', plugins: [plugin], metafile: true, logLevel: 'warning', supported: { 'top-level-await': true }, absWorkingDir: ROOT }).catch(() => stop('the code does not bundle, see above')); const code = Buffer.from(r.outputFiles[0].contents), js = `js/live-free.${hash(code)}.js`; write.set(js, code);

// 4. The page
let page = fs.readFileSync(ROOT + '/index.html', 'utf8'); const swap = (a, b) => { const q = page.replace(a, b); if (q === page) stop('index.html has changed: ' + a); page = q; };
swap(/<link rel="stylesheet" href="css\/style\.css">\s*<link rel="stylesheet" href="css\/phone\.css">/, `<link rel="stylesheet" href="${sheet}">\n<link rel="modulepreload" href="${js}">`); swap(/<script type="importmap">.*?<\/script>\s*/s, ''); swap('src="src/main.js"', `src="${js}"`);
// packed files (name.ext.hash.z.bin) are opened on the way in, so the game never knows
// the bar at the start is honest: first.json lists what was really asked for before the title was ready (written by test.mjs --first)
const FIRST = JSON.parse(fs.readFileSync(ROOT + '/tools/ship/first.json', 'utf8')), before = code.length + write.get(sheet).length, first = FIRST.reduce((n, f) => n + (names[f] ? write.get(names[f]).length : 0), 0), gone = FIRST.filter(f => !names[f]); if (gone.length) console.log('first.json is old, these no longer exist: ' + gone.join(' '));
swap('</script>', () => fs.readFileSync(ROOT + '/tools/ship/open.js', 'utf8').replace(/^\s*\/\/.*\n/gm, '').trim().replace('/*FIRST_NAMES*/[]', () => JSON.stringify(FIRST.map(f => names[f]).filter(n => /\.z\.bin$/.test(n || '')))).replace('TOTAL_BYTES', before + first).replace('CODE_BYTES', before) + '\n</script>'); console.log(`the first download: ${FIRST.length} files and the code, ${MB(before + first)} MB${before + first > 60e6 ? ', MORE THAN THE 60 MB WE ALLOW OURSELVES' : ''}`);
/* CONSOLE: */ if (opt.big) swap('</head>', () => `<script>window.livefreeBig=${JSON.stringify(BIG)}</script>\n</head>`);
write.set('index.html', Buffer.from(page));

// 5. Licences travel with the things they belong to
const lic = ['vendor/three/LICENSE', 'vendor/rapier/LICENSE', ...files.filter(f => /assets\/(CREDITS-.*\.md|.*LICENSE.*\.txt|fonts\/OFL.*\.txt)$/.test(f)).sort()]; /* CONSOLE: */ const bigLic = opt.big ? `==== larger pictures\n\n${fs.readFileSync(path.resolve(opt.big) + '/CREDITS-big.md', 'utf8').trim()}\n\n\n` : ''; write.set('licences.txt', Buffer.from(bigLic + lic.filter(f => fs.existsSync(`${ROOT}/${f}`)).map(f => `==== ${path.basename(path.dirname(f))}/${path.basename(f)}\n\n${fs.readFileSync(`${ROOT}/${f}`, 'utf8').trim()}\n`).join('\n\n')));

// 6. Is it clean?
const bad = [], zlib = await import('node:zlib'), TELLS = /\/tmp\/|\brig\/(?:gate|look|jobs|sync|lib)|shots\/lead|scratchpad|claude-0|\/home\/user|\/root\/|sourceMappingURL|localhost|127\.0\.0\.1/;
for (const [n, b] of write) { if (b.length > 32 * 1048576 && !opt.big) bad.push(`${n} is ${MB(b.length)} MB`); const t = (n.endsWith('.z.bin') ? zlib.inflateRawSync(b) : b).toString('latin1'), m = TELLS.exec(t); if (m) bad.push(`${n} says "${t.slice(Math.max(0, m.index - 60), m.index + 60).replace(/[^\x20-\x7e]/g, '.')}"`); if (/\.(js|css|html)$/.test(n)) for (const u of new Set(t.match(/https?:\/\/[\w.-]+[^\s'"`<>)\\]{0,40}/g) || [])) if (!/^https?:\/\/(x\/|www\.w3\.org|github\.com|threejs\.org|jcgt\.org|[\w.-]+$)/.test(u) && opt.links) console.log('  link in', n, u); }
if (write.size > 256 && !opt.big) bad.push(`${write.size} files`); if (bad.length) { bad.forEach(b => console.error('  ' + b)); stop('the package is not clean'); }
fs.rmSync(OUT, { recursive: true, force: true }); for (const [n, b] of write) { fs.mkdirSync(path.dirname(`${OUT}/${n}`), { recursive: true }); fs.writeFileSync(`${OUT}/${n}`, b); }

// 7. What came out
const G = {}; for (const t of [...table, ...[...write].filter(([n]) => !n.startsWith('a/')).map(([n, b]) => ({ from: n, was: b.length, now: b.length }))]) { const g = G[group(t.from)] ||= { was: 0, now: 0, files: 0 }; g.was += t.was; g.now += t.now; g.files += t.now ? 1 : 0; }
const all = [...write.values()].reduce((a, b) => a + b.length, 0); for (const [g, v] of Object.entries(G).sort((a, b) => b[1].now - a[1].now)) console.log(g.padEnd(14), MB(v.was).padStart(8), MB(v.now).padStart(8), String(v.files).padStart(4)); console.log(`${write.size} files, ${MB(all)} MB, ${((Date.now() - T0) / 1000).toFixed(0)} s, in ${OUT}`);
// For the one who publishes: which files in which call (at most 60 MB each), the page itself last, so that a half finished update never asks for something that is not there yet.
if (opt.calls) { const parts = [[]]; let n = 0; for (const [f, b] of [...write].filter(([f]) => f !== 'index.html').sort((a, b) => a[0].startsWith('js/') - b[0].startsWith('js/'))) { if (n + b.length > 60e6) { parts.push([]); n = 0; } parts.at(-1).push({ as: f, path: `${OUT}/${f}` }); n += b.length; } parts.at(-1).push({ as: 'index.html', path: OUT + '/index.html' }); fs.writeFileSync(opt.calls, JSON.stringify(parts, null, 1)); console.log(`${parts.length} calls: ${parts.map(p => p.length + ' files').join(', ')}, in ${opt.calls}`); }
if (opt.report) fs.writeFileSync(opt.report, JSON.stringify({ table, code: Object.fromEntries(Object.entries(r.metafile.outputs)[0][1].inputs ? Object.entries(Object.entries(r.metafile.outputs)[0][1].inputs).map(([k, v]) => [k, v.bytesInOutput]) : []) }, null, 1));
const idle = []; { const w = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? w(d + '/' + e.name) : /\.js$/.test(e.name) && !used.has(path.relative(ROOT, d + '/' + e.name)) && idle.push(path.relative(ROOT, d + '/' + e.name)); }; w(ROOT + '/src'); } if (idle.length) console.log('code that nothing uses:', idle.join(' '));
// Pictures and shapes that no code names: a hint, not a rule. MADE = names put together at run time (guns/models.js, people-outfit.js, people.js, robots/look.js, tex.js, terrain.js, audio/bank.json).
const MADE = /\/(guns-\w+\.glb|you\/[\w-]+\.bin|people-\w+_[cn]\.\w+|grain\d\.webp|g\d_[cn]\.jpg|rough_\d\.jpg)$|^assets\/(audio|fonts)\//, lone = Object.keys(names).filter(f => /^assets\//.test(f) && !MADE.test(f) && !words.includes(path.basename(f))); if (lone.length) console.log('in the package, but no code names them (add a rule to OUT in assets.mjs if that stays so):', lone.map(f => `${path.basename(f)} ${MB(write.get(names[f]).length)}`).join(', '));
const wide = table.filter(t => t.now > 5e5 && !t.why && /\.(webp|jpg|png)$/.test(t.from)); if (wide.length) console.log('big pictures without a rule (PIC in assets.mjs):', wide.map(t => `${path.basename(t.from)} ${MB(t.now)}`).join(', '));
