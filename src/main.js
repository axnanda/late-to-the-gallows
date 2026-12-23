// Live Free. Builds the world in order, then runs one loop: title, van, mission.
// Lead's file. One hook per line, so that two people can change it at once. Parts loaded through part() may be missing: the game starts without them.
/* SPEED: before everything else */ import './fast.js';
import * as THREE from 'three';
import { createEvents } from './events.js'; import { createInput } from './input.js'; import { createGfx } from './gfx.js'; import { createTerrain } from './terrain.js'; import { createForest } from './forest.js'; import { createSite } from './site.js'; import { createDrones } from './drones.js';
import { createPeople } from './people.js'; import { createGuns } from './guns.js'; import { createVehicles } from './vehicles.js'; import { createPlayer } from './player.js'; import { createMission, pickupSpot } from './mission.js';
import { createAudio } from './audio.js'; import { createHud } from './hud.js'; import { createLoadout, loadTopo, paperMap } from './loadout.js'; import { createKit } from './kit.js'; import { createTitle, loadSettings } from './title.js'; /* SPEED: */ import * as machine from './gfx/measure.js'; /* CONSOLE: */ import { bigPictures } from './gfx/big.js';
/* XBOX: */ import { wire, host } from './xbox.js'; /* LOADING: */ import { createProgress } from './load.js'; /* SPEED: */ import { watchLost } from './gfx/lost.js';

const q = new URLSearchParams(location.search), canvas = document.getElementById('view'), fadeEl = document.getElementById('fade'), settings = loadSettings();
/* ENGINE: the address decides */ const forced = q.has('level') ? settings.quality = +q.get('level') : null;
/* SPEED: -1 = the game finds out itself */ const own = v => v >= 0 ? machine.fit(v) : machine.level() ?? 1, quality = { level: forced ?? own(settings.quality) };
/* CONSOLE: level 3 has larger pictures, where the package brings them */ if (quality.level === 3) { if (forced === null) quality.level = machine.begin(); if (quality.level === 3) await bigPictures(); }
const sorry = t => { const p = document.getElementById('sorry'); p.textContent = t; p.style.display = 'grid'; fadeEl.style.opacity = 1; };
const probe = document.createElement('canvas').getContext('webgl2'); if (!probe) { sorry('This game needs WebGL 2, and this browser has it switched off. Try the latest Chrome or Safari, with hardware acceleration on.'); throw new Error('no WebGL 2'); } probe.getExtension('WEBGL_lose_context')?.loseContext();
const gfx = createGfx(canvas, quality, { fast: q.has('fast'), fixed: q.has('fixed') }), events = createEvents(), input = createInput(canvas);
const ctx = { THREE, gfx, renderer: gfx.renderer, scene: gfx.scene, camera: gfx.camera, sun: gfx.sun, quality, events, input, settings, keepClear: [], targets: [], state: { time: 0, wind: { x: .8, z: .55, strength: .8 } }, dt: 0, manual: q.has('manual') };
const { camera } = gfx; /* SHIP: pictures marked `late` wait until the title is ready */ if (gfx.textures) gfx.textures.after = gfx.later;

