// The reference of the language, printed from the same tables that check() reads, so it cannot drift from what works.
//   docs() everything (what the model is told) · docs('actions') one chapter · docs('item:campfire') one entry written out
import { KEYS, LISTS, SAID, EVENTS, STATS, READERS, LIMITS } from './words.js';
import { GUNS } from './dummies.js';
import { MATERIALS } from './materials.js';
import { SHAPES } from './shapes.js';
import { E as EXAMPLES } from '../data/examples.js';
const code = l => l.map(x => '`' + x + '`').join(' '), js = s => '```js\n' + s + '\n```';
// Data the way a person would write it: no quotes round simple keys, lines broken at the big brackets.
export const write = (v, ind = '', wide = 150) => { if (typeof v === 'number') return String(+v.toFixed(4)).replace(/^(-?)0\./, '$1.'); if (v === null || typeof v !== 'object') return typeof v === 'string' && !v.includes("'") ? `'${v}'` : JSON.stringify(v); const arr = Array.isArray(v), parts = arr ? v.map(x => write(x, ind + ' ', wide)) : Object.entries(v).filter(e => e[1] !== undefined).map(([k, x]) => `${/^\w+$/.test(k) ? k : `'${k}'`}:${write(x, ind + ' ', wide)}`), one = (arr ? '[' : '{') + parts.join(', ') + (arr ? ']' : '}'); return one.length + ind.length < wide && !one.includes('\n') ? one : (arr ? '[' : '{') + parts.join(',\n' + ind + ' ') + (arr ? ']' : '}'); };

export function createDocs(M) {
  const L = () => M.lang, sig = ([a]) => a ? ', ' + a.split(' ').join(', ') : '', cache = new Map();
  const words = s => String(s).replace(/!/g, '*');
  const C = {
    idea: () => `# Changing the game as data
A mod is one JSON object. It can hold things made of real parts, ways to make them, things hands can do (verbs), and rules. The engine gives every part a weight, a strength, heat, wetness, fire, a sound and a look from its shape and material.
1. **If a real part can do it, write no rule.** A roof keeps rain off because it is in the way. A pit works because it is a pit. A rope pulls, a heavy arm throws, wood burns, a wire carries power, a log rolls.
2. A rule has one trigger. A state machine is a declared state plus \`when\`.
3. An action is always \`["verb", target, value, {options}]\`.
4. A number is never overwritten. It is bent (\`changes\`) and springs back when the cause ends.
5. People and machines get reasons (\`signs\`, \`believe\`), not commands. \`order\` works on those who are yours or trust you.
6. Costs are real: weight, time, noise, tools. Anything used at a distance needs a line, a signal or a hand.
7. Say what it should achieve (\`expect\`): it is measured in a test yard before the player gets it. Promise only what was measured.
Describe a dangerous thing by what it does in the game. Never what is inside it, how it is made, or any real recipe. A dangerous thing is one sealed item of the material \`charge\`, \`fuel\` or \`battery\` with a tag; the words for it are plain ("boom crate", "sealed red box").
Units: metres, kilograms, joules, newtons, degrees Celsius, degrees of turn. y is up. A thing faces -z; its left is -x. A person is 1.8 m tall, a door 2 x .9, a guard notices at the metres given as noise or loud.`,
    words: () => `## Words
| where | a string means |
|---|---|
| \`if when until wake that measure\` and motors' \`to\` | an expression, always |
| any value starting with \`=\` | an expression, worked out when the action runs |
| \`tell note say title label text paint\` | words; \`{expr}\` holes are filled in |
| target, tool, of, what, each, on | a query |
| everything else | a plain word or id |

A number for a time is seconds the player waits. \`'10m'\` \`'2h'\` are clock time, which runs 4 times faster and runs on while time is skipped. Use clock time for cooking, drying, healing, shifts.
**Expressions**: numbers, 'words', true false null, \`+ - * / %\`, \`== != < > <= >=\`, \`&& || !\`, \`a ? b : c\`, dots, calls. A field of something gone is 0.
Functions: ${Object.entries(L().FN).map(([n, [a, b, , t]]) => `\`${n}(${a === b ? a : a + '-' + b})\`${t ? ' ' + t : ''}`).join(' · ')}. (In brackets: how many values.)
Names: ${Object.entries(L().NAMES).map(([n, t]) => `\`${n}\` ${t}`).join(' · ')}.
**Queries**: an id, \`#tag\`, \`mat:wood\`, \`kind:guard\`, \`side:mine\`, \`place:barn\`, a condition, joined with \`& | !\` and brackets. Any of them may carry a test: \`kind:robot[it.battery < .2]\`. As the target of an action a query means every match, nearest first, at most 20; narrower: \`{what, near, r, limit}\`; exactly one: \`"=nearest('kind:guard', self)"\`.
- kinds: ${code(LISTS.kind)} (person = guard, officer, operator, local; an officer counts as a guard too)
- sides: ${code(LISTS.side)} · places: ${places()}
- conditions: ${Object.entries(L().COND).map(([n, [t]]) => `\`${n}\`${t ? ' ' + t : ''}`).join(' · ')}
**Readings**: ${Object.entries(L().READ).map(([g, f]) => `\n- ${{ thing: 'every thing, part and line', body: 'people, machines, animals', player: 'the player also', vehicle: 'vehicles also', gun: 'guns also, his too, in a hand or lying there: `rounds` in it, `spare` more on him', world: '`world`', aim: '`aim`', input: '`self.input`, of whoever sits in or grips it' }[g]}: ${Object.entries(f).map(([n, [, t]]) => `\`${n}\`${t ? ' ' + t : ''}`).join(' · ')}`).join('')}
Parts, lines, sockets and motors are read by id: \`self.lid.angle\`, \`self.rope.tension\`. Writable: your own \`state\` and \`vars\`, and ${code(L().WRITE)}. Everything physical (kg, temp, hp, wet, blood) follows from what happens.`,
    actions: () => `## Actions
Three have a body: \`{if:'expr', do:[], else:[]}\` \`{each:'query', near, r, limit, do:[]}\` \`{repeat:n, do:[]}\`. The others:
| action | options | |
|---|---|---|
${Object.entries(M.rules.ACTIONS).filter(([n]) => n !== 'ask' || M.hooks?.ask).map(([n, [a, o, t]]) => `| \`["${n}"${sig([a])}]\` | ${o ? o.split(' ').map(x => x.split(':')[0]).join(', ') : ''} | ${t} |`).join('\n')}

