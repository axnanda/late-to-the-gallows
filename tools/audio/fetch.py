# Downloads every source recording: raw/<key>.<ext>, with author, licence and source kept in raw/meta.json (credits are written from it).
import os,subprocess,urllib.parse,json,re,sys,csv
from concurrent.futures import ThreadPoolExecutor
B=os.environ.get('NH', '.') + '/audio/'; os.chdir(B)
R='https://raw.githubusercontent.com/'; L={}; M={}
def add(key,repo,path,author,lic,src,branch='HEAD'):
    ext=os.path.splitext(path)[1]; L[key]=(R+repo+'/'+branch+'/'+urllib.parse.quote(path),ext); M[key]=dict(author=author,lic=lic,src=src,repo=repo,path=path)
# 1 firearms
FF='buddingmonkey/FreeFirearmsSFXLibrary'
want={'1911':range(0,43),'AR-15':range(33),'Marlin 336':range(23),'Model 1894':range(24),'Nova':range(22),'Charles Daly':range(22),'Ruger 10.22':(0,1,25,26,27,28,33,34),'Smith & Wesson 642':range(28),'Savage 10 .300 Blackout':range(32),'SKS':range(20),'Tikka':range(30),'1917':range(25),'Mosin Nagant':range(27),'Walther PPQ':range(48),'AK-47':(17,18,19,20,21,22,23,25,26,27,28,29,30,31,32,33,35,39,40,45,46,48,49),'Marvel Suppressed .22 Handgun':range(5),'Mossberg':(24,26,28,30),'Model 12':(15,17,19,20,22),'Ruger Single Six':(0,1,2,3,5,7,8),'Carl Gustav M45_Swedish K':(13,15,25,27)}
tr=open('trees/buddingmonkey_FreeFirearmsSFXLibrary.txt').read().split('\n')
for p in tr:
    m=re.match(r'Master Tracks/(.*)/([A-Z]+)_(\d+)\.wav',p)
    if m and m[1] in want and int(m[3]) in want[m[1]]: add(f'{m[2]}_{m[3]}',FF,p,'Ben Jaszczak and contributors (The Free Firearm Sound Library)','CC0 1.0','https://github.com/buddingmonkey/FreeFirearmsSFXLibrary')
