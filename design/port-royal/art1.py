# Port Royal - Bolum 1 tahta tasarimi (BSP zemin + obje konumlarindan)
import json, math, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
SP=sys.argv[1]; STAGE=sys.argv[2]; OUT=sys.argv[3]
rng=np.random.default_rng(7)
MK=np.load(SP+'masks_5.npz'); top=MK['top']; flo=MK['flo']; floz=MK['floz']; topz=MK['topz']
X0,Y0,S=float(MK['X0']),float(MK['Y0']),float(MK['S']); H,W=flo.shape
CATS=['void','stone','cobble','grass','sand','wood','water','roof','ceil']
st=json.load(open(STAGE)); R=8.0
def P(x,y): return ((x-X0)*S,(y-Y0)*S)
def hexpts(cx,cy,r):
    return [P(cx+r*math.cos(math.radians(60*i-30)),cy+r*math.sin(math.radians(60*i-30))) for i in range(6)]
land=[(k,v) for k,v in st['hexes'].items() if v['t']=='land']
# ---------------- masks
def poly_mask(polys,val=255):
    im=Image.new('L',(W,H),0); d=ImageDraw.Draw(im)
    for p in polys: d.polygon(p,fill=val)
    return np.asarray(im)>0
path=poly_mask([hexpts(v['rx'],v['ry'],R*1.02) for k,v in land])
# malzeme: yol altigeni zemin degilse komsu zeminden (parke) doldur
mat=top.copy()
mat[(top==8)]=flo[(top==8)]                      # tavan -> altindaki zemin
openfloor=np.isin(flo,[1,2,3,4,5])
under_roof_path=path & (top==7) & openfloor       # yol cati altindan geciyorsa zemini goster
mat[under_roof_path]=flo[under_roof_path]
fill=path & ~np.isin(mat,[1,2,3,4,5])
# genisletilen kenarlar: bolgeye gore malzeme
regmat={'spawn':1,'park':3,'street':2,'village':2,'square':2,'weststr':2,'fort':1,'ship':5}
regim=Image.new('L',(W,H),0); d=ImageDraw.Draw(regim)
for k,v in land: d.polygon(hexpts(v['rx'],v['ry'],R*1.1),fill=regmat.get(v['region'],2))
regarr=np.asarray(regim)
mat[fill]=regarr[fill]
# park goleti (radar): su altigenleri
for k,v in st['hexes'].items():
    if v['t']=='sea' and v['region']=='sea' and v['rx']<330 and v['ry']<240:
        m=poly_mask([hexpts(v['rx'],v['ry'],R*1.05)]); mat[m]=6
