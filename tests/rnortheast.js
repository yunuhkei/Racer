// Batch 150: the north-east is no longer empty: Point Arena, a coast town on the plateau east of the canyon road, its two roads to the canyon road, a garage, two tokens (one an
// easter egg), and a race, a time trial and a takedown round its loop. A bot drives the time trial to the finish. (Frame cost: tests/rbudget.js.)
// usage: node racer/tests/rnortheast.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:480,h:270,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  const fl=require('fs').readFileSync(__dirname+'/revents.js','utf8').match(/window\.follow=[\s\S]*?IN\.brk=C\.speed>vt\+3\?1:0\}/)[0];
  const A=await T.ev(()=>{const R=RACER.ROADS,P=PLACES.find(p=>p.name=='Point Arena'),streets=R.filter(r=>/^pta/.test(r.id)).length,links=R.filter(r=>/^pa[12]$/.test(r.id)).map(r=>r.id+' '+Math.round(r.len)+' m');
    const ev=EV.list.filter(e=>/_arena$/.test(e.id)).map(e=>e.id+' '+(e.len/1609.34).toFixed(1)+' mi'),tok=TOKENS.list.filter(t=>t.town=='Point Arena'),safe=SAFEHOUSES.some(s=>s.id=='arena');
    /* nothing of the town in the sea, the town on level ground */
    let sea=0,hmin=1e9,hmax=-1e9;for(const r of R)if(/^pta/.test(r.id))for(let i=0;i<r.n;i+=3){if(coastD(r.X[i],r.Z[i])<25)sea++;hmin=Math.min(hmin,r.Y[i]);hmax=Math.max(hmax,r.Y[i])}
    return{P:!!P,streets,links,ev,tok:tok.length,egg:tok.some(t=>t.egg),safe,sea,rise:+(hmax-hmin).toFixed(1)}});
  ok(A.P&&A.streets>=3&&A.links.length==2&&A.sea==0&&A.rise<12,'Point Arena: '+A.streets+' streets ('+A.sea+' samples near the sea), '+A.rise+' m from its lowest street to its highest, joined by '+A.links.join(', '));
  ok(A.ev.length==3&&A.tok>=2&&A.egg&&A.safe,'things to do: '+A.ev.join(', ')+'; '+A.tok+' tokens (one an easter egg); a garage');
  const C3=await T.ev((fl)=>{const {C,UI,IN}=RACER;UI.paused=true;IN.assist=true;COP.on=false;eval(fl);const ev=EV.list.find(e=>e.id=='t_arena');evStart(ev);const Rt=ev.R;window.__fi=0;let cpMax=0;
    for(let s=0;s<120*420&&EV.run;s++){if(EV.run.t>=0)follow(Rt,46);if(!(s%60))for(const c of TR.cars)if(c.alive&&Math.hypot(c.x-C.x,c.z-C.z)<120)trKill(c,0);RACER.worldStep(1/120);if(EV.run)cpMax=Math.max(cpMax,EV.run.cp)}
    IN.thr=IN.brk=0;return{card:EV.card&&EV.card.title,cpMax,n:ev.cps.length,t:(EV.rec[ev.id]||{}).t}},fl);
  ok(C3.card=='FINISHED','a bot drives the Arena Cliffs trial through '+C3.cpMax+' of '+C3.n+' checkpoints to the finish in '+(C3.t||0).toFixed(1)+' s');
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
