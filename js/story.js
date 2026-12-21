// All words and numbers of the story. No code in here beyond small helpers.

export const START_YEAR = 2391;      // port calendar
export const JOSIE_START = 54;
export const JOSIE_LAST = 94;        // the age she doesn't get past
export const FIRE_YEAR = 2346;

// ---------------------------------------------------------------- the ports
export const PORTS = {
  tallow:  { name:'Tallow',            place:'Tallow Station',   bar:'The Long Wait',     x:17, y:46, blurb:'A candle-coloured giant and a port that lives off its light.' },
  sallow:  { name:"Sallow's Rest",     place:'Rest Diggings',    bar:'The Second Shaft',  x:35, y:27, blurb:'They dug a moon until it came apart. Now they dig the pieces.' },
  corrigan:{ name:"Corrigan's Drift",  place:'Corrigan Yards',   bar:'The Wet Rope',      x:56, y:56, blurb:'Fog, wrecks, and people who like it that way.' },
  halfmoon:{ name:'Halfmoon',          place:'Halfmoon Assize',  bar:'The Hung Jury',     x:76, y:24, blurb:'Half a moon, one court, and the coldest beer on the Long.' },
  amity:   { name:'Amity',             place:'Amity Light',      bar:"Pike's",            x:86, y:72, blurb:'Home. What burned, and what got built on it.' },
};
export const ORDER = ['tallow','sallow','corrigan','halfmoon','amity'];
const Y = { 'sallow-tallow':4, 'corrigan-tallow':6, 'halfmoon-tallow':7, 'amity-tallow':9, 'corrigan-sallow':4,
  'halfmoon-sallow':8, 'amity-sallow':7, 'corrigan-halfmoon':5, 'amity-corrigan':6, 'amity-halfmoon':4 };
export const yearsBetween = (a,b) => a===b ? 0 : Y[[a,b].sort().join('-')];

// ---------------------------------------------------------------- people
export const PEOPLE = {
  odd:   { name:'Odd Pike' },
  hob:   { name:'Hob' },
  pet:   { name:'Perpetua' },
  parole:{ name:'Parole' },
  josie: { name:'Josie' },
};

// ---------------------------------------------------------------- opening
export const OPENING = [
  { t:'Between the ports runs the Long.', s:'Ride it and a crossing takes you four days.' },
  { t:'Everybody else waits years.', s:'So the people who ride it get called lates, the way you would say it of the dead.' },
  { t:'A warrant never expires out here.', s:'It lasts as long as the person who swore it. Only a late can run one down.' },
  { t:'Forty-five years ago, somebody burned Amity.', s:'412 people. Odd Pike was away, riding. For Odd it has been seven.' },
  { t:'One person is left who swore that paper.', s:'Her name is Josie. She was nine. She is your little sister, and today she is fifty-four.' },
];