// A part that may be missing or fail: the reason goes to the console, the game goes on.
const part = (file, make) => import('./' + file).then(make).catch(e => { console.warn('part missing:', file, e?.message || e); return null; });
// Cut to dark, do something, come back.
ctx.fade = (s, f) => { fadeEl.style.transitionDuration = s / 2 + 's'; fadeEl.style.opacity = 1; setTimeout(() => { f?.(); setTimeout(() => { fadeEl.style.transitionDuration = s + 's'; fadeEl.style.opacity = 0; }, 260); }, s * 520); };
/* ARMORY: what you carry, wear and feel */ ctx.kit = createKit(ctx);
const audio = ctx.audio = createAudio(ctx), title = createTitle(ctx);
let M = null, paused = false, ready = false, last = performance.now();
const applied = {}; const apply = (k, v) => {
  if (k === 'quality') { v = own(v); if (v === gfx.quality && k in applied) return; quality.level = v; gfx.setQuality(v); ctx.forest?.setQuality?.(v); if (ctx.forest) applied.quality = v; /* CONSOLE: for whoever looked at the level only once: it may go down at the end of loading, or in play */ events.emit('quality', v); }
  if (k === 'sensitivity') input.sensitivity = v;
  if (k === 'invert') input.invert = v;
  /* SPEED: pictures a second: 60, or a steady 30 */ if (k === 'rate') gfx.pace.want = v === 30 ? 30 : 60;
  if (k === 'subtitles' && ctx.hud) ctx.hud.subtitles = v;
  /* PLAYER: the hand's options live in the input */ if (['trackpad', 'padSpeed', 'padAssist', 'holdAim'].includes(k)) input.settings[k] = v;
  if (k === 'difficulty' && M) { M.difficulty = v; ctx.brain?.setDifficulty([.22, .55, .92, .92][v]); }
};
/* CONSOLE: the whole game at another level, for the trial (gfx/measure.js), ready to be timed */ ctx.tryLevel = async l => { apply('quality', l); for (let i = 0; i < 4; i++) { ctx.forest?.update?.(0, camera.position, ctx.state.wind); gfx.render(0); } await new Promise(r => setTimeout(r, 0)); };
const applyAll = S => { for (const k in S) if (k !== 'quality' || forced === null) apply(k, S[k]); };

// Honest loading: count the bytes that have really arrived. The first time an estimate, later what this browser really loaded.
const loading = createProgress(title); let TOTAL = 97e6, got = 0; try { TOTAL = +localStorage.getItem('livefree-bytes') || TOTAL; } catch { /* private window */ }
/* SHIP: the package knows its total and counts every byte as it arrives (tools/ship/open.js) */ if (window.arrived) { const A = window.arrived; TOTAL = A.total; let told = 0; A.on = () => { got = A.got; if (!ready && (got - told > 3e5 || got >= TOTAL)) { told = got; loading.bytes(Math.min(got, TOTAL), TOTAL); } }; A.on(); } else
try { new PerformanceObserver(l => { for (const e of l.getEntries()) got += e.encodedBodySize || e.decodedBodySize || 0; if (!ready) loading.bytes(Math.min(got, TOTAL), Math.max(TOTAL, got)); }).observe({ type: 'resource', buffered: true }); } catch { /* the bar just stays still */ }

/* MISSION: the title, also when coming back to it from the pause card */
ctx.toTitle = () => title.show({
  onStart: S => { audio.unlock(); applyAll(S); title.hide(); ctx.fade(1, () => { M.newDay?.(title.seed); M.openVan(false); }); },
  onGoOn: (c, S) => { audio.unlock(); applyAll(S); title.hide(); M.back(c); },
  onChange: apply,
});