who = a name or a query. place = a name, \`place:barn\`, or \`"=at(who, forward, up, right)"\`. end = a part or a point. item = id of a thing (also robot, guard, dog, van, pickup, material names).
- \`remove\` takes a part out whole, \`break\` breaks it (metal comes off, a stake leaves its stump). \`become\` works on things, people and machines, not on the player or a standing tree.
- \`wait\` stops the rest of its list, not the game. A list that still waits is not started again.
- \`light\` and looped \`sound\` with an \`id\`: the same id changes it, power 0 or sound "none" ends it. Without \`for\` they last as long as the thing they are on.
- \`emit\` stays inside the mod. With \`radio:400\` only things with a working part tagged \`receiver\` within 400 m hear it, a jammer stops it, and the farm hears it too.
- \`ui\` rows, one thing each: \`{text}\` \`{button, do}\` \`{label, bar:'expr', max}\` \`{label, slider:'expr', min, max, do}\` (\`event.value\` is where it was set) \`{label, input:'name of a state or var'}\` \`{map:'query', r}\`. \`close:true\` without rows takes the panel away.
- orders: ${code(LISTS.order)} · beliefs: ${code(LISTS.belief)} · hits: ${code(LISTS.hit)} · wounds: ${code(LISTS.wound)} · zones: ${code(LISTS.zone)} or any · doses: ${code(LISTS.dose)} · sounds: ${code(LISTS.sound)}`,
    rules: () => `## Rules
${js(`{ on:'touch', of:'host', if:'event.speed > 3', cooldown:2, once:true, do:[...] }   // when something happens
{ every:1, if:'self.on', do:[...] }                                                // by the clock, .1 s at least
{ when:'self.temp > 70', for:'6m', do:[...], else:[...] }                          // once when it turns true; else when it turns false
{ when:'player.aiming', who:'world', changes:{ speed:'*.35' } }                    // holds while it is true
{ who:'kind:gun', changes:{ noise:'*.7' } }                                         // holds as long as the mod is in`)}
In an item \`self\` is each copy; \`of\` says whose events: self, \`self.part\`, \`self.line\`, \`host\`. In the mod itself \`of\` is a query and \`self\` each match; without \`of\` there is no self. Declare \`state\` (item) and \`vars\` (mod) with start values; undeclared ones are errors.
Events: ${Object.entries(EVENTS).map(([n, [a, t]]) => `\`${n}${a ? `(${a})` : ''}\` ${t}`).join(' · ')}.
**changes** bend a number: \`{ noise:'*.6', kick:'*.8', rf:'to 0' }\`. On an item: for the host while it is fitted, worn, or held if it has no \`fits\`. On a rule: while \`when\` holds. For a while: \`["stat", who, {...}, {for:20}]\`. Real weight is never a change, the parts weigh.
Numbers, and of whom: ${Object.keys(READERS).map(n => `\`${n}\` (${READERS[n].replace(/ /g, ', ')}, ${write(STATS[n][0])}-${STATS[n][1]})${STATS[n][2] ? ' ' + STATS[n][2] : ''}`).join(' · ')}. In brackets also the smallest and the largest share of normal: whatever you write, it stops there. No others work.`,
    things: () => `## Things
