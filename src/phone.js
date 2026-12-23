// createPhone(ctx): the handset in your left hand, and the notebook for when nothing on you may be switched on. Same pages, same data (ctx.maker), two bodies.
// Three positions: down, held (low, you walk and shoot past it) and up (in front of you, the mouse is free, you can type). The world never stops.
import * as THREE from 'three';
import { createSurface } from './maker/surface.js';
import { createHandset } from './maker/handset.js';
import { createBook, paint as paper, wire, PAGE } from './maker/book.js';
import { drawCracks, drawWear } from './maker/cracks.js';
import { h, clear, btn, icon, sharp } from './maker/dom.js';
import { askApp, makeApp, waitApp, notesApp } from './maker/apps.js';
import { homeApp, linksApp, cameraApp, radioApp, garble, panelView } from './maker/apps-phone.js';
import { mapApp } from './maker/map.js';
import { createLinks } from './maker/links.js';
/* XBOX: */ import { phonePad } from './maker/pad.js';
import { GEAR } from './signal.js';
const V3 = THREE.Vector3, lerp = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t), NAMES = { ask: 'Ask', make: 'Make', map: 'Map', links: 'Links', camera: 'Camera', wait: 'Clock', radio: 'Radio', notes: 'Notes' }, PAPER = ['ask', 'make', 'map', 'wait', 'notes'];
// What it gives away: radio 0..10 like all other gear. Off = nothing, whatever the screen does.
GEAR.phone ??= { name: 'Handset', kind: 'digital', slot: 'kit', rf: 1.2, busy: 5, gives: ['maker', 'links'], note: 'Maps, links, a camera, and somebody to ask. Its radio can be heard; there is a switch on the side.' };
GEAR.notebook ??= { name: 'Notebook and pencil', kind: 'analog', slot: 'kit', rf: 0, gives: ['maker'], note: 'Paper asks nobody and tells nobody.' };

