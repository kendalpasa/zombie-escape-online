import json, math, sys
from PIL import Image, ImageDraw, ImageFont
SP=sys.argv[3] if len(sys.argv)>3 else './'  # radar.png, radar_bg.png, hex_<R>b.png.json
OUT=sys.argv[1]
R=float(sys.argv[2]) if len(sys.argv)>2 else 11.0; w=math.sqrt(3)*R; h=1.5*R
cells=json.load(open(SP+'hex_%db.png.json'%int(R)))
def center(r,q): return (q*w+(w/2 if r%2 else 0)+w/2, r*h+R)
def cell_at(x,y):
    best=None
    r0=round((y-R)/h)
    for r in (r0-1,r0,r0+1):
        q0=round((x-w/2-(w/2 if r%2 else 0))/w)
        for q in (q0-1,q0,q0+1):
            cx,cy=center(r,q); d=(cx-x)**2+(cy-y)**2
            if best is None or d<best[0]: best=(d,(r,q))
    return best[1]
def nb(r,q):
    d=[(0,1),(0,-1),(-1,0),(-1,1),(1,0),(1,1)] if r%2 else [(0,1),(0,-1),(-1,-1),(-1,0),(1,-1),(1,0)]
    return [(r+a,q+b) for a,b in d]
T={(r,q):t for r,q,cx,cy,t in cells}
# --- keep only land components with >=4 hexes
L=[k for k,t in T.items() if t=='L']; seen=set()
for k in L:
    if k in seen: continue
    st=[k];seen.add(k);cc=[]
    while st:
        x=st.pop();cc.append(x)
        for n in nb(*x):
            if T.get(n)=='L' and n not in seen: seen.add(n);st.append(n)
    if len(cc)<4:
        for x in cc: del T[x]
# --- corridors that are thinner than one hex on the radar (hand traced from radar)
CORR=[((372,128),(384,84)),  # mahzen: ana cadde kuzey ucu -> kuzey limani
      ((396,186),(440,186)),  # ana caddeden konaklara giden kapi koridoru
      ((214,555),(214,690)),  # kaleden guneye iskele -> kucuk adacik
     ]
for (x0,y0),(x1,y1) in CORR:
    n=int(max(abs(x1-x0),abs(y1-y0))/4)+1
    for i in range(n+1):
        k=cell_at(x0+(x1-x0)*i/n, y0+(y1-y0)*i/n)
        T[k]='L'
# drop water hexes not touching land (open sea fill)
for k in [k for k,t in T.items() if t=='W']:
    if not any(T.get(n)=='L' for n in nb(*k)): del T[k]
# --- regions (radar px rules, from the radar + trigger positions)
REG=[
 ('spawn','Liman Evi (Başlangıç)',  lambda x,y: x<215 and y<105),
 ('park','Park ve Gölet',            lambda x,y: x<350 and y<240),
 ('harbN','Kuzey Limanı',            lambda x,y: 380<x<=520 and y<110),
 ('house','Konaklar',                lambda x,y: 405<x<520 and 120<y<210),
 ('coast','Kuzeydoğu Sahil Yolu',    lambda x,y: x>505 and y<310),
 ('street','Ana Cadde',              lambda x,y: 340<x<=415 and y<300),
 ('village','Köy',                   lambda x,y: 340<x<540 and y<352),
 ('plaza','Çeşmeli Meydan',          lambda x,y: 300<x<520 and y<490 and y<560),
 ('weststr','Batı Caddesi',          lambda x,y: 238<x<=300 and 400<y<500),
 ('fort','Batı Kalesi / Hapishane',  lambda x,y: x<=300 and 400<y<=560),
 ('pier','Güney İskelesi',           lambda x,y: 180<x<260 and 560<y<760),
 ('eroad','Doğu Yolu',               lambda x,y: 500<=x<690 and 330<y<480),
 ('bridge','Köprü Geçidi',           lambda x,y: 690<=x<880 and 330<y<480),
 ('beach','Doğu Plajı',              lambda x,y: x>=880 and 330<y<500),
 ('island','Ada (Seviye 2)',         lambda x,y: x<300 and y>780),
 ('kraken','Kraken Denizi / Hazine Mağarası', lambda x,y: 520<x<860 and y>780),
 ('pcave','Korsan Mağarası / Hazine Odası',   lambda x,y: x>=860 and y>650),
]
def region(x,y):
    for rid,_,f in REG:
        if f(x,y): return rid
    return 'misc'
COL={'spawn':(230,200,90),'park':(110,170,90),'harbN':(150,175,120),'house':(200,120,60),'coast':(170,185,130),
 'street':(170,160,140),'village':(190,140,90),'plaza':(200,180,120),'weststr':(160,150,130),'fort':(150,110,90),
 'pier':(140,120,100),'eroad':(150,150,110),'bridge':(170,130,80),'beach':(220,205,150),'island':(120,160,110),
 'kraken':(140,110,150),'pcave':(150,100,80),'misc':(150,150,150)}
