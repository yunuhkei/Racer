// (batch 141) The second control scheme, HALVES (pause > CONTROLS): hold the left half to steer left and go, the right half to steer right and go,
// both halves = straight on; BRAKE and DRIFT stay, there is no GAS pedal; a double tap is nitro; the setting is saved; STICK is unchanged.
// usage: RFILE=<html> node tests/rctl.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.4&fixed=1&env=day',w:844,h:390,mobile:true,traffic:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:180000});
  const r=await T.ev(()=>{const {C,UI,IN}=RACER,o={};const cv=document.getElementById('gl'),rc=cv.getBoundingClientRect();
    const tch=(type,id,x,y)=>{const t=new Touch({identifier:id,target:cv,clientX:rc.left+x,clientY:rc.top+y});cv.dispatchEvent(new TouchEvent(type,{changedTouches:[t],touches:type=='touchend'?[]:[t],bubbles:true,cancelable:true}))};
    const ring=ROADS.find(q=>q.id=='ring'),i=Math.round(ring.n*.3);RACER.carPlace(ring.X[i],ring.Z[i],Math.atan2(ring.X[i+1]-ring.X[i],-(ring.Z[i+1]-ring.Z[i])),ring.Y[i]+.5);
    const run=n=>{for(let k=0;k<n;k++)RACER.frame(1000/60)};
    ctlSet(1);o.gasHidden=!!UI.bn.gas.hide;o.saved=localStorage.getItem('racer.ctl');
    const W=UI.w,H=UI.h;
    tch('touchstart',1,W*.2,H*.5);run(20);o.left={thr:IN.thr,steer:+C.steer.toFixed(2)};tch('touchend',1,W*.2,H*.5);run(20);o.rel={thr:IN.thr};
    tch('touchstart',2,W*.7,H*.4);run(20);o.right={thr:IN.thr,steer:+C.steer.toFixed(2)};
    tch('touchstart',3,W*.2,H*.4);run(20);o.both={thr:IN.thr,steer:+C.steer.toFixed(2)};tch('touchend',3,W*.2,H*.4);tch('touchend',2,W*.7,H*.4);run(30);
    const b=UI.bn.brake;tch('touchstart',4,b.x+b.w/2,b.y+b.h/2);run(5);o.brake=IN.brk;o.brThr=IN.thr;tch('touchend',4,b.x+b.w/2,b.y+b.h/2);run(5);
    const g=UI.bn.gas;tch('touchstart',5,g.x+g.w/2,g.y+g.h/2);run(5);o.gasSpotSteer=+C.steer.toFixed(2);tch('touchend',5,g.x+g.w/2,g.y+g.h/2);run(30);
    C.nos=1;IN.nitro=0;UI.zTapEnd=-1e9;/* (the frames here take no real time: earlier short holds would count as taps) */tch('touchstart',6,W*.4,H*.5);run(2);tch('touchend',6,W*.4,H*.5);run(2);tch('touchstart',7,W*.4,H*.5);run(2);o.nitro=IN.nitro;tch('touchend',7,W*.4,H*.5);
    IN.nitro=0;UI.zTapEnd=-1e9;tch('touchstart',8,W*.4,H*.5);run(40);UI.touches.get(8).t0-=1000;/* a 1 s hold */tch('touchend',8,W*.4,H*.5);run(2);tch('touchstart',9,W*.4,H*.5);run(2);o.longNoNitro=IN.nitro;tch('touchend',9,W*.4,H*.5);IN.nitro=0;run(30);
    ctlSet(0);o.gasBack=!UI.bn.gas.hide;tch('touchstart',10,W*.2,H*.5);run(3);tch('touchmove',10,W*.2+60,H*.5);run(20);o.stick={thr:IN.thr,steer:+C.steer.toFixed(2)};tch('touchend',10,W*.2+60,H*.5);
    return o});
  console.log(JSON.stringify(r));
  ok(r.gasHidden&&r.saved==='1','HALVES: no gas pedal, the setting is saved');
  ok(r.left.thr==1&&r.left.steer<-0.5&&r.rel.thr==0,'holding the left half steers left and goes ('+JSON.stringify(r.left)+'), letting go stops the gas');
  ok(r.right.thr==1&&r.right.steer>0.5,'the right half steers right and goes ('+JSON.stringify(r.right)+')');
  ok(r.both.thr==1&&Math.abs(r.both.steer)<0.15,'both halves: straight on ('+JSON.stringify(r.both)+')');
  ok(r.brake==1&&r.brThr==0,'BRAKE still works and is not gas');
  ok(r.gasSpotSteer>0.3,'where the gas pedal was is the right half now (steer '+r.gasSpotSteer+')');
  ok(r.nitro==1&&!r.longNoNitro,'a double tap is nitro ('+r.nitro+'), a hold then a tap is not ('+r.longNoNitro+')');
  ok(r.gasBack&&r.stick.thr==0&&r.stick.steer>0.5,'STICK again: the gas pedal is back, a drag on the left steers without gas ('+JSON.stringify(r.stick)+')');
  console.log('errs',T.errs.length?T.errs:0);ok(!T.errs.length,'no page errors');
  await T.close();console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
