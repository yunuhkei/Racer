// (batch 145) Crashes settle and the car slides free. A synthetic long wall beside the southern highway: hit it head-on and at angles, gas held or not;
// the car must not bounce back and roll away backwards, and when it is pressed against the wall (or a rail) at an angle with gas held it must slide along and get free.
// usage: RFILE=... node tests/rsettle.js
const L=require('./rlib.js');
(async()=>{
  const T=await L.launch({q:'go=1&scale=.4&fixed=1',w:300,h:200,mobile:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
  const M=await T.ev(()=>{const {C,IN,UI,ROADS,carStep,carPlace}=RACER;UI.paused=true;const M={};
    const rails0=ROADS.map(r=>r.rail.slice());
    /* 3. a guard rail: pinned nose-in at 45 / 60 deg, gas held */
    M.rail={};{let rr=null,ri=0;for(const r of ROADS){if(r.city||r.closed)continue;for(let i=40;i<r.n-40;i+=4){let ok=r.rail[i]&2;for(let k=-25;k<=25&&ok;k++)if(!(r.rail[i+k]&2)||r.br[i+k])ok=0;if(ok){const t0=Math.atan2(r.X[i+20]-r.X[i],r.Z[i+20]-r.Z[i]),t1=Math.atan2(r.X[i]-r.X[i-20],r.Z[i]-r.Z[i-20]);if(Math.abs(angd(t0,t1))<.03){rr=r;ri=i;break}}}if(rr)break}
      if(rr){const r=rr,a=Math.atan2(r.X[ri-20+1]-r.X[ri-20],-(r.Z[ri-20+1]-r.Z[ri-20]));const cst0=QH.cst.slice();QH.cst.fill(0);
        for(const deg of[45,60])for(const v of[4,10]){if(typeof railReset=='function')railReset();const lat=r.hw-2.2;carPlace(r.X[ri-20]+Math.cos(a)*lat,r.Z[ri-20]+Math.sin(a)*lat,a+deg/57.2958,r.Y[ri-20]+.5);C.vx=Math.sin(C.yaw)*v;C.vz=-Math.cos(C.yaw)*v;C.steer=0;C.wyaw=0;IN.assist=false;IN.brk=0;IN.hand=0;IN.auto=false;dmgReset();
          let along=0,n=0;for(let i=0;i<120*4;i++){IN.thr=1;C.steer=0;carStep(1/120);if(i>=360){along+=C.vx*Math.sin(a)-C.vz*Math.cos(a);n++}}M.rail[deg+'@'+v]=+(along/n).toFixed(1)}
        QH.cst.set(cst0)}}
    ROADS.forEach(r=>r.rail.fill(0));
    const sh=ROADS.find(q=>q.id=='sh'),i0=Math.round(.64*sh.n),a0=Math.atan2(sh.X[i0+1]-sh.X[i0],-(sh.Z[i0+1]-sh.Z[i0]));
    const cn=QH.cnc,fwx=Math.sin(a0),fwz=-Math.cos(a0),rtx=Math.cos(a0),rtz=Math.sin(a0);
    QH.nR=0;QH.nC=0;QH.CO=new Float32Array([sh.X[i0]+rtx*10+fwx*150,sh.Z[i0]+rtz*10+fwz*150,400,4,fwx,fwz,1e4]);for(let c=0;c<cn*cn;c++)QH.cst[c]=c;QH.cst[cn*cn]=cn*cn;QH.cli=new Int32Array(cn*cn);
    const place=(v,deg,lat)=>{carPlace(sh.X[i0]+rtx*lat,sh.Z[i0]+rtz*lat,a0+deg/57.2958,sh.Y[i0]+.5);C.vx=Math.sin(C.yaw)*v;C.vz=-Math.cos(C.yaw)*v;C.steer=0;C.wyaw=0;C.drift=0;C.slideT=0;IN.hand=0;IN.nitro=0;IN.brk=0;IN.thr=0;IN.auto=false;IN.assist=false;dmgReset()};
    /* distance of the car from the wall face (the wall face is 6 m right of the centre line) */
    const gap=()=>6-((C.x-sh.X[i0])*rtx+(C.z-sh.Z[i0])*rtz);
    /* 1. head-on (and 70 deg) into the wall, gas off / gas held: how far does it roll back from the wall, how fast backwards */
    M.back={};for(const deg of[90,70])for(const v of[12,20,24])for(const thr of[0,1]){place(v,deg,6-12);let hit=-1,g0=0,mx=0,vb=0,n1=IMP.n;
      for(let i=0;i<120*4;i++){IN.thr=thr;C.steer=0;carStep(1/120);const g=gap();if(hit<0&&IMP.n>n1){hit=i;g0=g}if(hit>=0){mx=Math.max(mx,g-g0);const vo=-(C.vx*rtx+C.vz*rtz);if(i-hit>30)vb=Math.max(vb,vo)}}
      M.back[deg+'@'+v+(thr?'gas':'')]={backM:+mx.toFixed(2),backV:+vb.toFixed(1),tum:TUM.on?1:0,hit}}
    /* 2. pressed against the wall at an angle (nose in), gas held, stick centred: does it slide along and get free? speed along the wall after 3 s */
    M.free={};for(const deg of[30,45,60,80])for(const v of[4,10]){place(v,deg,6-2.4);let along=0,s=0;
      for(let i=0;i<120*4;i++){IN.thr=1;C.steer=0;carStep(1/120);if(i>=120*3){along+=C.vx*fwx+C.vz*fwz;s++}}
      M.free[deg+'@'+v]={alongV:+(along/s).toFixed(1),speed:+C.speed.toFixed(1)}}
    return M});
  for(const k in M.back)console.log('back',k,JSON.stringify(M.back[k]));for(const k in M.free)console.log('free',k,JSON.stringify(M.free[k]));
  const B=Object.values(M.back);
  ok(B.every(b=>b.tum||b.backM<1.5),'1 a head-on or steep hit does not bounce back and roll away backwards (furthest back from the wall '+Math.max(...B.map(b=>b.backM))+' m)');
  ok(B.every(b=>b.tum||b.backV<2.5),'1 nor drift backwards after it (fastest backwards after 0.25 s '+Math.max(...B.map(b=>b.backV))+' m/s)');
  const F=Object.entries(M.free);
  ok(F.filter(([k])=>!k.startsWith('80')).every(([k,f])=>f.alongV>6),'2 nose against the wall at 30-60 deg with gas held, the car slides along it and gets going (along-wall speed after 3 s: '+F.map(([k,f])=>k+' '+f.alongV).join(', ')+' m/s)');
  ok(Object.keys(M.rail).length&&Object.values(M.rail).every(v=>v>6),'3 nose against a guard rail at 45-60 deg with gas held, the car slides along it and gets going ('+JSON.stringify(M.rail)+' m/s along)');
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
