# חותך מהקובץ הארצי אזור סביב נקודה, בפורמט של Overpass (out body geom). שימוש: ext.py out.json id:lat:lon:radius_m ...
import osmium,json,sys,math,os
A=[]
for a in sys.argv[2:]:
    i,la,lo,r=a.split(':'); la,lo,r=float(la),float(lo),float(r); d=r/110900; A.append((i,la-d,la+d,lo-d/math.cos(math.radians(la)),lo+d/math.cos(math.radians(la))))
KEEP=('highway','building','landuse','leisure','natural','railway','amenity','shop','office','craft','brand','barrier','man_made','tourism','power')
out={a[0]:[] for a in A}
def zone(la,lo): return [a[0] for a in A if a[1]<la<a[2] and a[3]<lo<a[4]]
class H(osmium.SimpleHandler):
    def node(s,n):
        if not n.tags: return
        t={k.k:k.v for k in n.tags}
        if not any(k in t for k in KEEP): return
        z=zone(n.location.lat,n.location.lon)
        for i in z: out[i].append({'type':'node','id':n.id,'lat':n.location.lat,'lon':n.location.lon,'tags':t})
    def way(s,w):
        t={k.k:k.v for k in w.tags}
        if not any(k in t for k in KEEP): return
        try: g=[{'lat':n.location.lat,'lon':n.location.lon} for n in w.nodes]
        except Exception: return
        z=set(zone(g[0]['lat'],g[0]['lon']))|set(zone(g[-1]['lat'],g[-1]['lon']))|set(zone(g[len(g)//2]['lat'],g[len(g)//2]['lon']))
        for i in z: out[i].append({'type':'way','id':w.id,'nodes':[n.ref for n in w.nodes],'geometry':g,'tags':t})
    def relation(s,r):
        if r.tags.get('type')!='restriction': return
        e={'type':'relation','id':r.id,'tags':{k.k:k.v for k in r.tags},'members':[{'type':{'n':'node','w':'way','r':'relation'}[m.type],'ref':m.ref,'role':m.role} for m in r.members]}
        for i in out: out[i].append(e)
H().apply_file(os.environ.get('PBF','il.osm.pbf'),locations=True)
os.makedirs(sys.argv[1],exist_ok=True)
for i,e in out.items():
    W={x['id'] for x in e if x['type']=='way'}; e=[x for x in e if x['type']!='relation' or any(m['ref'] in W for m in x['members'])]
    json.dump({'elements':e},open(f'{sys.argv[1]}/{i}.json','w'),ensure_ascii=False); print(i,len(e),sum('building' in x.get('tags',{}) for x in e))
