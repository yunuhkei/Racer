// (batch 142) Respawns in free roam and police chases: a wreck, RESET CAR or being stuck puts you back on the road close to where it happened,
// in a lane and facing along the road (the way you were going); not at a garage. Wrecked while wanted: still wanted.
// usage: RFILE=<html> node tests/rrespawn2.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.4&fixed=1&env=day',w:844,h:390,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:180000});
  const r=await T.ev(()=>{const {C,UI,IN}=RACER,o={};UI.paused=true;
    const roadDir=()=>{const sn=navSnap(C.x,C.z,40);if(!sn)return null;const rd=ROADS[sn.ri],j=sn.i+1<rd.n?sn.i+1:0,a=Math.atan2(rd.X[j]-rd.X[sn.i],-(rd.Z[j]-rd.Z[sn.i]));const da=Math.abs(angd(C.yaw,a)),d2=Math.min(da,Math.PI-da);return {d:+sn.d.toFixed(1),hw:rd.hw,ang:+d2.toFixed(2)}};
    const place=(id,f,turn)=>{const rd=ROADS.find(q=>q.id==id),i=Math.round(rd.n*f);RACER.carPlace(rd.X[i],rd.Z[i],Math.atan2(rd.X[i+1]-rd.X[i],-(rd.Z[i+1]-rd.Z[i]))+(turn||0),rd.Y[i]+.5);return rd};
    const step=n=>{for(let k=0;k<n;k++)RACER.worldStep(1/120)};
    const drive=n=>{for(let k=0;k<n;k++){IN.thr=1;RACER.worldStep(1/120)}IN.thr=0};
    /* 1 wrecked in free roam */
    COP.on=false;place('ring',.3);drive(240);const p1={x:C.x,z:C.z};C.yaw+=1.2;C.pyaw=C.yaw;DMG.wrecked=1;step(120*5);DMG.wrecked=0;
    o.wreck={dist:Math.round(Math.hypot(C.x-p1.x,C.z-p1.z)),road:roadDir(),state:GAME.state,garage:!!SAFE.at};
    /* 2 RESET CAR after spinning sideways */
    place('ring',.5);drive(240);const p2={x:C.x,z:C.z};const y0=C.yaw;C.yaw+=1.4;C.pyaw=C.yaw;IN.respawn=1;step(2);o.reset={dist:Math.round(Math.hypot(C.x-p2.x,C.z-p2.z)),road:roadDir(),same:Math.abs(angd(C.yaw,y0))<0.6};
    /* 3 stuck: the gas held, going nowhere */
    place('ring',.7);drive(120);const p3={x:C.x,z:C.z};o.stuckToast='';for(let k=0;k<120*6;k++){IN.thr=1;C.vx=C.vz=0;RACER.worldStep(1/120);if(/STUCK/.test(SAFE.msg||''))o.stuckToast=SAFE.msg}IN.thr=0;
    o.stuck={toast:o.stuckToast,dist:Math.round(Math.hypot(C.x-p3.x,C.z-p3.z)),road:roadDir()};
    /* 4 wrecked while wanted: still wanted, on the road */
    COP.on=true;place('ring',.2);drive(240);const p4={x:C.x,z:C.z};COP.w=COP.D.thr[4];COP.heat=copLevelOf();COP.sightT=0;DMG.wrecked=1;const hh=[];for(let k=0;k<5;k++){step(120);hh.push(Math.round(COP.heat))}DMG.wrecked=0;for(let k=0;k<120*8&&GAME.state;k++)RACER.worldStep(1/120);hh.push(Math.round(COP.heat));o.hh=hh;
    o.wanted={dist:Math.round(Math.hypot(C.x-p4.x,C.z-p4.z)),road:roadDir(),heat:COP.heat>0,state:GAME.state};
    return o});
  console.log(JSON.stringify(r));
  const onRoad=q=>q&&q.d<q.hw&&q.ang<0.15;
  ok(r.wreck.state==0&&r.wreck.dist<80&&onRoad(r.wreck.road)&&!r.wreck.garage,'wrecked in free roam: back on the road '+r.wreck.dist+' m from the crash, along it ('+JSON.stringify(r.wreck.road)+'), not at a garage');
  ok(r.reset.dist<80&&onRoad(r.reset.road)&&r.reset.same,'RESET CAR: on the road '+r.reset.dist+' m away, facing along it the way you were going ('+JSON.stringify(r.reset.road)+')');
  ok(/STUCK/.test(r.stuck.toast)&&onRoad(r.stuck.road),'stuck 5 s with the gas held: "'+r.stuck.toast+'", back on the road ('+JSON.stringify(r.stuck.road)+')');
  ok(r.wanted.heat&&r.wanted.dist<120&&onRoad(r.wanted.road),'wrecked while wanted: still wanted, on the road '+r.wanted.dist+' m from the crash ('+JSON.stringify(r.wanted.road)+')');
  console.log('errs',T.errs.length?T.errs:0);ok(!T.errs.length,'no page errors');
  await T.close();console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