Item: \`{${words(KEYS.item).split(' ').join(', ')}}\` (* = needed)
Part: \`{${words(KEYS.part).split(' ').join(', ')}}\`: either \`size:[x,y,z]\`, \`at\` (its middle) and \`rot\` in degrees, or two ends:
| form | meaning |
|---|---|
| \`from:[x,y,z], to:[x,y,z], d:.05\` | a round or square piece between two points |
| \`w:.15, t:.03\` instead of d | a board: w lies level (along x if it stands), t is the other side |
| \`['beam', .3, 0, 0]\` as a point | offset from the middle of an earlier part |
| \`row:{n:4, step:[0,0,.15]}\` | copies id_0 to id_3; also \`{n:8, round:true}\` about y, \`{every:.3, to:[..]}\` |
| \`like:'lean_to', stretch:[2,1.3,1.3], drop:['x'], parts:[..]\` | another item, changed; the same part id replaces field by field; a rule on the same event, a verb of the same name or key stands instead of the old one, the rest of the old ones stays |

Shapes: ${code(Object.keys(SHAPES))}
Materials: ${Object.values(MATERIALS).filter(m => !m.from).map(m => `\`${m.id}\` ${m.density}`).join(' ')} (kg per m3)
\`fill:.3\` that share is solid; \`fill:'air'\` a thin shell; \`fill:{what:'fuel', litres:20}\`; \`kg\` overrides; \`color\` \`rust\` \`dirt\` for the look. A \`bucket\` wider than 12 cm holds things; \`can\` and \`bottle\` are closed. carry: ${Object.entries(SAID.carry).map(([k, t]) => `\`${k}\` ${t}`).join(' · ')}: up to 15, 40, 45, 150 kg.
**Joints.** Parts that touch (3 cm) hold by themselves. \`joints:[{a, b, type, at, axis, limit, holds}]\` adds to that. Types: ${code(LISTS.joint)}. In hinge, slide and ball \`a\` is the part that moves and must not touch anything else that is fixed. \`apart:[['a','b'],'c']\` keeps parts unjoined. Signs of \`limit\` and of a motor's \`to\`: plus turns \`a\` up in front (axis x), to the left (y), its right side up (z); on a slide plus is right, up, back, in metres. The reading \`angle\` has no sign. \`holds\` is newtons.
**Lines.** \`lines:[{id, from, to, mat:'rope', d, length, holds, sag}]\`: \`sag\` in metres; ends are points, parts, parts with an offset, \`'player'\`, \`'A'\` \`'B'\` of a span. A line pulls and never pushes; it can be cut, burnt, tripped over (\`cross(id)\`), pulled apart (\`snap(id)\`). Of wire it carries power, with \`data\` it carries data.
**Place.** \`place:{on:'ground|tree|wall|water|any', height, span:[3,14], thick:[.3,.9], dig:{r, depth}}\`: what of it stands on the ground is nailed down, but not a part that \`apart\` names alone, the moving side of a joint, or what hangs on a line. \`anchor:true\` nails down just that part. With span the player picks two points and x runs from A to B. On a tree x points away from the trunk and \`=host.r\` is its radius.
**Fitting.** \`fits:{on:'bolt', socket:'barrel', at:'#workbench', tool:'#wrench', hold:8, type:'screw'}\` alone gives the verbs Fit and Take off. Worn: \`fits:{on:'player', socket:'top'}\`. Then \`host\` is what it sits on and its \`changes\` hold there. An item offers its own: \`sockets:{vise:{at:[x,y,z], rot, role, holds:'#gunpart'}}\` (roles: sit on \`seat\` and steer with \`self.input\`, hang from \`grip\`, lay somebody on \`lie\`, a gun goes into \`mount\`). Sockets: ${code(LISTS.socket)}.
**Motors** push every step: \`motors:{pull:{do:'reel', line:'cable', to:'=self.on * .5', max:30000, uses:1500}}\`; do: ${code(LISTS.motor)}; spin, angle, aim take a hinged \`part\`; push takes a number forwards or [x,y,z]; hover takes metres above the ground; uses = watts, once it is wired; without power it stays where it is. \`max\` is real: N m for spin, angle and aim, N for the others. Too weak and it sinks, 0 lets the joint swing freely, 2000 throws a rock 10 m from an arm of 1.5 m.
**Electricity.** state \`source:2000, on:true\` gives watts (with \`runsOn:'fuel'\` and litres it needs fuel), \`watts:400\` needs them and has \`self.powered\`; wires, or touching metal, join them. \`link\`, \`needsLink\`, \`antenna:300\`, \`jam:200\` do the same for data; \`channel\` must match where both ends have one.
**Signs.** \`signs:{looks:'person', beyond:15, rf:0, smell:0}\`: what it passes for farther away than \`beyond\`. Looks: ${code(LISTS.looks)}. Warmth is not a sign: put something warm in it.
Tags that find something here: ${worn().map(t => SAID.tag[t] ? `\`${t}\` (${SAID.tag[t]})` : `\`${t}\``).join(' ')}. Every shape, material and item id is a tag too.`,
    verbs: () => `## Verbs and recipes
