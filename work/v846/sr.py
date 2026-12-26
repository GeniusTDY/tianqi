import torch, torch.nn as nn, torch.nn.functional as F
import numpy as np
from PIL import Image
import cv2, os

class ResidualDenseBlock(nn.Module):
    def __init__(self, num_feat=64, num_grow_ch=32):
        super().__init__()
        self.conv1=nn.Conv2d(num_feat,num_grow_ch,3,1,1)
        self.conv2=nn.Conv2d(num_feat+num_grow_ch,num_grow_ch,3,1,1)
        self.conv3=nn.Conv2d(num_feat+2*num_grow_ch,num_grow_ch,3,1,1)
        self.conv4=nn.Conv2d(num_feat+3*num_grow_ch,num_grow_ch,3,1,1)
        self.conv5=nn.Conv2d(num_feat+4*num_grow_ch,num_feat,3,1,1)
        self.lrelu=nn.LeakyReLU(0.2, True)
    def forward(self,x):
        x1=self.lrelu(self.conv1(x))
        x2=self.lrelu(self.conv2(torch.cat((x,x1),1)))
        x3=self.lrelu(self.conv3(torch.cat((x,x1,x2),1)))
        x4=self.lrelu(self.conv4(torch.cat((x,x1,x2,x3),1)))
        x5=self.conv5(torch.cat((x,x1,x2,x3,x4),1))
        return x5*0.2+x

class RRDB(nn.Module):
    def __init__(self,num_feat=64,num_grow_ch=32):
        super().__init__()
        self.rdb1=ResidualDenseBlock(num_feat,num_grow_ch)
        self.rdb2=ResidualDenseBlock(num_feat,num_grow_ch)
        self.rdb3=ResidualDenseBlock(num_feat,num_grow_ch)
    def forward(self,x):
        out=self.rdb1(x); out=self.rdb2(out); out=self.rdb3(out)
        return out*0.2+x

class RRDBNet(nn.Module):
    def __init__(self,num_in_ch=3,num_out_ch=3,num_feat=64,num_block=6,num_grow_ch=32,scale=4):
        super().__init__()
        self.scale=scale
        self.conv_first=nn.Conv2d(num_in_ch,num_feat,3,1,1)
        self.body=nn.Sequential(*[RRDB(num_feat,num_grow_ch) for _ in range(num_block)])
        self.conv_body=nn.Conv2d(num_feat,num_feat,3,1,1)
        self.conv_up1=nn.Conv2d(num_feat,num_feat,3,1,1)
        self.conv_up2=nn.Conv2d(num_feat,num_feat,3,1,1)
        self.conv_hr=nn.Conv2d(num_feat,num_feat,3,1,1)
        self.conv_last=nn.Conv2d(num_feat,num_out_ch,3,1,1)
        self.lrelu=nn.LeakyReLU(0.2, True)
    def forward(self,x):
        feat=self.conv_first(x)
        body_feat=self.conv_body(self.body(feat))
        feat=feat+body_feat
        feat=self.lrelu(self.conv_up1(F.interpolate(feat,scale_factor=2,mode='nearest')))
        feat=self.lrelu(self.conv_up2(F.interpolate(feat,scale_factor=2,mode='nearest')))
        out=self.conv_last(self.lrelu(self.conv_hr(feat)))
        return out

def load_model(path='models/RealESRGAN_x4plus_anime_6B.pth'):
    ck=torch.load(path,map_location='cpu',weights_only=False)
    sd=ck.get('params_ema') or ck.get('params')
    net=RRDBNet()
    net.load_state_dict(sd, strict=True)
    net.eval()
    return net

def upscale_rgba(net, im):
    a=np.array(im.convert('RGBA')).astype(np.float32)/255.0
    rgb=a[...,:3]; al=a[...,3]
    # model input
    x=torch.from_numpy(rgb.transpose(2,0,1)[None]).float()
    with torch.no_grad():
        y=net(x)
    y=y[0].permute(1,2,0).clamp(0,1).cpu().numpy()
    # alpha upscale via lanczos
    h,w=al.shape
    al_up=cv2.resize(al,(w*4,h*4),interpolation=cv2.INTER_LANCZOS4)
    al_up=np.clip(al_up,0,1)
    out=np.dstack([y,al_up])
    return Image.fromarray((out*255+0.5).astype(np.uint8),'RGBA')

if __name__=='__main__':
    net=load_model()
    src='/workspace/星际兑换机图标/'
    outdir='/workspace/work/v846/sr_out'
    os.makedirs(outdir,exist_ok=True)
    for name in ['3569687242.webp','4052562096.webp','1834191827.webp']:
        im=Image.open(src+name)
        out=upscale_rgba(net, im)
        out.save(f'{outdir}/{name.replace(".webp","_x4.png")}')
        print(name, out.size)
