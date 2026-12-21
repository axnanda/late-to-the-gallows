// Builds ../xbox/layout, the folder makepkg packs: the Windows program, the game, MicrosoftGame.config and its pictures.
// Runs on Windows, macOS or Linux: npm install, then npm run layout.
import { packager } from '@electron/packager'; import { cp, mkdir, rm, rename, readdir } from 'node:fs/promises'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), work = join(here, 'build'), game = join(work, 'game'), out = join(root, 'xbox', 'layout');
await rm(work, { recursive:true, force:true }); await mkdir(game, { recursive:true });
for (const f of ['index.html','css','js','vendor','fonts']) await cp(join(root, f), join(game, f), { recursive:true });
const [dir] = await packager({ dir:here, out:work, name:'LateToTheGallows', platform:'win32', arch:'x64', asar:true, overwrite:true, extraResource:[game], ignore:[/^\/build($|\/)/, /^\/node_modules($|\/)/, /^\/build\.mjs$/, /^\/package-lock\.json$/], win32metadata:{ FileDescription:'Late to the Gallows', ProductName:'Late to the Gallows' } });
await rm(out, { recursive:true, force:true }); await rename(dir, out).catch(() => cp(dir, out, { recursive:true }));   // Windows sometimes holds on to a new folder
await cp(join(root, 'xbox', 'MicrosoftGame.config'), join(out, 'MicrosoftGame.config')); await cp(join(root, 'xbox', 'images'), join(out, 'images'), { recursive:true });
await rm(work, { recursive:true, force:true }); console.log('Layout ready:', out, '\n' + (await readdir(out)).join('  '));