Verb: \`{${words(KEYS.verb).split(' ').join(', ')}}\`. With a target it is offered on E. In an item no target means the item itself. \`key\` (${LISTS.key.join(', ')}) works with the item in the hand and runs on from one press; what is worn is switched by looking down. While \`when\` is false it is shown grey with \`why\`. \`hold\` seconds; \`during\` runs 5 times a second while E is held; \`noise\` = metres at which a guard notices.
Recipe: \`{${words(KEYS.recipe).split(' ').join(', ')}}\`. It always costs its parts: every material above .2 kg is cut from the nearest stock (boards, logs, scrap). \`needs\` names things that must go in: \`{what:'#motor', n:1}\`. Nobody writes weights. Plastic, rubber, electronics and battery cells lie nowhere by the kilo: they come with the things in \`needs\` (a can, a radio, \`robot_battery\`). What goes off is never gathered: \`needs\` names the sealed box it takes, \`{what:'#charge', n:1}\`.
Built-in hands: pick up, drop, throw, drag, stack, saw, chop, open, fit, take off, take a part off with a fitting tool, set into a socket, cut a line, tie, pour, lay somebody who is down on a \`stretcher\` or a thing with a socket of role \`lie\` (he goes where it goes), take a stopped robot apart, take a gun that lies there or his when he is down, set your own gun into a socket \`{role:'mount', holds:'kind:gun'}\` and stand behind it.
**Guns** are \`kind:gun\`, with a tag of their own (\`m4\`, \`bolt\`), in a hand or lying about. In nobody's hands a gun is a thing \`gun_m4\` that falls, burns, hangs on a line. \`detach\`, \`attach\`, \`push\`, \`move\` take it out of the hand that holds it, yours too; he comes for it again. \`["launch", "round", target, {from:gun}]\` fires the round it really has.`,
    mods: () => `## The mod
\`{${words(KEYS.mod).split(' ').join(', ')}}\`: \`do\` runs once when it goes in (for "make it rain", "wait until"). \`replace:'old_id'\` changes an earlier one, best with \`like\`. \`materials:[{id, like, tags, name, color}]\` is an old material with other tags. \`cheat:true\` when it breaks the rules of the world because the player asked for that.
\`expect:[{say, do:[actions], within:15, that:'expr', measure:'expr'}]\`: in it an item id is its newest copy, \`at(world, 10)\` a spot on the test ground, \`["use", verb, who]\` does a verb.
Limits: ${Object.entries({ parts: 'parts in an item', live: 'copies in the world', lines: 'lines', motors: 'motors', rules: 'rules per item', verbs: 'verbs per item', items: 'items', state: 'state fields', vars: 'vars', depth: 'nesting', repeat: 'repeats', power: 'power of an explosion (1 throws a crate, 3 a car, 8 levels a shed)', loose: 'loose bodies', kg: 'kg of one thing', size: 'm long', bytes: 'letters of JSON', chars: 'letters in a text' }).map(([k, t]) => `${LIMITS[k]} ${t}`).join(' · ')}.`,
    content: () => { const D = M.data, out = []; for (const id of D.ids) { const r = D.raw(id); if (r?.hidden) continue; out.push(`\`${id}\`${r.name && r.name.toLowerCase().replace(/ /g, '_') !== id ? ' ' + r.name.toLowerCase() : ''}${r.tags?.length ? ' #' + r.tags.join(' #') : ''}`); } return `## What already exists\nThings: ${out.join(' · ')}\nRecipes: ${[...D.recipes.values()].map(r => `\`${r.gives}\``).join(' ')}\nVerbs: ${[...D.verbs.values()].map(v => `\`${v.id}\``).join(' ')}\n${bodies()}`; },
    examples: (l = ['fire', 'bench', 'carbomb', 'swing', 'winch', 'scarecrow', 'reasons', 'wait', 'breath']) => '## Examples\n' + l.filter(k => EXAMPLES[k]).map(k => js(write(EXAMPLES[k]))).join('\n'),
  };
  // Who can be put into the world, and who already lives there. Printed from what this world really has: a yard without a farm has neither.
  const bodies = () => { const l = (M.actorIds || []).filter(k => !GUNS.includes(k)), old = [...(M.actors?.actors || [])].some(a => a.tags?.has?.('captain')); return [l.length ? `Bodies that can be spawned into the running game: ${code(l)}. A robot, a \`dog\` (that id is the machine on four legs), a drone and a car are yours unless you say \`side:'warden'\`; they stand until they get an order (follow, go, attack ...). People always belong to WARDEN.` : '', old ? `One living dog is already here: Captain, old, under the porch of the farmhouse. \`#captain\` or \`kind:animal\` finds him; \`#dog\` finds him and the machines. He hears and smells, and barks. \`["feed", "#captain", 1]\` twice, or food within 14 m of him, wins him (\`trust\` .6): then he is quiet for you, and \`["order", "#captain", "look", {at}]\` makes him bark that way. He never leaves his place. Shots make him hide.` : ''].filter(Boolean).join('\n'); };
  // Only tags somebody or something wears, or could be made to wear. A word that finds nothing is not printed.
  const worn = () => { try { return M.mods?.here?.tags().have || LISTS.tag; } catch { return LISTS.tag; } };
  // A row of numbered places is one word and its first and last number.
  const places = () => { const row = new Map(), out = []; for (const p of new Set([...LISTS.place, ...Object.keys(M.places || {})])) { const m = /^([a-z_]+?)(\d+)$/i.exec(p); if (!m) { out.push('`' + p + '`'); continue; } const r = row.get(m[1]); if (r) r.push(+m[2]); else { row.set(m[1], [+m[2]]); out.push(m[1] + '#'); } } return out.map(s => { if (!s.endsWith('#')) return s; const n = s.slice(0, -1), l = row.get(n).sort((a, b) => a - b); return l.length > 2 ? `\`${n}${l[0]}\` to \`${n}${l.at(-1)}\`` : code(l.map(i => n + i)); }).join(' '); };
  const ORDER = ['idea', 'words', 'actions', 'rules', 'things', 'verbs', 'mods', 'content', 'examples'];
  const docs = topic => {
    const key = (topic || '') + '|' + M.data.version; if (cache.has(key)) return cache.get(key); let s = ''; if (cache.size > 40) cache.clear();
    if (!topic) s = ORDER.map(k => C[k]()).join('\n\n'); else { const t = String(topic).trim(), m = /^(item|recipe|verb|example)[:\s]\s*(\w+)$/.exec(t); if (m) { const v = m[1] === 'example' ? EXAMPLES[m[2]] : m[1] === 'item' ? M.data.raw(m[2]) : M.data[m[1]](m[2]); s = v ? js(write({ ...v, from: undefined })) : ''; } else if (C[t]) s = C[t](); else if (Object.hasOwn(M.rules.ACTIONS, t)) { const [a, o, d] = M.rules.ACTIONS[t]; s = `["${t}"${sig([a])}${o ? `, {${o}}` : ''}]  ${d}`; } else if (M.data.raw(t)) s = docs('item:' + t); else if (Object.hasOwn(EVENTS, t)) s = `${t}${EVENTS[t][0] ? `(${EVENTS[t][0]})` : ''}: ${EVENTS[t][1]}`; else s = 'Chapters: ' + ORDER.join(', ') + '. Or item:<id>, recipe:<id>, verb:<id>, example:<name>, or the name of an action or event.'; }
    cache.set(key, s); return s;
  }; docs.chapters = ORDER; return docs;
}