// ---------------------------------------------------------------- the board
export const PAPERS = {
  bascombe: {
    n:1, port:'tallow', who:'Teodor Bascombe', aka:'Small Beer', pay:2500, ship:'a beer barge, the Head of Steam',
    crime:'Walked off with the Rest Diggings payroll. Eleven thousand, in a barrel.',
    clue:'Sworn by the mine company. Pinned under it, in pencil: "He paid the widows first. Then he drank the rest. Ask him about the widows."',
    brief:'Slow barge, two hired guns. Break the engines, throw a line on what is left.',
    tag:'The easy one',
  },
  apostles: {
    n:2, port:'sallow', who:'The Apostle Boys', aka:'Matthew, Mark and Dwayne', pay:5000, ship:'three stolen interceptors',
    crime:'Robbing the mail. Forty-one packets of it, over thirty years.',
    clue:'Sworn by the Post. "They never open the letters. Talk to them about their mother, if you must talk. Do not mention Dwayne\'s name."',
    brief:'Three fighters in the rocks. Each one needs its own line. Dead brothers pay a third.',
    tag:'Three for one',
  },
  widow: {
    n:3, port:'corrigan', who:'Augusta Vandermeer', aka:'the Widow', pay:4200, ship:'one hearse out of six',
    crime:'Four husbands, four funerals, four estates.',
    clue:'Sworn by the third husband\'s brother. "All of them signed their wills the week they died, and all of them were smiling. She hates a liar and can\'t abide pity."',
    brief:'Six hearses in the fog. One has her in it. Scan before you shoot: the other five are only grieving.',
    tag:'Look before you shoot',
  },
  roe: {
    n:4, port:'halfmoon', who:'Ignatius Roe', aka:'the Quiet Man', pay:6000, ship:'a lighthouse tender, stripped to the engine',
    crime:'Put out the Halfmoon light and left his post. Nine ships ran aground on the dark.',
    clue:'Sworn by Beacon & Salvage, who own the light. They also own the salvage. "Has not spoken since. Will wait for you to finish."',
    brief:'Fastest thing on the Long. Stay on him through the ice until his engine cooks.',
    tag:'A race',
  },
  stroud: {
    n:5, port:'amity', who:'Warden Lavinia Stroud', aka:'Clemency', pay:9000, ship:'the prison hulk Clemency',
    crime:'Runs her hulk up and down the Long. A ten-year sentence takes a week. The families still wait ten years.',
    clue:'Sworn by two hundred families, one signature at a time. "She will tell you it is a kindness. Do not argue the arithmetic. Ask her who she has waiting."',
    brief:'Six turrets and a wing of guards. Strip the hulk, and she will run for the launch.',
    tag:'A hard one',
  },
  merriwether: {
    n:0, port:'long', who:'Cassius Merriwether', aka:'the late Cass Merriwether', pay:0, ship:'the Marigold',
    crime:'Burned Amity for the insurance. 412 dead.',
    clue:'Sworn by Josephine Pike, aged nine. The oldest open paper on the Long, and she is the last name on it. When she goes, it goes.',
    brief:'He lives in the Long, where nobody can wait him out. Every second in there costs her.',
    tag:'The first paper',
  },
};
export const PAPER_ORDER = ['bascombe','apostles','widow','roe','stroud'];
export const LEADS_NEEDED = 3;
export const INFORMER_PRICE = 4500;

