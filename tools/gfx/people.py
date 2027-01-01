import os; W=os.environ.get('GFX_WORK','/tmp/w') # תיקיית עבודה עם נתוני MPFB (blu/) והתוצרים (people/)
# בונה אנשים לטסטי מנתוני MakeHuman (CC0). python3 people.py <שם...> ; יוצא: people/<שם>.json + .npz + .png
import bpy,sys,os,json,numpy as np
from PIL import Image, ImageFilter
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as TS
D=W+'/blu/extensions/.user/user_default/mpfb/data/'; OUT=W+'/people/'
C=lambda g,a,m=.5,w=.5,h=.5,r='c',p=.5:dict(gender=g,age=a,muscle=m,weight=w,height=h,proportions=p,cupsize=.45,firmness=.6,race={'african':.9*(r=='a')+.05,'asian':.05,'caucasian':.9*(r!='a')+.0})
# שם: (גוף, עור, בגד, שיער, נעליים, התאמות צבע)
P={
 'man':(C(1,.55,.6,.5,.55),'young_caucasian_male','male_casualsuit06','short01','shoes05',{}),
 'woman':(C(0,.52,.5,.45,.5),'young_caucasian_female','female_casualsuit01','ponytail01','shoes06',{'logo':1,'top':(.78,.28,.30)}),
 'grandpa':(C(1,.93,.4,.6,.42),'old_caucasian_male','male_casualsuit03','short04','shoes01',{'grey':1,'hat':1}),
 'grandma':(C(0,.9,.4,.68,.35),'old_caucasian_female','female_elegantsuit01','bob01','shoes04',{'grey':1}),
 'boy':(C(1,.3,.45,.45,.5),'young_caucasian_male','male_casualsuit04','short02','shoes06',{'logo':1,'top':(.93,.68,.16)}),
 'girl':(C(0,.3,.45,.42,.5),'young_caucasian_female','female_casualsuit01','long01','shoes05',{'logo':1,'top':(.62,.42,.72)}),
 'worker':(C(1,.62,.7,.6,.55),'middleage_caucasian_male','male_worksuit01','short03','shoes03',{'vest':1}),
 'teen':(C(1,.47,.55,.38,.55),'young_caucasian_male2','male_casualsuit05','short04','shoes05',{}),
 'suit':(C(1,.68,.5,.62,.6,'a'),'middleage_african_male','male_elegantsuit01','afro01','shoes04',{}),
 'lady':(C(0,.66,.45,.58,.48,'a'),'middleage_african_female','female_casualsuit01','bob01','shoes02',{'logo':1,'top':(.22,.50,.47)}),
}
def tex(d):
    f=[x for x in os.listdir(d) if 'diffuse' in x.lower() or x.endswith('.png')]; f.sort(key=lambda x:('diffuse' not in x.lower(),x)); return Image.open(d+'/'+f[0]).convert('RGBA')
def ao(d,im):
    f=[x for x in os.listdir(d) if x.endswith('_ao.png')]
    if f: a=np.asarray(Image.open(d+'/'+f[0]).convert('L').resize(im.size),float)/255; b=np.asarray(im,float).copy(); b[...,:3]*=(.45+.55*a)[...,None]; im=Image.fromarray(b.clip(0,255).astype('uint8'))
    return im
def plain(im): # העור שמתחת לבגדים הופך לגוון אחיד. נשארים מפורטים רק הפנים וכפות הידיים
    q=np.asarray(im,float).copy(); H_,W_=q.shape[:2]; y1,x1=int(.84*H_),int(.60*W_); md=np.median(q[int(.1*H_):int(.4*H_),int(.1*W_):int(.5*W_),:3],axis=(0,1)); n=np.random.default_rng(1).normal(1,.012,(y1,x1,1)); q[:y1,:x1,:3]=md*n; return Image.fromarray(q.clip(0,255).astype('uint8'))