# 2 opengameart CC0 mirrors: pack folder -> key prefix
OG=[('35-wooden-crackshits','wd',''),('5-break-crunch','bc',''),('75-cc0-breaking','bf',''),('100-cc0-metal-and-wood','mw',''),('33-metal-clang','ci',''),('27-metal-audio','dm','27-Metal.*wav'),('31-pings','pg',''),('scrapes/','sc','ogg$'),('moving-boulder','bo',''),('mining-sample','mi',''),('breaking-rock','rb',''),('digging-underground','du',''),
 ('chain-winch','wi',''),('ice-breaking','ic',''),('metal-interactions','mx',''),('metal-footsteps','ms',''),('fantozzis','fz','flac$'),('footsteps-0','fo',''),('footsteps-leather','fl',''),('fire-crackling','fc','wav$'),('fireplace-sound','fp',''),('catching-fire','cf',''),('tree-chop','tc',''),('tree-creaking','tk','flac$'),('wood-wobbling','ww',''),
 ('woodcutting','wc',''),('saw-or-wood','sw',''),('shovel-sound','sh',''),('stonerock','sr',''),('stone-door','sd',''),('41-snow-shoe','ss','-(01|04|07|10|13|16|19|22|25|28|31|34).flac'),('42-snow-and-gravel','sg','_(01|03|05|07|09|11|13|15|17|19|21|23|25|27).flac'),('4-dry-snow','sy','flac$'),('9-wet-snow','sz','flac$'),('25-cc0-mud','md',''),('202-more-sound','mo','(Cloth|Plastic|Velcro|Drink).*wav$'),
 ('lego-bricks','lg',''),('water-splash-and','wp','wav$'),('waterflow','wf',''),('swamp-env','sm','(bubbling|cricket|atmos).*ogg$'),('park-amb','pk',''),('rain-gutter','rg',''),('rain-loopable','rl','OGG.*ogg$'),('rain-on-window','rw',''),('rain-long','rt',''),('rain-ambient','ra','Long'),('storm-arwen','sa',''),('rumbling','ru','(17|20|23|26|29|32).wav$'),
 ('amb-rain-loop-1','r1','ogg$'),('amb-rain-loop-2','r2','ogg$'),('amb-morning','am','ogg$'),('amb-outside','ao','ogg$'),('windy-amb','wy',''),('birdcricket','bk',''),('thwack','th','oga$'),('wood-and-metal-sound','wm',''),('hammer-on-anvil','ha',''),('blacksmiths','bh','wav$'),('gunshots/','gs',''),('gunshot-sounds','gu','wav$'),('silencers-by','si',''),('bowling-ball','br','roll.ogg$'),
 ('toy-double','td',''),('shotgun-reload','sl',''),('simple-fuse','fu',''),('steam-release','st',''),('general-house','hh','(industrial|kitchensink|boiling|clanging|sharpening)'),('motor-sound','mt',''),('helicopter-s','he',''),('enginemechanic','em','loop'),('engine-sounds2','es',''),('buzzsaw','bz',''),('steps-in-wood','sf',''),('small-metal-clasp','cl',''),('door-open-door-close-set','do','flac$'),
 ('various-scissors','vs',''),('chips-bag','cb',''),('balloon','ba','flac$'),('40-cc0-water','wa',''),('cave-in','cv',''),('earthquake','eq',''),('glass-break','gb',''),('radio-death','rd','ogg$'),('walking-on-snow','sn',''),('breathing-tired','bt',''),('medieval-sound-effects-weapon-tex','mv',''),('medieval-sound-effects-weapon-imp','me',''),('synthesized-exp','sx',''),('mechanical-exp','mp',''),
 ('chunky','ck',''),('dynamite','dy',''),('cannon','cn',''),('explosion','ex',''),('dull-exp','de',''),('25-cc0-bang','bg',''),('water-drops','wq',''),('object-dropping','ob',''),('compressed-gas','cg','.'),('chipper','cp',''),('small-item','sj',''),('big-and-small','sj',''),('37-hits','hp',''),('impact/','qi',''),('12-wet-towel','wt',''),('air-w','aw',''),('swish-bamboo','sb','(0[1-9]|10)\\.'),('rocket-launch/','rk',''),('missile','rm',''),('electricity-sound','el',''),('electric-buzz','eb',''),('dog-growl','dg',''),('siren','sv',''),('teapot','tp',''),('liquid-bottle','lb',''),('drawing-with','dw',''),('sfx-circuit','cc',''),('flash-bang','fb',''),('boiling-water','bw',''),('jump-landing','jl',''),('platformer-sounds-term','pf',''),('fabric','fa',''),('tape-rec','tr',''),('zippo','zi',''),('light-switch','li',''),('typewriter','ty',''),('spring-sounds','sq',''),('balloon-s','bs','')]
import glob
for f in sorted(glob.glob('trees/zuujis*.txt')):
    repo='zuujis-cc0/'+os.path.basename(f)[11:-4]
    for p in open(f).read().split('\n'):
        for pre,k,rx in OG:
            if p.startswith(pre) and re.search(r'\.(wav|ogg|oga|flac|mp3|aif)$',p,re.I) and (not rx or re.search(rx,p)):
                b=re.sub(r'\.(wav|ogg|oga|flac|mp3|aif)','',os.path.basename(p)); b=re.sub(r'.*(Marker|Region|Pack)\W*','',b); b=re.sub(r'[^A-Za-z0-9]+','',b)[-26:]
                add(k+'_'+b,repo,p,'','CC0 1.0','https://opengameart.org/content/'+p.split('/')[0]); break
# 3 lavenderdotpet CC0
LV='lavenderdotpet/CC0-Public-Domain-Sounds'
for p in open('trees/lavenderdotpet_CC0-Public-Domain-Sounds.txt').read().split('\n'):
    for pre,k,a in [('bb - Japanese Pull Saw','js','bb'),('bb - Toolbox Rummaging','tb','bb'),('Micro Pack - MadameBerry - Stream','mb','MadameBerry'),('bb - Bottle Plops','bp','bb'),('kenney_impactsounds/Audio','ki','Kenney'),('Micro Pack - Small Can','sk','lavenderdotpet collection'),('bb - Fans and Drones','fd','bb')]:
        if p.startswith(pre) and re.search(r'\.(wav|ogg|flac)$',p): add(k+'_'+re.sub(r'[^A-Za-z0-9]+','',re.sub(r'\.\w+$','',os.path.basename(p)))[-28:],LV,p,a,'CC0 1.0','https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds ('+p.split('/')[0]+')'); break
