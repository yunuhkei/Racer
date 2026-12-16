// (batch 163) owner: "sometimes one or more racers just can't be touched after retrying so many times". The clock starts again at every event start and
// restart; a racer that had been on your roof (or you on its) kept its 'last roof' stamp from the old clock, so the two of you counted as stacked and drove
// through each other. Here: a long session (clock at 600 s), both ways round, then RESTART, then you drive into each racer on the start line.
//   node racer/tests/rghost.js
const L=require('./rlib.js');
(async()=>{
  const T=await L.launch({file:process.env.RFILE||L.DEFAULT_FILE,q:'go=1&scale=.3&fixed=1',w:300,h:200,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  const r=await T.ev(()=>{const {C,UI,IN}=RACER;UI.paused=true;COP.on=false;for(let i=0;i<60;i++)RACER.worldStep(1/120);
    const ev=EV.list.find(e=>e.id=='x_desert');EV.card=null;evStart(ev);for(let i=0;i<120;i++)RACER.worldStep(1/120);
    /* a long session: every racer last rode your roof, and you last rode the first one's, at 600 s on the clock */
    C.t=600;for(const c of EV.run.racers){c.rfL=C;c.rfLt=600}C.rfL=EV.run.racers[0];C.rfLt=600;
    const res=[];
    for(let tr=0;tr<3;tr++){evRestart();let st=0;for(let i=0;i<120*8&&EV.run.t<1;i++)RACER.worldStep(1/120);
      const rs=EV.run.racers.slice();st=rs.filter(c=>trStacked(C,c)).length;let hits=0;
      for(const c of rs){const t0=C.t;let touched=0;for(let i=0;i<120*1.5&&!touched;i++){const yaw=c.yaw;if(i==0){RACER.carPlace(c.x-Math.sin(yaw)*6.5,c.z+Math.cos(yaw)*6.5,yaw,c.y+.4);C.t=t0+i/120;C.vx=Math.sin(yaw)*(c.v+9);C.vz=-Math.cos(yaw)*(c.v+9);C.shield=0}
          IN.thr=1;RACER.worldStep(1/120);if(c.hitT>=t0)touched=1}
        IN.thr=0;if(touched)hits++}
      res.push(hits+'/'+rs.length+(st?' (stacked '+st+')':''));
      /* and stamp them again on the new clock, then let it run on, before the next restart */
      C.t+=400;for(const c of EV.run.racers){c.rfL=C;c.rfLt=C.t}C.rfL=EV.run.racers[0];C.rfLt=C.t}
    return res});
  const ok=r.every(x=>{const [a,b]=x.split(' ')[0].split('/');return +b>0&&a==b&&!/stacked/.test(x)});
  console.log((ok?'  ok   ':'  FAIL ')+'after a long session and a RESTART every racer is solid (racers you could touch, 3 restarts: '+r.join(', ')+')');
  if(T.errs&&T.errs.length)console.log('  FAIL page errors: '+T.errs.slice(0,3).join(' | '));
  console.log(ok&&!(T.errs&&T.errs.length)?'all passed':'1 FAILED');
  await T.close();
})();