def build(name):
    body,skin,cloth,hair,shoe,o=P[name]
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
    b=H.create_human(macro_detail_dict=body,scale=.1,feet_on_ground=True)
    rig=H.add_builtin_rig(b,'game_engine')
    part=[]
    def add(kind,d,mh,target):
        r=H.add_mhclo_asset(d+'/'+mh+'.mhclo',b,asset_type=kind,subdiv_levels=0,material_type='MAKESKIN'); part.append((kind,r,target)); return r
    add('Clothes',D+'clothes/'+cloth,cloth,2300); add('Clothes',D+'clothes/'+shoe,shoe,420); add('Hair',D+'hair/'+hair,hair,800); add('Eyes',D+'eyes/low-poly','low-poly',90); add('Eyebrows',D+'eyebrows/eyebrow001','eyebrow001',40)
    if o.get('hat'): add('Clothes',D+'clothes/fedora01','fedora01',260)
    for ob in [b]+[p[1] for p in part]:
        for m in ob.modifiers:
            if m.type in('ARMATURE','SUBSURF'): m.show_viewport=False
    dg=bpy.context.evaluated_depsgraph_get(); bones=[x.name for x in rig.data.bones]; bi={n:i for i,n in enumerate(bones)}
    acc={k:[] for k in('p','n','u','j','w')}
    # מקום כל חלק באטלס: x,y,רוחב,גובה (יחסי, מלמעלה)
    cell={'body':(0,0,.5,.5),'cloth':(.5,0,.5,.5),'shoe':(0,.5,.25,.25),'hair':(.25,.5,.5,.5),'eye':(0,.75,.125,.125),'brow':(.125,.75,.125,.125),'hat':(0,.875,.125,.125)}
    def emit(ob,key,target):
        me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); q=bpy.data.objects.new('q',me); bpy.context.scene.collection.objects.link(q)
        for g in ob.vertex_groups: q.vertex_groups.new(name=g.name)
        bpy.context.view_layer.objects.active=q
        for x in bpy.context.selected_objects: x.select_set(False)
        q.select_set(True)
        t=sum(len(p.vertices)-2 for p in me.polygons)
        if t>target:
            m=q.modifiers.new('d','DECIMATE'); m.ratio=target/t; m.use_collapse_triangulate=True
            if key=='body': # הפנים נשארות מפורטות, הגוף פחות
                g=q.vertex_groups.new(name='keep'); head=q.vertex_groups.get('head')
                idx=[v.index for v in me.vertices if head and any(e.group==head.index and e.weight>.5 for e in v.groups)]
                g.add([v.index for v in me.vertices],.9,'REPLACE'); g.add(idx,.35,'REPLACE'); m.vertex_group='keep'; m.vertex_group_factor=1.2
            bpy.ops.object.modifier_apply(modifier='d')
        me=q.data; me.calc_loop_triangles(); uv=me.uv_layers.active.data; gn={g.index:bi.get(g.name) for g in q.vertex_groups}; M=ob.matrix_world; cx,cy,cw,ch=cell[key]; N=me.corner_normals
        for tr in me.loop_triangles:
            for li,vi in zip(tr.loops,tr.vertices):
                v=me.vertices[vi]; c=M@v.co; n=N[li].vector; u=uv[li].uv
                acc['p'].append((-c.x,c.z,c.y)); acc['n'].append((-n.x,n.z,n.y)); uu=min(max(u.x%1 if u.x not in(0,1) else u.x,.002),.998); vv=min(max(u.y%1 if u.y not in(0,1) else u.y,.002),.998); acc['u'].append((cx+uu*cw,cy+(1-vv)*ch))
                g=sorted([(e.weight,gn[e.group]) for e in v.groups if gn.get(e.group) is not None and e.weight>.01],reverse=True)[:4] or [(1,0)]; s=sum(x[0] for x in g); g+=[(0,0)]*(4-len(g)); acc['j'].append([x[1] for x in g]); acc['w'].append([x[0]/s for x in g])
        return len(me.loop_triangles)
    nt={}
    nt['body']=emit(b,'body',2100)
    keys=['cloth','shoe','hair','eye','brow','hat']
    for (k,ob,t),key in zip(part,keys): nt[key]=emit(ob,key,t)
    A=1024; at=Image.new('RGBA',(A,A),(0,0,0,0))
    def put(im,key,bleed=True):
        x,y,w,h=cell[key]; im=im.resize((int(w*A),int(h*A)),Image.LANCZOS)
        if bleed: # צבע גולש אל מחוץ לחלק, כדי שלא יהיו שוליים כהים
            bg=im.convert('RGBA')
            for r in(2,4,8,16): z=im.filter(ImageFilter.BoxBlur(r)); a=np.asarray(z,float); a=a.copy(); s=a[...,3:]/255; a[...,:3]=np.where(s>.004,a[...,:3]/np.maximum(s,.004)*1,0) if False else a[...,:3]; 
        at.paste(im,(int(x*A),int(y*A)))
    sk=tex(D+'skins/'+skin); sk.putalpha(255); sk=plain(sk); put(sk,'body')
    cd=D+'clothes/'+cloth; c=ao(cd,tex(cd)); a=np.asarray(c,float).copy()
    if o.get('logo'):
        # צובע את כל החולצה בצבע אחר ומוחק את הציור. המכנסיים נמצאים למטה בתמונה ולא נוגעים בהם
        H_,W_=a.shape[:2]; yy,xx=np.mgrid[0:H_,0:W_]; yy=yy/H_; xx=xx/W_; top=(yy<.43)|(xx>.765); lum=a[...,:3].mean(-1); sat=a[...,:3].max(-1)-a[...,:3].min(-1); fab=top&(sat>25)
        L8=Image.fromarray((lum*fab).clip(0,255).astype('uint8')).filter(ImageFilter.BoxBlur(10)); K8=Image.fromarray((fab*255).astype('uint8')).filter(ImageFilter.BoxBlur(10)); sm=np.asarray(L8,float)/np.maximum(np.asarray(K8,float)/255,.05); md=np.median(sm[fab]); rng=np.random.default_rng(3).normal(1,.03,(H_,W_))
        sh=np.clip(sm/md,.55,1.3)*rng
        for i in range(3): a[...,i]=np.where(top,sh*o['top'][i]*200,a[...,i])
    put(Image.fromarray(a.clip(0,255).astype('uint8')),'cloth')
    sd=D+'clothes/'+shoe; put(ao(sd,tex(sd)),'shoe'); h=tex(D+'hair/'+hair)
    if o.get('grey'): q=np.asarray(h,float).copy(); l=q[...,:3].mean(-1,keepdims=True); q[...,:3]=np.clip(l*1.7+70,0,225); h=Image.fromarray(q.astype('uint8'))
    put(h,'hair'); put(tex(D+'eyes/materials') if os.path.isdir(D+'eyes/materials') and any('brown' in f for f in os.listdir(D+'eyes/materials')) and False else Image.open(D+'eyes/materials/brown_eye.png').convert('RGBA'),'eye'); put(tex(D+'eyebrows/eyebrow001'),'brow')
    if o.get('hat'): put(tex(D+'clothes/fedora01'),'hat')
    at.save(OUT+name+'.png')
    R=[]
    for x in rig.data.bones: m=x.matrix_local; hd=rig.matrix_world@x.head_local; R.append([x.name,bi[x.parent.name] if x.parent else -1,round(-hd.x,4),round(hd.z,4),round(hd.y,4)])
    np.savez(OUT+name+'.npz',**{k:np.array(v,dtype='f4') for k,v in acc.items()}); json.dump({'bones':R,'tris':nt,'h':float(max(p[1] for p in acc['p']))},open(OUT+name+'.json','w')); print('OK',name,nt,sum(nt.values()),max(p[1] for p in acc['p']),flush=True)
for n in sys.argv[1:] or P: build(n)
