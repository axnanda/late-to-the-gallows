// For node.mjs and test.mjs: walks through everything a player can bring onto the screen and notes which files each part asks for.
const c = LF.ctx, M = LF.M;
phaseIs('title, by itself'); await quiet(); phaseIs('van'); document.querySelector('.start')?.click?.(); LF.M.openVan(false); go(3); await quiet();
phaseIs('every gun and thing'); for (const id of c.guns.ids) c.guns.model(id); await c.guns.need(['mud', 'map', 'scope4', 'binos']); await quiet();
phaseIs('every piece of clothing'); const W = { head: ['none', 'beanie', 'boonie', 'headset', 'helmet', 'rig'], top: ['flannel', 'wool', 'canvas', 'shell', 'cold', 'ghillie'], legs: ['canvas', 'wool', 'softshell'], feet: ['pac', 'hiker', 'mocs'], hands: ['bare', 'wool', 'leather', 'tac', 'thin'], vest: ['none', 'belt', 'rig', 'plates'], pack: ['none', 'ruck', 'tech', 'frame'] }, person = c.loadout?.person || c.player?.person || c.player?.body3;
for (let i = 0; i < 12; i++) { const q = {}; for (const k in W) q[k] = W[k][i % W[k].length]; if (i === 11) { q.top = 'cold'; q.head = 'helmet'; } try { await (person?.dress ? person.dress(q) : c.people?.dress?.(q)); } catch (e) { say('dress ' + e.message); break; } } await quiet();
phaseIs('hill'); [...document.querySelectorAll('button')].find(x => /Shut the doors/.test(x.textContent))?.onclick?.(); for (let i = 0; i < 25; i++) { go(.2); await sleep(120); } c.state.god = true; say('phase ' + M.phase); await quiet();
phaseIs('drive'); tap('KeyE'); go(3); key('KeyW'); go(12); key('KeyW', false); await quiet();
phaseIs('farm'); for (const [x, z] of [[-80, 400], [-60, 380], [-120, 420]]) { tele(x, z, x - 10, z + 10); go(4); await sleep(300); } await quiet();
phaseIs('woods'); for (const [x, z] of [[300, -160], [500, 500], [-500, -400], [-600, 300], [200, 700]]) { tele(x, z, x + 10, z); go(3); await sleep(200); } await quiet();
phaseIs('phone and map'); tap('KeyP'); go(2); await sleep(600); tap('KeyP'); go(1); tap('KeyN'); go(2); await sleep(600); tap('KeyN'); go(1); await quiet();
phaseIs('night'); try { c.clock?.skip?.(8, {}); } catch (e) { say('skip ' + e.message); } go(20); await quiet();
for (const p of ['before the title is ready', 'title, by itself', 'van', 'every gun and thing', 'every piece of clothing', 'hill', 'drive', 'farm', 'woods', 'phone and map', 'night']) { say(sum(p)); if (p[0] !== 'b') say('    ' + [...asked].filter(([, q]) => q.phase === p).map(([f, q]) => f.replace(/^a\//, '').replace(/\.[0-9a-f]{10}/, '') + (q.n > 1 ? ' x' + q.n : '')).join(' ')); }
say('twice: ' + ([...asked].filter(([, q]) => q.n > 1).map(([f, q]) => f + ' x' + q.n).join(' ') || 'nothing'));
