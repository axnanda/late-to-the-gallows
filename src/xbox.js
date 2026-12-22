// The game on an Xbox: in the Edge browser of the console, or in our own test app (xbox/ in the repository, developer mode).
//   xbox  is this one     host  what the app tells about the console ({device, memory, type, tv, ...}) or null in the browser
//   gentle  what is chosen for this console, as long as the player has not chosen otherwise
//   keyboard()            asks for the console's own keyboard, for the field that has the focus
//   wire(ctx, {pause, playing})   sleep and wake, and sound
const N = globalThis.navigator || {};
export const xbox = /xbox/i.test(N.userAgent || ''), host = globalThis.livefreeHost?.say ? globalThis.livefreeHost : null;

// In the browser the controller first moves a mouse pointer. That is left alone until the first press on the page: without one real press the browser keeps the
// sound off. After it the controller belongs to the game. In the app it does so from the start, and sound needs no press.
const mode = m => { try { if ('gamepadInputEmulation' in N) N.gamepadInputEmulation = m; } catch { /* only some consoles know this */ } };
if (host || !xbox) mode('gamepad'); else { const first = () => { removeEventListener('pointerup', first, true); setTimeout(() => mode('gamepad'), 300); }; globalThis.addEventListener?.('pointerup', first, true); }

// Read from a sofa: larger words (.sofa in style.css). The picture is measured on the console itself (gfx/measure.js), not guessed from its name. Only memory cannot be measured before it is too late:
// the browser, and an app that runs as an app, get about 1 GB there. Those start with the light picture, whose textures are half as large; it can be changed in the options.
const small = !(host?.memory >= 3000); export const gentle = xbox && small ? { quality: 0 } : {};
if (xbox) globalThis.document?.documentElement?.classList.add('sofa');

export function keyboard() {
  const f = document.activeElement; if (!/^(TEXTAREA|INPUT)$/.test(f?.tagName || '')) return; if (host) { host.say('keyboard'); return; } if (!xbox) return;
  // Not proven on a console: one of these brings it up in the browser, or the browser does it by itself when the field gets the focus.
  try { if (N.virtualKeyboard) { f.setAttribute('virtualkeyboardpolicy', 'manual'); N.virtualKeyboard.show(); } } catch { /* then not */ } try { f.click(); } catch { /* gone */ }
}

export function wire(ctx, { pause, playing }) {
  // A press on a controller is no press for the browser: whoever starts with the pad alone hears nothing until the page has been clicked once.
  if (!host && N.userActivation) { addEventListener('pointerup', () => ctx.audio?.unlock?.(), { once: true, capture: true }); let told = false; const t = setInterval(() => { if (N.userActivation.hasBeenActive) { clearInterval(t); return; } if (!told && ctx.input.pad && playing()) { told = true; ctx.hud?.note?.('No sound yet. The browser wants one click on the page first.', 9); } }, 4000); }
  if (!host) return; if (host.memory && host.memory < 1500) console.warn(`This runs as an app with ${host.memory} MB. Set its type to Game in Dev Home.`);
  // Before the console sleeps: keep the moment if it is a quiet one, stand still, be silent. Waking up shows the "Stopped" card.
  addEventListener('livefree:sleep', e => { if (!e.detail) return; try { if (playing() && ctx.brain?.phase === 'calm') ctx.mission?.saves?.make?.(ctx.mission.where?.(ctx.player.pos) || '', 'calm'); } catch (x) { console.warn('not kept', x.message); } pause(); ctx.audio?.suspend?.(true); });
}
