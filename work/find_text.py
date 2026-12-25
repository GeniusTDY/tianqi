from PIL import Image
import numpy as np, glob
from scipy.signal import fftconvolve
fs=sorted(glob.glob('/workspace/work/vf793/all/*.png'))
def gray(fi):
    return np.asarray(Image.open(fs[fi]).convert('L')).astype(float)
# 模板：t75 名字文字区域与 t160 名字文字区域
g75=gray(75); g160=gray(160)
tplA=g75[212:262, 1128:1392].copy()
tplB=g160[206:256, 1346:1610].copy()
def ncc(img, tpl):
    tpl=tpl-tpl.mean()
    t2=(tpl*tpl).sum()
    # 搜索区域 y 180..300, x 950..1850
    reg=img[180:300, 950:1850]
    r=fftconvolve(reg, tpl[::-1,::-1], mode='valid')
    # 局部能量
    ones=np.ones_like(tpl)
    e=fftconvolve(reg*reg, ones, mode='valid')
    m=fftconvolve(reg, ones, mode='valid')
    var=np.maximum(e - m*m/tpl.size, 1e-6)
    score=r/np.sqrt(var*t2)
    iy,ix=np.unravel_index(np.argmax(score), score.shape)
    return score[iy,ix], ix+950, iy+180
for fi in range(55,205):
    im=gray(fi)
    sa,ax,ay=ncc(im,tplA)
    sb,bx,by=ncc(im,tplB)
    tag='A特性' if sa>sb else 'B装备'
    if max(sa,sb)>0.6:
        print(fi,'%.2fs'%(fi/23.75), tag, 'A=%.2f@%d,%d'%(sa,ax,ay), 'B=%.2f@%d,%d'%(sb,bx,by))
PY