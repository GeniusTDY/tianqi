import torch, torch.nn as nn, torch.nn.functional as F
import numpy as np, cv2
from PIL import Image
from sr import RRDBNet

class SRVGGNetCompact(nn.Module):
    def __init__(self,num_in_ch=3,num_out_ch=3,num_feat=64,num_conv=16,act_type='prelu',upscale=4):
        super().__init__()
        self.upscale=upscale
        body=[nn.Conv2d(num_in_ch,num_feat,3,1,1), nn.PReLU(num_parameters=num_feat)]
        for _ in range(num_conv):
            body.append(nn.Conv2d(num_feat,num_feat,3,1,1))
            body.append(nn.PReLU(num_parameters=num_feat))
        body.append(nn.Conv2d(num_feat,num_out_ch*(upscale**2),3,1,1))
        self.body=nn.ModuleList(body)
        self.upsampler=nn.PixelShuffle(upscale)
    def forward(self,x):
        out=self.body[0](x)
        for layer in self.body[1:]:
            out=layer(out)
        out=self.upsampler(out)
        base=F.interpolate(x,scale_factor=self.upscale,mode='nearest')
        return out+base

def load_net(kind):
    if kind=='esrnet':
        ck=torch.load('models/RealESRNet_x4plus.pth',map_location='cpu',weights_only=False)['params_ema']
        net=RRDBNet(num_block=23); net.load_state_dict(ck,strict=True)
    elif kind=='animevideo':
        ck=torch.load('models/realesr-animevideov3.pth',map_location='cpu',weights_only=False)['params']
        net=SRVGGNetCompact(num_conv=16); net.load_state_dict(ck,strict=True)
    else:
        ck=torch.load('models/RealESRGAN_x4plus_anime_6B.pth',map_location='cpu',weights_only=False)['params_ema']
        net=RRDBNet(num_block=6); net.load_state_dict(ck,strict=True)
    net.eval(); return net

def edge_extend_rgb(rgb, al):
    mask=(al>0).astype(np.uint8)
    dist,labels=cv2.distanceTransformWithLabels((1-mask).astype(np.uint8),cv2.DIST_L2,3,labelType=cv2.DIST_LABEL_PIXEL)
    ys,xs=np.where(mask>0)
    lut_y=np.zeros(labels.max()+1,dtype=np.int32); lut_x=np.zeros(labels.max()+1,dtype=np.int32)
    lut_y[labels[mask>0]]=ys; lut_x[labels[mask>0]]=xs
    ext=rgb[lut_y[labels],lut_x[labels]].copy()
    ext[mask>0]=rgb[mask>0]
    return ext

def upscale_with(net, im):
    a=np.array(im.convert('RGBA')).astype(np.float32)/255.0
    rgb=a[...,:3]; al=a[...,3]
    ext=edge_extend_rgb(rgb,al)
    x=torch.from_numpy(ext.transpose(2,0,1)[None].copy()).float()
    with torch.no_grad(): y=net(x)
    y=y[0].permute(1,2,0).clamp(0,1).numpy()
    h,w=al.shape
    al_up=cv2.resize(al,(w*4,h*4),interpolation=cv2.INTER_LANCZOS4)
    al_up=np.clip(al_up,0,1)
    out=np.dstack([y,al_up])
    return Image.fromarray((out*255+0.5).astype(np.uint8),'RGBA')

if __name__=='__main__':
    import sys
    src='/workspace/星际兑换机图标/原图/'
    for kind in ['esrnet','animevideo']:
        net=load_net(kind)
        for name in ['3569687242.webp']:
            im=Image.open(src+name)
            out=upscale_with(net,im)
            out.save(f'{kind}_{name}.png')
            bg=Image.new('RGBA',out.size,(255,255,255,255)); bg.alpha_composite(out); bg.convert('RGB').save(f'{kind}_{name}_white.png')
            print(kind,name,out.size)
