// (batch 142) Respawns in free roam and police chases: RESET CAR or being stuck puts you back on the road close to where it happened,
// in a lane and facing along the road (the way you were going); not at a garage.
// (batch 159) owner: losing all your health (WRECKED) in free roam, wanted or not, tows you to the nearest garage (repaired, a 4 % tow fee, no cops) and a card
// offers RESTART LAST EVENT; and after the clock starts again (leaving a garage, a new day) a crash still puts you back where you were, not where you started.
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
    const padD=()=>{let b=1e9;for(const q of SAFE.pads)b=Math.min(b,Math.hypot(q.pad.x-C.x,q.pad.z-C.z));return Math.round(b)};
    EV.last=EV.list.find(e=>!e.street&&e.type=='race')||EV.list[0];ECON.money=100000;
    COP.on=false;place('ring',.3);drive(240);const p1={x:C.x,z:C.z};C.yaw+=1.2;C.pyaw=C.yaw;DMG.wrecked=1;step(120*5);DMG.wrecked=0;
    o.wreck={dist:Math.round(Math.hypot(C.x-p1.x,C.z-p1.z)),pad:padD(),state:GAME.state,money:ECON.money,hp:+dmgHp().toFixed(2),card:EV.card&&EV.card.title,btns:EV.card?EV.card.btns.map(b=>b.label):[]};
    {const b=EV.card&&EV.card.btns.find(q=>/RESTART/.test(q.label));if(b)b.act();o.restart={run:!!EV.run,same:!!EV.run&&EV.run.ev===EV.last,d:EV.run?Math.round(Math.hypot(C.x-EV.last.s.x,C.z-EV.last.s.z)):-1};if(EV.run)evQuit();EV.card=null;EV.pending=null}
    /* 2 RESET CAR after spinning sideways */
    place('ring',.5);drive(240);const p2={x:C.x,z:C.z};const y0=C.yaw;C.yaw+=1.4;C.pyaw=C.yaw;IN.respawn=1;step(2);o.reset={dist:Math.round(Math.hypot(C.x-p2.x,C.z-p2.z)),road:roadDir(),same:Math.abs(angd(C.yaw,y0))<0.6};
    /* 3 stuck: the gas held, going nowhere */
    place('ring',.7);drive(120);const p3={x:C.x,z:C.z};o.stuckToast='';for(let k=0;k<120*6;k++){IN.thr=1;C.vx=C.vz=0;RACER.worldStep(1/120);if(/STUCK/.test(SAFE.msg||''))o.stuckToast=SAFE.msg}IN.thr=0;
    o.stuck={toast:o.stuckToast,dist:Math.round(Math.hypot(C.x-p3.x,C.z-p3.z)),road:roadDir()};
    /* 4 wrecked while wanted: still wanted, on the road */
    /* 5 (batch 159) a long session, then the clock starts again (carPlace: a garage, a new day): drive 10 s away, RESET CAR: back where you were */
    C.t=3000;C.safeT=2999.5;place('ring',.4);const p5={x:C.x,z:C.z};drive(120*10);const p5b={x:C.x,z:C.z};IN.respawn=1;step(2);
    o.clock={drove:Math.round(Math.hypot(p5b.x-p5.x,p5b.z-p5.z)),dist:Math.round(Math.hypot(C.x-p5b.x,C.z-p5b.z)),back:Math.round(Math.hypot(C.x-p5.x,C.z-p5.z))};
    COP.on=true;place('ring',.2);drive(240);const p4={x:C.x,z:C.z};COP.w=COP.D.thr[4];COP.heat=copLevelOf();COP.sightT=0;DMG.wrecked=1;const hh=[];for(let k=0;k<5;k++){step(120);hh.push(Math.round(COP.heat))}DMG.wrecked=0;for(let k=0;k<120*8&&GAME.state;k++)RACER.worldStep(1/120);hh.push(Math.round(COP.heat));o.hh=hh;
    o.wanted={dist:Math.round(Math.hypot(C.x-p4.x,C.z-p4.z)),pad:padD(),heat:COP.heat>0,state:GAME.state};
    return o});
  console.log(JSON.stringify(r));
  const onRoad=q=>q&&q.d<q.hw&&q.ang<0.15;
  ok(r.wreck.state==0&&r.wreck.pad<25&&r.wreck.hp>0.99,'wrecked in free roam: towed to a garage ('+r.wreck.pad+' m from its pad, '+r.wreck.dist+' m from the crash), repaired');
  ok(r.wreck.money==96000,'the tow costs 4 % of your money: $100,000 -> $'+r.wreck.money);
  ok(r.wreck.card=='WRECKED'&&r.wreck.btns.includes('RESTART LAST EVENT'),'a card says so and offers RESTART LAST EVENT ('+r.wreck.btns.join(', ')+')');
  ok(r.restart.run&&r.restart.same&&r.restart.d<40,'RESTART LAST EVENT starts that event on its start line ('+r.restart.d+' m)');
  ok(r.clock.drove>150&&r.clock.dist<80,'after the clock starts again (a garage, a new day): drove '+r.clock.drove+' m, RESET CAR puts you '+r.clock.dist+' m from where you were (not back at the start, '+r.clock.back+' m away)');
  ok(r.reset.dist<80&&onRoad(r.reset.road)&&r.reset.same,'RESET CAR: on the road '+r.reset.dist+' m away, facing along it the way you were going ('+JSON.stringify(r.reset.road)+')');
  ok(/STUCK/.test(r.stuck.toast)&&onRoad(r.stuck.road),'stuck 5 s with the gas held: "'+r.stuck.toast+'", back on the road ('+JSON.stringify(r.stuck.road)+')');
  ok(!r.wanted.heat&&r.wanted.pad<25&&r.wanted.state==0,'wrecked while wanted: towed to a garage too ('+r.wanted.pad+' m from its pad), the police gone');
  console.log('errs',T.errs.length?T.errs:0);ok(!T.errs.length,'no page errors');
  await T.close();console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
