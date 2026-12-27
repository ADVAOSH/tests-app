# elevation grid around the Krayot from public terrain tiles -> compact JSON
import math,json,sys
from PIL import Image
Z=11;n=2**Z;T={}
for x in (1222,1223,1224):
  for y in (825,826,827): T[x,y]=Image.open(f'/tmp/osm/dem/{x}-{y}.png').convert('RGB')
def el(la,lo):
  X=(lo+180)/360*n;Y=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n
  t=T.get((int(X),int(Y)))
  if not t: return 0
  r,g,b=t.getpixel((min(255,int(X%1*256)),min(255,int(Y%1*256))));return r*256+g+b/256-32768
S=300;x0,z0,nx,nz=-9000,-4500,50,55
G=[]
for j in range(nz):
  for i in range(nx):
    x=x0+i*S;z=z0+j*S
    v=[el(32.8025-(z+b)/110900,35.0514+(x+a)/93575) for a in(-80,0,80) for b in(-80,0,80)]
    G.append(round(max(0,sum(v)/9)))
json.dump(dict(x0=x0,z0=z0,s=S,n=nx,h=G),open('/tmp/osm/hill.json','w'),separators=(',',':'))
print(max(G),len(G))
for j in range(0,nz,3): print(' '.join('%3d'%G[j*nx+i] for i in range(0,nx,2)))