// ---------------------------------------------------------------- face to face
// ok:true calms them. Two wrong answers and they reach for it.
export const STANDOFF = {
  bascombe: { bg:'#d9962f', open:'A keg rolls past your boot. He is sitting on another one, holding a gun like it belongs to somebody else.', draw:640,
    rounds:[
      { q:"Don't come closer. I'm a desperate man. I've had eleven beers.", a:[
        { t:'How many widows were there, Teodor?', ok:1, r:"...Nineteen. Shaft Four. The company sent them a ham." },
        { t:'Put it down or I put you down.', r:"See, that's what a desperate man would expect to hear." },
        { t:"I'll take a beer, if there's one going.", ok:1, r:"There's four thousand going. It's all there is on the boat." } ]},
      { q:'You know what the company pays when the roof comes in? A ham. One ham per man.', a:[
        { t:'So you gave them the payroll.', ok:1, r:"Seven thousand of it. I'm good with columns. I made it come out even." },
        { t:'And the four thousand you drank?', r:"I'm not a saint. I'm an accounts clerk!" },
        { t:'Ham is not bad.', r:"Nineteen hams! In one week! Where would they even put them?" } ]},
      { q:"If I go back they'll make me read it out. Every line. In front of the widows.", a:[
        { t:'They swore no paper on you. The company did.', ok:1, r:'He looks at the gun for a while, then uses it to prop the door.' },
        { t:'Tough.', r:"It is tough! That's the whole thing I've been saying!" },
        { t:"I know a lawyer. She'll enjoy you.", ok:1, r:"Is she expensive?" } ]},
    ]},
  apostles: { bg:'#8c9a3a', open:'Three of them in one cabin, one gun between them. They keep passing it to whoever is talking.', draw:560,
    rounds:[
      { q:"You got us fair, so you got to say who you want to talk to. It goes by age.", a:[
        { t:"What does your mother think of all this?", ok:1, r:"Mark takes his hat off. Then the other two take theirs off." },
        { t:'Whichever one of you is Dwayne.', r:"There it is. They always want to talk about Dwayne." },
        { t:'The one with the gun.', ok:1, r:"They look down to see who that is. It takes a second." } ]},
      { q:"We never opened one. Not one letter. A letter is private.", a:[
        { t:'Then why steal them?', ok:1, r:"Ma's waiting on one from Pa. He's a late. We figure if we hold up enough mail it'll be in there." },
        { t:'So it was all for nothing.', r:"Matthew passes the gun to Mark, who has more of a temper." },
        { t:'Some of that mail was mine.', ok:1, r:"They get very quiet, and one of them starts looking through a sack." } ]},
      { q:"Thirty years she's been at that window. You know what that's like?", a:[
        { t:"I'm the one somebody's waiting on.", ok:1, r:"Dwayne puts the gun on the floor and slides it over with his foot." },
        { t:"She should've got a hobby.", r:"That's our ma!" },
        { t:'No. Tell me.', ok:1, r:"It takes all three of them to tell it. By the end nobody is holding the gun." } ]},
    ]},
  widow: { bg:'#a2436f', open:'She has laid out two cups. The gun is under the tea towel, and she lets you see that it is.', draw:520,
    rounds:[
      { q:"You'll have heard about my husbands.", a:[
        { t:'I heard they were smiling.', ok:1, r:'"Well," she says. "Somebody read past the first line."' },
        { t:"I'm sorry for your loss.", r:'"No you are not, and I will thank you not to be."' },
        { t:'I heard you killed them.', ok:1, r:'"One of them," she says, pouring. "Honestly put, though. Milk?"' } ]},
      { q:"A man comes to me with debts, or a name he can't wear any more. I marry him. We have a lovely funeral.", a:[
        { t:'And he walks off with a new name.', ok:1, r:'"With a clean collar and a packed lunch. I bury a box of sand."' },
        { t:'You poor thing. Four times.', r:'The tea towel moves an inch.' },
        { t:'And the third one?', ok:1, r:'"The third one I buried properly. He hit the cook."' } ]},
      { q:"So what is it you want, dear? Money, or a name?", a:[
        { t:'A name. Merriwether.', ok:1, r:'"Oh," she says, and puts the gun away in the sugar bin. "Him."' },
        { t:'Neither. Just doing what is right.', r:'"There it is. I wondered when we would get to a lie."' },
        { t:'Money, mostly.', ok:1, r:'"An honest one," she says. "Drink that while it is hot."' } ]},
    ]},
  roe: { bg:'#4f93b0', open:'The cabin is bare. A chair, a slate, a lamp with the glass painted black. He does not get up.', draw:500,
    rounds:[
      { q:'He looks at you. He does not say anything.', a:[
        { t:'Say nothing.', ok:1, r:'A minute goes by. He nods at the floor. You sit on it.' },
        { t:'You killed nine crews.', r:'His hand goes to his belt and stays there.' },
        { t:'Ask him about the light.', ok:1, r:'He takes up the slate, and writes: WHOSE LIGHT' } ]},
      { q:'He writes: THEY MOVED IT. EVERY WINTER. A LITTLE.', a:[
        { t:'Onto the rocks. For the salvage.', ok:1, r:'He underlines EVERY WINTER until the chalk breaks.' },
        { t:"That's a big claim.", r:'He turns the slate face down.' },
        { t:'Say nothing.', ok:1, r:'He waits to see if you will. You do not. He writes: 31 SHIPS BEFORE. NOBODY COUNTED.' } ]},
      { q:'He writes: SO I PUT IT OUT.', a:[
        { t:'And nine came in on the dark anyway.', ok:1, r:'He writes nine names. He does not have to stop and think. Then he holds out his wrists.' },
        { t:'So you admit it.', r:'He wipes the slate with his sleeve and stands up.' },
        { t:'Say nothing.', ok:1, r:'You sit there together a while. Then he holds out his wrists.' } ]},
    ]},
  stroud: { bg:'#b5382c', open:'Her uniform is pressed. The launch is on fire behind her, and she has not turned round to look.', draw:440,
    rounds:[
      { q:"I take ten years and make it a week. Tell me who else in this territory has ever done a prisoner a kindness.", a:[
        { t:'Who have you got waiting, Warden?', ok:1, r:'"That is not" she says, and then does not finish it.' },
        { t:'It is still ten years.', r:'"To whom? Not to them. Do check your sums."' },
        { t:'Two hundred families signed this.', ok:1, r:'"I read every name," she says. "I do read them."' } ]},
      { q:"They walk out the same age they walked in. That is mercy.", a:[
        { t:'Walk out to what?', ok:1, r:'She looks at the cuffs of her jacket. They are thirty years out of fashion.' },
        { t:'That is theft.', r:'"Of what? Name the item."' },
        { t:'When did you last go home?', ok:1, r:'"There was a daughter," she says. "I believe there is a granddaughter."' } ]},
      { q:"If I stop, then I have to have been wrong for a hundred and ten years.", a:[
        { t:'Or for five weeks. Depends whose calendar.', ok:1, r:'It is a terrible joke. She laughs until she has to sit down.' },
        { t:'You were.', r:'Her hand comes up very fast for a woman her age.' },
        { t:'Then stop now, and it stays at that.', ok:1, r:'She unbuttons the holster and lays it on the deck, squared to the edge.' } ]},
    ]},
  merriwether: { bg:'#e9e0cc', final:1, open:'He looks the way he looked. That is the first thing. Seven years on you, and barely two on him.', draw:400,
    rounds:[
      { q:"Hello, Odd. You got old. No, you didn't. Everybody else did.", a:[
        { t:'412 people, Cass.', ok:1, r:'"I know the number. I am the only one besides you who still does."' },
        { t:'How is being dead?', ok:1, r:'"Quiet. Augusta does a nice service."' },
        { t:'You should have run further.', ok:1, r:'"There isn\'t any further. This is what is at the end of it. Peaches and nobody."' } ]},
      { q:"It was meant to be an empty dock and a cheque. Somebody propped a door. You ever ask who gave me the key?", a:[
        { t:'I did.', ok:1, r:'He was ready for you to shout. He was not ready for that.' },
        { t:'Do not.', ok:1, r:'"You did, Odd. On a ribbon. You were asking me to stay."' },
        { t:'It does not matter now.', ok:1, r:'"It is the only thing that does. Does she know?"' } ]},
      { q:"How long has she got? Because if we sit here an hour, I'm a free man, and you're the last person who hates me.", a:[
        { t:'Then we had better not sit here.', ok:1, r:'He looks at the line on his ship, and holds his wrists out to it.' },
        { t:'I do not hate you. I am late.', ok:1, r:'"Yes," he says. "Well. That is what they call us."' },
        { t:'Get up.', ok:1, r:'He gets up. He leaves the peaches.' } ]},
    ]},
};