export function createPhone(ctx, opt = {}) {
  const mk = ctx.maker, set = mk.store.data.set, host = h('div.mk-root'), ph = { state: 'down', which: null, app: '', bright: set.bright ?? 1, has: { phone: true, book: true }, el: host, fov: 46 }, links = createLinks(ctx, mk); (opt.parent || document.getElementById('ui') || document.body).append(host); mk.device = ph; ph.links = links;
  Object.defineProperty(ph, 'up', { get: () => ph.state === 'up' }); const S = mk.situation, dev = {}; let busyT = 0, clock = 0, tick = 0, scanT = 0, night = false, still = false, stash = null, wake = null;
  const sound = (n, o) => { const m = { ok: 'ui_ok', no: 'ui_no', tick: 'ui_tick', shot: 'selector', up: 'cloth_1', down: 'cloth_2', page: 'map_open' }[n] || n; ctx.audio?.play?.(m, { gain: .45, ...o }); };
  const heard = [], photos = []; let since = null;

  // ------------------------------------------------------------ the radio: honest bars, and a switch
  ph.air = v => { if (v !== undefined) { set.air = !!v; mk.store.save(); sound(v ? 'ui_off' : 'ui_on'); tell(); mk.changed('air'); if (v) links.stop(); } return set.air; };
  const carried = () => ph.has.phone, radio = () => carried() && !set.air;
  // Their mast is the only one in the valley. Bars: distance to it, and what stands in between.
  let bars = 0; function measure() { const O = ctx.site?.objectives?.relay, p = S.player(); if (ctx.signal?.on?.has('jammer') || ctx.matter?.jammed?.(p)) return 0; if (!O) return opt.bars ?? 2; if (O.alive === false || ctx.mission?.layers?.mast?.on === false) return 0; const y0 = p.y + 1.5, x1 = O.x, z1 = O.z, T = ctx.terrain, y1 = (O.y ?? T?.height?.(x1, z1) ?? 0) + 24, d = Math.hypot(x1 - p.x, z1 - p.z); let under = 0; if (T?.height) for (let i = 1; i < 24; i++) { const k = i / 24, g = T.height(p.x + (x1 - p.x) * k, p.z + (z1 - p.z) * k) - (y0 + (y1 - y0) * k); if (g > under) under = g; } return Math.max(0, Math.min(1, 1.12 - d / 1300 - under / 38)); }
  const quality = () => radio() ? bars : 0;
  function tell() { const on = radio(), sig = ctx.signal; if (sig?.set) sig.set('phone', on); const now = { on, bright: ph.state === 'up' && ph.which === 'phone' ? ph.bright : 0, rf: on ? GEAR.phone.rf : 0 }, k = JSON.stringify(now); if (k !== since) { since = k; ctx.events?.emit(on || now.bright ? 'phone:on' : 'phone:off', now); } }
  ctx.events?.on('radio', d => { if (!radio() || !d?.text) return; heard.push({ who: d.who || '?', text: garble(d.text, bars), hour: S.hour() }); if (heard.length > 60) heard.shift(); mk.changed('heard'); });
  // JOINS: another evening, another radio log (a new brain is made for each)
  let head = null; const fresh = () => { const B = ctx.brain; if (head === B) return; if (head) { heard.length = 0; for (const p of photos.splice(0)) try { URL.revokeObjectURL(p.url); } catch { /* gone */ } memo.clear(); mk.changed('heard'); } head = B; };

  // People and machines you have marked: live while the radio is on, otherwise where you last knew them to be.
  const memo = new Map(); const SHAPE = k => /uav|hunter|quad|drone|recon/.test(k) ? 'air' : /camera/.test(k) ? 'eye' : /sentry|robot|mule|dog|humanoid/.test(k) ? 'box' : 'man';
  function follow() { const t = ctx.state?.time ?? clock, on = radio(); for (const u of ctx.brain?.units || []) { if (u.alive === false || !u.tagged) { memo.delete(u.id); continue; } let m = memo.get(u.id); if (!m) memo.set(u.id, m = { id: u.id, name: u.name || u.kind, shape: SHAPE(u.kind), x: u.x, z: u.z, yaw: u.yaw, t }); if (on || u.seen) { m.x = u.x; m.z = u.z; m.yaw = u.yaw; m.t = t; } } }
  const contacts = () => { const t = ctx.state?.time ?? clock; return [...memo.values()].map(m => ({ ...m, old: t - m.t })); };

  // ------------------------------------------------------------ the two bodies
  function makeDevice(kind) {
    const phone = kind === 'phone', D = { kind, apps: {}, at: '', night: false }, setup = m => ctx.gfx?.setupMaterial?.(m) || m; D.body = phone ? createHandset({ setup }) : createBook({ setup }); D.body.root.visible = false; ctx.scene?.add(D.body.root);
    const page = h('div.mk-page'), nav = h('nav.mk-nav'), bar = h('header.mk-bar'), inn = h('div.mk-in', phone ? bar : null, page, nav), dim = h('div.mk-dim'), over = h('canvas.mk-over', { 'aria-hidden': 'true' }), under = phone ? null : h('canvas.mk-under', { 'aria-hidden': 'true' }), el = h('div.mk.' + (phone ? 'ph' : 'nb'), { role: 'dialog', 'aria-label': phone ? 'Handset' : 'Notebook' }, under, inn, dim, over); el.hidden = true; host.append(el); Object.assign(D, { el, page, nav, bar, dim, over, under, surface: createSurface(el, D.body.screen, D.body.aspect) });
    const u = D.u = { mk, ctx, paper: !phone, get night() { return D.night; }, get up() { return ph.up && ph.which === kind; }, get still() { return still; }, sound, names: NAMES, links, photos, heard, surface: D.surface, radio, air: v => ph.air(v), bars: quality, contacts, app: id => D.apps[id], go: (id, a) => ph.open(id, a), see: v => { D.see = v; el.classList.toggle('hollow', v); D.body.rear && (D.body.rear.visible = !v); D.body.root.traverse(o => { if (o.userData.lid) o.visible = !v; }); }, lower: hard => ph.close({ hard }), photo: () => { ph.open('camera'); }, bright: v => { if (v !== undefined) ph.setBright(v); return ph.bright; }, swap: () => ph.swap(), has: ph.has };
    const L = phone ? [homeApp, askApp, makeApp, mapApp, linksApp, cameraApp, waitApp, radioApp, notesApp] : [askApp, makeApp, mapApp, waitApp, notesApp]; for (const f of L) { const a = f(u); D.apps[a.id] = a; a.el.hidden = true; page.append(a.el); }
    if (phone) { D.time = h('b'); D.sig = h('canvas.sig', { role: 'img', 'aria-label': 'Signal' }); D.plane = btn(icon('plane'), () => ph.air(!set.air), 'plane', { 'aria-label': 'Radio off' }); bar.append(D.time, h('span.gap'), D.plane, D.sig); nav.append(btn('', () => ph.home(), 'homebar', { 'aria-label': 'First page' })); }
    else { D.tabs = {}; for (const id of PAPER) nav.append(D.tabs[id] = btn(D.apps[id].name, () => ph.open(id), 'tab')); }
    // canvases cannot wait for a typeface by themselves: draw again when the hand is here
    Promise.all((phone ? ['500 16px "National Park"', '700 16px "National Park"', '16px "B612"'] : ['16px "Covered By Your Grace"', '500 16px "National Park"']).map(f => document.fonts?.load(f))).then(() => { for (const a of Object.values(D.apps)) if (a.shown) a.redraw(); }).catch(() => {});
    el.addEventListener('pointerdown', e => { e.stopPropagation(); if (ph.state === 'held') ph.raise(); }); for (const n of ['pointerup', 'click', 'contextmenu', 'wheel']) el.addEventListener(n, e => { if (n === 'contextmenu') e.preventDefault(); e.stopPropagation(); }); return D;
  }
  const device = k => dev[k] ||= makeDevice(k); ph.device = device;
  ph.pick = () => ph.has.phone && (set.tool !== 'book' || !ph.has.book) ? 'phone' : ph.has.book ? 'book' : null;
  // carry({phone, notebook}): what is really on you. A map or note never needs the radio, the handset does what it can without it.
  // As long as the kit has no item called phone, nobody can choose one, so everybody has one.
  ph.carry = c => { if ('phone' in c) ph.has.phone = !!c.phone || !!ctx.kit?.items && !ctx.kit.items.phone; if ('notebook' in c) ph.has.book = !!c.notebook; if (ph.which && !ph.has[ph.which]) ph.close({ hard: true }); tell(); return ph; }; mk.carry = ph.carry;
  mk.panels.where = () => ph.has.phone ? 'phone' : 'book';

  // ------------------------------------------------------------ pages
  function show(D, id, arg) { const a = D.apps[id] || D.apps[D.kind === 'phone' ? 'home' : 'ask'], old = D.apps[D.at]; if (old && old !== a) { old.hide(); old.el.hidden = true; } a.el.hidden = false; D.at = a.id; ph.app = a.id; D.el.dataset.app = a.id; if (D.tabs) for (const k in D.tabs) D.tabs[k].classList.toggle('on', k === a.id); a.show(arg); set.lastApp = a.id; mk.store.save(); }
  ph.home = () => { const D = dev[ph.which]; if (!D) return; if (D.apps[D.at]?.back?.()) return; show(D, D.kind === 'phone' ? 'home' : 'ask'); sound('tick'); };
  // open('ask'|'make'|'map'|..., argument): raises whatever you carry and shows that page
  ph.open = (id, arg) => { let k = ph.which && ph.state !== 'down' ? ph.which : ph.pick(); if (!k) return false; if (id && k === 'book' && !PAPER.includes(id)) { if (!ph.has.phone) return false; k = 'phone'; } if (!can()) return false; const D = device(k); if (ph.which && ph.which !== k) lay(dev[ph.which]); ph.which = k; const at = id || (D.at || set.lastApp) || (k === 'phone' ? 'home' : 'ask'); if (ph.up && D.at !== at) sound(k === 'book' ? 'page' : 'tick'); ph.raise(); show(D, at, arg); return true; };
  const can = () => opt.can ? opt.can() : !(ctx.player && (ctx.player.alive === false || ctx.mission?.drone));
  ph.swap = () => { const k = (ph.which || ph.pick()) === 'phone' ? 'book' : 'phone'; if (!ph.has[k]) return false; const at = dev[ph.which]?.at; set.tool = k; if (ph.state !== 'down') { lay(dev[ph.which]); ph.which = null; ph.state = 'down'; ph.open(k === 'phone' || PAPER.includes(at) ? at : null); } mk.store.save(); return true; };
  function lay(D) { if (!D) return; D.apps[D.at]?.hide(); D.k = 0; D.body.root.visible = false; D.el.hidden = true; D.u.see(false); }

  // ------------------------------------------------------------ up and down
  ph.raise = () => {
    if (ph.up) return; const D = dev[ph.which]; if (!D) return; ph.state = 'up'; sound('up'); D.el.hidden = false; const I = ctx.input; if (I && !stash) { stash = { unlock: I.onUnlock, free: I.free, locked: I.locked }; I.onUnlock = () => {}; I.free = false; I.unlock?.(); } const P = ctx.player; if (P) { ph.held = P.holding; P.holding = 'phone'; P.aim = 0; } D.apps[D.at]?.show?.(); tell(); ctx.events?.emit('maker:open', { with: D.kind }); requestAnimationFrame(watch);
  };
  // close({now}) at once and without taking the mouse back (the page is hidden, the run is over); close({hard}) puts it away; close({hold:true}) lets it hang low in the hand, still lit
  ph.close = (o = {}) => {
    if (ph.state === 'down') return; const D = dev[ph.which], was = ph.state; ph.state = o.hold && D?.kind === 'phone' ? 'held' : 'down'; sound('down'); if (D) { if (ph.state === 'down') D.apps[D.at]?.hide(); document.activeElement?.blur?.(); } const P = ctx.player; if (P?.holding === 'phone') P.holding = null;
    if (was === 'up' && stash) { const I = ctx.input, s = stash; stash = null; I.free = s.free; const back = () => { if (I.onUnlock === hold) I.onUnlock = s.unlock; }, hold = () => {}; I.onUnlock = hold; I.flush?.(); if (s.locked && !s.free && !o.now) { I.lock?.(); setTimeout(back, 500); } else back(); } if (o.now) lay(D); tell(); ctx.events?.emit('maker:close', {});
  };
  ctx.events?.on?.('maker:build', () => { if (ph.up && ctx.matter?.craft?.ghost) ph.close({ hard: true }); }); // you cannot pick a spot through a page
  const hidden = () => { if (document.hidden) ph.close({ now: true }); }; document.addEventListener('visibilitychange', hidden); const watch = () => { if (ph.state === 'down') return; if (!live()) return ph.close({ now: true }); if (!ctx.manual && !opt.live) host.classList.toggle('asleep', performance.now() - fed > 700); requestAnimationFrame(watch); }; let fed = performance.now(); // a pause card must not have a phone lying on it: when the game stands still, so does this
  ph.toggle = () => ph.up ? ph.close() : ph.open();
  // Keys, before the game sees them: P raises or lowers it, T asks, N is the map, U changes between handset and notebook, Escape goes back. P, T and N can be bound otherwise (input.bindings).
  const typing = e => /^(TEXTAREA|INPUT|SELECT)$/.test(e.target?.tagName || ''), take = e => { e.preventDefault(); e.stopImmediatePropagation(); }; const live = () => opt.live ? opt.live() : !ctx.mission || ctx.mission.phase === 'play' && ctx.player?.alive !== false && !ctx.mission.over;
  const is = (e, name, code) => (ctx.input?.bindings?.[name] || [code]).includes(e.code);
  function key(e) {
    if (wake && e.type === 'keydown' && !e.repeat) { take(e); wake(); return; } if (e.type !== 'keydown' || e.metaKey || e.ctrlKey || e.altKey || !live()) return; const T = typing(e); if (e.code === 'Escape' && ph.up) { take(e); const D = dev[ph.which]; if (T && document.activeElement?.value) { document.activeElement.blur(); return; } if (D.apps[D.at]?.back?.()) return; ph.close(); return; } if (T || e.repeat) return;
    if (is(e, 'phone', 'KeyP')) { take(e); ph.toggle(); } else if (is(e, 'ask', 'KeyT') && !ctx.mission?.drone) { take(e); if (ph.up && ph.app === 'ask') dev[ph.which].apps.ask.field.focus({ preventScroll: true }); else ph.open('ask'); } else if (is(e, 'map', 'KeyN') && !(ph.which !== 'phone' && ph.state === 'down' && ctx.mission?.items?.includes?.('map') && ph.pick() !== 'phone')) { take(e); ph.up && ph.app === 'map' ? ph.close() : ph.open('map'); } else if (e.code === 'KeyU' && ph.state !== 'down') { take(e); ph.swap(); }
  }
  const aside = e => { if (ph.up && e.target?.id === 'view' && e.button === 0) ph.close(); }; if (opt.keys !== false) { addEventListener('keydown', key, true); addEventListener('pointerdown', aside, true); }

  // ------------------------------------------------------------ where it is, every frame
  const C = new THREE.Matrix4(), M = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), E = new THREE.Euler(), p0 = new V3(), p1 = new V3(), one = new V3(1, 1, 1); let bob = 0;
  const pose = (x, y, z, rx, ry, rz, p, q) => { p.set(x, y, z); q.setFromEuler(E.set(rx, ry, rz)); };
  function flatView() { return opt.flat || innerHeight < 560 || innerWidth < 700; }
  function place(D, dt) {
    const cam = ctx.camera, me = ctx.eyes || cam, W = innerWidth, H = innerHeight, flat = flatView(), want = ph.which === D.kind && ph.state !== 'down' ? 1 : 0, low = ph.state === 'held' ? 1 : 0; D.k = want ? Math.min(1, (D.k || 0) + dt / (still ? .01 : .34)) : Math.max(0, (D.k || 0) - dt / (still ? .01 : .24)); D.low = lerp(D.low || 0, low, 1 - Math.exp(-dt * 12)); const on = D.k > 0; D.body.root.visible = on && !flat; if (!on) { if (!D.el.hidden) { D.el.hidden = true; /* SPEED: its painted pictures leave the chip, 13 MB */ ctx.gfx?.textures?.nap?.(D.body.root); D.surface.hide(); D.u.see(false); D.fit = 0; } return; } D.el.hidden = false; D.el.classList.toggle('flat', flat); D.el.classList.toggle('live', ph.up);
    if (flat) { const asp = D.body.aspect, tall = Math.round(Math.min(H - 12, (W - 12) / asp)); D.surface.flat((W - tall * asp) / 2, H - (H - (H - tall) / 2) * smooth(D.k) , tall); D.el.style.opacity = D.k < 1 ? D.k : ''; return; } D.el.style.opacity = '';
    const phone = D.kind === 'phone', t2 = Math.tan(cam.fov * Math.PI / 360), hgt = phone ? .152 : .1655, fill = phone ? .93 : .97, d = hgt / fill / (2 * t2), nx = phone ? -.3 : -.24, sway = ph.up ? .0004 : .004, sp = Math.min(1.4, (ctx.player?.speed || 0) / 3); bob += dt * (4 + sp * 5); const bx = Math.sin(bob * .5) * sway * (.3 + sp), by = Math.abs(Math.cos(bob * .5)) * sway * (.3 + sp), e = smooth(D.k), up = 1 - D.low;
    pose(nx * t2 * cam.aspect * d + bx, (phone ? 0 : -.003) * d + by, -d, phone ? -.045 : -.05, phone ? .1 : .07, phone ? .012 : .022, p0, Q0); pose(-.105 + bx, -.125 + by, -.33, -.72, .34, .16, p1, Q1); p0.lerp(p1, D.low); Q0.slerp(Q1, D.low); pose(-.1, -.3 * Math.max(1, t2 * 2 * d / .16), -d * .8 - .06, -1.1, .5, .35, p1, Q1); p1.lerp(p0, e); Q1.slerp(Q0, e); M.compose(p1, Q1, one); cam.updateMatrixWorld(); if (me !== cam) me.updateMatrixWorld(); C.multiplyMatrices(me.matrixWorld, M); C.decompose(D.body.root.position, D.body.root.quaternion, D.body.root.scale); D.body.root.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); D.surface.place(D.body.root, cam, W, H); void up;
    // laid out anew once it has come to rest, never on the way
    if (D.k === 1 && D.low < .02) { if (D.surface.fit(D.surface.tall)) { D.surface.place(D.body.root, cam, W, H); D.fit = 0; } }
  }
  // Cracks, smudges and sheen over the picture; paper, holes and wire for the notebook.
  function dress(D) { const w = D.surface.w, H = D.surface.h; if (D.fit === `${w}x${H}` || !w) return; D.fit = `${w}x${H}`; D.el.style.setProperty('--em', `${Math.max(12.5, Math.min(24, H / (D.kind === 'phone' ? 47 : 46)))}px`); const k = sharp(D.over, w, H), g = D.over.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, D.over.width, D.over.height); if (D.kind === 'phone') { const c = D.body.crop, m = D.over.width / c.w; drawWear(g, m, D.over.width, D.over.height); drawCracks(g, m, c.x, c.y); D.el.style.setProperty('--r', `${Math.round(D.body.corner * H)}px`); } else { const m = D.over.width / PAGE.w; wire(g, m); sharp(D.under, w, H); const u = D.under.getContext('2d'); u.setTransform(1, 0, 0, 1, 0, 0); u.clearRect(0, 0, D.under.width, D.under.height); u.translate(0, PAGE.top * m); paper(u, m); D.el.style.setProperty('--top', `${PAGE.top / (PAGE.h + PAGE.top) * 100}%`); } void k; for (const a of Object.values(D.apps)) if (a.shown) a.redraw(); }
  // Light: how bright the evening is, how bright the glass is, and what that does to your hand and to being seen.
  function light(D) {
    const e = mk.sun(S.hour()), day = Math.max(0, Math.min(1, (e + 6) / 14)), open = ctx.player?.light ?? 1, amb = day * (.45 + .55 * open); const dark = set.theme === 'night' || set.theme !== 'day' && day < .3; if (dark !== D.night) { D.night = dark; D.el.dataset.theme = dark ? 'night' : 'day'; for (const a of Object.values(D.apps)) if (a.shown) a.redraw(); } if (D.kind === 'phone') { const b = ph.bright; D.dim.style.opacity = String(Math.round((1 - (.38 + .62 * b)) * 100) / 100); const l = (D.night ? .05 : .55) * b * D.k; D.body.light([1, .96, .88], ph.app === 'camera' ? 0 : l); ph.glow = (ph.state === 'down' ? 0 : D.night ? .3 : 1) * b * (1 - day * .92); }
    else { const k = Math.max(.46, .3 + .7 * Math.pow(amb, .6)); D.dim.style.backgroundColor = `rgb(${Math.round(255 * k)},${Math.round(255 * k * (.97 + .03 * day))},${Math.round(255 * k * (.93 + .05 * (1 - day)))})`; ph.glow = 0; }
  }
  // The glass lights your hand and your coat a little: one small lamp of the engine, if it has one to give.
  ph.glow = 0; let lamp = null; const at = new V3(); function shine(D) { const L = ctx.gfx?.light, on = D?.kind === 'phone' && ph.state !== 'down' && ph.glow > .03 && ph.app !== 'camera'; if (!on) { lamp?.free?.(); lamp = null; return; } if (typeof L !== 'function') return; at.set(0, .01, .2).applyMatrix4(D.body.root.matrixWorld); const o = { x: at.x, y: at.y, z: at.z, power: ph.glow * .1 }; /* a hand's breadth in front of the glass: it reaches thumb, sleeve and chest, and does not burn the fingertips */ if (!lamp) try { lamp = L.call(ctx.gfx, { kind: 'point', colour: '#fff1da', reach: 1.6, shadow: false, ...o }); } catch { lamp = null; } else lamp.set?.(o); }
  // The hand under it, where the body is drawn with hands (people.js): palm behind the thing, fingers round the far edge.
  const palm = new V3(), dirD = new V3(), dirN = new V3(); let holding = false; function hands(D) { const H = ctx.player?.person?.hands; if (!H?.reach) return; const on = D && D.k > 0 && !flatView(); if (!on) { if (holding) { holding = false; H.reach('left', null); } return; } holding = true; const g = D.body.grip.palm, r = D.body.root; palm.set(g[0], g[1], g[2]).applyMatrix4(r.matrixWorld); dirD.set(.55, .83, -.1).transformDirection(r.matrixWorld); dirN.set(.1, .2, .97).transformDirection(r.matrixWorld); H.reach('left', palm, Math.min(1, D.k * 1.5), { d: dirD, n: dirN, fingers: 'slab' }); }

  function status(D) { if (!D.time) return; const t = mk.clockText(S.hour()); if (D.time.textContent !== t) D.time.textContent = t; const q = radio() ? Math.ceil(bars * 4) : -1, key = `${q}|${D.night}|${D.fit}`; if (key === D.sigKey) return; D.sigKey = key; D.plane.classList.toggle('on', set.air); D.plane.setAttribute('aria-pressed', String(set.air)); D.sig.setAttribute('aria-label', q < 0 ? 'Radio off' : `Signal ${q} of 4`); const w = D.sig.clientWidth || 18, H = D.sig.clientHeight || 12, k = sharp(D.sig, w, H), g = D.sig.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, H); const c = D.night ? '233,226,211' : '38,35,32', b = w / 4; for (let i = 0; i < 4; i++) { const x = i * b, hh = H * (.34 + .22 * i); g.fillStyle = `rgba(${c},${q > i ? 1 : .22})`; g.fillRect(x, H - hh, b * .62, hh); } }

  // ------------------------------------------------------------ slips on the view: panels a creation shows, and the clock while time runs
  const slips = h('div.mk-slips'), run = h('div.mk-run'); host.append(slips, run); run.hidden = true; const hudPanels = () => { clear(slips); for (const p of mk.panels.list) if (p.where === 'hud') slips.append(panelView({ mk, go: id => ph.open(id) }, p)); };
  ctx.events?.on('matter:skip', d => { if (ctx.hud) return; /* JOINS: the HUD shows the hours itself */ if (d.on) { run.hidden = false; run.replaceChildren(h('p.big', { text: mk.clockText(S.hour()) }), h('p', { text: d.why || '' }), h('p.small', 'Any key wakes you.')); requestAnimationFrame(() => run.classList.add('in')); wake = () => ctx.matter?.wakeUp?.('no'); } else { wake = null; const why = { seen: 'They have found you.', hurt: 'Pain woke you.', near: 'Somebody is close.', cold: 'The cold woke you.' }[d.woke]; if (run.childNodes[1]) run.childNodes[1].textContent = why || ''; setTimeout(() => { run.classList.remove('in'); setTimeout(() => { if (!wake) run.hidden = true; }, 700); }, why ? 1500 : 500); } });
  ctx.events?.on('matter:leap', () => { const b = run.firstChild; if (b) b.textContent = mk.clockText(S.hour()); });

  // Everything that has news calls this; pages redraw at most once a frame.
  const news = new Set(); let queued = false; const flush = () => { queued = false; const L = [...news]; news.clear(); const D = dev[ph.which]; if (L.includes('panel')) hudPanels(); if (!D || ph.state === 'down') return; const a = D.apps[D.at]; for (const w of L) a?.update?.(w); if (L.includes('air')) { D.sigKey = ''; D.body.air?.(set.air); } }; mk.on(w => { news.add(w); if (!queued) { queued = true; requestAnimationFrame(flush); } });
  /* XBOX: */ const pad = phonePad(ctx, ph, { dev, host, live, wake: () => wake });
  ph.update = dt => { pad(dt); fed = performance.now(); if (host.classList.contains('asleep')) host.classList.remove('asleep');
    clock += dt; if ((scanT -= dt) < 0) { scanT = .5; fresh(); bars = measure(); follow(); if (ph.state !== 'down' && radio() && ph.which === 'phone' || links.work) links.scan(); if (ctx.signal?.on && radio() && ctx.signal.has?.('phone') && !ctx.signal.on.has('phone') && since) { set.air = true; tell(); mk.changed('air'); } else if (carried() && set.air && ctx.signal?.on?.has?.('phone')) { set.air = false; tell(); mk.changed('air'); } } // 'go dark' and back again is said by the signal: the switch on the screen follows it
    const w = links.update(dt, radio()); if (w) { sound(w === 'done' ? 'ok' : 'no'); links.scan(); mk.changed('links'); } for (const k in dev) { const D = dev[k]; if (D.k > 0 || ph.which === k && ph.state !== 'down') { place(D, dt); if (D.k > 0) { dress(D); light(D); status(D); D.body.air?.(set.air); D.body.update(dt); } } } const D = dev[ph.which]; if (D && ph.state === 'down' && !D.k) { ph.which = null; ph.glow = 0; } shine(D); hands(D);
    if (ph.state !== 'down' && D) { if ((tick -= dt) < 0) { tick = .5; D.apps[D.at]?.update?.('tick'); } const a = D.apps[D.at]; a?.frame?.(performance.now()); if (a?.after) queueMicrotask(a.after); if (ctx.player && ctx.player.alive === false) ph.close({ hard: true }); }
  };
  const inner = mk.update; mk.update = dt => { inner(dt); ph.update(dt); }; ph.busy = () => busyT > 0;
  // For whoever draws the hands: the thing held, where the fingers go (in its own space, metres), and how far it is raised.
  mk.hands = { get left() { const D = dev[ph.which]; return D && D.k > 0 && !flatView() ? { object: D.body.root, grip: D.body.grip, pose: D.kind === 'phone' ? 'phone' : 'pad', k: D.k } : null; }, get right() { const D = dev[ph.which]; return D && ph.up && mk.busy === false ? { pose: D.kind === 'phone' ? 'point' : 'pencil' } : null; } }; Object.defineProperty(mk, 'glow', { get: () => ph.glow });
  ph.setBright = v => { ph.bright = set.bright = Math.max(0, Math.min(1, v)); mk.store.save(); tell(); }; ph.still = v => { still = v; }; try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* no matter */ }
  ph.dispose = () => { removeEventListener('keydown', key, true); removeEventListener('pointerdown', aside, true); document.removeEventListener('visibilitychange', hidden); for (const k in dev) dev[k].body.dispose(); host.remove(); }; void busyT;
  /* JOINS: both made while it loads, not when you raise them in the middle of it */ if (ctx.gfx?.warm && opt.early !== false) for (const k of ['phone', 'book']) try { ctx.gfx.warm(device(k).body.root); } catch (e) { console.warn('phone', e.message); }
  return ph;
}
