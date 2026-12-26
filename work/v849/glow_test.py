import numpy as np, cv2
from PIL import Image, ImageDraw
SRC='/workspace/work/v848/up/1798289353449.png'
B=np.array([250,250,252],dtype=np.float32)
TARGET=(217,183)
def lum(a): return 0.299*a[...,0]+0.587*a[...,1]+0.114*a[...,2]
def sat_match_hsv(src, ref):
    def rgb2hsv(a): return cv2.cvtColor(a[...,:3].astype(np.uint8),cv2.COLOR_RGB2HSV).astype(np.float32)
    def hsv2rgb(h): return cv2.cvtColor(np.clip(h,0,255).astype(np.uint8),cv2.COLOR_HSV2RGB).astype(np.float32)
    s=rgb2hsv(src); r=rgb2hsv(ref)
    ms=src[...,3]>200; mr=ref[...,3]>200
    qs=np.linspace(0,100,257); ss=np.percentile(s[...,1][ms],qs); rs=np.percentile(r[...,1][mr],qs)
    for i in range(1,len(ss)):
        if ss[i]<=ss[i-1]: ss[i]=ss[i-1]+1e-3
    lut=np.interp(np.arange(256),ss,rs); k=cv2.GaussianBlur(lut.reshape(1,-1).astype(np.float32),(9,1),1.2).ravel(); k[0]=rs[0]; k[-1]=rs[-1]
    s[...,1]=np.interp(s[...,1],np.arange(256),np.clip(k,0,255))
    out=src.copy(); out[...,:3]=hsv2rgb(s); return out

rgb=np.array(Image.open(SRC).convert('RGB')).astype(np.float32)
rgb[1200:,1280:]=B
l=lum(rgb)
passable=(l>=140).astype(np.uint8)
num,labels=cv2.connectedComponents(passable,connectivity=4)
bl=set(labels[0,:].tolist())|set(labels[-1,:].tolist())|set(labels[:,0].tolist())|set(labels[:,-1].tolist()); bl.discard(0)
interior=~np.isin(labels,list(bl))
diff=(B[None,None,:]-rgb)/B[None,None,:]
a0=np.clip(diff.max(axis=2),0,1)
gate_t=np.clip((a0-0.055)/(0.10-0.055),0,1)
a0_base=a0*gate_t
col0=np.clip((rgb-B[None,None,:]*(1-np.maximum(a0,1e-4)[...,None]))/np.maximum(a0,1e-4)[...,None],0,255)
ref=np.array(Image.open('orig_4052562096.webp').convert('RGBA')).astype(np.float32)

def make(a_glow, boost_color=1.0, name='x'):
    a=a_glow.copy(); a[interior]=1.0
    out=rgb.copy(); m=(~interior)&(a>0)
    c=col0.copy()
    # blend original raw pixels for interior
    out[m]=np.clip(c[m]*boost_color,0,255)
    out[interior]=rgb[interior]
    rgba=np.dstack([out,a*255]).astype(np.float32)
    al=rgba[...,3:4]/255.0; pm=rgba[...,:3]*al
    pm_r=cv2.resize(pm,TARGET,interpolation=cv2.INTER_AREA)
    a_r=np.squeeze(cv2.resize(al,TARGET,interpolation=cv2.INTER_AREA)); a_r=np.clip(a_r,0,1)
    a3=a_r[...,None]
    rgb_r=np.clip(np.where(a3>1e-4,pm_r/np.maximum(a3,1e-4),0),0,255)
    arr=np.dstack([rgb_r,a_r*255]).astype(np.float32)
    arr=sat_match_hsv(arr,ref)
    im=Image.fromarray(np.clip(arr,0,255).astype(np.uint8),'RGBA')
    im.save(f'glow_{name}.png')
    return arr

def remap(a, lo, hi, gamma):
    t=np.clip((a-lo)/(hi-lo),0,1)**gamma
    return a*t

variants={
 'current':a0_base,
 'v1':remap(a0_base,0.08,0.55,1.2),
 'v2':remap(a0_base,0.10,0.60,1.4),
 'v3':remap(a0_base,0.12,0.55,1.8),
 'v4':remap(a0_base,0.06,0.45,1.5),
}
imgs={'orig':ref}
for k,v in variants.items(): imgs[k]=make(v,1.05,k)

W,H=250,210
names=['orig','current','v1','v2','v3','v4']
sheet=Image.new('RGB',(W*3+40,H*2+80),(30,40,55)); d=ImageDraw.Draw(sheet)
for i,nm in enumerate(names):
    a=imgs[nm]; im=Image.fromarray(np.clip(a,0,255).astype(np.uint8),'RGBA')
    panel=Image.new('RGBA',(W,H),(30,40,55,255)); panel.alpha_composite(im.resize((W,H),Image.Resampling.LANCZOS))
    x=10+(i%3)*(W+10); y=30+(i//3)*(H+30)
    sheet.paste(panel.convert('RGB'),(x,y)); d.text((x+4,y-17),nm,fill=(255,220,120))
sheet.resize((sheet.width*2,sheet.height*2),Image.Resampling.NEAREST).save('glow_compare.png')
print('done')
