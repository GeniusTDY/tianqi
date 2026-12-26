import numpy as np, cv2
from PIL import Image

SRC='/workspace/work/v848/up/'
OUT='/workspace/work/v848/'

def remove_watermark(rgb):
    # 右下角“豆包AI生成”水印区域，仅背景区域，远离图标
    h,w,_=rgb.shape
    sub=rgb[1200:h,1280:w]
    # 用亮背景色填充
    rgb[1200:h,1280:w]=np.array([252,252,253],dtype=np.float32)
    return rgb

def process(fn, hover=False):
    rgb=np.array(Image.open(SRC+fn).convert('RGB')).astype(np.float32)
    rgb=remove_watermark(rgb)
    h,w,_=rgb.shape
    # luminance
    lum=0.299*rgb[...,0]+0.587*rgb[...,1]+0.114*rgb[...,2]
    passable=(lum>190).astype(np.uint8)
    # flood fill from border: connected component of passable touching border
    num,labels=cv2.connectedComponents(passable,connectivity=4)
    border_labels=set(labels[0,:].tolist())|set(labels[-1,:].tolist())|set(labels[:,0].tolist())|set(labels[:,-1].tolist())
    border_labels.discard(0)
    exterior=np.isin(labels,list(border_labels))
    interior=~exterior
    # distance from interior for edge band
    if not hover:
        alpha=np.where(interior,1.0,0.0).astype(np.float32)
        out=rgb.copy()
        # edge band: c2a on exterior pixels within 3px of interior
        dist=cv2.distanceTransform((~interior).astype(np.uint8),cv2.DIST_L2,3)
        band=exterior & (dist<=4)
        # use white bg c2a
        B=np.array([250,250,252],dtype=np.float32)
        a=max_c2a(rgb, B)
        a=np.where(band, a, 0.0).astype(np.float32)
        # for band, compute unpremult color; only where alpha>0
        col_c2a=unpremult(rgb, B, a)
        out[band]=col_c2a[band]
        alpha[band]=a[band]
        # fix: exterior far alpha=0
    else:
        B=np.array([250,250,252],dtype=np.float32)
        a=max_c2a(rgb, B)
        a[a<0.02]=0.0
        # interior full opaque
        a[interior]=1.0
        out=rgb.copy()
        ext=a.copy()
        # for exterior pixels with alpha>0 compute unpremult color
        col_c2a=unpremult(rgb, B, np.maximum(a,1e-4))
        # blend edge: use c2a colors for exterior pixels with a>0 and not interior
        m=(~interior)&(a>0)
        out[m]=col_c2a[m]
        alpha=a
    return out, alpha, interior, exterior

def max_c2a(rgb,B):
    # alpha = max_c (B_c - C_c)/B_c clipped [0,1]
    diff=(B[None,None,:]-rgb)/B[None,None,:]
    a=diff.max(axis=2)
    return np.clip(a,0,1)

def unpremult(rgb,B,a):
    a3=np.maximum(a,1e-4)[...,None]
    fg=(rgb - B[None,None,:]*(1-a[...,None]))/a3
    return np.clip(fg,0,255)

if __name__=='__main__':
    for fn,hover in [('1798289184466.png',False),('1798289353449.png',True)]:
        out,alpha,interior,exterior=process(fn,hover)
        rgba=np.dstack([out,alpha*255]).astype(np.uint8)
        im=Image.fromarray(rgba,'RGBA')
        im.save(OUT+('normal_full.png' if not hover else 'hover_full.png'))
        # previews on dark and white, downsized 50%
        for tag,color in [('dark',(45,55,70,255)),('white',(255,255,255,255))]:
            bg=Image.new('RGBA',im.size,color); bg.alpha_composite(im); bg.convert('RGB').resize((816,688)).save(OUT+f'prev_{"normal" if not hover else "hover"}_{tag}.png')
        print(fn,'interior px',interior.sum(),'alpha>0', (alpha>0).sum(), 'bbox', end=' ')
        ys,xs=np.where(alpha>0.01); print(xs.min(),ys.min(),xs.max(),ys.max())
