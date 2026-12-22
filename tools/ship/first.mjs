// Writes first.json: what the game asked for before its title was ready, in that order, by the names the files have in the source. test.mjs --first=FILE and node.mjs (FIRST=FILE) call it; build.mjs reads the result.
import fs from 'node:fs'; import path from 'node:path';
export function writeFirst(root, order, out) { const js = fs.readdirSync(root + '/js').find(f => /^live-free/.test(f)), N = JSON.parse(/\{"assets\/.*?\}/s.exec(fs.readFileSync(`${root}/js/${js}`, 'utf8'))[0]), back = new Map(Object.entries(N).map(([f, n]) => [n, f])), L = [...new Set(order.map(n => back.get(n)).filter(Boolean))];
  fs.writeFileSync(out, JSON.stringify(L).replaceAll('","', '",\n"') + '\n'); return `${L.length} names in ${path.basename(out)}`; }
