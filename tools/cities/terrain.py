# גובה פני הקרקע לעיר, מאריחי Terrain Tiles הציבוריים (Mapzen, SRTM). הרצה: terrain.py <world.js> <lat> <lon> <kx> <out.json>
# נכתב רק כשהמסלולים באמת עולים ויורדים. הגבהים מוחלקים, כי הנתון גס וכולל גגות
import sys,json,math,os,subprocess
import numpy as np
from PIL import Image
f,lat,lon,kx,out=sys.argv[1],*map(float,sys.argv[2:5]),sys.argv[5]
t=open(f,encoding='utf8').read(); W=json.loads(t[t.index('export default ')+15:].rstrip().rstrip(';'))
P=[r['p'] for r in W['routes']]; xs=[x for p in P for x in p[0::3]]; zs=[z for p in P for z in p[1::3]]
S=50; M=700; x0=math.floor((min(xs)-M)/S)*S; z0=math.floor((min(zs)-M)/S)*S; nx=int((max(xs)+M-x0)/S)+2; nz=int((max(zs)+M-z0)/S)+2
Z=13; n=2**Z; C=os.environ.get('DEM','/tmp/dem'); os.makedirs(C,exist_ok=True); T={}
def tile(a,b):
    if (a,b) not in T:
        q=f'{C}/{Z}-{a}-{b}.png'
        if not os.path.exists(q): subprocess.run(['curl','-s','-f','-m','40','-o',q,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{a}/{b}.png'],check=True)
        i=np.asarray(Image.open(q).convert('RGB')).astype(float); T[a,b]=i[...,0]*256+i[...,1]+i[...,2]/256-32768
    return T[a,b]
def el(x,z):
    la=lat-z/110900; lo=lon+x/kx; X=(lo+180)/360*n; Y=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n
    return tile(int(X),int(Y))[min(255,int(Y%1*256)),min(255,int(X%1*256))]
Q=2; G=np.array([[el(x0+i*S/Q,z0+j*S/Q) for i in range(nx*Q)] for j in range(nz*Q)])
sg=2.4; k=np.exp(-np.arange(-7,8)**2/2/sg**2); k/=k.sum()
G=np.pad(G,7,mode='edge'); G=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),0,G); G=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),1,G); G=G[::Q,::Q]
at=lambda x,z:G[int((z-z0)/S),int((x-x0)/S)]; h=[at(x,z) for x,z in zip(xs,zs)]; b=h[0]; r=max(h)-min(h)
sl=max(abs(at(xs[i+60],zs[i+60])-at(xs[i],zs[i]))/60 for i in range(0,len(xs)-60,20))
if r<16: print(W['id'],'flat',round(r)); (os.path.exists(out) and os.remove(out)); sys.exit()
json.dump(dict(x0=x0,z0=z0,s=S,n=nx,h=[int(round((v-b)*10)) for v in G.flatten()]),open(out,'w'),separators=(',',':')); print(W['id'],'range',round(r),'m grid',nx,nz,os.path.getsize(out)//1024,'KB')