/* LOADING: lets the page draw its bar between two long pieces of work */ const breath = () => new Promise(r => setTimeout(r, 0));
async function load() {
  /* SHIP: "One moment" stood there until now */ fadeEl.replaceChildren?.(); ctx.toTitle(); fadeEl.style.opacity = .0; input.enable(false);
  loading.step('hill'); const T = ctx.terrain = createTerrain(ctx); await Promise.all([gfx.ready, T.ready]);
  /* LIGHT: the light looks up the crowns, the ground and the weather here */ gfx.world?.(ctx);
  /* MISSION: one clock and one weather for all, before anybody needs them */
  ctx.clock = await part('clock.js', m => m.createClock(ctx));
  ctx.weather = await part('mission/weather.js', m => m.createWeather(ctx, 1));
  loading.step('ground'); const spot = pickupSpot(T); ctx.keepClear.push({ x: spot.x, z: spot.z, r: 4.6 }); lookout(0);      /* LOADING: nothing is drawn before every shader of the first picture is there (gfx/warm.js); until then a still of this view stands in its place */
  /* LAND: water and stones, before anything is planted or built */
  await Promise.all([part('water.js', m => m.createWater(ctx).ready), part('stones.js', m => m.createStones(ctx).ready)]);
  /* PLACES: they say what must stay clear of trees */
  ctx.places = await part('places.js', m => m.createPlaces(ctx));
  const site = ctx.site = createSite(ctx); ctx.people = createPeople(ctx); ctx.guns = createGuns(ctx); ctx.vehicles = createVehicles(ctx); ctx.drones = createDrones(ctx);
  loading.step('woods'); const forest = createForest(ctx); audio.load(() => {}).then(() => { /* LOADING: in the app no press is needed before there is sound: the wind from here on */ if (host) audio.unlock(); }).catch(e => console.warn('sound', e));       // sounds decode while you play
  await Promise.all([forest.ready, site.ready]); ctx.forest = forest; forest.instant = true;
  /* LAND: */ ctx.stones?.join?.(forest);
  /* MATTER: */ loading.step('things'); ctx.matter = await part('matter/index.js', m => m.createMatter(ctx).ready);
  loading.step('farm'); /* PLACES: */ await ctx.places?.ready?.catch?.(e => console.error('places', e));
  /* FARM: the buildings go up */ try { await ctx.site.build?.(); } catch (e) { console.error('farm', e); }
  loading.step('van'); await Promise.all([ctx.guns.ready, ctx.vehicles.ready]);
  loading.step('people'); await Promise.all([ctx.people.ready, ctx.drones.ready, loadTopo(ctx)]);
  loading.step('kit'); await breath(); ctx.hud = createHud(ctx); ctx.player = createPlayer(ctx); ctx.loadout = createLoadout(ctx); M = ctx.mission = createMission(ctx, spot);
  /* PHONE: handset, notebook, asking */
  ctx.maker = await part('maker/index.js', m => m.createMaker(ctx)); ctx.phone = ctx.maker && await part('phone.js', m => m.createPhone(ctx));
  const carry = () => ctx.phone?.carry?.({ phone: !!ctx.kit?.load?.kit?.includes('phone'), notebook: true }); events.on('kit:changed', carry); carry();
  audio.bind(events); ctx.hud.bind(events); ctx.hud.show(false); applyAll(settings); M.setup(); M.shade(); await M.lighten(); await paperMap(ctx);
  /* ENGINE: shaders and pictures of everything that is not in the scene yet */
  loading.step('light'); live = true; await breath(); if (gfx.warmUp && (!q.has('manual') || q.has('warm'))) { /* the hill as it stands at the title, before its shaders are counted */ if (!q.has('manual')) try { for (let i = 0; i < 3; i++) step(1 / 60); } catch (e) { console.warn('first steps', e); } for (const id of Object.values(ctx.kit?.load?.guns || {})) try { gfx.warm?.(ctx.guns.model(id)); } catch { /* it compiles when it is first shown */ } try { ctx.player.traces?.warm?.(); ctx.guns.cases?.ready?.(); gfx.warm?.(ctx.guns.model('m4', { lod: 1 })); } catch { /* the guards' carbine */ } /* SPEED: the van stands open behind the loading screen while the shaders are built: its 25 stopped the picture when it was opened for the first time */ let open = false; try { open = ctx.loadout.open({ way: 'quiet', unseen: true }); } catch (e) { console.warn('the van', e); } await gfx.warmUp((k, t) => loading.part(k, t)).catch(e => console.warn('warm-up', e)); if (q.has('warm')) await gfx.warmRest(); if (open) try { ctx.loadout.close(); ctx.vehicles.list.find(v => v.type === 'van')?.openDoors?.(0); } catch (e) { console.warn('the van', e); } }
  /* SPEED: the first time here: how fast is this machine? The answer is kept */ if (forced === null && settings.quality < 0 && machine.untried() && !q.has('manual')) { loading.part(1, 'how fast is this machine'); try { await machine.tryOut(gfx, undefined, undefined, ctx.tryLevel); applyAll({ quality: -1 }); gfx.render(0); } catch (e) { console.warn('not measured', e); } }
  loading.step('last'); /* THIRD: seen from behind, his head must be there in the first picture (it comes from its own file) */ try { await Promise.race([ctx.player.person?.faced, new Promise(r => setTimeout(r, 8000))]); } catch { /* he keeps the hat */ }
  /* MATTER: every building has worked out what holds what, before you can break it */ await ctx.matter?.stress?.drain?.();
  /* SPEED: the first step of the physics sorts everything that lies about (50 ms): here, not in the first picture of play */ try { ctx.matter?.phys?.world.step(ctx.matter.phys.queue); } catch (e) { console.warn('first step', e); }
  await new Promise(r => setTimeout(r, 60)); ready = true; performance.mark?.('ready'); const steps = loading.done(); title.ready(); document.getElementById('still')?.classList.add('gone');
  /* CONSOLE: level 3 got through loading */ machine.arrived(); machine.took(performance.now() / 1000, steps);
  /* SHIP */ window.arrived?.drop?.();
  /* ENGINE: what may come later comes now */ gfx.goOn?.(); try { localStorage.setItem('livefree-bytes', String(Math.round(got))); } catch { /* private window */ }
  /* SPEED: "Measure this machine" in the options */ ctx.measure = () => part('bench.js', m => m.runBench(LF, 'menu')); ctx.machine = machine;
  /* ENGINE: ?bench */ if (q.has('bench')) { window.LF = LF; part('bench.js', m => m.runBench(LF, q.get('bench'))); }
}
let live = false, view = 0, beat = 0;
// The opening view: from behind the van, out over the valley.
function lookout(dt) { view += dt; const T = ctx.terrain, S = T.start, x = S.x ?? S[0], z = S.z ?? S[1], k = Math.sin(view * .05) * .5, cx = x + 9.5 + k * 1.2, cz = z - 5.5, y = T.height(cx, cz) + 1.75; camera.position.set(cx, y, cz); camera.lookAt(x - 14 + k * 3, y - 1.1, z + 34); camera.fov = 46; camera.updateProjectionMatrix(); }

