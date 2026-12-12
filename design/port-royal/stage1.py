# Port Royal - Stage 1 (Level 1: Jack Sparrow'u kurtar) altigen tahta
import json, math, sys
from collections import deque, Counter
from PIL import Image, ImageDraw, ImageFont
OUT=sys.argv[1]; SP=sys.argv[2] if len(sys.argv)>2 else './'
R=8.0; w=math.sqrt(3)*R; h=1.5*R
import numpy as np
MK=np.load(SP+'masks_4.npz'); FLO=MK['flo']; MX0,MY0,MS=float(MK['X0']),float(MK['Y0']),float(MK['S'])
RAD=json.load(open(SP+'hex_8b.png.json'))
def coverage(cx,cy):
    tot=hit=wat=0
    for dx in range(-6,7,2):
        for dy in range(-6,7,2):
            if dx*dx+dy*dy>40: continue
            px=int((cx+dx-MX0)*MS); py=int((cy+dy-MY0)*MS); tot+=1
            if 0<=px<FLO.shape[1] and 0<=py<FLO.shape[0]:
                v=FLO[py,px]
                if v in (1,2,3,4,5): hit+=1
                elif v==6: wat+=1
    return hit/tot, wat/tot
cells=[]
for r in range(0,80):
    for q in range(0,40):
        cx,cy=(q*math.sqrt(3)*8+(math.sqrt(3)*4 if r%2 else 0)+math.sqrt(3)*4, r*12+8)
        if not(40<cx<440 and 15<cy<580): continue
        L,Wt=coverage(cx,cy)
        if L>=0.3: cells.append((r,q,cx,cy,'L'))
        elif Wt>=0.5: cells.append((r,q,cx,cy,'W'))
# park goleti: radarda mavi olan park altigenleri
pond={(r,q) for r,q,cx,cy,t in RAD if t=='W' and cx<330 and 100<cy<240}
cells=[(r,q,cx,cy,'W' if (r,q) in pond else t) for r,q,cx,cy,t in cells]

def center(r,q): return (q*w+(w/2 if r%2 else 0)+w/2, r*h+R)
def nb(r,q):
    d=[(0,1),(0,-1),(-1,0),(-1,1),(1,0),(1,1)] if r%2 else [(0,1),(0,-1),(-1,-1),(-1,0),(1,-1),(1,0)]
    return [(r+a,q+b) for a,b in d]
def cell_at(x,y):
    best=None; r0=round((y-R)/h)
    for r in (r0-1,r0,r0+1):
        q0=round((x-w/2-(w/2 if r%2 else 0))/w)
        for q in (q0-1,q0,q0+1):
            cx,cy=center(r,q); dd=(cx-x)**2+(cy-y)**2
            if best is None or dd<best[0]: best=(dd,(r,q))
    return best[1]
# Level 1 bolgeleri (radar px). Sira = oyuncularin gectigi sira.
REG=[
 ('spawn','Liman Evi',          lambda x,y: x<215 and y<95),
 ('park','Park ve Gölet',       lambda x,y: x<362 and 95<=y<240),
 ('street','Ana Cadde',         lambda x,y: 362<=x<=400 and 160<=y<258),
 ('village','Köy',              lambda x,y: 355<=x<=412 and 258<=y<345),
 ('square','Ahırlar Sokağı',    lambda x,y: 355<=x<=418 and 345<=y<430),
 ('weststr','Batı Caddesi',     lambda x,y: 240<x<=418 and 430<=y<=456),
 ('fort','Batı Kalesi',         lambda x,y: 160<=x<=240 and 425<y<=548),
 ('ship','Black Pearl',         lambda x,y: 130<=x<160 and 430<y<=510),
]
ORDER=[r[0] for r in REG]
def region(x,y):
    for rid,_,f in REG:
        if f(x,y): return rid
    return None
NAME={rid:n for rid,n,_ in REG}
T={}
for r,q,cx,cy,t in cells:
    if region(cx,cy): T[(r,q)]=t
# park -> kale arasi ince baglantilar (radarda 1 altigenden dar)
for (x0,y0),(x1,y1) in [((156,474),(198,474))]:  # Black Pearl iskelesi (Jack'in yolu)
    n=int(max(abs(x1-x0),abs(y1-y0))/3)+1
    for i in range(n+1):
        k=cell_at(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n); T[k]='L'
# yolu genislet: dar koridorlari bosluga dogru 1 halka buyut (deniz altigenleri deniz kalir)
def widen(T,ok):
    add=[]
    for k,t in T.items():
        if t!='L' or not ok(*center(*k)): continue
        for n in nb(*k):
            if n not in T: add.append(n)
    for n in add: T[n]='L'
