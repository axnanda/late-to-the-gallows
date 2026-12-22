// lets node resolve the page's import map ("three" and its addons) for the headless tests
import { registerHooks } from 'node:module';
const V = new URL('../../vendor/three/', import.meta.url).href;
registerHooks({ resolve(s, c, n) { return s === 'three' ? { url: V + 'three.module.js', shortCircuit: true, format: 'module' } : s.startsWith('three/addons/') ? { url: V + 'addons/' + s.slice(13), shortCircuit: true, format: 'module' } : n(s, c); } });