// ---------------------------------------------------------------- the brig
export const BRIG = {
  bascombe: {
    lines:[ ['pet','My client would like it noted that nineteen families ate this winter. He would also like a bucket.'],
            ['hob','I hanged a clerk once. Smaller sum than that. I still remember his shoes.'] ],
    turn:'The mine company pays promptly. They always could.', lead:'I kept books for a lot of people. One of them kept a dead man on the payroll: Marigold Freight. Sole owner, C. Merriwether.',
    leadShort:'Marigold Freight is his, and still paying for fuel.' },
  apostles: {
    lines:[ ['pet','I represent all three. They have asked that I bill them as one.'],
            ['odd','They have a sack of my mail back there. Thirty years of it.'] ],
    turn:'The Post pays by the brother.', lead:"We held up a grocer's packet once. One order, forty years of tinned peaches, for a ship called Marigold. Who needs forty years of peaches? Also this one's yours. We never opened it.",
    leadShort:'Forty years of tinned peaches, delivered to the Marigold.' , letter:true },
  widow: {
    lines:[ ['pet','Three of the four husbands are alive, and two have written character references.'],
            ['hob','And the one who is not?'], ['pet','Nobody has written one for him.'] ],
    turn:'The brother pays in full, and does not look at her.', lead:'I buried Cassius Merriwether in sand, on a Tuesday. He asked which way the Long runs slowest. A man asks that who means to live in it.',
    leadShort:'Legally dead. He asked where the Long runs slowest.' },
  roe: {
    lines:[ ['pet','My client declines to comment. I have never been so happy.'],
            ['odd','Thirty-one ships before him. Nobody swore a paper for those.'] ],
    turn:'Beacon & Salvage pay on the nail. There is a new light at Halfmoon by morning, a little to the left.', lead:'He writes out a page of the beacon log. A ship with no lamps goes by every nine years, going in. It never once comes out.',
    leadShort:'A ship with no lamps goes into the Long every nine years.' },
  stroud: {
    lines:[ ['pet','I will defend anybody. I would like it known that this is what it costs.'],
            ['hob','I pulled the lever for thirty years and told myself it was quick. Same sum she does.'] ],
    turn:'Two hundred cells open. Some of them have somebody at the gate. Pay comes in small coins.', lead:"I had Merriwether in cell nine for a week. He asked to stay on. He's in the slow stretch, past the last buoy. Now may I have my ship?",
    leadShort:'He is in the slow stretch, past the last buoy.', dark:true },
};
export const AFTER = { // news later on, by what you did
  bascombe:{ turn:'Bascombe made to read the ledger aloud at the Diggings. The widows clapped, which was not the idea.', free:'Somebody is leaving a ham on the mine company\'s step every payday.' },
  apostles:{ turn:'Apostle brothers sentenced. Their mother moved her chair to the prison window.', free:'Mail running on time. Three men with one hat between them have taken jobs at the Post.' },
  widow:{ turn:'Vandermeer hanged on paper, buried in sand. Nobody has checked the box.', free:'A lovely funeral was held at Corrigan\'s. The fifth, some say.' },
  roe:{ turn:'Two more ships lost off Halfmoon, under a brand new light.', free:'Beacon & Salvage lost their charter. An old man read out thirty-one ships in court. It was the only thing he said.' },
  stroud:{ turn:'Gates of the Clemency opened. A man of thirty met his son of fifty.', free:'The Clemency has been seen on the Long again. She had her lamps on.' },
};