input.onUnlock = () => { if (M?.phase === 'play' && !paused && !M.over && !ctx.maker?.active) pause(); };
/* MISSION: a question on the screen frees the mouse on purpose */ { const f = input.onUnlock; input.onUnlock = () => { if (!ctx.hud?.asking) f(); }; }
function pause() {
  paused = true; input.enable(false); input.unlock(); audio.suspend?.(true); const again = () => { resume(true); M.again(M.way); };
  ctx.hud.pause({
    settings, onChange: apply, onResume: resume, onLoadout: again, onRestart: again,
    /* MISSION: */ saves: M.saves?.offers().filter(o => o.c.kind !== 'van').slice(0, 1), onBack: c => { resume(true); M.back(c); },
    onQuit: () => { resume(true); input.enable(false); input.unlock(); ctx.fade(1, () => { M.quit(); ctx.toTitle(); }); },
  });
}
function resume(quiet) { paused = false; audio.suspend?.(false); input.enable(true); input.flush(); if (quiet !== true) input.lock(); last = performance.now(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && M?.phase === 'play' && !paused) pause(); });
/* SPEED: the graphics chip lets go of the page */ ctx.lost = watchLost(ctx, { canvas, pause: () => { if (M?.phase === 'play' && !paused) pause(); }, playing: () => M?.phase === 'play' });
/* XBOX: a console that goes to sleep, and a browser that wants one press before there is sound */ wire(ctx, { pause: () => { if (M?.phase === 'play' && !paused) pause(); }, playing: () => M?.phase === 'play' && !paused });

