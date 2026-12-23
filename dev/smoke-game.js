// Does smoke hide him where he sees smoke? The launcher's smoke in the whole game: 3 to 36 s after, a man at the grenade must not be seen from any side, and when the smoke has gone he must.
//   node --max-old-space-size=2000 dev/node/run.mjs dev/smoke-game.js ""
return await (async () => {
const button = re => [...document.querySelectorAll('button')].find(b => re.test(b.textContent)), wait = async (f, n = 600) => { for (let i = 0; i < n; i++) { if (f()) return true; go(.05, .05); await sleep(30); } return false; };
if (LF.M.phase === 'title') { LF.M.way = 'loud'; document.querySelector('.start')?.click(); } if (!await wait(() => LF.M.phase === 'loadout')) return 'FAIL no van'; await sleep(700); go(1.5, .05); await wait(() => button(/Shut the doors/)); LF.ctx.loadout.preset('metal'); await sleep(200); go(.6, .05); button(/Shut the doors/).click(); if (!await wait(() => LF.M.phase === 'play')) return 'FAIL no start'; await sleep(300); go(1, 1 / 30); LF.ctx.state.god = true;
const X = LF.ctx, H = (x, z) => X.terrain.height(x, z), F = X.matter.fields, W = X.matter.weather.wind; const x = -20, z = 396; let bad = 0;
// from four sides at 9 m, eye height: how much of a man at the grenade shows. 1 all, 0 hidden
const shows = (x, z) => [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2, ex = x + Math.cos(a) * 14, ez = z + Math.sin(a) * 14; return F.clear(ex, H(ex, ez) + 1.65, ez, x, H(x, z) + 1.3, z); });
for (const [load, cx, secs] of [['smoke', x, 40]]) { const V3 = X.player.pos.constructor; X.guns.shoot({ id: 'gl', origin: new V3(cx, H(cx, z) + 14, z), dir: new V3(.01, -1, 0), by: 'you', spread: 0, load });
  let t = 0; for (const q of [3, 8, 15, 25, 36, 52]) { go(q - t, 1 / 30); t = q; const s = shows(cx, z), most = Math.max(...s); const ok = q < 40 ? most < .25 : most > .8; if (!ok) bad++; say(`${ok ? 'PASS' : 'FAIL'}  ${load} ${q} s after: a man at the grenade shows ${s.map(v => v.toFixed(2)).join(' ')}   wind ${Math.hypot(W.x, W.z).toFixed(2)} m/s, puffs drawn by the engine ${X.fxe?.pool}`); } }
return bad ? 'FAIL' : 'SMOKE PASS'; })();