// ---------------------------------------------------------------- Josie's letters. Delivered at any dock once she reaches the age.
export const LETTERS = [
  { age:54, text:"Odd,\nThey tell me you're back on the calendar for a while, so I am writing to Tallow in case you dock there. I have your old room as a store for lamp oil. I'm fifty-four. When you left I was nine and you said a fortnight.\nI'm not cross. I'm just telling you the count.\nJosie" },
  { age:58, text:"Odd,\nBuilt the light. It took six years and they said nobody would come to a burned port. I said one person will, and she's bad with directions.\nIt turns once every nine seconds. I picked nine.\nJosie" },
  { age:62, text:"Odd,\nI got married! You missed it by about three years, which for you is nearly on time. His name is Emil, he mends pumps and he thinks you're made up.\nI've kept you a slice. It's not good any more.\nJosie" },
  { age:66, text:"Odd,\nA boy came in and asked if I was the Pike off the warrant. I said I was nine when I swore it and I'd swear it again. He asked what I'd do if they brought the man in. I said put the kettle on, I suppose.\nMy knees are a disgrace.\nJosie" },
  { age:70, text:"Odd,\nEmil died in the spring. It was quick and he was asleep.\nI kept wanting to tell you, and then I'd work out how old you'd be by now, and you'd be about thirty-four. I have boots older than that.\nCome if you can. If you can't, write. If you can't write, I know.\nJ." },
  { age:74, text:"Odd,\nDo you remember you used to let me wind the dock clock? I have been thinking about that key you kept on a ribbon.\nI have been thinking about it since I was eleven, if you want to know. I'm not going to say any more in a letter.\nJosie" },
  { age:79, text:"Odd,\nI've got a girl helping with the light now. She asked me what you're like and I said tall, but I was nine, everybody was tall.\nI found I couldn't do your voice any more. I used to do it for customers.\nJosie" },
  { age:84, text:"Odd\nThe doctor is a child. He says I should not do the stairs. I said who will do the stairs then.\nThe Merriwether paper came round to be renewed and I'm the only name left on it. All the others have gone. I signed. My hand did what it liked but I signed.\nJ" },
  { age:89, text:"Odd\nI do the light from the chair now, there is a lever.\nI don't need him caught you know. I never said that to you plainly. I should of said it plain.\nI just wanted somebody to be coming.\nJosie" },
  { age:92, text:"odd\nstill here\nstill turning it\nj" },
];
export const MISSING_LETTER = { age:0, title:'The one they stole', text:"Dear Odd,\nI am ten now. Mrs Abel says I must not write to you because you are far away and it will only make me sad but I am sad anyway so it is no difference.\nThey wrote down who did it and I signed. I did my best J.\nThey said the paper lasts as long as I do. So I am going to last ages.\nThat way you will always have to come back and tell me how it is going.\nlove Josie" };

