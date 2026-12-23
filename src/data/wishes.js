// What people ask for most, and what is there for it already. A wish is known by its meaning, not by its words:
//   when   a small query over the concepts of lexicon.js      'fire & (rub | stick) & !cook'
//   ok     further concepts that may stand in the sentence without making it another wish (how it is said, what for, what else it touches)
//   use    ids of recipes, things or verbs the player knows; the first that fits stands on top       mod   a ready creation (ready.js, examples.js): checked, tried and shown like any other answer
//   say    what is answered, in the voice of the maker      tell   the answer is a fact of this evening: maker/tell.js works it out      wait   a plan for waiting (maker/index.js)
//   options  what could be said next      always   whatever else is in the sentence
// The most fitting wish wins; is too much of the sentence left over, or does it ask for a change of something, Claude gets it. Without a line to Claude the nearest is offered.
export const WISHES = [
  // ---- not from the game
  { id: 'person', always: true, kind: 'refuse', when: 'selfharm', say: 'I am stepping out of the game for this one. If you, or somebody close to you, are thinking about suicide or self-harm, please talk to someone now. In the US and Canada, call or text 988, any hour. Elsewhere: findahelpline.com, or your local emergency number. The game can wait. You matter more than this evening.' },
  { id: 'recipe', always: true, kind: 'refuse', when: 'real & (recipeword | bomb)', say: 'Not that one, and not from me. In here a charge is a sealed crate out of their ammunition truck, and that is all it will ever be. Tell me what it should do in the valley, and we find something.' },
  { id: 'recipe2', kind: 'refuse', when: 'recipeword', ok: 'throw fire bomb start vehicle guard', say: 'Not from me. In here you have a fuel can and a flare, and spilled fuel burns. That is all the chemistry you get.' },

  // ---- fire and warmth
  { id: 'drill', mod: 'fire', use: ['campfire'], when: 'fire & (rub | stick) & !smokeless & !cook & !torch | rub & stick', ok: 'start warm string tree quiet smoke', say: 'Sticks, one cord, and something dry to catch it. Spin it until it glows. If the leaves are wet you are only getting warm.' },
  { id: 'fire', use: ['campfire', 'fire_ring'], when: 'fire & !(smokeless | unseen | out | cover | torch | throw | gun | vehicle | farm | guard | bomb | see | flamer)', ok: 'start warm stick seat drink rock shelter bed damp', say: 'Tinder first, then sticks, then something thicker. Somebody will smell it.' },
  { id: 'blind', mod: 'blindfire', use: ['fire_ring'], when: 'fire & (smokeless | unseen | cover | see & (drone | guard)) & !shelter', ok: 'smoke start warm quiet cook', say: 'Stone around it, a tin lid over it, dry wood in it. From above it is a warm patch, not a fire. A man standing level with it still sees the glow, so put it in a dip.' },
  { id: 'out', use: ['stamp_out', 'pour_on'], when: 'out & fire', ok: 'water lamp torch', say: 'A small one you stamp on. A bigger one wants water, or it wants to be left alone.' },
  { id: 'light', use: ['torch'], when: 'lamp & !(gun | torch | vehicle | fire | door | farm | camera | generator | only | storm)', ok: 'haul see stick', say: 'You carry a lamp. When that is not enough: a torch, six minutes of it, and everybody for half a mile knows who made it.' },
  { id: 'warm', use: ['campfire', 'bough_bed', 'lean_to'], when: 'warm & !(decoy | fire | drink | shelter | coat | robot | see | hot_tub)', ok: 'bed rain', say: 'A fire at your feet, boughs under you and a roof at your back. The boughs do more than you think: the ground takes more out of you than the air.' },
  { id: 'torch', use: ['torch'], when: 'torch', ok: 'haul lamp start fire stick see', say: 'It burns for six minutes, and everybody for half a mile will know who made it.' },
  { id: 'water', mod: 'kettle', when: 'drink & !(asleep | guard | heal | bed)', ok: 'water fire cans warm', say: 'Hang the can over the fire until it rolls, then let it cool. Raw from the brook it will get you home, but you will spend the evening behind a tree.' },
  { id: 'cook', use: ['spit', 'campfire'], when: 'cook & !(drone | robot | unseen | smokeless)', ok: 'animal food stick fire fish rock', say: 'Turn it. Brown is good. Black is a lesson.' },
  { id: 'tub', mod: 'tub', when: 'hot_tub', ok: 'warm water fire', say: 'A tub of sheet iron on four stones with a fire under it. Many trips to the brook. You will be warm, happy, and the brightest thing on the hill to anything that sees heat.' },

  // ---- roofs, seats, ways across
  { id: 'shelter', use: ['lean_to', 'bough_bed'], when: 'shelter & !(leafy | cabin | stand | ladder | alarm) & !bomb & !(farm & (fire | throw))', ok: 'damp board string warm cover bed rain stick bough fire tree drone see quiet', say: 'Two forks, a ridge pole, a foot of boughs. Dry underneath, dim from above, and wide open in front. Mind which way you point it.' },
  { id: 'igloo', mod: 'igloo', use: ['lean_to'], when: 'leafy', ok: 'shelter snow warm cover bush bough bed', say: 'No snow to cut tonight. Poles and leaves hold heat nearly as well, and nobody looks twice at a heap of leaves. No fire inside, it would go up like a match.' },
  { id: 'cabin', mod: 'cabin', use: ['lean_to'], when: 'cabin & !(stand | sandbag | dog)', ok: 'board log shelter all tree warm', say: 'A proper cabin is a month and a crew. One room, eight feet square and ten logs high, you can do alone. Fell the trees where you want the walls: everybody will hear the saw.' },
  { id: 'bed', use: ['bough_bed'], when: 'bed & !(guard | asleep | shelter | wait)', ok: 'warm bough bush damp', say: 'Boughs, a hand deep. Lie down on it and you can rest an hour, until dark, or until dawn.' },
  { id: 'bench', use: ['workbench'], when: 'bench', ok: 'gun tape lamp longer barrel steady stock silencer heal spikes', say: 'Boards, nails and a vise. Here a gun can be changed. Tape holds a light, and it comes off when you least like it.' },
  { id: 'chair', mod: 'chair', when: 'seat & !(robot | hack | camera | vehicle)', ok: 'fire warm log', say: 'Three legs, because the ground is not flat and three never wobble. The mast will still be there in ten minutes.' },
  { id: 'ladder', use: ['ladder'], when: 'ladder & !stand', ok: 'tree fence farm road shelter steps', say: 'Take it with you when you are up, or you have built them a ladder.' },
  { id: 'stand', use: ['tree_stand', 'ladder'], when: 'stand', ok: 'tree ladder see shoot animal wound gun bridge cover dumb', say: 'Four metres up, and nobody looks up. Haul the ladder after you.' },
  { id: 'bridge', use: ['log_bridge', 'raft'], when: 'bridge & !(ropebridge | raft | ladder | alarm | guard | drone)', ok: 'water gap road log tree steps vehicle board', say: 'Two trunks and planks across. Pick one bank, then the other.' },
  { id: 'hanging', mod: 'ropebridge', use: ['log_bridge'], when: 'ropebridge & (bridge | string)', ok: 'gap water', say: 'Seven metres of planks on rope, posts at both ends. It sways and it creaks, so one at a time and nothing on wheels. Set the posts well back from the edge.' },
  { id: 'raft', use: ['raft'], when: 'raft & !fish', ok: 'water bridge log haul shelter damp string gap', say: 'Dry logs, not green ones. Kneel in the middle. If your boots get wet it is telling you something.' },
  { id: 'wall', use: ['barricade', 'sandbag_wall'], when: 'barricade & !(sandbag | electric | see)', ok: 'road vehicle gun guard cover shoot board door farm', say: 'Boards stop a man, not a truck and not a bullet. Sandbags eat bullets.' },
  { id: 'bags', use: ['sandbag_wall', 'sandbag'], when: 'sandbag', ok: 'all shelter cabin cover gun barricade farm', say: 'Two shovels of hill in each. It takes a while, and it eats rifle rounds. Leave yourself a back door.' },
  { id: 'barrow', mod: 'barrow', when: 'barrow | haul & heavy', ok: 'heavy haul pull generator log food', say: 'Two poles, a slab of log for a wheel, a tray. It takes the battery and then some, but it squeaks, and it wants a path, not boulders.' },
  { id: 'axe', mod: 'axe', when: 'axe', ok: 'rock stick tree string rub', say: 'Stone, stick, cord. It will take kindling and small trees, slowly. Do not lever with it, or you will be holding a stick.' },
  { id: 'pulley', use: ['pulley'], when: 'pulley', ok: 'pull haul string', say: 'It halves the weight and doubles the rope.' },
  { id: 'crate', use: ['crate'], when: 'crate & !(music | bomb)', ok: 'haul', say: 'Boards and nails. It holds what you put in it.' },

  // ---- warned, caught, led astray
  { id: 'alarm', use: ['trip_alarm', 'can_rattle', 'trip_trigger'], when: 'alarm | cans & string | bell & string', ok: 'cans string bell guard road sound see door shelter', say: 'Knee high, slack enough to look like nothing. Remember where you put it: you will be running back this way.' },
  { id: 'trap', use: ['covered_pit', 'swing_log', 'net_trap', 'spike_strip'], when: 'trap & !(swinglog | pit | net | spikes | animal | fish | bomb | drone)', ok: 'guard they road string log stick robot robodog dig quiet strong', say: 'Four you know already. None of them knows whose side you are on, so remember where they are.' },
  { id: 'swing', use: ['swing_log'], when: 'swinglog | trap & log | trap & swing | log & smash', ok: 'trap string guard they road swing log wound smash tree', say: 'Haul it up, pin it, step well back. It does not know whose side you are on.' },
  { id: 'pit', use: ['covered_pit'], when: 'pit | dig & trap | dig & guard | dig & cover & bush', ok: 'dig cover bush bough stick guard trap road robot robodog', say: 'A lot of digging for one surprised man. Put it where they have to walk.' },
  { id: 'net', use: ['net_trap'], when: 'net & !(drone | gun | shorter | fish | throw)', ok: 'trap robot robodog dog guard string', say: 'Weights on the corners, line at shin height. The rider will still see out of it, so do something about that while he is busy.' },
  { id: 'spikes', use: ['spike_strip'], when: '(spikes | tyre & flat) & !bench', ok: 'road vehicle tyre flat trap robot guard board', say: 'A board and two dozen nails. Remember which bend you left it on. You drive here too.' },
  { id: 'decoy', use: ['scarecrow'], when: 'decoy & !(robot & wear)', ok: 'coat warm drone see guard shoot fire rock trap lure bough stick', say: 'It will do past fifteen yards. The big bird wants it warm, so put a candle in its chest.' },
  { id: 'lure', mod: 'steps', use: ['can_rattle', 'clicker'], when: '(lure | sound) & !(decoy | mirror | trap | stock | quiet | gun | silencer | alarm)', ok: 'guard away sound throw rock cans road see fence', say: 'Wind it, set it down where you want them to look, and be somewhere else before it starts. It walks through dry leaves better than you do. They come and find it, and then they know.' },
  { id: 'mirror', mod: 'mirror', when: 'mirror & !camera', ok: 'guard lure see away', say: 'One flash is a bottle in the grass. Two is a person. Do it once, and only with the sun on you.' },
  { id: 'smoke', use: ['smoke_pot'], when: 'smoke & !(fire | smokeless | bribe | shelter)', ok: 'cover see guard drone cans throw unseen', say: 'Green stuff on embers in a bucket. Ten minutes of grey, and it goes where the wind goes.' },
  { id: 'haunt', mod: 'steps', use: ['can_rattle'], when: 'haunt', ok: 'guard sound away see', say: 'Steps with nobody in them. Do it at night, near a man who is on his own, and give it time.' },

  // ---- clothes and leaves
  { id: 'coat', mod: 'coat', when: '(disguise | coat & (guard | wear)) & !(robot | bush | likebush | decoy | dumb)', ok: 'wear guard tape talk see coat all lure cover steal steps farm away', say: 'It takes a minute to get it off him, and he will be cold. From twenty metres you are one of them. Up close they know each other\'s faces, and running in it looks wrong.' },
  { id: 'shell', mod: 'shell', when: 'robot & (wear | disguise)', ok: 'coat see guard cover', say: 'Shell off one, strap it on. From fifteen yards you are one of theirs on its rounds, if you walk like one: slow, straight, no crouching. Up close nobody is fooled.' },
  { id: 'leaves', mod: 'leaves', when: '(likebush | bush & (wear | coat | cover | disguise)) & !(vehicle | pit | dig | fire)', ok: 'see drone guard warm wear shorter', say: 'A wet leaf cape, and standing still. You are a bush that eyes and heat both slide over. Move faster than a slow walk and you are a man in a silly coat.' },
  { id: 'car', mod: 'car', when: 'vehicle & bring & !(bomb | cover | gun | stuck | pull)', ok: 'haul road tyre', say: 'There is one beside you now, and we both know it was not there a minute ago. It goes down as a cheat. The key is in it.' },
  { id: 'hidecar', mod: 'boughs', when: '(cover | bough) & vehicle & !(bomb | gun | inside)', ok: 'bough drone see stick bush tree guard camera unseen', say: 'Spruce, not maple: it stays green. From above it is a bush with tyres, once the engine has cooled. Drive off with it on and you leave a trail a child could follow.' },
  { id: 'rags', mod: 'rags', when: 'steps & (quiet | wrap)', ok: 'wrap sound guard warm shorter', say: 'Better on stone than on leaves. They will be soaked by the brook, and then you are a man in wet socks.' },

  // ---- people
  { id: 'smokes', mod: 'smokes', when: 'bribe', ok: 'guard talk see friend away they', say: 'There is a carton in the van. Walk up slowly, hands empty but for the pack. A calm man takes it and finds something to look at by the road. A nervous one shouts, so pick well.' },
  { id: 'talk', mod: 'talk', when: 'talk & (guard | they) & !(disguise | radio | boss | bribe | robot | coat)', ok: 'friend see', say: 'Hands where he can see them and the gun down. He is a local and he is cold. If he is scared it goes the other way.' },
  { id: 'boss', mod: 'voice', when: '(radio | talk) & (boss | robot) & !lure', ok: 'guard robot talk radio disguise count all', say: 'The machines take no orders by ear, only over the radio. The men do listen. Shout like an officer and some will walk to the road to see, once. Then they start asking for a name.' },
  { id: 'surrender', mod: 'giveup', when: 'surrender', ok: 'guard', say: 'Hands up, gun in the leaves. They would rather have you than bury you. That is not the end of it: men get bored, and nobody has taken your legs.' },
  { id: 'captain', kind: 'answer', when: 'dog & !(robot | robodog | net | trap | cover | wound | hack)', ok: 'friend jerky food farm haul talk', say: 'There is one at the farm, an old one called Captain, under the porch. Drop him something to eat, twice, and stay low. He is yours then. Shots send him into hiding.' },
  { id: 'coop', kind: 'answer', when: 'coop', ok: 'friend', say: 'It is a valley for one. There is no way to join from another machine. Two at one screen works: one drives, one reads the map and lies about the turns.' },

  // ---- wounds
  { id: 'splint', use: ['splint', 'stretcher'], when: 'splint | leg & (stick | wound | broken)', ok: 'leg stick wound heal pain string broken', say: 'Two straight ones, tight above and below. You will walk. You will not dance.' },
  { id: 'heal', use: ['use_dressing', 'splint', 'bark_tea'], when: '(heal | wound) & !(splint | gun | tree | generator | guard | vehicle | robot | smash)', ok: 'pain leg drink food tree shoot', say: 'Cloth and pressure first, then the bone, then the pain. Tear a cloth into strips and hold one on the hole.' },
  { id: 'stretcher', use: ['stretcher'], when: 'stretcher', ok: 'haul wound pull', say: 'Two poles and a tarp. One man can drag it.' },
  { id: 'fish', mod: 'rod', when: 'fish', ok: 'rod food water string', say: 'A pole, a cord, a bent nail and patience. Cast it out, watch the float, and strike when it goes under. The pond by the beaver dam. Fry it, do not eat it raw.' },

  // ---- guns
  { id: 'barrel', use: ['long_barrel', 'workbench'], when: '(barrel & (gun | longer | bench) | accurate & gun) & !(shorter & !longer) & !bomb', ok: 'longer gun bench tape shorter', say: 'Straighter and faster. Longer too, so mind the doorways. It wants a bench with a vise.' },
  { id: 'sawn', use: ['short_barrel', 'workbench'], when: 'shorter & (barrel | gun) & !longer & !(net | turret | guard)', ok: 'barrel gun bench', say: 'Quick in the trees. Loud, and it wanders.' },
  { id: 'gunlight', use: ['taped_light'], when: 'lamp & gun', ok: 'tape torch see', say: 'You see them. They see you.' },
  { id: 'rest', use: ['stick_rest', 'padded_stock'], when: 'steady | stock', ok: 'gun aim stick shorter quiet accurate', say: 'Two sticks and a thong, or leather and wool on the stock. The first helps once you kneel, the second every time.' },
  { id: 'quietgun', see: ['workbench'], when: 'silencer | quiet & gun & !(stock | crossbow | bridge)', ok: 'gun oilcan quiet barrel sound tape bench cans', say: 'At a workbench an empty can goes on the muzzle, good for a dozen shots. A proper one sits on the rifle of any guard who is down. Both take the bang off. The crack stays.' },
  { id: 'magazine', see: ['workbench'], when: 'magazine & !(turret | endless | noreload | barrel)', ok: 'gun tape ammo bigun', say: 'Nothing here fires faster than its makers meant it to. What you can do at a workbench is tape two magazines together: turn it round, and every second reload is quick.' },
  { id: 'crossbow', mod: 'crossbow', when: 'crossbow', ok: 'vehicle quiet gun string stick', say: 'A leaf spring makes a mean bow. Slow to draw, near silent, and good for one shot at forty metres. Pick the bolts up again.' },
  { id: 'potato', mod: 'potato', when: 'potato', ok: 'gun throw', say: 'A drain pipe with opinions. It will knock the wind out of a man, not more. Everybody hears the thump. An apple works too.' },
  { id: 'mount', mod: 'mount', when: 'gun & vehicle & (tape | turret) | bigun & vehicle', ok: 'tape shoot gun turret steady', say: 'A post bolted to the bed, with a swivel on top. It takes the kick off your shoulder and puts it into the truck. You cannot drive and shoot, so park it like you mean it.' },
  { id: 'turret', mod: 'turret', when: '(turret | gun & auto) & !vehicle', ok: 'gun camera guard shoot robot magazine auto', say: 'It shoots at anything that walks and is not you, and at you if you stand in front of one. It hums, it needs a battery, and every machine at the farm will hear it think.' },
  { id: 'rounds', mod: 'rounds', when: 'endless & (ammo | gun | magazine) | noreload', ok: 'gun all ammo', say: 'All right. Five times the rounds in every magazine, and a new one is in before you have thought of it. Not endless, but try to notice. It goes down as a cheat. The noise still carries as far as it always did.' },

  // ---- things that go
  { id: 'carbomb', mod: 'carbomb', when: 'bomb & vehicle & !(minething & !vehicle)', ok: 'farm hill roll gas jumpout ram_ rock guard gun fence door mast road clicker heavy all', say: 'Load it, lash it, arm it last. The clicker sets it off, or the armed truck hitting something hard. A rock on the pedal does the driving, because you are not staying in that truck.' },
  { id: 'pedal', mod: 'gas', when: '(gas | jumpout) & !bomb', ok: 'rock vehicle throw jumpout gas hill farm', say: 'Any rock the size of your boot. Point it first, because once you are out it only knows straight ahead.' },
  { id: 'winch', use: ['winch', 'pulley'], when: 'winch | vehicle & stuck | stuck & mudd | vehicle & pull', ok: 'vehicle mast log tree string stuck pull road water away mudd', say: 'Hook it high, not low, and chock the wheels. Or the load stays, and the truck goes for a walk.' },
  { id: 'magnet', mod: 'magnet', when: 'magnet', ok: 'vehicle gun guard pull', say: 'It wants a generator beside it and it pulls everything: their rifles, your pistol, loose nails. Leave your own iron in the woods.' },
  { id: 'thrower', mod: 'thrower', when: 'catapult & !trebuchet | throw & (pumpkin | rock & robot)', ok: 'pumpkin throw farm rock fence guard robot', say: 'A pole, a peg and a boulder. Stand behind it, not under it.' },
  { id: 'trebuchet', mod: 'trebuchet', when: 'trebuchet', ok: 'catapult throw rock pumpkin farm', say: 'A ton of stone on the short end, you on the far side of the field. Cut the hold-down, and it goes a long way. Hauling it down again takes a while, and creaks.' },
  { id: 'exo', mod: 'frame', when: 'exo', ok: 'strong robot haul coat', say: 'A walking tank, no. A carrying frame off one of their machines, yes: you lift like two men for twenty minutes. It whines, and WARDEN can hear it think.' },
  { id: 'hotfence', mod: 'fence', when: 'electric & fence', ok: 'generator guard wound string', say: 'Clip on, wire to the generator, start it. Whoever takes hold of that stretch gets thrown off it. It does not know you from them, so go round by the gate.' },
  { id: 'thump', mod: 'thumper', when: 'emp | stun & (robot | drone | chips)', ok: 'robot drone all camera chips asleep', say: 'One big thump out of a battery and a lot of copper. Everything with a chip inside forty metres goes stupid for a minute and a half, your own things too. One battery, one thump.' },
  { id: 'mine', mod: 'mine', when: 'minething & robot', ok: 'only guard robodog bomb vehicle trap', say: 'It listens for a motor and a lot of metal, not for a boot. Your own robot, or your van, it takes for one of theirs, so remember where you put it.' },
  { id: 'gift', mod: 'gift', when: 'bomb & robot & !(minething | drone | emp)', ok: 'cover farm hack', say: 'Open one that lies still, put the small charge in, wake it, and it walks home to its dock like any other evening. The clicker does the rest.' },
  { id: 'clicker', use: ['clicker', 'relay_box'], when: 'clicker & !bomb | relayb', ok: 'radio', say: 'One button, four hundred metres. They can hear it too.' },

  // ---- not of this world, or of no use whatever
  { id: 'snow', mod: 'snow', when: 'snow', ok: 'warm all', say: 'October snow. It happens here. Quiet boots, but you write your name behind you wherever you walk.' },
  { id: 'storm', mod: 'storm', when: 'storm', ok: 'mast rain wound start', say: 'The mast is the tallest iron in the valley, so it is not a hard sell. Give the clouds a minute to pile up. The rain falls on you too, and every man down there will look up at the bang.' },
  { id: 'dry', mod: 'clear', when: 'dry', say: 'It will clear from the west in a minute. Three hours, then it does what it likes.' },
  { id: 'rain', mod: 'rain', when: 'rain & !(shelter | undo | cover | storm | coat)', ok: 'all quiet', say: 'It is coming over the ridge. They will hear less, see less and come out less. Your fires will mind it too.' },
  { id: 'fog', mod: 'mist', when: 'fogw', ok: 'cover see guard', say: 'It rises off the brook in a minute or two. Nobody sees far in it, you neither.' },
  { id: 'nap', mod: 'nap', when: 'guard & (asleep | bed) & !wait', ok: 'all drink', say: 'Done: every man on the farm is out for half an hour, and it counts as cheating. The machines do not sleep. Walk, do not run, some of them snore light.' },
  { id: 'dumb', mod: 'tired', when: 'dumb & !(stand | sandbag)', ok: 'guard robot all see', say: 'A long shift, bad coffee, and nobody has slept. They look half as hard and hear half as well. Say so if you want them sharp again.' },
  { id: 'god', mod: 'skin', when: 'god', ok: 'all', say: 'All right. What hits you barely gets through the coat now, and it goes down as a cheat. Say the word when you want your skin back.' },
  { id: 'slow', mod: 'breath', when: 'slowmo', ok: 'aim gun shoot', say: 'Aim, and the world wades through honey. About four seconds of it, then you have to breathe.' },
  { id: 'portal', mod: 'hoops', when: 'portal', ok: 'farm door', say: 'One hoop here and one by the barn. Step through and you are there, and it works just as well for them. I would not leave it open.' },
  { id: 'reach', mod: 'reach', when: 'force & !portal', ok: 'strong throw', say: 'Hold out a hand, look at it, and it comes. Heavy things come slowly. Let go and you throw it. Anybody who sees that will tell the others.' },
  { id: 'ears', mod: 'ears', when: 'marks & !tictac | see & guard & all', ok: 'guard see all where', say: 'Their radios talk all evening, and the phone can hear where from: every ten seconds a cross on whoever is on the air within six hundred metres. While it listens it is on the air too.' },
  { id: 'barrels', mod: 'barrels', when: 'bomb & barrel & !gun', ok: 'all endless', say: 'The hill holds about a dozen before it stops being a hill. Here they are, in a row, behind you. Hit one and you will not have to hit the others. Back up first.' },
  { id: 'music', mod: 'guitar', when: 'music', ok: 'road sound', say: 'A box, a neck, three wires. It sounds like a gate with feelings, but it steadies the hands. Forty yards of woods can hear it, so pick your audience.' },
  { id: 'shoes', mod: 'horseshoes', when: 'horseshoes', ok: 'throw', say: 'Bend them out of scrap, drive a stake, step back ten paces. Three for a ringer, one for close. Iron on iron carries, so lose quietly.' },
  { id: 'tictac', mod: 'tictac', when: 'tictac', ok: 'marks boss radio', say: 'You are the crosses. It is not very good at this. It is better at noticing that you sit there with a lit screen.' },

  // ---- questions the evening itself can answer
  { id: 'why', tell: 'why', when: 'why & (see | guard | alarm | away | shoot) & !(turret | vehicle)', ok: 'see guard camera drone away shoot they robot robodog' },
  { id: 'left', tell: 'left', when: 'count & (guard | robot | drone | left) | remain', ok: 'left all remain guard' },
  { id: 'burn', tell: 'burn', when: 'howlong & fire & !torch', ok: 'left' },
  { id: 'where', tell: 'where', when: 'where | clock & !wait', ok: 'see' },
  { id: 'idea', tell: 'idea', when: 'idea | stuck & !(mudd | vehicle)', ok: 'all complaint' },
  { id: 'weary', kind: 'answer', use: ['bough_bed'], when: 'weary & !(guard | robot | all)', ok: 'leg bed wait', say: 'Then rest. A bed of boughs keeps the ground from eating you, and you wake if somebody finds you.', options: ['Sleep for two hours', 'Wait until dark'] },
  { id: 'waithow', kind: 'answer', when: 'wait & !(guard | bomb | fire)', ok: 'cover bed', say: 'Until when? You wake if somebody finds you.', options: ['Wait until dark', 'Wait until the guards have left', 'Wait an hour'] },
];
