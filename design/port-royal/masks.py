# BSP zemin yuzlerinden malzeme haritasi (stage 1 penceresi)
import pickle, numpy as np, sys
from PIL import Image, ImageDraw
from srctools.bsp import BSP
S=float(sys.argv[1]); X0,Y0,X1,Y1=40,15,440,580
W,H=int((X1-X0)*S),int((Y1-Y0)*S)
b=BSP('pr/x/ze_Pirates_Port_Royal_v3_6.bsp')
def cat(m):
    if any(k in m for k in ('TOOLS/','SKY','NODRAW','NEBE','CERNO','CABLE','ROPE','EFFECTS/BLACK','CS_ITALY/BLACK')): return None
    if 'WATER' in m: return 'water'
    if any(k in m for k in ('ROOF','SHINGLES')): return 'roof'
    if any(k in m for k in ('CEILING','CLNG')): return 'ceil'
    if any(k in m for k in ('GRASS','MILGROUND','BUSH','IVY')): return 'grass'
    if any(k in m for k in ('SAND','DIRT','ROCKWALL')): return 'sand'
    if any(k in m for k in ('WOOD','PI_WOOD','MISCWOOD','CRATE','DRIFT','CARPET','STAIR','TARP','CURTAIN','DOOR')): return 'wood'
    if any(k in m for k in ('COBBLE','BRICK_PATH','PAVER')): return 'cobble'
    return 'stone'
CATS=['void','stone','cobble','grass','sand','wood','water','roof','ceil']
cid={c:i for i,c in enumerate(CATS)}
faces=[]
for f in b.faces:
    n=f.plane.normal
    up=(n.z>0.6 and not f.same_dir_as_plane) or (n.z<-0.6 and f.same_dir_as_plane)
    if not up: continue
    m=f.texinfo.mat.upper(); c=cat(m)
    if c is None: continue
    vs=[e.a for e in f.edges]
    xs=[(v.x+17180)/33.3 for v in vs]; ys=[(16910-v.y)/33.3 for v in vs]
    if max(xs)<X0 or min(xs)>X1 or max(ys)<Y0 or min(ys)>Y1: continue
    z=sum(v.z for v in vs)/len(vs)
    faces.append((z,c,m,[((x-X0)*S,(y-Y0)*S) for x,y in zip(xs,ys)],tuple(f.texinfo.reflectivity)))
faces.sort(key=lambda t:t[0])
top=np.zeros((H,W),np.uint8); topz=np.full((H,W),-1e9,np.float32)   # en ustteki (cati dahil)
flo=np.zeros((H,W),np.uint8); floz=np.full((H,W),-1e9,np.float32)   # en ustteki zemin (cati/tavan haric)
refl=np.zeros((H,W,3),np.float32)
for z,c,m,pts,rf in faces:
    im=Image.new('L',(W,H),0); ImageDraw.Draw(im).polygon(pts,fill=1); mk=np.asarray(im).astype(bool)
    top[mk]=cid[c]; topz[mk]=z
    if c not in ('roof','ceil'):
        flo[mk]=cid[c]; floz[mk]=z; refl[mk]=rf
np.savez_compressed('pr/masks_%g.npz'%S,top=top,topz=topz,flo=flo,floz=floz,refl=refl,X0=X0,Y0=Y0,S=S)
pal=np.array([(12,14,20),(150,150,140),(130,120,105),(95,135,70),(200,180,130),(140,100,60),(50,95,150),(150,70,50),(90,90,90)],np.uint8)
Image.fromarray(pal[top]).save('pr/m_top.png'); Image.fromarray(pal[flo]).save('pr/m_flo.png')
print(W,H,len(faces))
