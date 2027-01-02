// בודק את הולכי הרגל: כמה פעמים נותנים זכות קדימה, אם זה הוגן, ואם מישהו נדרס, מרחף, עומד בכביש או מחכה בלי סוף.
// node tools/cities/people-check.cjs [--t 400] [--mode stop,late,run] route route ...
// stop = נהג הבדיקה עוצר כשרואים הולך רגל. late = נהג שמגיב שנייה אחרי שרואים שצריך לעצור, ובולם הכי מאוחר שאפשר ב-5 מ' לשנייה בריבוע. run = נהג שמתעלם מהם
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');const A=process.argv.slice(2),opt=(k,d)=>{const i=A.indexOf('--'+k);return i<0?d:A.splice(i,2)[1]},MAX=+opt('t',400),modes=opt('mode','stop,late,run').split(','),root=opt('root',path.join(__dirname,'../../app')),ty={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json'};let fail=0;
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':ty[path.extname(f)]||'application/octet-stream'});r.end(b)})}).listen(0,async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const id of A)for(const mode of modes){const p=await b.newPage({bypassCSP:true,viewport:{width:200,height:120}});p.on('pageerror',e=>{fail++;console.log(id,'ERR',e.message)});await p.addInitScript(()=>localStorage.setItem('testi-gfx2','1'));try{await p.goto(`http://localhost:${srv.address().port}/cities/?r=${id}&bot&go`);await p.waitForFunction('window.__d&&__d.st',null,{timeout:120000});
const r=await p.evaluate(async({MAX,mode})=>{const D=__d,st=D.st,C={},X=[],mem=new Map(),hit=(k,q,x='')=>{C[k]=(C[k]||0)+1;if(X.filter(t=>t.startsWith(k+'@')).length<4)X.push(k+'@'+st.t.toFixed(0)+'s ego'+st.s.toFixed(0)+' v'+st.v.toFixed(1)+' ped'+q.x.toFixed(0)+','+q.z.toFixed(0)+(q.w?' s'+q.w.s.toFixed(0)+' d'+q.d.toFixed(1):' side')+' '+x)};
 const {roadAt}=await import(new URL('js/rules.js',location.href).href),road=roadAt(D.WD),peds=new Set(D.peds);
 const inBox=(q,x,z,h,L,W)=>{const dx=q.x-x,dz=q.z-z;return Math.abs(dx*Math.sin(h)-dz*Math.cos(h))<L&&Math.abs(dx*Math.cos(h)+dz*Math.sin(h))<W};
 const dt=1/30,near=new Map(),yields=new Set(),crossed=new Set(),ran=new Set();let y=0,stepIn=0,tight=1e9,sideN=0,still=0,longest=0,brakeAt=null;
 while(!st.done&&st.t<MAX){const live=D.peds.filter(q=>q.on);if(mode!=='stop')for(const q of live)q.on=false;D.drv();if(mode!=='stop')for(const q of live)q.on=true;
  if(mode==='late'){const c=live.filter(q=>D.due(q)&&q.w.s-st.s>1&&q.w.s-st.s<48).sort((a,b)=>a.w.s-b.w.s)[0];if(c){brakeAt??=st.t+1;if(st.t>=brakeAt&&st.v*st.v/10+st.v*.25>=c.w.s-st.s-6.5){D.C.inp.gas=0;D.C.inp.brake=5/6.5}}else brakeAt=null}
  const v0=st.v,s0=st.s,e0=st.errs.length;D.step(dt);if(mode!=='run')for(const e of st.errs.slice(e0))if(e.k==='pd'){const q=live.filter(q=>q.w.s>st.s-3).sort((a,b)=>a.w.s-b.w.s)[0]||live[0];hit('unfair',q,'dist '+(q.w.s-st.s).toFixed(1)+' st'+q.st+' dir'+q.dir+' wt'+q.wt.toFixed(1)+' '+(q.ig?'ignored':''))}if(++y%900===0)await new Promise(r=>setTimeout(r));
  for(const q of D.walk){let m=mem.get(q);if(!q.on){mem.delete(q);continue}if(!m||m.w!==(q.w||q.c)){m={w:q.w||q.c,st:0,wait:0,x:q.x,z:q.z};mem.set(q,m)}const own=peds.has(q),d=own?q.w.s-st.s:0;
   if(q.st===2&&m.st===1){if(own){stepIn++;if(!q.w.l&&d>2&&q.i===0){const room=q.w.s-s0-3.7-(v0+v0*v0/10);tight=Math.min(tight,room);if(room<0)hit('noTime',q,'dist '+d.toFixed(1)+' short '+(-room).toFixed(1))}}else sideN++}
   if(Math.hypot(q.x-m.x,q.z-m.z)>.35)hit('jump',q,Math.hypot(q.x-m.x,q.z-m.z).toFixed(1));
   if(own&&!q.w.l&&q.st===2){crossed.add(q.w);if(st.v<3&&d>0&&d<16&&D.due(q))yields.add(q.w)}
   if(own&&!q.w.l&&D.inWay(q)&&d>-1&&d<1.5&&st.v>1)ran.add(q.w);
   if(q.st!==2&&road(q.x,q.z,own?D.route.p[Math.round(q.w.s)*3+2]:0,null,0)){m.r=(m.r||0)+dt;if(m.r>1&&!m.rr){m.rr=1;hit('inRoad',q,'st'+q.st)}}
   for(const c of D.cars)if(c.on&&Math.abs(c.x-q.x)+Math.abs(c.z-q.z)<8&&inBox(q,c.x,c.z,c.hd,2.2,1.05)){if(m.car!==c){m.car=c;hit(c.v>.5?'carHits':'thruCar',q,'v'+c.v.toFixed(1)+' st'+q.st)}}
   if(inBox(q,D.ego.x,D.ego.z,D.ego.hd,2.2,1)&&!m.ego){m.ego=1;hit(st.v>.5?'egoHits':'thruEgo',q,'st'+q.st)}
   m.wait=q.st===1&&own&&!q.w.l&&st.v<.3&&d>0&&d<14?m.wait+dt:0;longest=Math.max(longest,m.wait);if(m.wait>20&&!m.f){m.f=1;hit('forever',q)}
   const gy=q.m.position.y-(D.HT.on?D.HT.f(q.x,q.z):0)-(own?D.route.p[Math.round(q.w.s)*3+2]:0);if(Math.abs(gy-.1)>.25&&!m.y){m.y=1;hit('float',q,gy.toFixed(2))}
   m.st=q.st;m.x=q.x;m.z=q.z}
  if(st.still>25&&D.peds.some(q=>q.on&&D.due(q)&&q.w.s>st.s&&q.w.s-st.s<14)){if(!still++)hit('egoStuck',D.peds.find(q=>q.on&&D.due(q)))}else still=0}
 const pd=st.errs.filter(e=>e.k==='pd').length;return{mode,t:Math.round(st.t),s:Math.round(st.s),cw:D.route.ev.filter(e=>e.t==='cw'&&!e.sig).length,crossed:crossed.size,yields:yields.size,per15:+(yields.size/st.s*1500).toFixed(2),pd,ran:ran.size,stepIn,side:sideN,tight:+tight.toFixed(1),wait:+longest.toFixed(1),C,X,errs:st.errs.map(e=>e.k).join(' ')}},{MAX,mode});
const bad=Object.keys(r.C).some(k=>mode!=='run'||k!=='egoHits')||mode!=='run'&&r.pd||mode==='run'&&r.ran>r.pd;if(bad)fail++;console.log(bad?'FAIL':'ok  ',id,JSON.stringify({...r,X:undefined}));for(const x of r.X)console.log('      ',x)}catch(e){fail++;console.log(id,'FAIL',e.message.slice(0,300))}await p.close()}
await b.close();srv.close();process.exit(fail?1:0)});
