import numpy as np, cv2
from PIL import Image, ImageDraw
exec(open('hover_glow_v2.py').read().split("# --- user hover source ---")[0])
# redo orig profile colors extended to 10
maxc=12.0
edges_c=np.arange(0,maxc+0.25,0.25); centers_c=(edges_c[:-1]+edges_c[1:])/2
pc=[]
for lo,hi in zip(edges_c[:-1],edges_c[1:]):
    m=(d217>lo)&(d217<=hi)
    pc.append(orig_h[...,:3][m].mean(0) if m.sum()>5 else [51,102,252])
pc=np.array(pc,dtype=np.float32)
for ch in range(3): pc[:,ch]=cv2.GaussianBlur(pc[:,ch].reshape(1,-1).astype(np.float32),(7,1),1.4).ravel()

SRC='/workspace/work/v848/up/1798289353449.png'
rgb=np.array(Image.open(SRC).convert('RGB')).astype(np.float32); rgb[1200:,1280:]=B
l=lum(rgb)
passable=(l>=140).astype(np.uint8)
num,labels=cv2.connectedComponents(passable,connectivity=4)
bl=set(labels[0,:].tolist())|set(labels[-1,:].tolist())|set(labels[:,0].tolist())|set(labels[:,-1].tolist()); bl.discard(0)
interior=~np.isin(labels,list(bl))
src_full=np.dstack([rgb,interior.astype(np.float32)*255])
rgb_sat=sat_match_hsv(src_full,orig_h)[...,:3]
dist=cv2.distanceTransform((~interior).astype(np.uint8),cv2.DIST_L2,5)
d_px=dist/(rgb.shape[1]/217.0)
# glow colors from orig profile
col=np.zeros_like(rgb)
for ch in range(3): col[...,ch]=np.interp(d_px,centers_c,pc[:,ch])
TARGET=(217,183)
def downsample_for(rgb,alpha):
    pm=rgb*alpha[...,None]
    pm_r=cv2.resize(pm,TARGET,interpolation=cv2.INTER_AREA)
    al_r=np.squeeze(cv2.resize(alpha,TARGET,interpolation=cv2.INTER_AREA))
    rgb_r=np.clip(np.where(al_r[...,None]>1e-4,pm_r/np.maximum(al_r[...,None],1e-4),0),0,255)
    return np.dstack([rgb_r,al_r*255]).astype(np.uint8)

profiles={
 'G1':([0.5,1.5,2.5,3.5,4.5,5.5,6.5,7.5,8.5],[0.96,0.86,0.68,0.47,0.28,0.14,0.055,0.012,0.0]),
 'G2':([0.5,1.5,2.5,3.5,4.5,5.5,6.5],[0.95,0.80,0.58,0.35,0.15,0.04,0.0]),
 'G3':([0.5,1.5,2.5,3.5,4.5,5.5,6.5,7.5,8.5,9.5],[0.98,0.90,0.74,0.54,0.34,0.18,0.085,0.03,0.008,0.0]),
}
for tag,(ds,als) in profiles.items():
    alpha=np.interp(d_px,ds,als,left=als[0],right=0.0).astype(np.float32)
    alpha[interior]=1.0
    arr=downsample_for(np.where(interior[...,None],rgb_sat,col),alpha)
    Image.fromarray(arr,'RGBA').save(f'hover_glow_{tag}.png')

cur=Image.open('final2_hover.png').convert('RGBA')
orig_h217=Image.open('orig_4052562096.webp').convert('RGBA')
W,H=434,366
items=[('orig',orig_h217),('current v850',cur),('G1',Image.open('hover_glow_G1.png')),('G2',Image.open('hover_glow_G2.png')),('G3',Image.open('hover_glow_G3.png'))]
sheet=Image.new('RGB',(W*3+40,H*2+80),(30,40,55)); d=ImageDraw.Draw(sheet)
for i,(lb,im) in enumerate(items):
    p=Image.new('RGBA',(W,H),(30,40,55,255)); p.alpha_composite(im.resize((W,H),Image.Resampling.LANCZOS))
    x=10+(i%3)*(W+10); y=30+(i//3)*(H+30); sheet.paste(p.convert('RGB'),(x,y)); d.text((x+4,y-18),lb,fill=(255,220,120))
sheet.save('glow_v3_2x.png')
print('done')
