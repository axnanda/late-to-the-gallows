// Sitting in one of their machines: his chair (120 m), the deck (60 m, 45 s) or the phone. You see with its eyes, it goes where you go, a little late,
// and WARDEN listens to your handwriting. Your own body stays where it is: half deaf, and seen by the same rules as ever.
// Also what you can do to the people in the chairs without hurting them: talk, pull the plug.
import * as THREE from 'three';
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = L => L[Math.floor(Math.random() * L.length)];
const NAME = { humanoid: 'Hand', dog: 'Dog', mule: 'Mule', sentry: 'Sentry', hunter: 'Hunter', quad: 'Hunter', fibre: 'Thread' }, NUM = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], TENS = ['', '', 'Twenty', 'Thirty', 'Forty'];
const spoken = n => n < 20 ? NUM[n] : TENS[n / 10 | 0] + (n % 10 ? '-' + NUM[n % 10].toLowerCase() : '');
// Whoever sits here talks like this. The card says how; the three lines are for ears that listened.
const VOICE = {
  dale: { how: 'He is polite, and he talks about his knees.', ok: ['Yep. Knees are bad, eyes are fine.', 'All good up here, bud.'] }, kay: { how: 'She answers with a joke.', ok: ['Living the dream.', 'I am good. Are you good?'] },
  thib: { how: 'He is tired, and he is polite about it.', ok: ['Good. I would like a coffee.', 'Present. Cold, but present.'] }, reese: { how: 'She never uses two words where one will do.', ok: ['Clear.', 'Good.'] }, micah: { how: 'He is nineteen and says sorry a lot.', ok: ['Yeah! Yes. Good. Sorry.', 'I think so? Yes. All good.'] } };