# ---------------- yardimci gurultu
def noise(scale,seed,oct=3):
    acc=np.zeros((H,W),np.float32); amp=1; tot=0; g=np.random.default_rng(seed)
    for o in range(oct):
        sc=max(2,int(scale/(2**o)))
        small=g.random((H//sc+2,W//sc+2)).astype(np.float32)
        acc+=amp*np.asarray(Image.fromarray(small).resize((W+2*sc,H+2*sc),Image.BICUBIC))[sc:sc+H,sc:sc+W]
        tot+=amp; amp*=0.5
    a=acc/tot; return (a-a.mean())/(a.std()+1e-6)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
def cells(size,seed,jit=0.8):
    # jittered-grid voronoi: F1,F2 ve hucre id
    g=np.random.default_rng(seed); gx=int(W/size)+3; gy=int(H/size)+3
    ox=g.random((gy,gx))*jit; oy=g.random((gy,gx))*jit
    cx=xx/size; cy=yy/size; ix=np.floor(cx).astype(int); iy=np.floor(cy).astype(int)
    f1=np.full((H,W),9.0,np.float32); f2=np.full((H,W),9.0,np.float32); cid=np.zeros((H,W),np.int64)
    for dy in (-1,0,1):
        for dx in (-1,0,1):
            jx=np.clip(ix+dx,0,gx-1); jy=np.clip(iy+dy,0,gy-1)
            px=jx+ox[jy,jx]+(1-jit)/2; py=jy+oy[jy,jx]+(1-jit)/2
            dd=np.sqrt((cx-px)**2+(cy-py)**2)
            closer=dd<f1
            f2=np.where(closer,f1,np.minimum(f2,dd)); cid=np.where(closer,jy*gx+jx,cid); f1=np.where(closer,dd,f1)
    return f1,f2,cid
img=np.zeros((H,W,3),np.float32)
def put(m,rgb): img[m]=rgb[m] if rgb.ndim==3 else rgb
def col(c,var): return np.clip(np.array(c,np.float32)[None,None,:]*(1+var[...,None]),0,255)
n1=noise(60,1); n2=noise(14,2); n3=noise(4,3,1)
# void: koyu orman / kayalik
f1,f2,cid=cells(26,11,0.9)
canopy=np.clip(1-f1*1.3,0,1)
v=col((34,52,34),0.10*n1+0.06*n2)+ (canopy[...,None]*np.array([18,30,14]))
rid=(cid*2654435761%1000)/1000.0
v*= (0.8+0.35*rid)[...,None]
put(mat==0,v)
# cimen
g=col((92,132,62),0.09*n1+0.07*n2+0.05*n3); put(mat==3,g)
# kum
put(mat==4,col((196,174,128),0.06*n1+0.05*n3))
# parke tasi
f1,f2,cid=cells(7,21,0.7); edge=np.clip((f2-f1)*4,0,1)
tint=((cid*40503%997)/997.0-0.5)*0.22
cb=col((138,124,104),tint+0.05*n1)*(0.55+0.45*edge[...,None])
put(mat==2,cb)
# tas doseme (buyuk plakalar, satir kaydirmali)
T=34; row=(yy//T).astype(int); off=(row%2)*T/2; colx=((xx+off)//T).astype(int)
fx=((xx+off)%T)/T; fy=(yy%T)/T; e=np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy))
tid=(row*7919+colx*104729)%1000/1000.0
stn=col((158,154,142),(tid-0.5)*0.18+0.04*n2)*np.where(e<0.05,0.62,1.0)[...,None]
put(mat==1,stn)
# ahsap (yatay tahtalar)
PL=11; prow=(yy//PL).astype(int); seg=((xx+prow*37)//90).astype(int)
ptint=((prow*31+seg*17)%23)/23.0-0.5
wd=col((132,92,56),0.18*ptint+0.05*noise(3,5,1))
gap=(yy%PL<1)|(((xx+prow*37)%90)<1)
wd[gap]*=0.55
put(mat==5,wd)
# cati (ahsap kiremit)
SH=9; srow=(yy//SH).astype(int); sseg=((xx+(srow%2)*6)//12).astype(int)
stint=((srow*13+sseg*7)%11)/11.0-0.5
rf=col((122,62,44),0.16*stint+0.06*n1)
rf[(yy%SH)<1.5]*=0.6
put(mat==7,rf)
# deniz
wat=mat==6
from scipy import ndimage as ndi
# ---------------- bosluk: denize komsu bosluk deniz, sehre komsu bosluk catilar
void=mat==0
dist,(iy,ix)=ndi.distance_transform_edt(void,return_indices=True)
near=mat[iy,ix]
RX=xx/S+X0; RY=yy/S+Y0
seav=void&((near==6)|((RX<250+10*n1)&(RY>372+10*n1)))
townv=void&~seav&np.isin(near,[1,2,5,7])&(dist<170)
mat2=mat.copy(); mat2[seav]=6
wat=mat2==6
# deniz
dsh=ndi.distance_transform_edt(wat)
depth=np.clip(dsh/140,0,1)[...,None]
sea=np.array([78,150,178],np.float32)*(1-depth)+np.array([28,78,128],np.float32)*depth
sea=sea*(1+0.07*n1[...,None]+0.04*n2[...,None])
wave=(np.sin((xx*0.035+yy*0.06)+n1*2.2)>0.93)&(dsh>10)
sea[wave]*=1.18
foam=(dsh<5+2*n2)&wat
sea[foam]=[225,235,235]
img[wat]=sea[wat]
# sehir catilari: dikdortgen ev bloklari, besik cati
BW,BH=96,74
brow=(yy//BH).astype(int); bshift=((brow*53)%BW)
bcol=((xx+bshift)//BW).astype(int)
lx=((xx+bshift)%BW); ly=(yy%BH)
hid=(brow*7349+bcol*1931)%997
pal=np.array([[146,70,48],[124,84,56],[156,98,62],[112,76,62],[138,110,84],[150,82,58]],np.float32)
hc=pal[hid%6]
horiz=(hid%2)==0
# sirt cizgisi: blok ortasi; iki yari farkli isik
half=np.where(horiz,ly<BH/2,lx<BW/2)
light=np.where(half,1.08,0.80)
strip=np.where(horiz,(ly%8)<1.5,(lx%8)<1.5)
gapb=(lx<5)|(ly<5)
ridge=np.where(horiz,np.abs(ly-BH/2)<2,np.abs(lx-BW/2)<2)
rt=hc*(light*np.where(strip,0.82,1.0)*(1+0.05*n2))[...,None]
rt[ridge]=rt[ridge]*0.7+np.array([60,40,30])*0.3
rt[gapb]=[46,40,34]
img[townv]=rt[townv]
# BSP cati yuzleri de ayni gorunum
roofm=mat2==7
img[roofm]=rt[roofm]
# ---------------- golgeler (duvar/cati -> zemine)
blocker=np.isin(mat2,[0,7])
bl=Image.fromarray((blocker*255).astype(np.uint8))
sh=np.asarray(ImageChops.offset(bl,9,12).filter(ImageFilter.GaussianBlur(7))).astype(np.float32)/255
ao=np.asarray(bl.filter(ImageFilter.GaussianBlur(4))).astype(np.float32)/255
ground=~blocker
img[ground]*= (1-0.42*sh[ground]-0.25*ao[ground])[...,None]
# cati kenari ve bina kenari koyu cizgi
edge=blocker & ndi.binary_dilation(ground,iterations=2)
img[edge]*=0.45
# yol disi zeminler: kapali (bu bolumde gidilmez) -> karart
pathd=ndi.binary_dilation(path,iterations=6)
closed=np.isin(mat2,[1,2,3,4,5])&~pathd
gray=img[closed].mean(axis=1,keepdims=True)
img[closed]=(img[closed]*0.35+gray*0.65)*0.55
im=Image.fromarray(np.clip(img,0,255).astype(np.uint8)).convert('RGBA')
d=ImageDraw.Draw(im,'RGBA')
# ---------------- objeler (BSP static prop konumlari)
props=json.load(open(SP+'props_s1.json'))
def keep(x,y,z):
    px,py=P(x,y); px,py=int(px),int(py)
    if not(0<=px<W and 0<=py<H): return False
    return mat2[py,px] in (1,2,3,4,5) and abs(z-floz[py,px])<220
def canopy(px,py,r,c=(60,104,50)):
    d.ellipse((px-r+5,py-r+7,px+r+5,py+r+7),fill=(0,0,0,70))
    for i in range(7):
        a=i*0.9; rr=r*0.55
        d.ellipse((px+math.cos(a)*r*0.4-rr,py+math.sin(a)*r*0.4-rr,px+math.cos(a)*r*0.4+rr,py+math.sin(a)*r*0.4+rr),fill=c+(255,))
    d.ellipse((px-r*0.45,py-r*0.55,px+r*0.25,py+r*0.1),fill=(min(c[0]+35,255),min(c[1]+45,255),min(c[2]+25,255),200))
def palm(px,py,r):
    d.ellipse((px-r*0.6+6,py-r*0.6+8,px+r*0.6+6,py+r*0.6+8),fill=(0,0,0,60))
    for i in range(8):
        a=i*math.pi/4+0.3
        tip=(px+math.cos(a)*r,py+math.sin(a)*r)
        side=(-math.sin(a)*r*0.22,math.cos(a)*r*0.22)
        d.polygon([(px,py),(px+math.cos(a)*r*0.5+side[0],py+math.sin(a)*r*0.5+side[1]),tip,(px+math.cos(a)*r*0.5-side[0],py+math.sin(a)*r*0.5-side[1])],fill=(70,120,52,255),outline=(40,80,34,255))
    d.ellipse((px-4,py-4,px+4,py+4),fill=(110,80,50,255))
def barrel(px,py,r):
    d.ellipse((px-r+3,py-r+4,px+r+3,py+r+4),fill=(0,0,0,80))
    d.ellipse((px-r,py-r,px+r,py+r),fill=(128,84,46,255),outline=(60,38,20,255),width=2)
    d.ellipse((px-r*0.55,py-r*0.55,px+r*0.55,py+r*0.55),outline=(80,52,28,255),width=2)
def box(px,py,w,h,yaw,c=(150,110,66)):
    a=math.radians(-yaw); ca,sa=math.cos(a),math.sin(a)
    pts=[(px+ca*x-sa*y,py+sa*x+ca*y) for x,y in ((-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2))]
    d.polygon([(x+4,y+5) for x,y in pts],fill=(0,0,0,80))
    d.polygon(pts,fill=c+(255,),outline=(60,40,22,255))
    d.line([pts[0],pts[2]],fill=(90,62,36,255),width=2); d.line([pts[1],pts[3]],fill=(90,62,36,255),width=2)
def cannon(px,py,yaw):
    a=math.radians(-yaw); ca,sa=math.cos(a),math.sin(a)
    def T(x,y): return (px+ca*x-sa*y,py+sa*x+ca*y)
    d.polygon([T(-14,-11),T(10,-11),T(10,11),T(-14,11)],fill=(104,72,42,255),outline=(50,32,18,255))
    d.line([T(-8,0),T(34,0)],fill=(30,30,32,255),width=11); d.ellipse((px-7,py-7,px+7,py+7),fill=(40,40,44,255))
def lamp(px,py):
    for r,a in ((11,22),(6,45)): d.ellipse((px-r,py-r,px+r,py+r),fill=(255,190,90,a))
    d.ellipse((px-3,py-3,px+3,py+3),fill=(255,226,150,255),outline=(70,50,20,255))
for m,x,y,z,yaw in props:
    n=m.split('/')[-1].replace('.mdl','')
    if not keep(x,y,z) and not any(k in n for k in ('tree','palm','hedge','shrub')): continue
    px,py=P(x,y)
    if any(k in n for k in ('palm',)): palm(px,py,34)
    elif any(k in n for k in ('tree_cliff','shrub_oak')): canopy(px,py,40)
    elif any(k in n for k in ('hedge','bush','succulant','fern','planter','vine','plantsvertex')): canopy(px,py,16,(66,110,52))
    elif n in ('mujsud','bigsud') or 'sud' in n: barrel(px,py,9 if n=='mujsud' else 12)
    elif any(k in n for k in ('bedna','crate','container','drawer','shelves')): box(px,py,24,24,yaw)
    elif n=='cannon_gun': cannon(px,py,yaw)
    elif any(k in n for k in ('lantern1','pochoden')): lamp(px,py)
    elif 'lampholder' in n: continue
    elif any(k in n for k in ('bench','table','chair')): box(px,py,30,11,yaw,(120,90,60))
    elif 'hay' in n: box(px,py,34,22,yaw,(212,182,92))
    elif 'logpile' in n: box(px,py,36,18,yaw,(110,74,44))
    elif 'wagon' in n: box(px,py,44,24,yaw,(118,82,48))
    elif 'rock' in n: d.ellipse((px-14,py-11,px+14,py+11),fill=(118,114,106,255),outline=(70,66,60,255))
    elif 'mylodka' in n: d.ellipse((px-26,py-11,px+26,py+11),fill=(116,78,46,255),outline=(54,34,18,255),width=3)
    elif 'pot_big' in n: d.ellipse((px-10,py-10,px+10,py+10),fill=(168,96,62,255),outline=(90,50,30,255),width=2)
# atli araba (kone_start yaninda dinamik obje: vozik_kone 397,445 / kone 390,444)
px,py=P(397,445); box(px,py,44,26,90,(118,82,48))
for hx in (388,392):
    qx,qy=P(hx,443); d.ellipse((qx-14,qy-7,qx+14,qy+7),fill=(92,60,38,255),outline=(40,26,16,255))
# ---------------- Black Pearl: govde + kara yelkenler (BSP guverte konumu: x 138-158, y 437-505)
hull=[P(137,440),P(158,440),P(159.5,486),P(148,507),P(136,486)]
d.polygon([(x+8,y+10) for x,y in hull],fill=(0,0,0,110))
d.polygon(hull,fill=(52,34,24,255),outline=(20,12,8,255),width=5)
deck=[P(139.5,443),P(155.5,443),P(156.5,485),P(148,502),P(138.5,485)]
d.polygon(deck,fill=(120,84,52,255))
for yy_ in range(443,500,2):
    a_,b_=P(139,yy_),P(157,yy_); d.line((a_[0],a_[1],b_[0],b_[1]),fill=(92,62,38,255),width=1)
d.line((P(148,436)[0],P(148,436)[1],P(148,446)[0],P(148,446)[1]),fill=(60,40,24,255),width=5)  # pruva diregi
for (sx,sy) in ((148,452),(148,468),(148,486)):
    qx,qy=P(sx,sy)
    d.polygon([(qx-78,qy-10),(qx+78,qy-10),(qx+70,qy+12),(qx-70,qy+12)],fill=(18,18,22,185),outline=(0,0,0,220))
    d.ellipse((qx-8,qy-8,qx+8,qy+8),fill=(70,46,26,255),outline=(30,20,10,255))
# Black Pearl iskelesi (Jack'in gectigi tahta kopru)
a,b=P(156,474),P(200,474)
d.rectangle((a[0],a[1]-13,b[0],b[1]+13),fill=(128,90,54,255),outline=(60,40,22,255),width=3)
for i in range(int(a[0]),int(b[0]),12): d.line((i,a[1]-13,i,a[1]+13),fill=(80,56,32,255),width=2)
# ---------------- altigen karolar
ov=Image.new('RGBA',im.size,(0,0,0,0)); od=ImageDraw.Draw(ov)
for k,v in land:
    pts=hexpts(v['rx'],v['ry'],R*0.97)
    od.polygon(pts,fill=(255,250,235,34),outline=(30,24,18,150),width=2)
im=Image.alpha_composite(im,ov); d=ImageDraw.Draw(im,'RGBA')
FB=lambda s: ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Bold.otf',s)
FM=lambda s: ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Medium.otf',s)
FS=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
STY={'start':((248,196,84),(120,72,10),'⚑'),'hold':((236,92,84),(120,18,18),'D'),'item':((242,156,52),(110,50,6),'4'),'goal':((250,214,64),(110,80,0),'⚓')}
TXT={'BAŞLANGIÇ':('Başlangıç','Liman Evi · kapı 6 sn sonra açılır'),
 '1 · Park kapısı 20sn':('Park Kapısı · 20 sn savun.','Kapı açılana kadar parkta dayan'),
 '2 · Köy 40sn':('Köy · 40 sn savun.','DEFEND VILLAGE FOR 40 SEC'),
 '3 · Atlar 10sn':('Ahırlar · 10 sn savun.','Atlı araba 10 sn sonra kalkar'),
 '4 · 4 Top (kapı 18sn)':('Kale · 4 topu ateşle','Kale kapısı 18 sn sonra kapanır'),
 '5 · Hapishane 25sn':('Hapishane · 25 sn savun.','Jack Sparrow\'u kurtar'),
 '6 · Black Pearl 45sn (BİTİŞ)':('Black Pearl · 45 sn savun.','BİTİŞ — gemide dayanan insanlar kazanır')}
BOX={'BAŞLANGIÇ':(40,-150),'1 · Park kapısı 20sn':(-330,-170),'2 · Köy 40sn':(-470,-40),'3 · Atlar 10sn':(-480,-150),
 '4 · 4 Top (kapı 18sn)':(80,-210),'5 · Hapishane 25sn':(90,60),'6 · Black Pearl 45sn (BİTİŞ)':(-330,240)}
CP=[]
for c in st['checkpoints']:
    v=st['hexes'][c['hex']]; fill,ink,glyph=STY[c['kind']]
    cx,cy=P(v['rx'],v['ry']); t1,t2=TXT[c['label']]; dx,dy=BOX[c['label']]
    bx,by=cx+dx,cy+dy; w=max(d.textlength(t1,font=FB(28)),d.textlength(t2,font=FM(19)))+32
    CP.append((v,fill,ink,glyph,cx,cy,t1,t2,bx,by,w))
    d.line((cx,cy,bx+w/2,by+36),fill=ink+(255,),width=3)
for v,fill,ink,glyph,cx,cy,t1,t2,bx,by,w in CP:
    pts=hexpts(v['rx'],v['ry'],R*0.97)
    d.polygon([(x+4,y+6) for x,y in pts],fill=(0,0,0,90))
    d.polygon(pts,fill=fill+(255,),outline=ink+(255,),width=4)
    d.text((cx,cy+1),glyph,font=FS(30) if glyph in '⚑⚓' else FB(32),fill=ink,anchor='mm')
    d.rounded_rectangle((bx+4,by+5,bx+w+4,by+77),10,fill=(0,0,0,90))
    d.rounded_rectangle((bx,by,bx+w,by+72),10,fill=fill+(250,),outline=ink+(255,),width=3)
    d.text((bx+16,by+10),t1,font=FB(28),fill=ink); d.text((bx+16,by+44),t2,font=FM(19),fill=ink)
# ---------------- kirp
xs=[v['rx'] for k,v in land]; ys=[v['ry'] for k,v in land]
cx0,cy0=P(min(xs)-34,min(ys)-34); cx1,cy1=P(max(xs)+34,max(ys)+30)
cx0,cy0=max(0,int(cx0)),max(0,int(cy0)); cx1,cy1=min(W,int(cx1)),min(H,int(cy1))
im=im.crop((cx0,cy0,cx1,cy1)).convert('RGB')
im.save(OUT+'/stage1_board.jpg',quality=88)
meta={'image':'stage1_board.jpg','width':im.size[0],'height':im.size[1],'px_per_radar':S,'radar_origin':[X0+cx0/S,Y0+cy0/S],'hex_R_radar':R,
 'note':'piksel = (rx - radar_origin[0])*px_per_radar , (ry - radar_origin[1])*px_per_radar'}
json.dump(meta,open(OUT+'/stage1_board.json','w'),indent=1)
print(im.size)