narrow=lambda x,y: region(x,y) in ('street','village','square','weststr')
widen(T,narrow)
L={k for k,t in T.items() if t=='L'}
# sadece baslangica bagli kara kalsin
SPEC=[
 ('start','BAŞLANGIÇ',115,55,'Doğuş odası; kapı 6. sn açılır'),
 ('hold','1 · Park kapısı 20sn',324,203,'trigger_first: "GATE OPEN IN 20 SEC"'),
 ('hold','2 · Köy 40sn',379,288,'vesnice: "DEFEND VILLAGE FOR 40 SEC"'),
 ('hold','3 · Atlar 10sn',402,438,'kone_start: "HORSES LEAVING IN 10 SEC"'),
 ('item','4 · 4 Top (kapı 18sn)',221,457,'trigger_predpevnosti: "ACTIVATE 4 CANNONS" / "GATE IS CLOSING IN 18 SEC"'),
 ('hold','5 · Hapishane 25sn',194,503,'"DEFEND THE PRISON" / kırılır +25sn "RUN TO THE BLACK PEARL"'),
 ('goal','6 · Black Pearl 45sn (BİTİŞ)',148,451,'"YOU HAVE TO DEFEND A BLACK PEARL 45 SEC" -> level1_konec'),
]
def nearest(x,y): return min(L,key=lambda k:(center(*k)[0]-x)**2+(center(*k)[1]-y)**2)
sp={lab:nearest(x,y) for _,lab,x,y,_ in SPEC}
start=sp['BAŞLANGIÇ']; goal=sp['6 · Black Pearl 45sn (BİTİŞ)']
seen={start};dq=deque([start])
while dq:
    k=dq.popleft()
    for n in nb(*k):
        if n in L and n not in seen: seen.add(n);dq.append(n)
for k in L-seen: del T[k]
L=seen
dist={goal:0};dq=deque([goal])
while dq:
    k=dq.popleft()
    for n in nb(*k):
        if n in L and n not in dist: dist[n]=dist[k]+1;dq.append(n)
print('kara',len(L),'deniz',sum(1 for t in T.values() if t=='W'),'baslangic->bitis en kisa yol',dist[start],'adim')
# width along the path: hexes per distance band
band=Counter(dist.values()); print('en dar bant',min(band.values()),'ortalama',round(len(L)/len(band),1))
rmin=min(k[0] for k in T); qmin=min(k[1] for k in T); rmin-=rmin%2
kid=lambda k: f"{k[1]-qmin},{k[0]-rmin}"
def reg_of(k):
    x,y=center(*k); r=region(x,y)
    if r: return r
    # genisletilen kenar altigeni: en yakin komsunun bolgesi
    for n in nb(*k):
        if n in T and region(*center(*n)): return region(*center(*n))
    return 'street'
data={'name':'Port Royal — Bölüm 1 (Jack Sparrow\'u kurtar)','source':'ze_Pirates_Port_Royal_v3_6, LEVEL 1 tetikleyicileri (saving_relay1)',
 'grid':'pointy-top, odd-r offset ("col,row"), R=8 radar px (≈266 Hammer birimi); rx/ry = radar px','dice':{'human':'d12','zombie':'d20'},
 'start':kid(start),'goal':kid(goal),'shortestPath':dist[start],
 'regions':{rid:NAME[rid] for rid in ORDER},'hexes':{},'checkpoints':[]}
for k,t in sorted(T.items()):
    cx,cy=center(*k)
    data['hexes'][kid(k)]={'t':'land' if t=='L' else 'sea','region':reg_of(k) if t=='L' else 'sea','goalDist':dist.get(k),'rx':round(cx,2),'ry':round(cy,2)}
for kind,lab,x,y,note in SPEC:
    data['checkpoints'].append({'kind':kind,'label':lab,'hex':kid(sp[lab]),'goalDist':dist[sp[lab]],'source':note})