# 4 CC-Sounds (Cataclysm DDA): each file has its own licence line
cur=''
for l in open('dl/cdda/all.txt'):
    if l.startswith('###'): cur=l[4:].strip().replace('/credits.md',''); continue
    p=[x.strip() for x in l.split('|')]
    if len(p)<5 or not re.search(r'\.(ogg|wav)$',p[1]): continue
    lic=p[3].replace('*','').strip()
    if 'ampling' in lic or cur.startswith(('speech','zombie','menu','misc','radio','fire_gun/laser')): continue
    path=f'sound/CC-Sounds/{cur}/{p[1]}'
    if path in open('trees/Fris0uman_CDDA-Soundpacks.txt').read(): add('cd_'+re.sub(r'\W+','_',(cur.split('/')[-1]+'_'+p[1]).replace('.ogg','').replace('.wav','')),'Fris0uman/CDDA-Soundpacks',path,p[2],lic,p[4])
# 5 ESC-50: single clips whose own licence line says CC0 or CC-BY
cats=('dog','chirping birds','crow','rain','crackling fire','wind','water drops','pouring water','thunderstorm','footsteps','breathing','glass breaking','helicopter','chainsaw','engine','hand saw','door knock','door - wood creaks','crickets','frog','insects','fireworks','can opening','clock tick','cough','sneez')
csvm={r['filename'].rsplit('-',1)[0]:r['filename'] for r in csv.DictReader(open('dl/esc50.csv'))}
for l in open('dl/esc50-license.txt'):
    m=re.match(r'^\d+ - (.*):',l)
    if m: cur=m.group(1).strip().lower(); continue
    m=re.match(r'- \[(.*?)\]: clip derived from (.*?) \((http\S+)\) by (.*) \[(CC0|CC-BY)\]',l)
    if m and any(cur.startswith(c) for c in cats):
        k=m[1].replace('.ogg','')
        if k in csvm and (m[5]=='CC0' or cur in('hand saw','glass breaking','crackling fire','pouring water','rain','wind','thunderstorm','door - wood creaks','water drops','chainsaw','helicopter')): add('e_'+re.sub(r'\W+','',cur)[:6]+'_'+k.replace('-','_'),'karolpiczak/ESC-50','audio/'+csvm[k],m[4],{'CC0':'CC0 1.0','CC-BY':'CC BY 3.0'}[m[5]],m[3])
# 6 single finds
for n,(a,s) in {'rain':('richwise','466241'),'storm':('Sheyvan','369547'),'wind':('felix.blume','711106'),'birds':('felix.blume','414098'),'stream':('IceVFX','722875'),'crickets':('felix.blume','476672'),'window':('RutgerMuller','158689')}.items(): add('om_'+n,'funcoder/omarchy-ambient','sounds/'+n+'.ogg',a,'CC0 1.0','https://freesound.org/s/'+s+'/')
add('ks_grouse','kitzeslab/opensoundscape','tests/audio/rugr_drum.wav','Kitzes Lab (OpenSoundscape)','MIT','https://github.com/kitzeslab/opensoundscape')
for n in ('daylight','night'): add('sm_'+n,'scikit-maad/scikit-maad',f'data/cold_forest_{n}.wav','scikit-maad contributors','BSD-3-Clause','https://github.com/scikit-maad/scikit-maad')
json.dump(M,open('raw/meta.json','w'),indent=0)
def one(kv):
    k,(u,ext)=kv; f='raw/'+k+ext
    if os.path.exists(f) and os.path.getsize(f)>200: return k,0
    r=subprocess.run(['curl','-sfL','--retry','2','-m','120','-o',f,u]).returncode
    return k,r
if __name__=='__main__':
    print(len(L))
    if len(sys.argv)>1: sys.exit()
    with ThreadPoolExecutor(4) as ex:
        n=0
        for k,r in ex.map(one,L.items()):
            n+=1
            if r: print('FAIL',k,r,L[k][0],flush=True)
            if n%200==0: print(n,flush=True)
    print('done')
