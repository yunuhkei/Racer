// (batch 168) PULLING AWAY with REAL PHYS: owner, "going up a hill is now impossible from a dead stop, the take off is too slow". From a dead stop on full throttle,
// straight and with the wheels turned (0.6 and full lock), on the flat and up a 20 % hill, with the switch on the car must pick up speed as it does with the switch off
// (at 0.5 s at least 90 % as fast and at 1 s 85 %, 75 % at full lock; batch 167 gave 16 mph instead of 29 at 1.5 s with the wheels at full lock).
// (batch 168) and on grass (flat, 11 % and 22 % slopes; the owner meant grass) and with the nitro fired from a stop (it was slower with the switch on).
// usage: RFILE=... node tests/rlaunch.js
const L=require('./rlib.js');
(async()=>{let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};const R={};
for(const np of [0,1]){const T=await L.launch({q:'go=1&scale=.3&fixed=1&np='+np,w:240,h:160,mobile:false,traffic:false});
await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
R[np]=await T.ev(()=>{const {C,UI,IN}=RACER;UI.paused=true;IN.assist=false;IN.lane=false;const out={};
  const pts=[];for(const r of ROADS){if(r.n<8)continue;const K=Math.max(1,Math.ceil(12/(r.ds||4)));for(let i=0;i+K<r.n;i+=K){const d=Math.hypot(r.X[i+K]-r.X[i],r.Z[i+K]-r.Z[i]);const g=(r.Y[i+K]-r.Y[i])/d;if(isFinite(g))pts.push([g,r,i])}}
  pts.sort((a,b)=>a[0]-b[0]);const fl=pts.filter(p=>Math.abs(p[0])<0.005),F=fl[(fl.length/2)|0],H=pts.find(p=>p[0]>0.2);
  const run=([,r,i],st)=>{const x=r.X[i],z=r.Z[i];RACER.carPlace(x,z,Math.atan2(r.X[i+1]-x,-(r.Z[i+1]-z)),r.Y[i]+.5);dmgReset();C.shield=0;for(let s=0;s<60;s++){IN.thr=IN.brk=0;C.vx=C.vz=0;RACER.worldStep(1/120)}
    const v=[];for(let s=0;s<180;s++){IN.thr=1;IN.brk=0;C.steer=IN.steer=st;RACER.worldStep(1/120);if(s%60==59)v.push(+(Math.hypot(C.vx,C.vz)*2.237).toFixed(1))}return v};
  /* grass: open ground with no trees or roads along a 30 m run, flat and up an 11 % and a 22 % slope */
  const spots=[];let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let k=0;k<4000&&spots.length<400;k++){const x=(rnd()-0.5)*6000,z=(rnd()-0.5)*6000,a=rnd()*6.283,dx=Math.sin(a),dz=-Math.cos(a);let okk=true;
    for(let d=0;d<30&&okk;d+=3){const px=x+dx*d,pz=z+dz*d;if(trStatic(px,pz,1.5,terrainH(px,pz)+.5))okk=false}if(okk)spots.push([(terrainH(x+dx*20,z+dz*20)-terrainH(x,z))/20,x,z,a])}
  const runG=([,x,z,a],nos)=>{RACER.carPlace(x,z,a,terrainH(x,z)+.5);dmgReset();C.shield=0;for(let s=0;s<60;s++){IN.thr=IN.brk=IN.nitro=0;C.vx=C.vz=0;RACER.worldStep(1/120)}
    C.nos=1;const v=[];for(let s=0;s<180;s++){IN.thr=1;IN.brk=0;C.steer=IN.steer=0;if(nos&&!s)IN.nitro=1;RACER.worldStep(1/120);if(s%60==59)v.push(+(Math.hypot(C.vx,C.vz)*2.237).toFixed(1))}IN.nitro=0;return v};
  const run3=(sp)=>{const [,r,i]=sp;return runG([0,r.X[i],r.Z[i],Math.atan2(r.X[i+1]-r.X[i],-(r.Z[i+1]-r.Z[i]))],1)};
  for(const id of ['k3','cc_h_widow','s2']){carSelect(CAR_ROSTER.findIndex(q=>q.id==id));for(const st of [0,0.6,1]){out[id+' steer '+st+' flat']=run(F,st);out[id+' steer '+st+' 20% hill']=run(H,st)}
    for(const [lo,hi,nm] of [[-0.01,0.01,'flat grass'],[0.08,0.12,'11% grass hill'],[0.2,0.3,'22% grass hill']]){const sp=spots.find(p=>p[0]>=lo&&p[0]<=hi);if(sp)out[id+' '+nm]=runG(sp,0)}
    out[id+' NITRO from a stop']=run3(F);}
  return out});
ok(T.errs.length==0,'no console errors ('+(np?'switch on':'switch off')+') '+T.errs.slice(0,2).join(' | '));await T.close()}
/* at full lock the car is turning a tight circle by 1 s: there the tyres' cornering limits it (the old physics ignored that), so 75 % */
for(const k in R[1]){const a=R[0][k],b=R[1][k],fl=/steer 1 /.test(k);ok(b[0]>=0.9*a[0]-0.5&&b[1]>=(fl?0.75:0.85)*a[1]-1,k+': '+b.join(' / ')+' mph at 0.5 / 1 / 1.5 s (switch off '+a.join(' / ')+')')}
process.exit(bad?1:0)})();
