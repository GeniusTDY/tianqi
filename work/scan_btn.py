from PIL import Image
import numpy as np, glob
from scipy import ndimage
fs=sorted(glob.glob('/workspace/work/vf793/all/*.png'))
prev=None
for i in range(55,205):
    im=Image.open(fs[i]).convert('RGB')
    a=np.asarray(im)[60:620,600:2100].astype(int)
    m=(a[:,:,0]>18)&(a[:,:,0]<60)&(a[:,:,1]>168)&(a[:,:,1]<195)&(a[:,:,2]>215)&(a[:,:,2]<245)
    lab,n=ndimage.label(m)
    objs=ndimage.find_objects(lab)
    boxes=[]
    for k,sl in enumerate(objs):
        if sl is None: continue
        h=sl[0].stop-sl[0].start; w=sl[1].stop-sl[1].start
        if 28<w<120 and 28<h<120:
            area=int((lab[sl]==k+1).sum())
            if area>350:
                boxes.append((sl[1].start+600,sl[0].start+60,sl[1].stop+600,sl[0].stop+60,area))
    boxes.sort()
    key=str([(b[0]//15,b[1]//15,b[2]//15,b[3]//15) for b in boxes])
    if key!=prev:
        print(i,'%.2fs'%(i/23.75), boxes)
        prev=key
