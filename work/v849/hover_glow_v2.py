import numpy as np, cv2
from PIL import Image, ImageDraw

B=np.array([250,250,252],dtype=np.float32)
def lum(a): return 0.299*a[...,0]+0.587*a[...,1]+0.114*a[...,2]
def rgb2hsv(a): return cv2.cvtColor(a[...,:3].astype(np.uint8),cv2.COLOR_RGB2HSV).astype(np.float32)
def hsv2rgb(h): return cv2.cvtColor(np.clip(h,0,255).astype(np.uint8),cv2.COLOR_HSV2RGB).astype(np.float32)
def sat_match_hsv(src, ref):
    s=rgb2hsv(src); r=rgb2hsv(ref)
    ms=src[...,3]>200; mr=ref[...,3]>200
    qs=np.linspace(0,100,257); ss=np.percentile(s[...,1][ms],qs); rs=np.percentile(r[...,1][mr],qs)
    for i in range(1,len(ss)):
        if ss[i]<=ss[i-1]: ss[i]=ss[i-1]+1e-3
    lut=np.interp(np.arange(256),ss,rs); k=cv2.GaussianBlur(lut.reshape(1,-1).astype(np.float32),(9,1),1.2).ravel(); k[0]=rs[0]; k[-1]=rs[-1]
    s[...,1]=np.interp(s[...,1],np.arange(256),np.clip(k,0,255))
    out=src.copy(); out[...,:3]=hsv2rgb(s); return out

# --- original glow radial profile at 868x732, distance unit = 217-scale px ---
orig_n=np.array(Image.open('orig_3569687242.webp').convert('RGBA')).astype(np.float32)
orig_h=np.array(Image.open('orig_4052562096.webp').convert('RGBA')).astype(np.float32)
solid_o=(orig_n[...,3]>128).astype(np.uint8)
dist_o=cv2.distanceTransform((1-solid_o).astype(np.uint8),cv2.DIST_L2,5)
scale_o=orig_h.shape[1]/217.0
d217=dist_o/scale_o
maxd=20.0
edges=np.arange(0,maxd+0.25,0.25); centers=(edges[:-1]+edges[1:])/2
pa=[]; pc=[]
for lo,hi in zip(edges[:-1],edges[1:]):
    m=(d217>lo)&(d217<=hi)
    if m.sum()<5: pa.append(0.0); pc.append([40,80,250])
    else:
        pa.append(float(orig_h[...,3][m].mean()/255.0)); pc.append(orig_h[...,:3][m].mean(0))
pa=np.array(pa); pc=np.array(pc)
# light smooth
pa=cv2.GaussianBlur(pa.reshape(1,-1).astype(np.float32),(5,1),1.0).ravel()
for ch in range(3): pc[:,ch]=cv2.GaussianBlur(pc[:,ch].reshape(1,-1).astype(np.float32),(5,1),1.0).ravel()
# force ends
pa[0]=min(1.0,pa[0]+0.03); pa[-1]=0.0
print('profile samples',[(round(float(centers[i]),1),round(float(pa[i]),3)) for i in range(0,len(centers),4)])

# --- user hover source ---
SRC='/workspace/work/v848/up/1798289353449.png'
rgb=np.array(Image.open(SRC).convert('RGB')).astype(np.float32); rgb[1200:,1280:]=B
l=lum(rgb)
passable=(l>=140).astype(np.uint8)
num,labels=cv2.connectedComponents(passable,connectivity=4)
bl=set(labels[0,:].tolist())|set(labels[-1,:].tolist())|set(labels[:,0].tolist())|set(labels[:,-1].tolist()); bl.discard(0)
interior=~np.isin(labels,list(bl))
# saturation match interior color to original hover using full-res opaque user pixels
src_full=np.dstack([rgb,interior.astype(np.float32)*255])
src_full_sat=sat_match_hsv(src_full,orig_h)
rgb_sat=src_full_sat[...,:3]

# distances outside interior in 217-scale units
dist=cv2.distanceTransform((~interior).astype(np.uint8),cv2.DIST_L2,5)
d_px=dist/(rgb.shape[1]/217.0)
alpha=np.interp(d_px,centers,pa,left=pa[0],right=0.0).astype(np.float32)
alpha[d_px>=maxd]=0.0
alpha[interior]=1.0
# glow color outside
col=np.zeros_like(rgb)
for ch in range(3):
    col[...,ch]=np.interp(d_px,centers,pc[:,ch])
out_rgb=np.where(interior[...,None],rgb_sat,col)
TARGET=(217,183)
def downsample(rgb,alpha):
    al=alpha[...,None]
    pm=rgb*al
    pm_r=cv2.resize(pm,TARGET,interpolation=cv2.INTER_AREA)
    al_r=np.squeeze(cv2.resize(al,TARGET,interpolation=cv2.INTER_AREA))
    rgb_r=np.clip(np.where(al_r[...,None]>1e-4,pm_r/np.maximum(al_r[...,None],1e-4),0),0,255)
    return np.dstack([rgb_r,al_r*255]).astype(np.uint8)

for tag,factor in [('A',1.0),('B',0.9),('C',0.8)]:
    a=alpha.copy()
    # scale only glow part
    ag=np.clip(a*factor,0,1); ag[interior]=1.0
    arr=downsample(out_rgb,ag)
    Image.fromarray(arr,'RGBA').save(f'hover_glow_{tag}.png')

# preview grid
orig_h217=Image.fromarray(downsample(orig_h[...,:3],orig_h[...,3]/255.0),'RGBA')
cur=Image.open('final2_hover.png').convert('RGBA')
W,H=250,210
items=[('orig',orig_h217),('current',cur),('A 100%',Image.open('hover_glow_A.png')),('B 90%',Image.open('hover_glow_B.png')),('C 80%',Image.open('hover_glow_C.png'))]
sheet=Image.new('RGB',(W*5+60,H+60),(30,40,55)); d=ImageDraw.Draw(sheet)
for i,(lb,im) in enumerate(items):
    p=Image.new('RGBA',(W,H),(30,40,55,255)); p.alpha_composite(im.resize((W,H),Image.Resampling.LANCZOS))
    x=10+i*(W+10); sheet.paste(p.convert('RGB'),(x,35)); d.text((x+4,12),lb,fill=(255,220,120))
sheet.save('glow_v2_compare.png')
print('done')
