from PIL import Image
import numpy as np, glob
from scipy import ndimage
fs=sorted(glob.glob('/workspace/work/vf793/all/*.png'))
base=np.asarray(Image.open('/workspace/work/vf793/all/0107.png').convert('RGB')).astype(float)
# 取按钮内“使用”文字区域做模板（f106: 按钮框 1565..1660,130..230；文字约 1585..1638,158..195）
tpl=base[158:196,1586:1640]
th,tw=tpl.shape[:2]
print('tpl',th,tw)
prev=None
for i in range(60,205):
    im=np.asarray(Image.open(fs[i]).convert('RGB')).astype(float)
    # 搜索区域
    y0,y1,x0,x1=100,560,1300,2050
    reg=im[y0:y1,x0:x1]
    # 对白色文字做匹配：模板文字像素 mask
    mask=(tpl[:,:,0]>200)&(tpl[:,:,1]>200)&(tpl[:,:,2]>200)
    # 用 mask 像素的 SSD 寻找
    ssd=np.zeros((reg.shape[0]-th+1, reg.shape[1]-tw+1))
    for dy in range(0, reg.shape[0]-th+1, 2):
        pass
    # 直接用 FFT 相关加速: 以二值 mask 计算
    from numpy.fft import rfft2, irfft2
    g=reg[:,:,1]  # 绿色通道
    t=tpl[:,:,1]
    H,W=g.shape
    G=rfft2(g,(H+th,W+tw)); T=rfft2(t[::-1,::-1],(H+th,W+tw))
    corr=irfft2(G*T,(H+th,W+tw))[th-1:th-1+H-th+1, tw-1:tw-1+W-tw+1]
    # 归一化
    m=corr.max()
    # 找局部峰
    mx=ndimage.maximum_filter(corr,size=25)
    peaks=np.argwhere((corr==mx)&(corr>m*0.92))
    out=[]
    for py,px in peaks:
        if px+tw>=W: continue
        out.append((int(px+x0),int(py+y0),int(corr[py,px])))
    out.sort()
    key=str([(o[0]//12,o[1]//12) for o in out])
    if key!=prev:
        print(i,'%.2fs'%(i/23.75), out, 'max', int(m))
        prev=key