NAME={rid:n for rid,n,_ in REG}
# --- special points: (kind, label, radar x,y, note)  -- positions/text are from the map's own trigger messages
SPEC=[
 ('start','BAŞLANGIÇ',115,55,'CT/T doğuş noktası'),
 ('hold','Park kapısı 20sn',324,203,'"GATE OPEN IN 20 SEC"'),
 ('hold','Mahzen 25sn',372,106,'"HOLD THE CELLAR 25 SEC"'),
 ('boss','Barbossa',470,64,'Seviye 4 boss'),
 ('ship','Kuzey gemisi 35sn',430,55,'"HOLD FOR 35 SEC, GET ONTO THE SHIP"'),
 ('hold','Sahil 15sn',602,191,'"HOLD FOR 15 SEC"'),
 ('hold','Köy 40sn',379,288,'"DEFEND VILLAGE 40 SEC"'),
 ('hold','Meydan 15sn',493,413,'"HOLD 15 SEC"'),
 ('hold','Kapılar 25sn',451,438,'"DOORS CLOSE IN 25 SEC"'),
 ('hold','Atlar 10sn',402,438,'"HORSES LEAVING IN 10 SEC"'),
 ('item','4 Top',221,457,'"ACTIVATE 4 CANNONS" / top boss'),
 ('hold','Hapishane',194,503,'"DEFEND THE PRISON" (Jack)'),
 ('ship','Black Pearl 45sn',148,451,'"DEFEND BLACK PEARL 45 SEC"'),
 ('hold','Köprü',701,367,'"BRIDGE IS DOWN, RUN"'),
 ('ship','Doğu gemisi',935,420,'"GET ONTO THE SHIP"'),
 ('goal','Sığınak 25sn',103,852,'"ISLAND DESTROYED AFTER 25 SEC" – Seviye 2 sonu'),
 ('boss','Kraken',575,876,'Seviye 5'),
 ('boss','Barbossa',707,885,'Seviye 5'),
 ('goal','Hazine sandığı',775,896,'Madalyonu geri koy – Seviye 5 sonu'),
 ('boss','Korsan boss',929,800,'Seviye 3'),
 ('goal','Hazine odası 20sn',971,700,'"HOLD ZOMBIES 20 sec" – Seviye 3/4 sonu'),
]
# ship / teleport links between detached parts (from the map's teleport destinations)
SHIPS=[('Black Pearl 45sn','Sığınak 25sn','Black Pearl → Ada'),
       ('Doğu gemisi','Korsan boss','Doğu gemisi → Korsan mağarası'),
       ('Kuzey gemisi 35sn','Kraken','Kuzey gemisi → Kraken denizi')]
land=[k for k,t in T.items() if t=='L']
def nearest_land(x,y):
    return min(land,key=lambda k:(center(*k)[0]-x)**2+(center(*k)[1]-y)**2)
spec_hex={}
for kind,lab,x,y,note in SPEC: spec_hex[lab]=nearest_land(x,y)
# --- re-index to compact offset coords
rmin=min(k[0] for k in T); qmin=min(k[1] for k in T)
if rmin%2: rmin-=1   # keep odd-row parity
def kid(k): return f"{k[1]-qmin},{k[0]-rmin}"   # "col,row"
data={'name':'Port Royal (altıgen)','source':'ze_Pirates_Port_Royal_v3_6 radar (overview) – 1 altıgen ≈ %d radar px ≈ %d Hammer birimi'%(R,R*33.3),
 'grid':'pointy-top, odd-r offset ("col,row")','dice':{'human':'d12','zombie':'d20'},
 'regions':{rid:NAME[rid] for rid,_,_ in REG},'hexes':{},'specials':[],'ships':[]}
for k,t in sorted(T.items()):
    cx,cy=center(*k)
    data['hexes'][kid(k)]={'t':'land' if t=='L' else 'sea','region':region(cx,cy) if t=='L' else 'sea','rx':round(cx,1),'ry':round(cy,1)}
for kind,lab,x,y,note in SPEC:
    data['specials'].append({'kind':kind,'label':lab,'hex':kid(spec_hex[lab]),'region':region(*center(*spec_hex[lab])),'source':note})
