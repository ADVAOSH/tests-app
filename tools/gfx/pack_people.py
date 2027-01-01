import os; W=os.environ.get('GFX_WORK','/tmp/w') # תיקיית עבודה עם נתוני MPFB (blu/) והתוצרים (people/)
# אורז את האנשים לקובץ אחד קטן לכל אדם: כותרת JSON ואחריה מערכים. האצבעות מחוברות לכף היד
import numpy as np,json,struct,sys
from PIL import Image
OUT=sys.argv[1]
for n in ['man','woman','grandpa','grandma','boy','girl','worker','teen','suit','lady']:
    d=np.load(f'{W}/people/{n}.npz'); j=json.load(open(f'{W}/people/{n}.json')); B=j['bones']; keep=[i for i,b in enumerate(B) if not any(f in b[0] for f in('index','middle','pinky','ring','thumb'))]; m={}
    for i in range(len(B)):
        k=i
        while k not in keep: k=B[k][1]
        m[i]=keep.index(k)
    bones=[[B[i][0],m[B[i][1]] if B[i][1]>=0 else -1,*B[i][2:]] for i in keep]
    J=np.vectorize(m.get)(d['j'].astype(int)); W=d['w']; J2=np.zeros_like(J); W2=np.zeros_like(W)
    for r in range(len(J)):
        t={}
        for a,b in zip(J[r],W[r]): t[a]=t.get(a,0)+b
        for c,(a,b) in enumerate(sorted(t.items(),key=lambda x:-x[1])): J2[r,c]=a; W2[r,c]=b
    p=np.round(d['p']*14000).astype('<i2'); nn=np.round(d['n']*127).astype('i1'); u=np.round(d['u'].clip(0,1)*65535).astype('<u2'); w=np.round(W2*255).astype('u1'); w[:,0]+= (255-w.sum(1)).astype('u1')
    q=np.round(d['n']*6).astype(int); key=np.concatenate([p,q,np.round(d['u']*2000).astype(int)],1); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1)
    order=np.argsort(ix); rank=np.empty_like(order); rank[order]=np.arange(len(order)); ix=ix[order]; inv=rank[inv]
    N=len(ix); pad=lambda a,c: np.concatenate([a,np.zeros((len(a),c-a.shape[1]),a.dtype)],1)
    body=pad(p[ix],4).tobytes()+pad(nn[ix],4).tobytes()+u[ix].tobytes()+J2[ix].astype('u1').tobytes()+w[ix].tobytes()+inv.astype('<u2').tobytes()
    h=json.dumps({'v':N,'i':len(inv),'h':round(j['h'],3),'b':bones},separators=(',',':')).encode(); h+=b' '*(-(len(h)+4)%8)
    open(f'{OUT}/{n}.bin','wb').write(struct.pack('<I',len(h))+h+body); im=Image.open(f'{W}/people/{n}.png'); im.save(f'{OUT}/{n}.webp',quality=82,alpha_quality=70,method=6); print(n,N,len(inv)//3,len(body)//1024)
