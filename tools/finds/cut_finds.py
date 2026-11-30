import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC='/mnt/user-data/uploads/infamy_game/assets/environment/'; OUT='/mnt/project-files/war_build/world_variety/p5_finds/cuts/'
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
NAMES=[['find_post_station','find_arms_cache','find_smugglers_cellar','find_courier_satchel','find_survey_chest','find_grave_offering'],
       ['find_gold_poke','find_supply_barge','find_hoard_pit','chest_money_box','chest_buried','chest_straw_crate']]
FOOT={'find_post_station':[7,6],'find_arms_cache':[4.5,4],'find_smugglers_cellar':[5,4.5],'find_courier_satchel':[5,4.5],'find_survey_chest':[4.5,4],'find_grave_offering':[4.5,4],
      'find_gold_poke':[7,6],'find_supply_barge':[8,5.5],'find_hoard_pit':[6,5],'chest_money_box':[2.6,2.4],'chest_buried':[2.6,2.4],'chest_straw_crate':[2.6,2.4]}
man={}
for f,names in zip(['uniquelocations1.jpg','uniquelocations2.jpg'],NAMES):
    for name,(cy,cx,c,a) in zip(names,pieces(SRC+f,6)):
        h,w=a.shape
        if name=='find_gold_poke':     # the cliff face was painted as a square tile: feather its hard top, left and right edges
            fy=np.clip(np.arange(h)/34,0,1)[:,None]; fx=np.clip(np.minimum(np.arange(w),w-1-np.arange(w))/30,0,1)[None,:]
            a=a*np.minimum(fy**1.3,1)*np.minimum(fx**1.3,1)
        rgba=np.dstack([c,a*255]).astype(np.uint8)
        Image.fromarray(rgba,'RGBA').save(OUT+name+'.png')
        # ground point: middle of the solid part, four fifths of the way down
        cols=np.where((a>0.5).sum(0)>0)[0]; rows=np.where((a>0.5).sum(1)>0)[0]
        ax=int((cols.min()+cols.max())/2); ay=int(rows.min()+(rows.max()-rows.min())*0.80)
        fx_,fz_=FOOT[name]; scale=round(((fx_+fz_)/2**.5)*(160/3)/w,6)
        man[name]={'w':w,'h':h,'anchor':[ax,ay],'foot':FOOT[name],'scale':scale}
        print(name,w,h,ax,ay,scale)
json.dump(man,open(OUT+'manifest.json','w'),indent=1)
# the map mark
c,alpha=key(SRC+'scrollkeymapsymbol1.jpg')
ys,xs=np.where(alpha>0.05); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
s=max(y1-y0,x1-x0); cy,cx=(y0+y1)//2,(x0+x1)//2; y0,x0=cy-s//2,cx-s//2
im=Image.fromarray(np.dstack([c,alpha*255]).astype(np.uint8),'RGBA').crop((x0,y0,x0+s,y0+s))
im.resize((128,128),Image.LANCZOS).save(OUT+'hidden_find.png'); print('mark',s)