export function createRide(ctx, M) {
  const P = ctx.player, input = ctx.input, camera = ctx.camera, ev = ctx.events, R = { u: null }, B = () => ctx.brain, T = () => ctx.brain?.machines, eye = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3(), trail = []; let chair = null, ask = null, t = 0, up = 0, act = 0, from = '', left = 0, held = 0, lastYaw = 0;
  const label = u => `${NAME[u.kind] || 'Machine'} ${u.num ?? u.tele?.num ?? ''}`.trim(), word = u => `${spoken(u.num ?? u.tele?.num ?? 0)}`;
  const chairs = () => T()?.on ? (T().crew || []).filter(u => u.chair) : [], sitting = u => u.alive && !u.asleep && !u.tied && u.seated && D(u, u.chair) < 1.2;
  // What can be ridden from here, one of each kind first, then the nearest.
  function bodies(reach, all = T()?.bodies || []) {
    const L = all.filter(u => u.alive && u.tele && u.tele.mode !== 'lost' && u.tele.mode !== 'yours' && u.tele.st !== 'dock' && u.tele.st !== 'broken' && u.kind !== 'fibre' && D(u, P.pos) < reach).sort((a, b) => D(a, P.pos) - D(b, P.pos)), seen = new Set(), first = L.filter(u => !seen.has(u.kind) && seen.add(u.kind)); return [...first, ...L.filter(u => !first.includes(u))].slice(0, 6);
  }
  const busyWith = u => ({ ridden: 'somebody is in it', warden: 'WARDEN is steering it', loop: 'on its round' })[u.tele.mode] || 'standing still';
  R.choose = (q, title, text) => {
    const L = bodies(q.reach); if (!L.length) { ctx.hud.note(T()?.on ? 'No machine within reach answers.' : 'The screens are dark.', 3); return; } chair = q;
    ctx.hud.choose(title, L.map(u => ({ name: label(u), note: `${Math.round(D(u, P.pos) / 5) * 5} m away, ${busyWith(u)}`, run: () => { if (!B().ride(u, { x: P.pos.x, z: P.pos.z, reach: q.reach, most: q.most })) ctx.hud.note(T()?.why || 'It will not let you in.', 3); } })), { text, leave: 'Leave it alone' });
  };
  // From the deck: 60 metres, 45 seconds, and it hears you sooner.
  R.deck = (u, reach = 60) => { chair = { reach, secs: 45, most: 60 }; M.deck = false; if (!B().ride(u, { x: P.pos.x, z: P.pos.z, reach, most: 60 })) { chair = null; ctx.hud.note('It will not let you in.', 3); } };
  // ---- what stands near you: a chair, or somebody in one
  R.offers = () => {
    if (R.u || !T()?.on || P.vehicle) return null; let best = null, d = 1.9; for (const u of chairs()) { const k = D(P.pos, u.chair); if (k < d) { d = k; best = u; } } if (!best) return null;
    const u = best, p = u.op, c = { x: u.chair.x, y: P.pos.y + .9, z: u.chair.z }, V = VOICE[p.id] || VOICE.dale, near = D(u, u.chair) < 1.2 && u.alive;
    if (sitting(u)) return !p.asked ? { id: 'talk' + p.id, name: `Talk to ${p.name}`, at: c, hold: 1.2, rank: 4, pose: 'none', ok: !P.aim, why: 'Not over a gun', run() { const W = B().machines.talk?.(p), done = how => { const r = B().machines.chair(u, 'talk', how); if (r === 'turns away') { ctx.hud.note(`${p.name} puts the headset back on and looks at the other end of the farm.`, 5); return; } if (r === 'shouts') return; if (r === 'goes home') { ctx.hud.note(`${p.name} takes off the headset, finds the keys and does not look back.`, 5); M.story?.add?.('talk', `You talked ${p.name} into going home`, P.pos, { big: true }); } else ctx.hud.note(`${p.name} is not going anywhere.`, 3); }; if (!W) return done(); ctx.hud.choose(`"${W.open}"`, W.list.map(q => ({ name: q.text, note: '', run: () => done(q.how) })), { leave: 'Say nothing and step back' }); } } : { id: 'plug' + p.id, name: 'Pull the plug', at: c, hold: .8, rank: 4, run() { B().machines.chair(u, 'unplug'); ctx.audio?.play?.('click'); ctx.hud.note(`${p.name} is out for twenty seconds. ${p.name} has also seen you.`, 4); } };
    if (near && !u.asleep && !u.tied) return null;
    return { id: 'chair' + p.id, name: near ? 'Reach past him to the sticks' : 'Sit down at the sticks', at: c, hold: .8, rank: 4.2, run() { R.choose({ reach: 120, chair: u, op: p, name: p.name, voice: p.id }, `${p.name}'s chair`, `${V.how} They will ask now and then whether ${p.name} is still there.`); } };
  };
  // RIDERS: what lies beside a chair tells you what to say to whoever sits in it. Once each. Dale, Kay and Tib you learn by listening.
  const SIGNS = { reese: ['Read the clipboard', 'Reese: "Training hours: 961 of 1,000." The last page wants her signature. It says the machines may work without her after that.'], micah: ['Look at the ball of thread', 'Glass thread, wound on a stick, thick as a head. Beside it a list: "Sundays. North side done. Hemlocks still full of it."'] };
  R.signs = () => { if (R.u || !T()?.on || P.vehicle) return null; for (const u of chairs()) { const q = SIGNS[u.op.id]; if (!q || T().knows(u.op.id) || u.op.asked || D(P.pos, u.chair) > 2.1) continue; return { id: 'sign' + u.op.id, name: q[0], at: { x: u.chair.x, y: P.pos.y + .7, z: u.chair.z }, hold: 1, rank: 4.1, run() { T().learn(u.op.id); ctx.hud.note(q[1], 8); } }; } return null; };
  // ---- in and out. The phone and the deck come in through the event as well.
  ev.on('tele:ride', d => enter(d.unit)); ev.on('tele:rideover', d => { if (R.u) { from = d.why; leave(d.why === 'caught' ? 'Somebody has noticed whose hands these are.' : 'The picture tears and is gone.', d); } });
  for (const n of ['seize', 'takedown', 'down']) ev.on(n, () => R.u && R.out('')); ev.on('body:wounded', () => R.u && R.out('Something hits you. The real you.'));
  function enter(u) {
    if (!u || R.u) return; const q = chair || { reach: 120 }; chair = null; R.u = u; R.q = q; R.who = q.voice || pick(Object.keys(VOICE)); R.name = q.name || (VOICE[R.who] && ctx.brain.machines.crew?.find(v => v.op.id === R.who)?.op.name) || 'Dale'; t = 0; up = 0; left = q.secs || 0; ask = null; trail.length = 0; R.yaw = u.yaw; R.pitch = 0; lastYaw = u.yaw; R.home = { x: u.x, z: u.z }; M.riding = true; P.camOff = true; P.canAct = false; P.holding = null; P.aim = 0; ctx.gfx.view.zoomMask = 0; if (u.robot) { R.was = u.robot.visible; u.robot.visible = false; } ctx.gfx.cut?.(); ctx.forest && (ctx.forest.instant = true); ctx.audio?.play?.('hack'); panel(true);
    { const k = a => input.label?.(a) || ''; ctx.hud.keys?.([[input.pad ? 'Left stick' : ['fwd', 'left', 'back', 'right'].map(k).join(' '), 'walk'], [k('sprint'), 'run'], [k('use'), 'its hands'], [k('dark') || k('pause'), 'take the headset off']], 8); } M.story?.add?.('ride', `You sat in ${label(u)}`, P.pos);
  }
  R.out = why => { if (!R.u) return; from = 'you'; B().ride(null); leave(why); };
  function leave(text, d) {
    const u = R.u; R.u = null; M.riding = false; ask = null; if (u?.robot) u.robot.visible = R.was !== false; P.camOff = false; up = 1.2; ctx.gfx.view.thermal = 0; ctx.gfx.cut?.(); panel(false); if (text) ctx.hud.note(text, 4);
    if (d?.why === 'caught') { ev.emit('radio', { who: R.name === 'Dale' ? 'Kay' : 'Dale', text: `That is not ${R.name} in there. Somebody look in the trailer.` }); B().raise?.(1); const c = { x: d.x ?? P.pos.x, z: d.z ?? P.pos.z }; B().units.filter(v => v.alive && v.kind === 'guard' && !v.asleep && !v.gone && !v.woods).sort((a, b) => D(a, c) - D(b, c)).slice(0, 2).forEach((v, i) => B().errand?.(v, { x: c.x + (i ? 1.6 : -1.6), z: c.z + 1, secs: 8, look: true, name: 'trailer' })); M.story?.add?.('why', 'They noticed whose hands were in the machine.', c, { big: true }); }
  }
  // ---- "Fourteen, you good?" Eight seconds, three lines.
  ev.on('tele:checkin', () => {
    if (!R.u) return; const others = Object.keys(VOICE).filter(k => k !== R.who).sort(() => Math.random() - .5).slice(0, 2), L = [{ text: pick(VOICE[R.who].ok), right: true }, ...others.map(k => ({ text: pick(VOICE[k].ok) }))].sort(() => Math.random() - .5); ask = { t: 8, list: L }; ev.emit('radio', { who: R.name === 'Kay' ? 'Dale' : 'Kay', text: `${word(R.u)}, you good? ${R.name}?` }); draw();
  });
  function answer(i) { const q = ask?.list[i]; if (!q) return; ask = null; ev.emit('radio', { who: 'You', text: q.text }); if (!q.right) { T().odd(30); setTimeout(() => R.u && ev.emit('radio', { who: 'Kay', text: `Who is in ${word(R.u)}?` }), 1600); } else ev.emit('radio', { who: R.name === 'Kay' ? 'Dale' : 'Kay', text: 'Okay. Okay.' }); draw(); }
  // ---- its hands: open the gate, press another one's button, look at yourself
  function reach(u) {
    const G = ctx.site?.gate, hands = u.kind === 'humanoid'; if (hands && G && !G.open && !G.broken && D(u, G) < 4.5) return { id: 'gate', name: 'Open the gate', time: 4, run() { ctx.site.openGate(true); M.story?.add?.('ride', 'Their own machine opened the gate for you', G, { big: true }); } };
    if (hands) for (const v of T().bodies) if (v !== u && v.alive && v.tele && !v.tele.K.fly && v.tele.mode !== 'lost' && D(u, v) < 1.7) return { id: 'stop' + v.id, name: `Press the red button on ${label(v)}`, time: 2.2, run() { T().act(v, 'stop', { behind: true }); T().odd(10); } };
    if (D(u, P.pos) < 2.4 && t > 3) return { id: 'self', name: 'Look at yourself', time: 1, run() { ctx.hud.note('So that is what you look like from outside. You should sit up.', 4); held = -4; } }; return null;
  }
  // ---- every frame, before the brain moves its bodies
  R.steer = dt => {
    if (up > 0 && (up -= dt) <= 0) P.canAct = true; if (!R.u) return; const u = R.u, S = T().stick, K = u.tele.K; t += dt; if (!P.alive || !u.alive || u.tele.mode !== 'yours') { if (u.tele.mode !== 'yours' || !u.alive) { leave('The picture tears and is gone.'); return; } } if (left > 0 && (left -= dt) <= 0) return R.out('The deck is out of breath.'); if (input.hit('dark') || input.hit('look')) return R.out('');
    R.yaw = wrap(R.yaw - input.look.x); R.pitch = clamp(R.pitch - input.look.y, -1.1, .9); const lag = clamp(((T().tele?.lag?.(u) ?? 160) + 20) / 1000, .12, .5); trail.push({ t, yaw: R.yaw, x: input.move.x, z: -input.move.y, run: input.is('sprint') || input.is('run') }); while (trail.length > 2 && trail[1].t < t - lag) trail.shift(); const q = trail[0]; S.x = q.x; S.z = q.z; S.run = !!q.run; const e = wrap(q.yaw - lastYaw); lastYaw = q.yaw; S.yaw = q.yaw + clamp(e * 3, -.1, .1); S.pitch = R.pitch; S.up = K.fly ? (input.is('jump') ? 1 : 0) - (input.is('crouch') ? 1 : 0) : 0;
    if (K.thermal && input.hit('thermal')) ctx.gfx.view.thermal = ctx.gfx.view.thermal > .5 ? 0 : 1; if (ask) { for (let i = 0; i < 3; i++) if (input.hit(['primary', 'sidearm', 'heavy'][i]) || /* XBOX: left, up, right on the cross */ input.pad && input.hit(['kit2', 'kit1', 'kit3'][i])) { answer(i); break; } if (ask && (ask.t -= dt) <= 0) { ask = null; T().odd(20); ev.emit('radio', { who: 'Kay', text: `${word(u)}? Hello?` }); draw(); } }
    const o = !ask && reach(u); if (o && (input.is('use') || held < 0)) { if (held < 0) held += dt; else { held += dt; S.act = 'reach'; if (held >= o.time) { held = 0; o.run(); } } } else { S.act = null; held = held < 0 ? Math.min(0, held + dt) : 0; } ctx.hud.prompt(o && held >= 0 ? (held > .05 ? `E|Hold: ${o.name} ${Math.round(held / o.time * 100)}%` : `E|${o.name}`) : null); if (D(u, R.home) > 40) T().odd(dt * .5); tell();
  };
  // ---- after it has moved: its eyes are yours
  R.look = dt => {
    const u = R.u; if (!u) return false; const r = u.robot; if (r?.eyes) r.eyes(eye, dir); else eye.set(u.x, u.y + (u.tele.K.eye || .3), u.z); if (r?.visible) r.visible = false; const off = clamp(wrap(R.yaw - u.yaw), -1.25, 1.25); R.yaw = wrap(u.yaw + off); const c = Math.cos(R.pitch); at.set(-Math.sin(R.yaw) * c, Math.sin(R.pitch), -Math.cos(R.yaw) * c); camera.position.copy(eye).addScaledVector(at, .06); camera.up.set(0, 1, 0); camera.lookAt(eye.x + at.x * 5, eye.y + at.y * 5, eye.z + at.z * 5); if (Math.abs(camera.fov - 86) > .1) { camera.fov = 86; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); return true;
  };
  // ---- the edge of the headset: always there, never moving
  let box = null, line = null, old = '';
  function panel(on) { if (!box) { box = document.createElement('div'); box.className = 'h-set'; box.innerHTML = '<i></i><p class="who"></p><p class="feel"></p>'; ctx.hud.root?.append?.(box); line = box.querySelector('.who'); R.feel = box.querySelector('.feel'); } box.classList.toggle('on', on); old = ''; draw(); if (!on) ctx.hud.prompt(null); }
  function tell() { const u = R.u, y = T().tele?.you || T().you, k = y ? y.odd / (y.most || 100) : 0, link = Math.round(100 * (u.tele.link ?? 1)), s = `${label(u)}   battery ${Math.round(100 * (u.tele.batt ?? 1))} %   picture ${link} %${left > 0 ? `   ${Math.ceil(left)} s` : ''}`, f = k < .3 ? '' : k < .6 ? `${R.name} never walked like this.` : k < .85 ? 'They are talking about you.' : 'They know in a moment.'; if (s + f === old) return; old = s + f; line.textContent = s; R.feel.textContent = f; }
  const draw = () => ctx.hud.lines?.(ask?.list.map(q => q.text) || null);
  R.reset = () => { if (R.u) { if (R.u.robot) R.u.robot.visible = true; R.u = null; M.riding = false; P.camOff = false; panel(false); } ask = null; up = 0; left = 0; chair = null; };
  return R;
}