// ---------------------------------------------------------------- behind each bar, by years since you started
export const BARS = {
  tallow:[ {to:9, who:'nettie1', name:'Nettie', t:"You want the board, it's where it always is. You want credit, it's where that always is too." },
    {to:22, who:'nettie2', name:'Nettie', t:"Well, look at you. Not a line. I've had two husbands and a hip since you were in." },
    {to:99, who:'nettie3', name:"Nettie's girl", t:"You're her. Mum said you'd come in and order the same thing, and I wasn't to make a face about it." } ],
  sallow:[ {to:14, who:'digger1', name:'Orrin', t:"Mind the floor. There's a shaft under the bar, and there's a shaft under that." },
    {to:99, who:'digger2', name:'Orrin', t:"I served you when I had hair. Moon's nearly gone now. After that, I expect we dig each other." } ],
  corrigan:[ {to:18, who:'fog1', name:'Lamplight Sal', t:"Nobody here has seen anybody. That'll be two dollars, and I haven't seen you either." },
    {to:99, who:'fog2', name:'Lamplight Sal', t:"Used to be I couldn't see for the fog. Now I can't see. Suits the trade." } ],
  halfmoon:[ {to:99, who:'clerk', name:'The Clerk', t:"Court sits on the hour. Drinks are contempt, but we allow it." } ],
  amity:[ {to:99, who:'josie', name:'Josie', t:'' } ],
};

// Josie across the bar, by her age
export const JOSIE_TALK = [
  { to:69, t:["You're not tall at all.", "Sit down. No, sit down, I'm not going to do anything. I've had this speech ready for years and I can't remember a word of it.", "You look like the photograph. I don't look like any of mine."] },
  { to:80, t:["I heard the engine and I thought, that's a small ship. It was a big ship when I was nine.", "Emil would have liked you. He'd have checked your pumps.", "Have you eaten? You look about thirty. You are about thirty. Good Lord."] },
  { to:94, t:["Is that you? Say something.", "There it is. I'd lost the voice.", "I can't do the stairs. You'll have to go up and look at it for me, and come down and say."] },
];

// ---------------------------------------------------------------- headlines as the years go by in the Long
export const HEADLINES = [
  [2392,'Tallow dims by one part in a thousand. Port says do not worry.'],[2394,'Rest Diggings strikes water, is furious'],[2396,'A child is born on Halfmoon and immediately fined'],
  [2399,'Nettie at The Long Wait marries. Again.'],[2401,'Post loses four hundred letters. Post cannot say which.'],[2403,'The song everybody knows is now the song nobody knows'],
  [2405,'Amity Light seen from Corrigan\'s for the first time'],[2408,'Hats are over'],[2410,'Rest Diggings: "There is still some moon left"'],[2412,'Hats are back'],
  [2414,'Last person who remembers the old money dies rich in it'],[2416,'Halfmoon abolishes hanging, keeps the rope'],[2418,'Tallow station repainted. Same colour. Eleven years of meetings.'],
  [2421,'Schools stop teaching the Amity fire'],[2423,'A late walks into a bar. It is a bank now.'],[2425,'Rest Diggings runs out of moon'],[2428,'Hats: a retrospective'],
  [2430,'Oldest open warrant on the Long renewed. One signature.'],[2433,'Nobody left who has heard of you'],[2437,'Hats are back'],[2442,'The Long gets a new buoy, named for no one'],
];

