// (batch 143) Rewards: a takedown gives health and boost in every mode, more for a harder crash; a takedown event runs until its clock runs out
// (it no longer ends at the gold number) and counts every takedown.
// usage: RFILE=<html> node tests/rtdreward.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.4&fixed=1&env=day',w:844,h:390,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:180000});
  const r=await T.ev(()=>{const {C,UI,IN}=RACER,o={};UI.paused=true;
    const hurt=()=>{dmgReset();DMG.total=DMG_POOL*0.5;dmgEffects();BOOST.pend=0};
    const fake=(kind,E)=>({kind,race:null,kickE:E,pHitE:0,tdPaid:0});
    /* free roam: a cop taken down, soft and hard */
    hurt();const h0=DMG.hp;boostTakedown(fake(1,1.7e5));o.soft={hp:+(DMG.hp-h0).toFixed(3),boost:+BOOST.pend.toFixed(2)};
    hurt();boostTakedown(fake(1,5e6));o.hard={hp:+(DMG.hp-h0).toFixed(3),boost:+BOOST.pend.toFixed(2)};
    const once=fake(1,1e6);hurt();boostTakedown(once);const h1=DMG.hp;boostTakedown(once);o.once=DMG.hp==h1;
    hurt();boostTakedown(fake(0,5e6));o.civ=DMG.hp==h0;
    /* a takedown event: take down more than the gold number, it keeps running */
    const ev=EV.list.find(e=>e.type=='rage');evStart(ev);for(let k=0;k<120*4;k++)RACER.worldStep(1/120);
    let n=0;for(let k=0;k<120*40&&EV.run;k++){IN.thr=1;RACER.worldStep(1/120);if(k%240==0){const c=EV.run.racers.find(q=>q.alive&&q.state==3&&q.race);if(c){c.state=1;c.byP=1;evTakedown(c);boostTakedown(c);n++}}}
    o.ev={n,running:!!EV.run,wrecks:EV.run?EV.run.wrecks:-1,gold:ev.goals[2],t:EV.run?+EV.run.t.toFixed(0):null,secs:ev.secs};
    if(EV.run){EV.run.t=ev.secs+EV.run.bonus+1;RACER.worldStep(1/120)}o.after={running:!!EV.run,card:EV.card&&EV.card.lines[0][0]};
    return o});
  console.log(JSON.stringify(r));
  ok(r.soft.hp>=0.045&&r.soft.hp<=0.06&&r.hard.hp>=0.14&&r.hard.hp<=0.16,'health per takedown: soft crash +'+Math.round(r.soft.hp*100)+' %, hard crash +'+Math.round(r.hard.hp*100)+' %');
  ok(r.hard.boost>r.soft.boost&&r.soft.boost>=0.25,'boost per takedown grows with the crash: '+r.soft.boost+' -> '+r.hard.boost+' of a tank');
  ok(r.once&&r.civ,'paid once per car; a traffic car is not a takedown');
  ok(r.ev.running&&r.ev.wrecks>r.ev.gold,'a takedown event keeps going past the gold number ('+r.ev.wrecks+' takedowns, gold '+r.ev.gold+', '+r.ev.t+' s of '+r.ev.secs+')');
  ok(!r.after.running&&/TAKEDOWNS/.test(r.after.card||''),'and ends when the clock runs out: "'+r.after.card+'"');
  console.log('errs',T.errs.length?T.errs:0);ok(!T.errs.length,'no page errors');
  await T.close();console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
