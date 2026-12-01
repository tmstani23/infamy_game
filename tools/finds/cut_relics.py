import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC='/mnt/user-data/uploads/infamy_game/assets/environment/'; OUT='/mnt/project-files/war_build/world_variety/relic_sites/cuts/'
def key(path):
    a=np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r,g,b=a[...,0],a[...,1],a[...,2]
    m=np.minimum(r,b)-g                      # how magenta
    alpha=1-np.clip((m-70)/(150-70),0,1)
    # un-mix the magenta from soft pixels
    M=np.array([250,8,244],np.float32)
    al=np.clip(alpha,0.02,1)[...,None]
    c=(a-(1-al)*M)/al
    # leftover pink spill on edges: pull red and blue down toward green where still magenta-ish
    spill=np.clip((np.minimum(c[...,0],c[...,2])-c[...,1]-10)/80,0,1)*(alpha<0.98)
    avg=c[...,1]*1.05+6
    c[...,0]=c[...,0]*(1-spill)+np.minimum(c[...,0],avg+25)*spill
    c[...,2]=c[...,2]*(1-spill)+np.minimum(c[...,2],avg+10)*spill
    # the pink fringe: tighten the soft edge, and near any edge take what is still magenta out of red and blue
    alpha=np.clip((alpha-0.42)/0.58,0,1)
    zone=ndi.binary_dilation(alpha<0.97,iterations=11)
    m2=np.clip(np.minimum(c[...,0],c[...,2])-c[...,1]-6,0,255)*zone
    c[...,0]-=m2*0.95; c[...,2]-=m2*0.95
    # relic sheets (2026-11-30): the ground patches fade softly into the magenta, so a pink rim stays; anything still
    # pinker than its green near an edge is faded out, and the edge colour pulled to the patch's own grey-brown
    m3=np.clip(np.minimum(c[...,0],c[...,2])-c[...,1],0,255)
    alpha=alpha*(1-np.clip((m3-4)/30,0,1)*zone)
    alpha=np.where(alpha<0.08,0,alpha)
    # Gemini also tinted some ground inside the patch purple (the wreck's wet sand): take the magenta cast out everywhere
    near=ndi.binary_dilation(alpha<0.97,iterations=60)
    m4=np.clip(np.minimum(c[...,0],c[...,2])-c[...,1]-3,0,255)*np.where(near,1.0,0.6)
    c[...,0]-=m4; c[...,2]-=m4
    return np.clip(c,0,255), alpha
def pieces(path, n):
    c,alpha=key(path)
    lab,k=ndi.label(ndi.binary_dilation(alpha>0.35,iterations=3))
    sizes=ndi.sum(alpha>0.35,lab,range(1,k+1)); top=np.argsort(sizes)[::-1][:n]+1
    out=[]
    for t in top:
        own=ndi.binary_dilation(lab==t,iterations=10)
        a=alpha*own
        ys,xs=np.where(a>0.03); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
        out.append(((y0+y1)/2,(x0+x1)/2,c[y0:y1,x0:x1],a[y0:y1,x0:x1]))
    out.sort(key=lambda p:(p[0]>424,p[1]))     # top row left to right, then bottom row
    return out
# relic sites (2026-11-30): sheet 1 is 2 x 2, sheet 2 one row of three; sort by row (half height) then left to right
def order(path, n):
    H=Image.open(path).size[1]
    ps=pieces(path,n); ps.sort(key=lambda p:(p[0]>H/2 if n==4 else 0,p[1])); return ps
NAMES={'relicsheet1.jpg':['relic_wreck_cove','relic_ferry_house','relic_watch_ruin','relic_old_manor'],
       'relicsheet2.jpg':['relic_hermit_cave','relic_buried_caravan','relic_frozen_shrine']}
FOOT={'relic_wreck_cove':[12,9],'relic_ferry_house':[10,8],'relic_watch_ruin':[8,7],'relic_old_manor':[13,10],
      'relic_hermit_cave':[8,7],'relic_buried_caravan':[10,9],'relic_frozen_shrine':[9,8]}
man={}
for f,names in NAMES.items():
    for name,(cy,cx,c,a) in zip(names,order(SRC+f,len(names))):
        h,w=a.shape
        rgba=np.dstack([c,a*255]).astype(np.uint8)
        Image.fromarray(rgba,'RGBA').save(OUT+name+'.png')
        cols=np.where((a>0.5).sum(0)>0)[0]; rows=np.where((a>0.5).sum(1)>0)[0]
        ax=int((cols.min()+cols.max())/2); ay=int(rows.min()+(rows.max()-rows.min())*0.80)
        fx_,fz_=FOOT[name]; scale=round(((fx_+fz_)/2**.5)*(160/3)/w,6)
        man[name]={'w':w,'h':h,'anchor':[ax,ay],'foot':FOOT[name],'scale':scale}
        print(name,w,h,ax,ay,scale)
json.dump(man,open(OUT+'manifest.json','w'),indent=1)