// ---------------------------------------------------------------- chatter in flight
export const TALK = {
  first:[ ['hob',"Stick steers, trigger shoots, and if you scratch her I'm the one who has to look at it."], ['pet','For the record, I advised against all of this.'] ],
  bascombe:{ start:[['hob','There she goes. Trailing foam like a parade.'],['pet','Alive, Odd. Alive pays full, dead pays a third, and dead men are awful to represent.']],
    keg:[['hob','He\'s dropping kegs! Good ones!']], crippled:[['hob',"Engine's gone. Stop shooting and throw the line on him!"]], caught:[['odd','Reeling him in.']] },
  apostles:{ start:[['hob','Three of them, out of the sun. Stay in the rocks.'],['pet','One warrant, three clients. Do try to bring me the set.']],
    crippled:[['hob',"That one's done! Line on him before his brothers get back round!"]], one:[['hob','One in the bag. The other two are taking it personally.']], two:[['odd','Last one. I think it\'s Dwayne.']], caught:[['odd',"That's all of them. Same nose, times three."]] },
  widow:{ start:[['pet','Six hearses. Five are real mourners, and I will sue you myself.'],['hob','Get close and hold the scanner on one. See who is in the box.']],
    wrong:[['pet','That was a grieving family! Three hundred dollars, and a note!']], found:[['odd','There you are, Mrs Vandermeer.'],['hob','She\'s bolting! And she\'s brought friends to the funeral!']],
    crippled:[['hob',"She's lost her engine. Line, line!"]], caught:[['odd','She waved.']] },
  roe:{ start:[['hob','That\'s him. Go through the rings, they\'ll kick you along.'],['odd','He knows this ice better than I know my own boots.']],
    half:[['hob','His engine\'s running red. Keep on him!']], hot:[['hob',"He's cooked it! Get some lead in him, then the line!"]], lost:[['hob',"He's gone. We'd have to wait for him to come round again."]],
    crippled:[['hob',"That's him stopped. Throw it!"]], caught:[['odd',"He hasn't said a word."]] },
  stroud:{ start:[['hob','Six turrets. Take them off her one at a time and stay under the belly.'],['pet','Two hundred people aboard, Odd. Shoot the guns. Only the guns.']],
    half:[['hob','That\'s three! Guards launching!']], open:[['hob',"She's bare! There goes the launch, that's the Warden!"]],
    crippled:[['hob','Launch is dead in the water. Line on it!']], caught:[['odd','Got her. Somebody tell the hulk to stop.']] },
  merriwether:{ start:[['odd','There you are.'],['hob','The years are going, Odd. I can see the counter from here.']],
    p2:[['hob','There\'s more than one of him! That\'s him from other crossings. Only one throws a shadow on the scope!']], p3:[['pet',"She's still signing, Odd. Hurry up."]],
    crippled:[['hob','He\'s done! Line! LINE!']], caught:[['odd','Come on home, Cass.']] },
  free:[ [['hob','Claim jumpers. They think we\'re carrying something.'],['odd','We\'re carrying a rooster.']], [['pet','There is salvage drifting out there. Legally it belongs to whoever has the longest rope.']],
    [['hob','Parole\'s laying into the porridge again.'],['pet','He is a rooster. He does not lay into things. He has a point of view.']] ],
  hurt:[['hob','She\'s coming apart, Odd!'],['pet','I have not updated my will!'],['hob','That was a load-bearing noise!']],
  parole:'(crows, eleven hours off)',
};

// ---------------------------------------------------------------- outfitter
export const GEAR = {
  irons:  { name:'Irons',  what:'Guns. More of them, hitting harder.', tiers:[['Twin irons',0],['Long irons',1200],['Four-gun rig',3000]] },
  shield: { name:'Shield', what:'Takes the first of what they throw.', tiers:[['Storm shutter',0],['Double shutter',1000],['Cathedral door',2600]] },
  engine: { name:'Engine', what:'Top speed, turning, and boost.', tiers:[['Stock burners',0],['Bored-out burners',1100],['A pair of Corrigans',2800]] },
  line:   { name:'Line',   what:'Throws further and reels in faster.', tiers:[['Hemp',0],['Braided steel',800],['Whaler\'s winch',2000]] },
  plate:  { name:'Plate',  what:'Hull. The last thing between you and out there.', tiers:[['Patched',0],['Riveted',900],['Bank-vault',2200]] },
};
export const PAINTS = [ ['Barn red','#b8382a','#efe2c4'], ['Bottle','#2f6b57','#f0d9a0'], ['Undertaker','#2b2a33','#d9483b'], ['Bone','#e8dcc0','#c4532d'], ['Sunday blue','#3d6f94','#f3ead6'] ];

