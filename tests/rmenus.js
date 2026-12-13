// (batch 140) Menus: OK is the gold button on the LEFT of result cards and there is no RETRY after a win; a new card ignores taps for 0.45 s;
// DRIVE ON at a garage keeps the card closed; the big map pauses the game (offline); the pause console has a page per section and opens on GAME.
// usage: RFILE=<html> node tests/rmenus.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.4&fixed=1&env=day',w:844,h:390,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:180000});
  const r=await T.ev(()=>{const {C,UI,IN}=RACER,o={};
    const race=EV.list.find(e=>e.type=='race'),trial=EV.list.find(e=>e.type=='trial');
    const lab=k=>k.btns.map(b=>b.label+(b.col=='#ff7a1a'?'*':'')).join('/');
    o.win=lab(evResultCard(race,true,null,{t:100,place:1,n:5,pay:100}));
    o.lose=lab(evResultCard(race,true,null,{t:100,place:3,n:5,pay:0}));
    o.gold=lab(evResultCard(trial,true,null,{t:100,medal:3,pay:100}));
    o.silver=lab(evResultCard(trial,true,null,{t:100,medal:2,pay:100}));
    o.fail=lab(evResultCard(race,false,'WRECKED',{}));
    /* the tap guard: a card that just appeared */
    EV.card=evResultCard(race,true,null,{t:100,place:3,n:5,pay:0});UI.paused=false;hudDraw();const b0=EV.btns[0];
    o.early=(evTap(b0.x+b0.w/2,b0.y+b0.h/2),!!EV.card);EV.cardT=performance.now()-1000;o.late=(evTap(b0.x+b0.w/2,b0.y+b0.h/2),!EV.card);
    o.leftIsOk=b0.x<(EV.btns[1]?EV.btns[1].x:1e9);
    /* DRIVE ON at the home garage */
    const s=SAFE.pads.find(q=>q.id=='home');RACER.carPlace(s.pad.x,s.pad.z,s.yaw,s.y+.4);EV.card=null;EV.dismiss=null;SAFE.visit=null;
    for(let k=0;k<120*3;k++){IN.thr=0;C.vx=C.vz=0;RACER.worldStep(1/120);evMarkers()}
    o.gcard=EV.card&&EV.card.title;const dv=EV.card&&EV.card.btns.find(b=>b.label=='DRIVE ON');if(dv)dv.act();
    for(let k=0;k<120*2;k++){IN.thr=0;C.vx=C.vz=0;RACER.worldStep(1/120);evMarkers()}o.after=EV.card?EV.card.title:null;
    /* the map pauses the world (offline) */
    const ring=ROADS.find(q=>q.id=='ring'),i=Math.round(ring.n*.3);RACER.carPlace(ring.X[i],ring.Z[i],Math.atan2(ring.X[i+1]-ring.X[i],-(ring.Z[i+1]-ring.Z[i])),ring.Y[i]+.5);
    C.vx=Math.sin(C.yaw)*30;C.vz=-Math.cos(C.yaw)*30;mapOpenNow();const x0=C.x,z0=C.z,t0=TR.t||0;for(let k=0;k<30;k++)RACER.frame(1000/60);
    o.mapMoved=Math.hypot(C.x-x0,C.z-z0);UI.mapOpen=false;for(let k=0;k<30;k++)RACER.frame(1000/60);o.openMoved=Math.hypot(C.x-x0,C.z-z0);
    /* the pause console */
    pauseOpen();o.page=PAUSE.page;const L0=pauseLayout(UI.w,UI.h,UI.btnU||40);o.tabs=L0.b.filter(b=>b.tab).map(b=>b.id.slice(4)).join(',');
    PAUSE.btns=L0.b;const tb=L0.b.find(b=>b.id=='tab_sound');pauseTap(tb.x+tb.w/2,tb.y+tb.h/2);o.page2=PAUSE.page;pauseClose();pauseOpen();o.page3=PAUSE.page;pauseClose();
    return o});
  console.log(JSON.stringify(r));
  ok(r.win=='OK*'&&r.gold=='OK*','after a win the card has only OK (gold): race '+r.win+', trial gold '+r.gold);
  ok(r.lose=='OK*/RETRY'&&r.silver=='OK*/RETRY'&&r.fail=='OK*/RETRY','otherwise OK is first (gold, left) and RETRY second: '+r.lose+', '+r.silver+', '+r.fail);
  ok(r.leftIsOk,'OK is drawn on the left');
  ok(r.early&&r.late,'a new card ignores a tap for 0.45 s ('+r.early+'), then OK closes it ('+r.late+')');
  ok(r.gcard=='HOME GARAGE'&&r.after==null,'DRIVE ON at the garage closes its card and it stays closed ('+r.gcard+' -> '+r.after+')');
  ok(r.mapMoved<0.01&&r.openMoved>3,'the big map pauses the game (car moved '+r.mapMoved.toFixed(2)+' m with it open, '+r.openMoved.toFixed(1)+' m after)');
  ok(r.tabs=='game,controls,sound,graphics,saves,online'&&r.page==0&&r.page2==2&&r.page3==0,'pause console tabs '+r.tabs+'; opens on GAME, a tab switches page ('+r.page2+'), it reopens on GAME');
  console.log('errs',T.errs.length?T.errs:0);ok(!T.errs.length,'no page errors');
  await T.close();console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
