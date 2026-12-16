// (batch 161) REAL PHYS (41_veh.js): the sprung four-wheel car behind the REAL PHYS switch. Each check runs with the switch on; some compare with it off in the same page.
//   node racer/tests/rveh.js
const L=require('./rlib.js');
(async()=>{
  const T=await L.launch({file:process.env.RFILE||L.DEFAULT_FILE,q:'go=1&scale=.4&fixed=1&np=1',w:300,h:200,mobile:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  const r=await T.ev(()=>{
    const {C,IN,UI,ROADS,carStep,carPlace,CAR_ROSTER}=RACER;UI.paused=true;const M={};
    QH.cst.fill(0);ROADS.forEach(q=>q.rail.fill(0));
    const sh=ROADS.find(q=>q.id=='sh'),i0=Math.round(.64*sh.n),a0=Math.atan2(sh.X[i0+1]-sh.X[i0],-(sh.Z[i0+1]-sh.Z[i0]));
    const place=(v,lat)=>{const o=lat==null?-sh.hw*.45:lat;carPlace(sh.X[i0]+Math.cos(a0)*o,sh.Z[i0]+Math.sin(a0)*o,a0,sh.Y[i0]+.5);C.vx=Math.sin(a0)*v;C.vz=-Math.cos(a0)*v;C.steer=0;C.wyaw=0;C.nos=0;C.drift=0;C.slideT=0;C.tapN=0;C.tapT=0;C.dbK=0;C.ax=0;C.ay=0;IN.hand=0;IN.nitro=0;IN.brk=0;IN.thr=0;IN.auto=false;IN.assist=false;IN.lane=0};
    const hold=v=>{const s=Math.hypot(C.vx,C.vz)||1;C.vx*=v/s;C.vz*=v/s};
    const run=(sec,fn)=>{for(let i=0;i<Math.round(sec*120);i++){fn&&fn(i/120,i);carStep(1/120)}};
    let nan=0;const chk=()=>{if(!isFinite(C.x+C.y+C.z+C.vx+C.vy+C.vz+C.pitch+C.roll+C.yaw))nan++};
    M.on=VEH.on&&!!VEH.P;
    /* 1 at rest: the springs settle, the car does not creep, the weight sits as the layout puts it */
    place(0);run(3,chk);const F=NP.V.F;M.rest={vy:+Math.abs(C.vy).toFixed(4),pv:+Math.abs(C.pv).toFixed(4),speed:+C.speed.toFixed(3),front:+((F[0]+F[1])/(F[0]+F[1]+F[2]+F[3])).toFixed(2),wf:VEH.P.wf,y:+(C.y-NP.g.reduce((a,b)=>a+b)/4).toFixed(3)};
    /* 2 brakes from 100 km/h: the nose dips, the front carries more, the stop is as short as with the switch off */
    const stop=()=>{place(100/3.6);run(.1);const x0=C.x,z0=C.z;let pmin=0,fr=0;IN.brk=1;for(let i=0;i<1200;i++){carStep(1/120);chk();if(i==30){pmin=C.pitch;fr=(NP.V.F[0]+NP.V.F[1])/(NP.V.F[2]+NP.V.F[3]+1e-6)}if(C.speed<.3)break}IN.brk=0;return{d:+Math.hypot(C.x-x0,C.z-z0).toFixed(1),pitchDeg:+(pmin*57.3).toFixed(2),frontOverRear:+fr.toFixed(2)}};
    M.brake=stop();vehSet(false);M.brakeOff=stop();vehSet(true);
    /* 3 the gas from rest: the tail squats; 0-100 km/h as with the switch off */
    const go=()=>{place(0);run(.5);let t=-1,pmax=0;for(let i=0;i<1200;i++){IN.thr=1;carStep(1/120);chk();if(i==40)pmax=C.pitch;if(C.kmh>=100){t=i/120;break}}IN.thr=0;return{t:+t.toFixed(2),pitchDeg:+(pmax*57.3).toFixed(2)}};
    M.acc=go();vehSet(false);M.accOff=go();vehSet(true);
    /* 4 a corner at 35 m/s, full stick held (measured from 0.35 to 0.55 s, before it runs off the road): the body leans out (against the road), the outer wheels carry more; the cornering g against the switch off */
    const corner=(v)=>{place(v,0);run(.2,()=>hold(v));let w=0,n=0,rl=0,out=0;run(.55,(t)=>{C.steer=1;hold(v);chk();if(t>.35){w+=C.wyaw;n++;rl=C.roll-(VEH.on?NP.V.tr:0);out=(NP.V.F[0]+NP.V.F[2])/(NP.V.F[1]+NP.V.F[3]+1e-6)}});return{g:+(w/n*v/9.81).toFixed(2),rollDeg:+(rl*57.3).toFixed(2),outerOverInner:+out.toFixed(2)}};
    M.corner=corner(35);vehSet(false);M.cornerOff=corner(35);vehSet(true);
    /* 5 lifting off mid-corner at the limit never spins it (the tail may move, the car must not swap ends) */
    place(45,0);run(.2);let mx=0;run(1,()=>{C.steer=1;IN.thr=1;chk()});run(1.5,()=>{C.steer=0;IN.thr=0;chk();mx=Math.max(mx,Math.atan2(Math.abs(C.lat),Math.abs(C.fwd)+1)*57.3)});M.lift={slipDeg:+mx.toFixed(1)};
    /* 6 braking hard into a turn at 40 m/s: it slows and turns, and does not spin */
    place(40,0);run(.2);mx=0;const v0=C.speed;run(.8,()=>{C.steer=.8;IN.brk=1;chk();mx=Math.max(mx,Math.atan2(Math.abs(C.lat),Math.abs(C.fwd)+1)*57.3)});IN.brk=0;M.trail={slipDeg:+mx.toFixed(1),lost:+(v0-C.speed).toFixed(1)};
    /* 7 the three humps at 45 m/s, gas held: flights, no body through the road, no wild rotation in the air, speed kept */
    const jump=()=>{const f=sh.def.humps[1].f,ih=Math.round((f-.03)*sh.n),ah=Math.atan2(sh.X[ih+1]-sh.X[ih],-(sh.Z[ih+1]-sh.Z[ih]));carPlace(sh.X[ih]+Math.cos(ah)*5,sh.Z[ih]+Math.sin(ah)*5,ah,sh.Y[ih]+.5);C.vx=Math.sin(ah)*45;C.vz=-Math.cos(ah)*45;C.steer=0;C.wyaw=0;IN.assist=true;
     let fl=0,was=1,bur=0,pmax=0,rmax=0,vmin=1e9,wd=0;for(let i=0;i<120*7;i++){IN.thr=1;carStep(1/120);chk();if(was&&!C.grounded)fl++;was=C.grounded;if(C.grounded&&C.y<groundAt(C.x,C.z,C.y)-.25)bur++;if(!C.grounded){pmax=Math.max(pmax,Math.abs(C.pitch));rmax=Math.max(rmax,Math.abs(C.roll))}if(i>120)vmin=Math.min(vmin,C.speed);wd=Math.max(wd,Math.abs(vehWheelDrop(0,1)),Math.abs(vehWheelDrop(1,-1)))}
     IN.assist=false;return{flights:fl,buried:bur,airPitchDeg:+(pmax*57.3).toFixed(1),airRollDeg:+(rmax*57.3).toFixed(1),vmin:+vmin.toFixed(1),wheelDropMax:+wd.toFixed(2)}};
    vehSet(false);M.jumpOff=jump();vehSet(true);M.jump=jump();
    /* 8 a kerb at 20 m/s (one side): a kick, not a launch */
    {place(20,sh.hw-.3);let air=0,rm=0;run(1.5,()=>{chk();if(!C.grounded)air++;rm=Math.max(rm,Math.abs(C.roll))});M.edge={airFrames:air,rollDeg:+(rm*57.3).toFixed(1)}}
    /* 9 top speed after 30 s flat out on the highway's long straight: the same as with the switch off */
    const top=()=>{place(60,0);let m=0;run(12,()=>{IN.thr=1;hold(Math.min(C.speed,200));const s=Math.hypot(C.vx,C.vz);m=Math.max(m,s);/* stay on the straight */const o=-sh.hw*.45;C.x=sh.X[i0]+Math.cos(a0)*o+Math.sin(a0)*0;C.z=sh.Z[i0]+Math.sin(a0)*o;C.yaw=a0;C.wyaw=0;C.vx=Math.sin(a0)*s;C.vz=-Math.cos(a0)*s});IN.thr=0;return +m.toFixed(1)};
    top();vehSet(false);M.topOff=top();vehSet(true);M.top=top(); /* (the first run after the jumps is discarded: it starts from what they left) */
    /* 10 each car its own: a tall heavy car leans more than a low supercar */
    {let lo=null,hi=null;CAR_ROSTER.forEach((d,i)=>{if(d.cc2||!d.real)return;const H=(d.spec&&d.spec.H)||1.3;if(!lo||H<lo.H)lo={i,H,id:d.id};if(!hi||H>hi.H)hi={i,H,id:d.id}});
     const cur=CARSEL.cur;RACER.carSelect(lo.i);const a=corner(30);RACER.carSelect(hi.i);const b=corner(30);RACER.carSelect(cur);M.cars={low:lo.id,lowRoll:a.rollDeg,tall:hi.id,tallRoll:b.rollDeg}}
    /* 11 every traffic, police and racer type has its own figures */
    {let bad=0;const by={};TTYPES.forEach(t=>{const P=vehSpecType(t);if(!P||!isFinite(P.m+P.d0+P.kf+P.kr+P.H.vmax+P.H.accel+P.H.aBase+P.H.brake))bad++;by[t.n]=P});
     M.types={n:TTYPES.length,bad,sedan:{m:by.sedan.m,vmax:+by.sedan.H.vmax.toFixed(1),fs:+by.sedan.d0.toFixed(3)},bus:{m:by.bus.m,vmax:+by.bus.H.vmax.toFixed(1),fs:+by.bus.d0.toFixed(3)},icpt:+by.interceptor.H.vmax.toFixed(1),racers:TTYPES.filter(t=>t.rc).length,racerReal:TTYPES.filter(t=>t.rc&&vehFigOf(t).real.hp==RACER_POOL.find(q=>q.id==t.rc).def.real.hp&&vehFigOf(t).real.top==RACER_POOL.find(q=>q.id==t.rc).def.real.top).length}}
    M.nan=nan;return M;
  });
  console.log(JSON.stringify(r,null,1));
  let fails=0;const ck=(c,m)=>{console.log((c?'  ok   ':'  FAIL ')+m);if(!c)fails++};
  ck(r.on,'REAL PHYS is on with ?np=1');
  ck(r.nan==0,'no NaN anywhere');
  ck(r.rest.vy<.01&&r.rest.pv<.01&&r.rest.speed<.05&&Math.abs(r.rest.front-r.rest.wf)<.03&&Math.abs(r.rest.y)<.03,'at rest the springs settle, the car does not creep, '+Math.round(r.rest.front*100)+' % of the weight on the front ('+r.rest.wf+'), body '+r.rest.y+' m off the ground');
  ck(r.brake.pitchDeg<-.4&&r.brake.frontOverRear>1.25*r.rest.wf/(1-r.rest.wf),'braking dips the nose ('+r.brake.pitchDeg+' deg) and moves weight to the front ('+r.brake.frontOverRear+' x the rear, '+(r.rest.wf/(1-r.rest.wf)).toFixed(2)+' at rest)');
  ck(r.brake.d<=r.brakeOff.d*1.08,'100 km/h to 0 in '+r.brake.d+' m (switch off '+r.brakeOff.d+' m)');
  ck(r.acc.pitchDeg>.2,'the gas squats the tail ('+r.acc.pitchDeg+' deg)');
  ck(r.acc.t>0&&r.acc.t<=r.accOff.t*1.06,'0-100 km/h in '+r.acc.t+' s (switch off '+r.accOff.t+' s)');
  ck(r.corner.rollDeg>.5&&r.corner.outerOverInner>1.3,'a corner leans the body out ('+r.corner.rollDeg+' deg) and loads the outer wheels ('+r.corner.outerOverInner+' x)');
  ck(r.corner.g>r.cornerOff.g*.88&&r.corner.g<r.cornerOff.g*1.1,'cornering grip '+r.corner.g+' g (switch off '+r.cornerOff.g+' g)');
  ck(r.lift.slipDeg<25,'lifting off mid-corner does not spin it (most slide '+r.lift.slipDeg+' deg)');
  ck(r.trail.slipDeg<30&&r.trail.lost>4,'braking into a turn slows it ('+r.trail.lost+' m/s) without a spin ('+r.trail.slipDeg+' deg)');
  ck(r.jump.flights>=2&&r.jump.buried==0&&r.jump.airPitchDeg<r.jumpOff.airPitchDeg+8&&r.jump.airRollDeg<20&&r.jump.vmin>35,'humps: '+r.jump.flights+' flights, nothing through the road, in the air at most '+r.jump.airPitchDeg+' deg pitch / '+r.jump.airRollDeg+' deg roll (switch off '+r.jumpOff.airPitchDeg+' deg pitch), never under '+r.jump.vmin+' m/s');
  ck(r.jump.wheelDropMax>0&&r.jump.wheelDropMax<=.22,'the wheels move with the springs (up to '+r.jump.wheelDropMax+' m)');
  ck(r.edge.airFrames<15&&r.edge.rollDeg<15,'the road edge at 20 m/s is a kick ('+r.edge.rollDeg+' deg roll, '+r.edge.airFrames+' frames off the ground)');
  ck(r.top>=r.topOff*.97&&r.top<=r.topOff*1.03,'top speed '+r.top+' m/s (switch off '+r.topOff+')');
  ck(r.cars.tallRoll>r.cars.lowRoll,'the tallest car ('+r.cars.tall+') leans more than the lowest ('+r.cars.low+'): '+r.cars.tallRoll+' / '+r.cars.lowRoll+' deg');
  ck(r.types.bad==0&&r.types.bus.m>r.types.sedan.m*5&&r.types.bus.vmax<r.types.sedan.vmax&&r.types.bus.fs>r.types.sedan.fs&&r.types.icpt>r.types.sedan.vmax&&r.types.racerReal==r.types.racers,'all '+r.types.n+' traffic, police and racer types have their own figures (a bus '+r.types.bus.m+' kg, top '+r.types.bus.vmax+' against a sedan '+r.types.sedan.m+' kg, '+r.types.sedan.vmax+'; softer springs; the '+r.types.racers+' racer cars use their roster figures)');
  await T.close();
  /* (batch 162) the other drivers on the same physics: racers, police and the traffic near you */
  const T2=await L.launch({file:process.env.RFILE||L.DEFAULT_FILE,q:'go=1&scale=.3&fixed=1&np=1',w:300,h:200,mobile:false,traffic:true});
  await T2.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  const a=await T2.ev(()=>{const {C,UI,IN}=RACER;UI.paused=true;IN.assist=true;COP.on=false;for(let i=0;i<60;i++)RACER.worldStep(1/120);const o={};
    /* a race: the racers drive it on the tyres */
    const ev=EV.list.find(e=>e.id=='x_desert');EV.card=null;evStart(ev);let bad=0,slide=0,body=0,s0=null;const Rt=ev.R;
    for(let s=0;s<120*24&&EV.run;s++){C.shield=1;C.vx=C.vz=0;IN.thr=0;if(s%60==0)for(const c of TR.cars)if(c.alive&&c.kind==0&&EV.run.racers.some(q=>Math.hypot(c.x-q.x,c.z-q.z)<80))trKill(c,0);RACER.worldStep(1/120);
      if(EV.run.t>0){if(!s0)s0=EV.run.racers.map(c=>c.race.s);for(const c of EV.run.racers){const V=c.nv;if(!V)continue;if(![V.s,V.w,V.pi,V.ro,c.x,c.z,c.v].every(Number.isFinite))bad++;else{slide=Math.max(slide,Math.abs(V.s));body=Math.max(body,Math.abs(V.ro),Math.abs(V.pi))}}}}
    o.race={bad:bad+(EV.run?EV.run.racers.filter(c=>!c.nv).length:9),slide:+slide.toFixed(2),bodyDeg:+(body*57.3).toFixed(1),prog:EV.run?EV.run.racers.map((c,i)=>Math.round(c.race.s-s0[i])):[],upg:EV.run?EV.run.racers.map(c=>c.race.skill.upg):[]};
    if(EV.run)evQuit&&evQuit();EV.run=null;
    /* each racer's upgrades: the story bosses maxed out, a nitro level gives a bigger tank and push, the pace is kept */
    const pc=RACER_POOL.find(p=>p.id=='k3')||RACER_POOL[0],b=racerSkillFor(pc,.9,1,RACER_UPG.RAY),z=racerSkillFor(pc,.9,1,[0,0,0,0]),m=racerSkillFor(pc,.9,1,[3,0,0,0]);
    o.upg={ray:RACER_UPG.RAY.join(''),house:RACER_UPG['THE HOUSE'].join(''),nz:[+b.nz.toFixed(3),+z.nz.toFixed(3)],nzD:+b.nzD.toFixed(2),sameV:+(b.vmax/z.vmax).toFixed(3),engV:+(m.vmax/z.vmax).toFixed(3),engG:+(m.a0/z.a0).toFixed(3),seed:JSON.stringify(racerUpgSeed('k1',.95))==JSON.stringify(racerUpgSeed('k1',.95))};
    /* a police car on the tyres: it drives off after you, turns and keeps its body on its springs */
    const sh=ROADS.find(q=>q.id=='sh'),i0=Math.round(.5*sh.n),a0=Math.atan2(sh.X[i0+1]-sh.X[i0],-(sh.Z[i0+1]-sh.Z[i0]));RACER.carPlace(sh.X[i0],sh.Z[i0],a0,sh.Y[i0]+.5);
    COP.on=true;copSetDiff('forgiving');for(let i=0;i<120;i++)RACER.worldStep(1/120);heatAdd(400);let cb=0,cv=0,cn=0,cs=0;
    for(let s=0;s<120*20;s++){C.shield=1;RACER.worldStep(1/120);for(const c of TR.cars)if(c.alive&&c.kind==1&&c.state==3){cn=Math.max(cn,1);if(!c.nv)continue;if(![c.nv.s,c.nv.w,c.x,c.v].every(Number.isFinite))cb++;else{cv=Math.max(cv,c.v);cs=Math.max(cs,Math.abs(c.nv.s))}}}
    o.cop={cn:cn&&TR.cars.some(c=>c.alive&&c.kind==1&&c.state==3&&c.nv)?1:cn,cb,v:+cv.toFixed(1),slide:+cs.toFixed(2)};COP.on=false;
    /* the traffic near you leans and dips; far away it does not */
    let nr=0,far=0,near=0;for(let s=0;s<120*10;s++){RACER.worldStep(1/120);for(const c of TR.cars){if(!c.alive||c.state!=0)continue;const d=Math.hypot(c.x-C.x,c.z-C.z);if(d<75){near++;nr=Math.max(nr,Math.abs(c.nvR||0),Math.abs(c.nvP||0))}else if(d>90&&(c.nvR||c.nvP))far++}}
    o.traffic={near,bodyDeg:+(nr*57.3).toFixed(2),far};
    /* (batch 165) BURNOUT HITS: you clip a racer's back corner, nudge it from behind, slam its side (at ~120 mph on the desert race) */
    o.hit={};
    for(const kind of ['pit','tap','side']){
      const ev=EV.list.find(e=>e.id=='x_desert');EV.card=null;if(EV.run)evQuit();evStart(ev);COP.on=false;
      for(let i=0;i<120*12&&EV.run.t<3.5;i++){C.vx=C.vz=0;RACER.worldStep(1/120);for(const c of TR.cars)if(c.alive&&c.kind==0)trKill(c,0)}
      const c=EV.run.racers.slice().sort((p,q)=>q.race.s-p.race.s)[1],fx=Math.sin(c.yaw),fz=-Math.cos(c.yaw),rx=Math.cos(c.yaw),rz=Math.sin(c.yaw);let px,pz,yaw,vx,vz;
      if(kind=='pit'){px=c.x-fx*3.4-rx*2.3;pz=c.z-fz*3.4-rz*2.3;yaw=c.yaw+0.3;vx=c.vx+rx*6+fx*3;vz=c.vz+rz*6+fz*3}
      else if(kind=='tap'){px=c.x-fx*5.2;pz=c.z-fz*5.2;yaw=c.yaw;vx=c.vx+fx*6;vz=c.vz+fz*6}
      else{px=c.x-rx*2.6;pz=c.z-rz*2.6;yaw=c.yaw+0.5;vx=c.vx+rx*9;vz=c.vz+rz*9}
      RACER.carPlace(px,pz,yaw,c.y+.4);C.vx=vx;C.vz=vz;C.shield=0;const v0=c.v,t0=C.t;let hit=0,sl=0,slide=0,vmin=1e9,bad=0;
      for(let i=0;i<120*2.5;i++){IN.thr=i<60?1:0;IN.brk=i>=60?1:0;RACER.worldStep(1/120);if(c.hitT>=t0)hit=1;const sp=Math.hypot(c.vx,c.vz);if(sp>3)sl=Math.max(sl,Math.abs(angd(c.yaw,Math.atan2(c.vx,-c.vz))));
        slide+=Math.abs(c.vx*Math.cos(c.yaw)+c.vz*Math.sin(c.yaw))/120;vmin=Math.min(vmin,c.v);if(![c.x,c.z,c.v,c.yaw].every(Number.isFinite))bad++}
      IN.thr=IN.brk=0;o.hit[kind]={hit,slipDeg:Math.round(sl*57.3),slideM:+slide.toFixed(1),keep:+(vmin/v0).toFixed(2),wrecked:c.state==1?1:0,bad}}
    if(EV.run)evQuit();return o});
  console.log('     '+JSON.stringify(a));
  ck(a.race.bad==0&&a.race.prog.length==4&&a.race.prog.every(x=>x>250),'racers drive on the tyres: 4 racers, '+a.race.prog.join('/')+' m in 20 s, no bad numbers');
  ck(a.race.slide>.3&&a.race.bodyDeg>.3,'a racer slides on its tyres (up to '+a.race.slide+' m/s sideways) and its body moves on its springs (up to '+a.race.bodyDeg+' deg)');
  ck(a.upg.ray=='3333'&&a.upg.house=='3333'&&a.upg.nz[0]>a.upg.nz[1]&&a.upg.nzD<1&&Math.abs(a.upg.sameV-1)<.001&&a.upg.engV>1.04&&a.upg.engG<1&&a.upg.seed,'racers have their own upgrades: bosses maxed, nitro '+a.upg.nz.join(' vs ')+', all-equal levels keep the pace ('+a.upg.sameV+'), engine-heavy: +'+((a.upg.engV-1)*100).toFixed(1)+' % top, '+((a.upg.engG-1)*100).toFixed(1)+' % grip; free-roam racers the same each time ('+a.race.upg.map(u=>u.join('')).join(' ')+')');
  ck(a.cop.cn>0&&a.cop.cb==0&&a.cop.v>15,'police cars drive on the tyres (top '+a.cop.v+' m/s, slide up to '+a.cop.slide+' m/s, no bad numbers)');
  ck(a.traffic.near>0&&a.traffic.bodyDeg>.05&&a.traffic.far==0,'traffic near you rides its springs (up to '+a.traffic.bodyDeg+' deg), none further than 80 m');
  const H=a.hit;
  ck(H.pit.hit&&H.pit.slipDeg>60&&!H.pit.bad,'a hit on a racer\'s back corner spins it on its tyres ('+H.pit.slipDeg+' deg'+(H.pit.wrecked?', into the wall: wrecked':'')+')');
  ck(H.tap.hit&&H.tap.slipDeg<15&&H.tap.keep>.75&&!H.tap.bad,'a nudge from behind just pushes it on ('+H.tap.slipDeg+' deg, keeps '+Math.round(H.tap.keep*100)+' % of its speed)');
  ck(H.side.hit&&H.side.slideM>4&&!H.side.bad,'a side slam carries it across the road ('+H.side.slideM+' m sideways, '+H.side.slipDeg+' deg'+(H.side.wrecked?', wrecked':'')+')');
  if(T2.errs&&T2.errs.length)ck(false,'page errors: '+T2.errs.slice(0,3).join(' | '));
  console.log(fails?fails+' FAILED':'all passed');
  await T2.close();
})();
