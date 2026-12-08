// Buildings (batch 111): only a bad crash brings one down (a house needs ~72 mph nearly head-on; 55 mph or a glancing 80 mph hit leaves it standing),
// and a broken building stands up again 40 s later once you are away from it and not looking at it.
// usage: RFILE=... node tests/rwreck.js
const L=require('./rlib.js');
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:240,h:160,mobile:false,traffic:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
  const o=await T.ev(()=>{const {C,UI,R}=RACER;UI.paused=true;const out={};
    const j=WRECK.I.find(q=>QH.CO[q*7+6]-WRECK.D[q]<10),k=WRECK.I.find(q=>QH.CO[q*7+6]-WRECK.D[q]>28&&Math.hypot(QH.CO[q*7]-QH.CO[j*7],QH.CO[q*7+1]-QH.CO[j*7+1])>400);
    out.h=[+(QH.CO[j*7+6]-WRECK.D[j]).toFixed(1),+(QH.CO[k*7+6]-WRECK.D[k]).toFixed(1)];
    out.house55=wreckHit(j,24.6,24.6);out.houseGlance80=wreckHit(j,18,35.8);out.house75=wreckHit(j,33.5,33.5);
    out.block75=wreckHit(k,33.5,33.5);out.block100=wreckHit(k,44.7,44.7);
    out.down=WRECK.S.filter(s=>s).length;
    /* stay close and look at it: it stays down */
    const s0=WRECK.S.find(s=>s&&s.j===j),put=(d,look)=>{const x=s0.x+d,z=s0.z;RACER.carPlace(x,z,look?-Math.PI/2:Math.PI/2,terrainH(x,z)+.5)};
    put(40,true);R.time+=45;wreckUpdate();out.near=!!WRECK.S.find(s=>s&&s.j===j);
    put(150,true);R.time+=1;wreckUpdate();out.farLooking=!!WRECK.S.find(s=>s&&s.j===j);
    put(150,false);R.time+=1;wreckUpdate();out.farAway=!!WRECK.S.find(s=>s&&s.j===j);out.pieces=WRECK.P.filter(P=>WRECK.S[P.s]==null).length;
    out.again=wreckHit(j,33.5,33.5);
    return out});
  console.log(JSON.stringify(o));
  ok(!o.house55,'a house ('+o.h[0]+' m) hit at 55 mph stays standing');
  ok(!o.houseGlance80,'a house hit at 80 mph at a glancing angle stays standing');
  ok(o.house75,'a house hit head-on at 75 mph comes down');
  ok(!o.block75&&o.block100,'a '+o.h[1]+' m block needs more: 75 mph leaves it, 100 mph brings it down');
  ok(o.near&&o.farLooking,'it stays down while you are near (40 m) or looking at it, even after 40 s');
  ok(!o.farAway&&o.pieces==0,'40 s later, 150 m away and looking away, it stands up again (rubble gone)');
  ok(o.again,'and it can be knocked down again');
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
