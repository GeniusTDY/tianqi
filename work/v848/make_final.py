import numpy as np, cv2
from PIL import Image
SRC='/workspace/work/v848/up/'
OUT='/workspace/work/v848/'
B=np.array([250,250,252],dtype=np.float32)
TARGET=(217,183)

def lum(a): return 0.299*a[...,0]+0.587*a[...,1]+0.114*a[...,2]

def c2a_maps(rgb):
    diff=(B[None,None,:]-rgb)/B[None,None,:]
    a=np.clip(diff.max(axis=2),0,1)
    return a

def unpremult(rgb,a):
    a3=np.maximum(a,1e-4)[...,None]
    return np.clip((rgb-B[None,None,:]*(1-a[...,None]))/a3,0,255)

def seg_exterior(rgb, threshold):
    l=lum(rgb)
    passable=(l>=threshold).astype(np.uint8)
    num,labels=cv2.connectedComponents(passable,connectivity=4)
    bl=set(labels[0,:].tolist())|set(labels[-1,:].tolist())|set(labels[:,0].tolist())|set(labels[:,-1].tolist())
    bl.discard(0)
    ext=np.isin(labels,list(bl))
    return ~ext  # interior

def process(fn, hover):
    rgb=np.array(Image.open(SRC+fn).convert('RGB')).astype(np.float32)
    rgb[1200:,1280:]=B
    if not hover:
        interior=seg_exterior(rgb,190)
        alpha=np.where(interior,1.0,0.0).astype(np.float32)
        out=rgb.copy()
        # antialias edge band
        ext=~interior
        dist=cv2.distanceTransform(ext.astype(np.uint8),cv2.DIST_L2,3)
        band=ext & (dist<=4)
        a=c2a_maps(rgb)
        col=unpremult(rgb,a)
        out[band]=col[band]
        alpha[band]=a[band]
    else:
        interior=seg_exterior(rgb,140)
        a=c2a_maps(rgb)
        # smooth noise gate
        t=np.clip((a-0.055)/(0.10-0.055),0,1)
        a=a*t
        a[a<0.015]=0.0
        a[interior]=1.0
        out=rgb.copy()
        col=unpremult(rgb,np.maximum(a,1e-4))
        m=(~interior)&(a>0)
        out[m]=col[m]
        alpha=a
    rgba=np.dstack([out,alpha*255]).astype(np.float32)
    # premultiplied resize to target
    a=rgba[...,3:4]/255.0
    pm=rgba[...,:3]*a
    h,w=rgba.shape[:2]
    pm_r=cv2.resize(pm,TARGET,interpolation=cv2.INTER_AREA)
    # INTER_AREA for downscale premult is good; then alpha
    a_r=cv2.resize(a,TARGET,interpolation=cv2.INTER_AREA)
    a_r=np.squeeze(a_r)
    if a_r.ndim==3: a_r=a_r[...,0]
    a_r=np.clip(a_r,0,1)
    a3=a_r[...,None]
    rgb_r=np.where(a3>1e-4, pm_r/np.maximum(a3,1e-4), 0)
    rgb_r=np.clip(rgb_r,0,255)
    out_rgba=np.dstack([rgb_r,a_r*255]).astype(np.uint8)
    im=Image.fromarray(out_rgba,'RGBA')
    return im

if __name__=='__main__':
    for fn,hover,tag in [('1798289184466.png',False,'new_normal'),('1798289353449.png',True,'new_hover')]:
        im=process(fn,hover)
        im.save(OUT+tag+'.png')
        im.save(OUT+tag+'.webp','WEBP',lossless=True,method=6)
        for bgt,bgname in [((45,55,70,255),'dark'),((255,255,255,255),'white')]:
            bg=Image.new('RGBA',(250,210),bgt)
            icon=im.resize((250,210),Image.Resampling.LANCZOS)
            bg.alpha_composite(icon)
            bg.convert('RGB').resize((500,420),Image.Resampling.NEAREST).save(OUT+f'{tag}_{bgname}_game.png')
        print(tag, im.size)