for a,b,lab in SHIPS: data['ships'].append({'from':kid(spec_hex[a]),'to':kid(spec_hex[b]),'label':lab})
json.dump(data,open(OUT+'/layout.json','w'),ensure_ascii=False,indent=1)
from collections import Counter
print('land',len(land),'sea',sum(1 for t in T.values() if t=='W'))
print(Counter(d['region'] for d in data['hexes'].values()))
OFF={'BAŞLANGIÇ':(0,-4),'4 Top':(0,26),'Black Pearl 45sn':(-160,-30),'Kapılar 25sn':(0,26),'Atlar 10sn':(-150,24),'Kuzey gemisi 35sn':(-10,-28),'Doğu gemisi':(-40,30),'Barbossa':(0,-24),'Köprü':(-10,-28),'Hazine odası 20sn':(-200,-28),'Hazine sandığı':(-40,28),'Korsan boss':(-150,-26)}
ROFF={'coast':(0,-22),'village':(-25,-6),'spawn':(0,-38),'harbN':(10,12),'street':(-25,22),'kraken':(0,60),'pcave':(-70,-45),'beach':(0,-28),'bridge':(0,14),'plaza':(-10,-30),'weststr':(10,-14),'fort':(-10,30)}
# --- render
S=2.0; PAD=0
def draw(bgmode,fn):
    if bgmode=='radar':
        img=Image.open(SP+'radar_bg.png').convert('RGB').resize((2048,2048))
        img=Image.blend(img,Image.new('RGB',img.size,(16,18,26)),0.35)
    else: img=Image.new('RGB',(2048,2048),(16,18,26))
    ov=Image.new('RGBA',img.size,(0,0,0,0)); d=ImageDraw.Draw(ov)
    for k,t in T.items():
        cx,cy=center(*k)
        pts=[(S*(cx+R*math.cos(math.radians(60*i-30))),S*(cy+R*math.sin(math.radians(60*i-30)))) for i in range(6)]
        if t=='W': d.polygon(pts,fill=(40,80,140,150 if bgmode=='radar' else 255),outline=(70,110,170,255))
        else:
            c=COL[region(cx,cy)]
            d.polygon(pts,fill=c+((120,) if bgmode=='radar' else (255,)),outline=(20,20,20,255))
    img=Image.alpha_composite(img.convert('RGBA'),ov); d=ImageDraw.Draw(img)
    F=lambda s,b=True: ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-%s.otf'%('Bold' if b else 'Medium'),s)
    # ship links
    for a,b,lab in SHIPS:
        (x0,y0),(x1,y1)=[center(*spec_hex[z]) for z in (a,b)]
        n=40
        for i in range(0,n,2):
            p=[(S*(x0+(x1-x0)*j/n), S*(y0+(y1-y0)*j/n)) for j in (i,i+1)]
            d.line(p,fill=(255,255,255),width=4)
        mx,my=S*(x0+(x1-x0)*.35),S*(y0+(y1-y0)*.35)
        mx=min(mx,2048-d.textlength(lab,font=F(22))/2-14)
        tw=d.textlength('⚓ '+lab,font=F(22))
        d.rounded_rectangle((mx-tw/2-8,my-16,mx+tw/2+8,my+16),8,fill=(20,40,70))
        d.text((mx,my),'⚓ '+lab if False else lab,font=F(22),fill=(255,255,255),anchor='mm')
    KC={'start':(60,220,90),'hold':(235,70,60),'ship':(60,160,255),'boss':(170,60,220),'item':(240,160,30),'goal':(255,215,0)}
    for kind,lab,x,y,note in SPEC:
        cx,cy=center(*spec_hex[lab])
        pts=[(S*(cx+R*.95*math.cos(math.radians(60*i-30))),S*(cy+R*.95*math.sin(math.radians(60*i-30)))) for i in range(6)]
        d.polygon(pts,fill=KC[kind],outline=(255,255,255),width=3)
        dx,dy=OFF.get(lab,(0,0))
        d.text((S*cx+S*R+4+dx,S*cy+dy),lab,font=F(20),fill=(255,255,255),anchor='lm',stroke_width=4,stroke_fill=(0,0,0))
    # region labels at centroid
    from collections import defaultdict
    acc=defaultdict(list)
    for k,t in T.items():
        if t=='L': acc[region(*center(*k))].append(center(*k))
    for rid,ps in acc.items():
        if rid=='misc': continue
        mx=sum(p[0] for p in ps)/len(ps); my=sum(p[1] for p in ps)/len(ps)
        ox,oy=ROFF.get(rid,(0,0)); mx+=ox; my+=oy
        d.text((S*mx,S*my),NAME[rid].upper(),font=F(24),fill=(255,240,200),anchor='mm',stroke_width=5,stroke_fill=(0,0,0))
    # legend
    lx,ly=1030,960
    d.rounded_rectangle((lx-20,ly-20,lx+520,ly+330),16,fill=(10,12,18),outline=(90,90,100),width=2)
    d.text((lx,ly),'PORT ROYAL — ALTIGEN LAYOUT v1',font=F(30),fill=(255,255,255))
    d.text((lx,ly+42),f'{len(land)} kara altıgeni · {sum(1 for t in T.values() if t=="W")} deniz · İnsan d12 · Zombi d20',font=F(20,False),fill=(200,200,210))
    items=[('start','Başlangıç'),('hold','Savunma noktası (haritadaki süre)'),('ship','Gemi / iskele'),('boss','Boss'),('item','Eşya / görev'),('goal','Bitiş noktası')]
    for i,(k,t) in enumerate(items):
        yy=ly+90+i*36; d.regular_polygon((lx+14,yy+10,12),6,rotation=30,fill=KC[k],outline=(255,255,255))
        d.text((lx+40,yy),t,font=F(22,False),fill=(230,230,230))
    d.line((lx,ly+310,lx+40,ly+310),fill=(255,255,255),width=4); d.text((lx+50,ly+298),'Gemi bağlantısı (ışınlanma)',font=F(20,False),fill=(230,230,230))
    img.convert('RGB').save(fn,quality=90)
draw('radar',OUT+'/layout_radar.jpg'); draw('plain',OUT+'/layout.png')