// ---------------------------------------------------------------- how it ends
export const ENDINGS = {
  ontime:{ title:'On time', bg:'#c9782e', scene:[
    ['','The stairs at Amity Light are iron, and there are ninety-four of them. She has had her chair put at the bottom.'],
    ['josie','Is that him? He looks like a boy.'],
    ['','Cass Merriwether takes his hat off. She studies him for a full turn of the light.'],
    ['josie','I had a speech. I was nine. It had a lot of swearing in it.'],
    ['odd','Josie. The key was mine. I gave it to him.'],
    ['josie',"On a ribbon. I know. I've known since I was eleven, Odd, I found the other half of the ribbon."],
    ['odd','Then why did you keep signing it?'],
    ['josie',"Because it lasts as long as I do. And as long as it lasted, you'd have to come back and tell me how it was going."],
    ['josie','It was never for him, you daft thing. It was the only string I had.'] ],
    ask:'She holds out the paper, and a pen. Her hand does what it likes.',
    choices:[ { t:'Strike it out. Send him to Halfmoon to say the names.', end:[['','He says all 412. It takes most of an afternoon. She corrects him twice.'],['','You do not go back up the ladder. The ship sits on the pad and Parole gets into the garden.'],['','She lives another {left}. You are there for every day of them. You wind the light.']] },
      { t:'Let it stand. Let the Assize have him.', end:[['','Halfmoon has kept the rope. Hob goes along, to see that it is quick, and will not say afterwards whether it was.'],['','She does not ask how it went. She asks if you are staying.'],['','You are staying. She lives another {left}, and you wind the light.']] } ],
    card:'For once in her life, Odd Pike was on time.' },
  late:{ title:'Late', bg:'#4b2230', scene:[
    ['','The light at Amity is turning. Somebody else is turning it.'],
    ['girl',"You're her. She said tall. I'm sorry. It was in the winter."],
    ['girl','The paper went with her. That man in your hold is free, by law. She left you this.'],
    ['josie','Odd. If you are reading this then you are late, and I am not cross, I am only telling you the count.'],
    ['josie',"I knew about the key. I kept the paper going because it was the only string I had on you. It worked, didn't it? You came."],
    ['','Down in the hold, Cass Merriwether is looking at the light through the hatch. There are two people left alive who remember this place before it burned. He is the other one.'] ],
    ask:'The cuffs are in your pocket.',
    choices:[ { t:'Open the hatch, and let him go.', end:[['','He stands on the pad a while, a free man in a year where nobody knows his name. Then he asks if he can see the list.'],['','He reads all 412. You check him from memory. When it is done he walks off down the dock, and he is old before you see him again.']] },
      { t:'Pour two drinks. Make him tell you what it looked like.', end:[['','He remembers the dock clock. You remember the smell of the bakery. Between you, you get as far as the end of the second street before it gets light.'],['','In the morning you both go up and wind it.']] } ],
    card:'The girl asks how long you will be staying. You say a fortnight. Then you say, no. Longer.' },
  early:{ title:'Early', bg:'#d18a3a', scene:[
    ['','You hang your coat behind the bar. It takes Josie a minute to notice that you have done it.'],
    ['josie',"What about the paper? He's still out there."],
    ['odd','He is. He can have it.'],
    ['josie','You have been chasing that man since before I had teeth I could keep.'],
    ['odd',"I know. I gave him the key, Josie."],
    ['josie',"I know you did. I've known since I was eleven. Pass me that cloth."],
    ['josie','I only kept signing it so that you would have to come back and tell me how it was going.'] ],
    ask:'',
    choices:[ { t:'Pass her the cloth.', end:[['','Out in the slow stretch, a man is eating peaches in the dark, and waiting for everybody to forget him. They do.'],['','Hob takes over the kitchen. Perpetua opens an office. Parole crows at dawn, and after some years he is right about it.'],['','The light turns once every nine seconds. Some nights it is your turn, and some nights it is hers.']] } ],
    card:'Nobody ever collected on Warrant No. 1. It was the best money Odd Pike never made.' },
};
