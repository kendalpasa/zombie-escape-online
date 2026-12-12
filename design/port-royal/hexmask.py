import sys, math, json
from PIL import Image, ImageDraw
R=float(sys.argv[1]); out=sys.argv[2]; TH=float(sys.argv[3]) if len(sys.argv)>3 else 0.5
im=Image.open('radar.png').convert('RGBA'); W,H=im.size; px=im.load()
w=math.sqrt(3)*R; h=1.5*R   # pointy-top
def cls(cx,cy):
    land=water=tot=0
    for dx in range(-int(R*.7),int(R*.7)+1,2):
        for dy in range(-int(R*.7),int(R*.7)+1,2):
            x,y=int(cx+dx),int(cy+dy)
            if not(0<=x<W and 0<=y<H): continue
            r,g,b,a=px[x,y]; tot+=1
            if a<40: continue
            if b>r+25 and b>g+5: water+=1
            else: land+=1
    return land/max(tot,1), water/max(tot,1)
cells=[]
rows=int(H/h)+1; cols=int(W/w)+1
for r in range(rows):
    for q in range(cols):
        cx=q*w+(w/2 if r%2 else 0)+w/2; cy=r*h+R
        L,Wt=cls(cx,cy)
        if L>TH: cells.append((r,q,cx,cy,'L'))
        elif Wt>0.5: cells.append((r,q,cx,cy,'W'))
bg=Image.open('radar_bg.png').resize((W*2,H*2)); d=ImageDraw.Draw(bg)
for r,q,cx,cy,t in cells:
    pts=[(2*(cx+R*math.cos(math.radians(60*i-30))),2*(cy+R*math.sin(math.radians(60*i-30)))) for i in range(6)]
    d.polygon(pts,outline=(80,255,120) if t=='L' else (60,120,255))
bg.save(out)
print('land',sum(1 for c in cells if c[4]=='L'),'water',sum(1 for c in cells if c[4]=='W'))
json.dump(cells,open(out+'.json','w'))