json.dump(data,open(OUT+'/stage1.json','w'),ensure_ascii=False,indent=1)
COL={'spawn':(230,200,90),'park':(110,170,90),'street':(175,165,145),'village':(195,145,95),'square':(205,185,125),'ship':(120,85,55),'weststr':(165,155,130),'fort':(155,115,95)}
KC={'start':(60,220,90),'hold':(235,70,60),'item':(240,160,30),'goal':(255,215,0)}
# crop to the stage area
xs=[center(*k)[0] for k in T]; ys=[center(*k)[1] for k in T]
x0,y0=min(xs)-30,min(ys)-60; x1,y1=max(xs)+40,max(ys)+30
S=4.0
def P(x,y): return ((x-x0)*S,(y-y0)*S)
def draw(bgmode,fn):
    W,H=int((x1-x0)*S),int((y1-y0)*S)
    if bgmode=='radar':
        rad=Image.open(SP+'radar_bg.png').convert('RGB').resize((1024,1024)).crop((int(x0),int(y0),int(x1),int(y1))).resize((W,H))
        img=Image.blend(rad,Image.new('RGB',rad.size,(16,18,26)),0.3)
    else: img=Image.new('RGB',(W,H),(16,18,26))
    ov=Image.new('RGBA',img.size,(0,0,0,0)); d=ImageDraw.Draw(ov)
    for k,t in T.items():
        cx,cy=center(*k)
        pts=[P(cx+R*math.cos(math.radians(60*i-30)),cy+R*math.sin(math.radians(60*i-30))) for i in range(6)]
        a=120 if bgmode=='radar' else 255
        if t=='W': d.polygon(pts,fill=(40,80,140,a),outline=(70,110,170,255))
        else: d.polygon(pts,fill=COL[reg_of(k)]+(a,),outline=(20,20,20,255))
    img=Image.alpha_composite(img.convert('RGBA'),ov); d=ImageDraw.Draw(img)
    F=lambda s,b=True: ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-%s.otf'%('Bold' if b else 'Medium'),s)
    # akis oklari: checkpoint -> checkpoint (en kisa yol uzerinden)
    def path(a,b):
        dd={b:0};q=deque([b])
        while q:
            k=q.popleft()
            for n in nb(*k):
                if n in L and n not in dd: dd[n]=dd[k]+1;q.append(n)
        p=[a]
        while p[-1]!=b: p.append(min((n for n in nb(*p[-1]) if n in dd),key=lambda n:dd[n]))
        return p
    seq=[sp[s[1]] for s in SPEC]
    for a,b in zip(seq,seq[1:]):
        pts=[P(*center(*k)) for k in path(a,b)]
        d.line(pts,fill=(255,255,255),width=5,joint='curve')
    for kind,lab,x,y,note in SPEC:
        cx,cy=center(*sp[lab])
        pts=[P(cx+R*1.15*math.cos(math.radians(60*i-30)),cy+R*1.15*math.sin(math.radians(60*i-30))) for i in range(6)]
        d.polygon(pts,fill=KC[kind],outline=(255,255,255),width=4)
        dx,dy=OFF.get(lab,(0,0)); px,py=P(cx,cy)
        d.text((px+R*S+8+dx,py+dy),lab,font=F(30),fill=(255,255,255),anchor='lm',stroke_width=5,stroke_fill=(0,0,0))
    acc={}
    for k in L: acc.setdefault(reg_of(k),[]).append(center(*k))
    for rid,ps in acc.items():
        mx=sum(p[0] for p in ps)/len(ps)+ROFF.get(rid,(0,0))[0]; my=sum(p[1] for p in ps)/len(ps)+ROFF.get(rid,(0,0))[1]
        d.text(P(mx,my),NAME[rid].upper(),font=F(34),fill=(255,240,200),anchor='mm',stroke_width=6,stroke_fill=(0,0,0))
    lx,ly=LEG
    d.rounded_rectangle((lx-24,ly-24,lx+700,ly+330),18,fill=(10,12,18),outline=(90,90,100),width=2)
    d.text((lx,ly),'PORT ROYAL — BÖLÜM 1',font=F(40),fill=(255,255,255))
    d.text((lx,ly+52),f'{len(L)} altıgen · en kısa yol {dist[start]} adım · İnsan d12 · Zombi d20',font=F(24,False),fill=(200,200,210))
    for i,(k,t) in enumerate([('start','Başlangıç'),('hold','Savunma (haritadaki süre)'),('item','Görev: 4 topu ateşle'),('goal','Bitiş: Black Pearl')]):
        yy=ly+110+i*46; d.regular_polygon((lx+16,yy+14,15),6,rotation=30,fill=KC[k],outline=(255,255,255))
        d.text((lx+46,yy),t,font=F(28,False),fill=(230,230,230))
    d.line((lx,ly+304,lx+44,ly+304),fill=(255,255,255),width=5); d.text((lx+58,ly+288),'Görev sırası',font=F(26,False),fill=(230,230,230))
    img.convert('RGB').save(fn,quality=90)
OFF={'BAŞLANGIÇ':(0,-30),'6 · Black Pearl 45sn (BİTİŞ)':(-330,-48),'5 · Hapishane 25sn':(0,20),'4 · 4 Top (kapı 18sn)':(-20,-62),'1 · Park kapısı 20sn':(-60,-44)}
ROFF={'spawn':(30,-6),'fort':(0,40),'park':(-40,0),'weststr':(0,13),'village':(30,0)}
LEG=(110,1150)
draw('plain',OUT+'/stage1.png'); draw('radar',OUT+'/stage1_radar.jpg')
