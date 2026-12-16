// (batch 166) REAL PHYS buildings: damage where you hit. A house hit at 40 mph cracks but stands, at 60 mph it gets a hole and still stands, the hits add up until it comes
// down; a single hit at 120 mph brings one down at once; the rubble of a broken building is loose: the car drives into it, pushing the heap and the pieces aside and losing
// some speed, with no wall crash. With the switch off a 40 mph hit leaves no marks (the old buildings).
// usage: RFILE=... node tests/rbuild.js
const L=require('./rlib.js');
(async()=>{
  let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
  const run=async np=>{
    const T=await L.launch({q:'go=1&scale=.3&fixed=1&np='+np,w:240,h:160,mobile:false,traffic:false});
    await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
    const o=await T.ev(()=>{const {C,UI,IN,R}=RACER;UI.paused=true;IN.assist=false;IN.lane=false;CC.enabled=false;const out={on:VEH.on,hits:[]};
      const cand=WRECK.I.filter(q=>{const h=QH.CO[q*7+6]-WRECK.D[q];return h>5&&h<14});
      /* a house with a clear, level run-up of 40 m in front of a wall */
      const pick=(skip)=>{for(const j of cand){if(wreckDown(j)||skip.includes(j))continue;const b=_wb(j);
        for(const [ux,uz,hd] of [[b[4],b[5],b[2]],[-b[4],-b[5],b[2]],[-b[5],b[4],b[3]],[b[5],-b[4],b[3]]]){
          let clear=true;const gy=WRECK.D[j];for(let d=hd+1.6;d<hd+42&&clear;d+=1.5){const x=b[0]+ux*d,z=b[1]+uz*d;if(trStatic(x,z,1.1,terrainH(x,z)+.5)||Math.abs(terrainH(x,z)-gy)>1.2)clear=false}
          if(clear)return {j,b,ux,uz,hd}}}return null};
      const drive=(H,v,run,secs,thr)=>{const {b,ux,uz,hd}=H,x0=b[0]+ux*(hd+run),z0=b[1]+uz*(hd+run),yaw=Math.atan2(-ux,uz);
        RACER.carPlace(x0,z0,yaw,terrainH(x0,z0)+.4);C.vx=-ux*v;C.vz=-uz*v;C.shield=0;dmgReset();
        let vMin=1e9,deep=-1e9,cc=0;const hp0=dmgHp();
        for(let s=0;s<120*secs;s++){if(thr){IN.thr=1;IN.brk=0;IN.steer=0}RACER.worldStep(1/120);R.time+=1/120;if(s&1)wreckUpdate();const sp=Math.hypot(C.vx,C.vz),al=-((C.x-b[0])*ux+(C.z-b[1])*uz);deep=Math.max(deep,al);if(CC.on)cc=1;if(al>-hd-6)vMin=Math.min(vMin,sp)}
        return {down:wreckDown(H.j),marks:WRECK.Dm.filter(r=>r.j===H.j).length,hole:+(WRECK.Dm.filter(r=>r.j===H.j).reduce((a,r)=>Math.max(a,r.hole),0)).toFixed(2),
          pieces:WRECK.P.filter(P=>P.dm&&P.dm.j===H.j).length,hp:+(WRECK.hp[H.j]||0).toFixed(2),vAfter:+Math.hypot(C.vx,C.vz).toFixed(1),deep:+(deep+hd).toFixed(1),cc,hpLost:+((hp0-dmgHp())*100).toFixed(1)}};
      const H=pick([]);if(!H)return out;out.j=H.j;out.h=+(QH.CO[H.j*7+6]-WRECK.D[H.j]).toFixed(1);
      /* hold the throttle off: the car coasts into the wall */
      out.hits.push(drive(H,17.9,12,1.5));
      if(!VEH.on)return out;
      out.hits.push(drive(H,26.8,14,1.5));
      for(let i=0;i<4&&!wreckDown(H.j);i++)out.hits.push(drive(H,32.2,16,1.5));
      out.downAfter=out.hits.length;out.marksAfterFall=WRECK.Dm.filter(r=>r.j===H.j).length;
      /* let it settle, then drive into the rubble at 30 mph */
      for(let s=0;s<120*4;s++){C.vx=C.vz=0;RACER.worldStep(1/120);R.time+=1/120;if(s&1)wreckUpdate()}
      out.top=+(QH.CO[H.j*7+6]-WRECK.D[H.j]).toFixed(1);
      const k0=WRECK.kicked||0,p0=WRECK.plowed||0;
      const vB=(()=>{const x0=H.b[0]+H.ux*(H.hd+60),z0=H.b[1]+H.uz*(H.hd+60);RACER.carPlace(x0,z0,Math.atan2(H.ux,-H.uz),terrainH(x0,z0)+.4);C.vx=H.ux*13.4;C.vz=H.uz*13.4;for(let s=0;s<120*2.2;s++){IN.thr=1;IN.brk=0;IN.steer=0;RACER.worldStep(1/120);R.time+=1/120}return +Math.hypot(C.vx,C.vz).toFixed(1)})();
      const R2=drive(H,13.4,10,2.2,1);IN.thr=0;out.plow={...R2,vBare:vB,kicked:(WRECK.kicked||0)-k0,plowed:+((WRECK.plowed||0)-p0).toFixed(1)};
      /* the same run on bare ground for comparison: the slot stands up again, then knocked down at 120 mph from a fresh house */
      const H2=pick([H.j]);out.H2=H2&&[H2.j,Math.round(Math.hypot(H2.b[0]-H.b[0],H2.b[1]-H.b[1])),+(QH.CO[H2.j*7+6]-WRECK.D[H2.j]).toFixed(1)];out.one=H2?drive(H2,54,20,1.5):null;
      const sl=WRECK.S.findIndex(s=>s&&s.j===H.j);out.solidAgain=null;if(sl>=0){wreckRespawn(sl);out.solidAgain=QH.CO[H.j*7+6]-WRECK.D[H.j]>5}
      return out});
    console.log(JSON.stringify(o));
    if(np){
      const [a,b]=o.hits;
      ok(o.on,'the switch is on');
      ok(a&&!a.down&&a.marks==1&&a.hole==0&&a.pieces>8,'a '+o.h+' m house hit at 40 mph stands, cracked where it was hit ('+(a&&a.pieces)+' pieces)');
      ok(a&&a.vAfter<8&&a.hpLost>0,'and it is a crash for the car: '+(a&&a.vAfter)+' m/s after, '+(a&&a.hpLost)+' % health');
      ok(b&&!b.down&&b.hole>0,'hit again at 60 mph it gets a hole ('+(b&&b.hole)+') and still stands');
      ok(o.downAfter>=3&&o.downAfter<=5&&o.hits[o.hits.length-1].down,'the hits add up: down on hit '+o.downAfter+' (72 mph hits after the first two)');
      ok(o.marksAfterFall==0,'its marks go with it');
      ok(o.top<0,'its rubble is loose, not a solid block ('+o.top+')');
      const p=o.plow;
      ok(p&&p.deep>6&&!p.cc,'on the throttle at 30 mph the car drives '+(p&&p.deep)+' m into the heap, with no crash');
      ok(p&&p.kicked>3&&p.plowed>3,'it pushes the heap ('+(p&&p.plowed)+' m3) and throws '+(p&&p.kicked)+' pieces aside');
      ok(p&&p.vAfter<p.vBare-2&&p.vAfter>2,'and loses speed doing it: '+(p&&p.vAfter)+' m/s after 2.2 s on full throttle from 30 mph ('+(p&&p.vBare)+' on open ground)');
      ok(o.one&&o.one.down,'a fresh house hit at 120 mph comes down in one');
      ok(o.solidAgain,'when it stands up again it is solid again');
    } else {
      const [a]=o.hits;
      ok(!o.on&&a&&!a.down&&a.marks==0,'switch off: a 40 mph hit leaves the house as it was (no marks)');
    }
    ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
    await T.close()};
  await run(1);await run(0);process.exit(bad?1:0)})();
