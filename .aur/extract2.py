import subprocess,json,struct,os,sys,zlib
URL=open('/workspace/.aur/apkurl.txt').read().strip()
CD=json.load(open('/workspace/.aur/apk_cd.json'))
def rng(a,b):
    for _ in range(4):
        p=subprocess.run(['curl','-skL','--max-time','90','-H',f'Range: bytes={a}-{b}',URL],capture_output=True)
        if len(p.stdout)==b-a+1: return p.stdout
    raise RuntimeError('range fail')
def get(name):
    key='assets/www/'+name
    if key not in CD: return None
    method,csize,usize,lho=CD[key]
    hdr=rng(lho,lho+29); nlen,elen=struct.unpack('<HH',hdr[26:30])
    start=lho+30+nlen+elen
    d=rng(start,start+csize-1)
    if method==8: d=zlib.decompress(d,-15)
    os.makedirs('/workspace/.aur/apkx',exist_ok=True)
    p='/workspace/.aur/apkx/assets_images_'+name.split('/')[-1]; open(p,'wb').write(d); return p
if __name__=='__main__':
    for n in sys.argv[1:]: print(get(n))
