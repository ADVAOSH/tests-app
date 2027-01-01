// בודק כל פנייה במסלול כמו שאנשים נוהגים: מי שמסובב מאוחר, רק מאותת, עוצר באדום או לא עושה כלום. הרצה: node tools/cities/turn-check.cjs krayot bay haim
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');const root=process.argv[2],ty={'.js':'text/javascript','.css':'text/css','.html':'text/html'};const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':ty[path.extname(f)]||'application/octet-stream'});r.end(b)})}).listen(0,async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const rid of process.argv.slice(3)){const p=await b.newPage({bypassCSP:true,viewport:{width:200,height:100}});p.on('pageerror',e=>console.log('ERR',e.message));await p.goto(`http://localhost:${srv.address().port}/cities/?r=${rid}&manual&bot&go`);await p.waitForFunction('window.__d&&__d.st.run',null,{timeout:90000});
const r=await p.evaluate(ONLY=>{window.__manual=1;const D=__d,st=D.st,I=D.inp,out={},bad=[];const R=D.route,L=R.ev.filter(e=>e.t==='light');
const styles={early:'press right after the instruction',late:'signal, stop at red, press only when moving on green',signal:'signal only',never:'does nothing',standing:'press while standing at the light',nosig:'press 10 m before, no signal',hold:'holds the wheel from 20 m before until through',twice:'press early and again at the junction'};
const only=ONLY;for(const k in styles){if(only&&!only.includes(k))continue;let ok=0,res=0,n=0,stuck=0,ends=0,maxr=0;for(const m0 of R.man){if(m0.t!=='L'&&m0.t!=='R')continue;n++;const dir=m0.t==='L'?-1:1;
 // place
 st.done=false;st.ending=0;st.run=true;st.miss=null;st.iv=null;st.ref=null;st.flags={};st.errs.length=0;st.off=st.offW=0;st.opp=false;st.v=8;st.steer=0;st.ik='';if(D.man)for(const m of D.man)m.arm=m.j=m.shown=m.nt=m.auto=0;
 const pv=R.man.findLast(q=>q.t!=='S'&&q.s0<m0.s0-1),vn=D.cars.filter(c=>c.fix).map(c=>c.fix);let s=Math.max(6,m0.s0-120,pv?pv.s1+3:0);/* לא מתחילים באמצע פנייה קודמת או צמוד לרכב שעומד */const va=vn.find(v=>v>s-9&&v<m0.s0);if(va)s=Math.min(va+12,m0.s0-22);const lt=L.find(l=>l.s>s-6&&l.s<s+9&&l.s<m0.s0-25);if(lt)s=lt.s+10;st.s=s;const w=D.world(s,0),nl=()=>{let g=R.segs[0];for(const q of R.segs){if(q.s>st.s)break;g=q}return g.n};st.li=m0.t==='L'?nl()-1:0;const w2=D.world(s,st.li*3.2);[D.ego.x,D.ego.y,D.ego.z,D.ego.hd]=w2;st.lat=st.li*3.2;for(const c of D.cars)c.on=false,c.m.visible=false;
 let t=0,rs=0,ps=st.s,pr=0,pressed=0,li=L.find(l=>l.s>m0.s0-30&&l.s<m0.s1+12),stopped=false,done=false;while(t<150&&!st.done){D.drv();I.stL=I.stR=0;const d=m0.s0-st.s,go=()=>{I[dir<0?'stL':'stR']=1};if(k!=='never'&&k!=='nosig'){if(d<45&&d>-3&&I.sig!==dir)D.C.signal(dir)}else if(I.sig)D.C.signal(I.sig);
  const ld=li?li.s-st.s:d;if(st.v<.3&&ld<12)stopped=true;
  if(k==='early'||k==='twice'){if(d<100&&pressed<.35){go();pressed+=1/30}}
  if(k==='twice'&&d<8&&pr<.35){go();pr+=1/30}
  if(k==='late'&&(li?ld<3.2:d<9)&&st.v>.4&&pressed<.5){go();pressed+=1/30}
  if(k==='standing'&&(st.v<.3&&ld<12||!li&&d<15)&&pressed<.4){go();pressed+=1/30}
  if(k==='nosig'&&d<10&&pressed<.4){go();pressed+=1/30}
  if(k==='hold'&&d<20&&st.s<m0.s1)go();
  if(st.lock&&st.lock.gas&&st.lock.t>1.5)I.gas=0;/* עוזב את הגז אחרי שהמורה בלם */D.step(1/30);t+=1/30;if(st.s<ps-15){rs++;pressed=pr=0}ps=st.s;if(st.s>m0.s1+8&&!st.miss){done=true;break}}
 if(st.done)ends++;if(done)ok++;res+=rs;maxr=Math.max(maxr,rs);if(rs||!done)bad.push(k+' '+m0.t+Math.round(m0.s0)+(li?' light':'')+' resets '+rs+(done?'':' NOT DONE')+(st.done?' ended '+st.errs.filter(e=>e.sev==='x').map(e=>e.txt):''))}
 out[k]=ok+'/'+n+' resets '+res+' ended '+ends}return{out,bad}},process.env.STYLES||'');console.log(rid,JSON.stringify(r.out,null,0),'\n  '+r.bad.filter(x=>/light/.test(x)||process.env.ALL).join('\n  '));await p.close()}await b.close();srv.close()})
