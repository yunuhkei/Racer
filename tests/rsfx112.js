// Batch 112 sounds and music. A spy on sfxPlay records what plays.
// SOUNDS: the 29 new recorded effects decode; a drift brings up the tyre-squeal loop (and the synthesised hiss drops back) with a chirp as it starts;
// nitro kicks (nitro + whoosh) and runs a rocket-burn loop; a wall hit crashes, a pole clangs, a pillar crunches concrete, a bank thuds;
// a real drive into a building makes a hit sound; smashing through a building plays crash + concrete + glass + rubble; a takedown crashes out there; the jingles run.
// MUSIC: 14 tracks in three moods (race / chase / free); the mood follows events and the police; a held change of mood fades into a track of the new mood;
// served over http (as the artifact is) the track is fetched into a blob: URL and loads (an mp3 with a real duration).
// usage: RFILE=... node tests/rsfx112.js
const path=require('path'),http=require('http'),fs=require('fs');let chromium;try{({chromium}=require('playwright'))}catch(e){({chromium}=require('/opt/node22/lib/node_modules/playwright'))}
const FILE=process.env.RFILE||path.resolve(__dirname,'..','Racer_Prototype.html');
(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:{width:640,height:360}});await ctx.addInitScript('window.__keepBuf=1;window.__shot=1;window.__testK1=1');
  const page=await ctx.newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()=='error'&&!/GL Driver|GPU stall|swiftshader|Failed to load resource|NotSupportedError|no supported source/i.test(m.text()))errs.push(m.text())});
  await page.goto('file://'+FILE+'?go=1&scale=.4&fixed=1&env=day');
  await page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
  const A=await page.evaluate(async()=>{audioStart();for(let i=0;i<100&&!SFX.fx;i++)await new Promise(r=>setTimeout(r,100));
    window.__log=[];const orig=sfxPlay;window.sfxPlay=function(n,v,r,p,d){__log.push({n,v,r,p,d});return orig(n,v,r,p,d)};
    return {bufs:Object.keys(SFX.buf).sort(),squeal:!!SFX.L.squeal,boost:!!SFX.L.boost,ready:SFX.ready}});
  const want=['crashA','crashB','crashC','crashD','crashE','crashF','hitA','hitB','hitC','hitD','hitE','glassA','glassB','thud1','thud2','scr1','scr2','scr3','clangA','clangB','clangC','rubble','scrapfall','concrete','chirp','squeal','nitro','boost','whoosh'];
  const miss=want.filter(n=>!A.bufs.includes(n));
  ok(!miss.length,'all 29 new effects decode'+(miss.length?' (missing '+miss.join(' ')+')':''));
  ok(A.squeal&&A.boost&&!A.ready,'the squeal and nitro loops run; the engine is still the synthesised one');
  const R=await page.evaluate(async()=>{const {C,UI,ROADS,TR}=RACER;const out={};const names=()=>{const l=__log.map(q=>q.n);__log.length=0;return l};const wait=ms=>new Promise(r=>setTimeout(r,ms));
    UI.paused=true;const AUo=audioUpdate;window.audioUpdate=()=>{};const au=()=>{UI.paused=false;AUo();UI.paused=true};
    const r=ROADS.find(q=>q.id=='ring'),i=Math.round(r.n*.3),a=Math.atan2(r.X[i+1]-r.X[i],-(r.Z[i+1]-r.Z[i]));
    TR.max=0;TR.cars.forEach(c=>c.alive=0);TR.nAlive=0;COP.spawnT=99;
    RACER.carPlace(r.X[i],r.Z[i],a,r.Y[i]+.4);for(let k=0;k<30;k++)RACER.worldStep(1/120);
    const hold=f=>{f();au()};
    /* drifting */
    names();for(let k=0;k<12;k++){hold(()=>{C.grounded=1;C.speed=25;C.drift=.85;C.dActive=1;C.slip=.4});await wait(40)}
    out.squealG=SFX.L.squeal.g.gain.value;out.tireG=AU.tireG.gain.value;out.chirp=names().filter(n=>n=='chirp').length;
    for(let k=0;k<12;k++){hold(()=>{C.grounded=1;C.speed=25;C.drift=0;C.dActive=0;C.slip=0});await wait(40)}
    out.squealOff=SFX.L.squeal.g.gain.value;
    /* nitro */
    names();for(let k=0;k<10;k++){hold(()=>{C.boosting=1;C.speed=50});await wait(40)}
    const nb=names();out.nitro=nb.filter(n=>n=='nitro').length;out.whoosh=nb.filter(n=>n=='whoosh').length;out.boostG=SFX.L.boost.g.gain.value;
    for(let k=0;k<20;k++){hold(()=>{C.boosting=0});await wait(40)}out.boostOff=SFX.L.boost.g.gain.value;
    /* impacts of each kind (recorded the way carStep records them) */
    const hit=async(kind,src,vn)=>{SFX.impT=-9;C.shield=0;IMP.nk=kind;impactAdd(src,vn,0,0,C.x,C.z,1,0);au();const l=names();await wait(200);return l};
    out.wall=await hit(0,0,25);out.pole=await hit(1,0,20);out.pillar=await hit(2,0,20);out.bank=await hit(0,1,12);out.soft=await hit(0,0,1.5);
    /* a scrape: the same wall hit every frame for half a second makes one sound, not sixty */
    SFX.impT=-9;let n=0;const t0=AU.ctx.currentTime;for(let k=0;k<30;k++){IMP.nk=0;impactAdd(0,8,0,0,C.x,C.z,1,0);au();n+=names().length;await wait(16)}out.scrapeN=n;out.scrapeS=AU.ctx.currentTime-t0;
    /* a real drive into a small building, 20 m/s straight at it */
    let real=null;
    for(const j of WRECK.I){const top=QH.CO[j*7+6];if(top-WRECK.D[j]>12)continue;const ox=QH.CO[j*7],oz=QH.CO[j*7+1],hx=QH.CO[j*7+2],cs=QH.CO[j*7+4],sn=QH.CO[j*7+5];
      const px=ox+cs*(hx+9),pz=oz+sn*(hx+9);if(Math.abs(terrainH(px,pz)-WRECK.D[j])>1)continue;
      const yaw=Math.atan2(-cs,sn);RACER.carPlace(px,pz,yaw,terrainH(px,pz)+.5);C.shield=0;names();const n0=IMP.n;
      for(let k=0;k<150;k++){C.vx=-cs*20;C.vz=-sn*20;RACER.worldStep(1/120);if(k%6==0){au();await wait(2)}if(IMP.n>n0)break}
      au();await wait(30);const l=names();if(IMP.n>n0){real={j,l,vn:IMP.last.vn,kind:IMP.last.kind};break}}
    out.real=real;
    /* smashing through a building */
    const j=WRECK.I.find(q=>QH.CO[q*7+6]-WRECK.D[q]<12&&!wreckDown(q));names();SFX.impT=-9;out.punch=wreckHit(j,110,110);await wait(50);out.punchL=names();
    /* a takedown out there, and the jingles */
    sfxTakedown({x:C.x+20,z:C.z});out.td=names();let je=0;try{sfxJingle(true);sfxJingle(false);sfxPsst(1)}catch(e){je=e.message}out.jingleErr=je;
    window.audioUpdate=AUo;
    /* music: moods */
    const ev0=EV.run,h0=COP.heat;out.moods=[];out.moods.push(musMood());COP.heat=2;out.moods.push(musMood());COP.heat=0;EV.run={ev:{type:'race'}};out.moods.push(musMood());EV.run={ev:{type:'escape'}};out.moods.push(musMood());EV.run=ev0;COP.heat=h0;
    out.list=MUSL.map(m=>m[1]).join(',');
    /* a held chase fades into a chase track */
    out.mood0=MUS.mood;out.src0=MUS.el&&MUS.el.src;let t=1000;MUS.lt=t;COP.heat=2;for(let k=0;k<80;k++){t+=.05;musUpdate(t,false)}COP.heat=0;
    out.mood1=MUS.mood;out.src1=MUS.el&&MUS.el.src;out.fade1=MUS.fade;
    for(let k=0;k<200;k++){t+=.05;musUpdate(t,false)}out.mood2=MUS.mood;out.src2=MUS.el&&MUS.el.src;
    return out});
  const L=x=>x.join(' ');
  console.log('     '+JSON.stringify({squealG:R.squealG,tireG:R.tireG,chirp:R.chirp,squealOff:R.squealOff,nitro:R.nitro,boostG:R.boostG,boostOff:R.boostOff,scrapeN:R.scrapeN,moods:R.moods}));
  ok(R.squealG>0.3&&R.tireG<0.06&&R.chirp==1&&R.squealOff<0.05,'a drift: the squeal loop comes up ('+R.squealG.toFixed(2)+'), the synthesised hiss drops back, one chirp as it starts; silent after');
  ok(R.nitro==1&&R.whoosh>=1&&R.boostG>0.2&&R.boostOff<0.05,'nitro: a kick and a whoosh, the burn loop while it lasts ('+R.boostG.toFixed(2)+'), gone after');
  ok(R.wall.some(n=>/^crash/.test(n)),'a wall at 25 m/s (56 mph) crashes: '+L(R.wall));
  ok(R.pole.some(n=>/^clang/.test(n)),'a pole clangs: '+L(R.pole));
  ok(R.pillar.includes('concrete'),'a pillar crunches concrete: '+L(R.pillar));
  ok(R.bank.some(n=>/^thud/.test(n)),'a bank thuds: '+L(R.bank));
  ok(R.soft.length==0,'a 1.5 m/s nudge is silent');
  ok(R.scrapeN<=Math.ceil(R.scrapeS/0.4)+1,'a scrape along a wall, hit every frame for '+R.scrapeS.toFixed(2)+' s: '+R.scrapeN+' sounds (one per 0.4 s), not one a frame');
  ok(R.real&&R.real.l.some(n=>/^(crash|hit|thud|clang)/.test(n)),'driving into a building at 45 mph makes a hit sound: '+(R.real?L(R.real.l)+' (vn '+R.real.vn.toFixed(1)+', kind '+R.real.kind+')':'no hit'));
  ok(R.punch===2&&['concrete','rubble'].every(n=>R.punchL.includes(n))&&R.punchL.some(n=>/^crash/.test(n))&&R.punchL.some(n=>/^glass/.test(n)),'smashing through a building: '+L(R.punchL));
  ok(R.td.some(n=>/^crash/.test(n)),'a takedown crashes out there: '+L(R.td));
  ok(!R.jingleErr,'the win and lose jingles and the nitro hiss play without errors');
  ok(R.list.split(',').length==14&&['race','chase','free'].every(m=>R.list.split(',').filter(q=>q==m).length>=4),'14 tracks: '+R.list);
  ok(R.moods.join()=='free,chase,race,chase','the mood: free, chase with the police after you, race in an event, chase in an escape');
  const mood=s=>{const m=/(m\d+)\.mp3/.exec(s||'');const e=m&&R.list.split(',')[['m1','m5','m6','m7','m8','m9','m10','m11','m12','m2','m3','m4','m13','m14'].indexOf(m[1])];return e};
  ok(R.mood0=='free'&&mood(R.src0)=='free','it starts with a free-roam track: '+(R.src0||'').split('/').pop());
  ok(R.mood1=='chase'&&mood(R.src1)=='chase','four seconds of being chased fade into a chase track: '+(R.src1||'').split('/').pop());
  ok(R.mood2=='free'&&mood(R.src2)=='free','and calm again, back to free roam: '+(R.src2||'').split('/').pop());
  /* over http, as the artifact serves it: fetched into a blob and loaded */
  const root=path.dirname(FILE);
  const srv=http.createServer((q,s)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);s.end();return}
    s.writeHead(200,{'Content-Type':f.endsWith('.mp3')?'audio/mpeg':f.endsWith('.html')?'text/html':'application/octet-stream'});fs.createReadStream(f).pipe(s)}).listen(0);
  const port=srv.address().port;const p2=await ctx.newPage();p2.on('pageerror',e=>errs.push(e.message));
  await p2.goto('http://127.0.0.1:'+port+'/'+path.basename(FILE)+'?go=1&scale=.4&fixed=1&env=day');
  await p2.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  const H=await p2.evaluate(async()=>{audioStart();for(let i=0;i<100&&!(MUS.el&&MUS.el.src);i++)await new Promise(r=>setTimeout(r,100));
    for(let i=0;i<100&&!(MUS.el.duration>0);i++)await new Promise(r=>setTimeout(r,100));return {src:MUS.el.src,dur:MUS.el.duration,err:MUS.el.error&&MUS.el.error.code,cache:Object.keys(MUS.cache).length}});
  srv.close();
  ok(/^blob:/.test(H.src)&&H.dur>30&&!H.err,'over http the track is fetched into a blob and loads ('+(H.dur||0).toFixed(0)+' s)');
  ok(errs.length==0,'no page errors '+errs.slice(0,3).join(' | '));
  await browser.close();process.exit(bad?1:0)})();
