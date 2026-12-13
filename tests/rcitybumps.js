// (batch 152b, cleanup J, owner: "the city with downtown and Russian Hill is bumpy") a bot drives every downtown street both ways at 49 and 89 mph:
// how long the car is in the air and how often it flies (over 0.25 s). Before: 9.6 s / 6 at 49 mph, 21.4 s / 22 at 89 mph. Crossing streets stay flush.
// usage: node racer/tests/rcitybumps.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:240,h:160,mobile:false,traffic:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  const D=await T.ev((V)=>{const {C,UI,IN}=RACER;UI.paused=true;IN.assist=false;IN.lane=false;const B=CITY;const inC=(x,z)=>x>B.x0+20&&x<B.x1-20&&z>B.z0+20&&z<B.z1-20;const res={};
for(const v of V){let air=0,jumps=0,hard=0,dist=0,worst=0;
for(const r of ROADS){if(!r.city||r.style==2)continue;for(const dir of[1,-1]){let i=dir>0?2:r.n-3;const li=laneInfo(r.hw,r.style),lo=li.x0+li.lw*(li.nl-.5);
  const t=_tan(r,i);RACER.carPlace(r.X[i]+t[1]*lo*dir,r.Z[i]-t[0]*lo*dir,Math.atan2(t[0]*dir,-t[1]*dir),r.Y[i]+.4);C.vx=Math.sin(C.yaw)*v;C.vz=-Math.cos(C.yaw)*v;const imp0=IMP.n;let k=i,airRun=0;
  for(let s=0;s<120*60;s++){/* steer at the lane point 12 m ahead */let bk=k,bd=1e9;for(let q=Math.max(0,k-3);q<=Math.min(r.n-1,k+6);q++){const d=(r.X[q]-C.x)**2+(r.Z[q]-C.z)**2;if(d<bd){bd=d;bk=q}}k=bk;
   const a=Math.max(0,Math.min(r.n-1,k+dir*4)),ta=_tan(r,a),tx=r.X[a]+ta[1]*lo*dir,tz=r.Z[a]-ta[0]*lo*dir;C.steer=clamp(angd(Math.atan2(tx-C.x,-(tz-C.z)),C.yaw)*2,-1,1);IN.thr=C.speed<v?1:0;IN.brk=C.speed>v+2?1:0;
   const px=C.x,pz=C.z;RACER.worldStep(1/120);const inside=inC(C.x,C.z);if(inside){dist+=Math.hypot(C.x-px,C.z-pz);if(!C.grounded){air+=1/120;airRun+=1/120}else{if(airRun>0.25)jumps++;worst=Math.max(worst,airRun);airRun=0}}
   if((dir>0&&k>=r.n-3)||(dir<0&&k<=2)||Math.sqrt(bd)>30)break}
  hard+=IMP.q.slice(-(IMP.n-imp0)||IMP.q.length).filter(q=>IMP.n>imp0&&q.src==2&&q.vn>3).length}}
res[Math.round(v*2.237)+'mph']={km:+(dist/1000).toFixed(1),airS:+air.toFixed(1),airPerKm:+(air/(dist/1000)).toFixed(2),jumps,hardLandings:hard,longestAir:+worst.toFixed(2)}}
return res},[22,40]);
  console.log('     '+JSON.stringify(D));
  const F=await T.ev(()=>{const cr=ROADS.filter(r=>r.city&&r.style!=2);let mx=0;for(const A of cr)for(const B of cr){if(A===B)continue;for(let i=0;i<A.n;i++){let bd=1e9,bk=0;for(let k=0;k<B.n;k++){const q=(B.X[k]-A.X[i])**2+(B.Z[k]-A.Z[i])**2;if(q<bd){bd=q;bk=k}}if(bd>4)continue;mx=Math.max(mx,Math.abs((A.Y[i]-A.lift)-(B.Y[bk]-B.lift)))}}return mx});
  const a=D['49mph'],b=D['89mph'];
  ok(a.airS<7&&a.jumps<=4,'downtown at 49 mph: '+a.airS+' s in the air over '+a.km+' km, '+a.jumps+' flights (9.6 s and 6 before)');
  ok(b.airS<13&&b.jumps<=12&&b.longestAir<1.6,'downtown at 89 mph: '+b.airS+' s in the air, '+b.jumps+' flights, the longest '+b.longestAir+' s (21.4 s, 22 and 1.9 s before)');
  ok(F<0.3,'crossing streets meet flush (worst '+F.toFixed(2)+' m)');
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