function step(dt) {
  /* MISSION: the slow second when somebody is sure of you (an option) */ dt *= M?.pace ?? 1; /* BODY: the pace of this evening */ if (M?.phase === 'play' && !paused) dt *= ctx.rules?.pace ?? 1; /* WORLD: a wish may slow the world */ if (M?.phase === 'play' && !paused && ctx.matter?.flow) dt *= ctx.matter.flow();
  ctx.state.time += dt; ctx.time = ctx.state.time; ctx.dt = dt; input.poll(dt); const wind = ctx.state.wind, phase = M?.phase;
  /* MISSION: the weather writes the wind */ if (ctx.weather) { if (phase !== 'play') ctx.weather.update(dt); } else wind.strength = .45 + (.5 + .5 * Math.sin(ctx.time * .23) * Math.sin(ctx.time * .071 + 1)) * .6;
  if (!live) { return; }
  /* ENGINE: outside play matter is not stepped; without this its far forms never come */ if (phase !== 'play') { const m = ctx.matter, p = camera.position; if (m?.render?.update && m.eye) { m.eye.x = p.x; m.eye.y = p.y; m.eye.z = p.z; m.render.update(0, 1); } }
  if (!ready || phase === 'title') { lookout(dt); if (ready) { ctx.vehicles.update(dt); ctx.site.update(dt); audio.update(dt, { pos: camera.position, yaw: 2.6, inside: 0, wind: .5, health: 1, alive: true }); } }
  else if (phase === 'loadout') { ctx.vehicles.update(dt); ctx.loadout.update(dt); ctx.guns.update(dt); ctx.site.update(dt); audio.update(dt, { pos: camera.position, yaw: 0, inside: .3, wind: .3, health: 1, alive: true, quiet: true }); ctx.player?.eyesFrom?.(camera); /* THIRD: in the van the picture is your eyes */ }
  else if (phase === 'play' && !paused) {
    if (input.hit('pause')) pause();
    else {
      M.update(dt);
      /* ARMORY: */ ctx.kit?.update(dt);
      /* PLACES: */ ctx.places?.update?.(dt, camera.position);
      /* MATTER: */ ctx.matter?.update(dt);
      /* PHONE: after player and camera are final for this frame */ ctx.maker?.update(dt);
    }
  }
  M?.lod.update(); ctx.terrain.update(camera.position);
  /* LAND: */ ctx.stones?.update?.(dt); ctx.water?.update?.(paused ? 0 : dt);
  if (ctx.forest) ctx.forest.update(paused ? 0 : dt, camera.position, wind);
}
function frame(now) {
  requestAnimationFrame(frame); if (gfx.lost) return;
  /* ENGINE: an even 60 on a 120 Hz screen */ if (gfx.pace?.skip?.(now)) return;
  const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, Math.max(.001, raw)); if (ctx.manual) return;
  gfx.pace.guard = true; step(dt); gfx.pace.guard = false; if (ready) { /* LOADING: the shaders that were not needed for the first picture */ gfx.warmMore?.(M?.phase !== 'play' || paused); gfx.render(paused ? 0 : dt); } else if (host && ctx.weather) audio.update(dt, { pos: camera.position, yaw: 2.6, inside: 0, wind: .5, health: 1, alive: true }); input.flush(); /* SPEED: */ if (M?.phase === 'play' && !paused && ++beat % 120 === 0) if (machine.settle(gfx, forced === null && settings.quality < 0)) apply('quality', -1);
}
addEventListener('resize', () => gfx.resize());
const LF = { ctx, gfx, step, THREE, get M() { return M; }, get ready() { return ready; }, input, audio, settings }; if (q.has('dev')) window.LF = LF;
requestAnimationFrame(frame); load().catch(e => { console.error(e); if (!gfx.lost) sorry('Something did not load. Reload the page to try again.'); });
