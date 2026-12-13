// (batch 155) Cutscenes as little movies (75_cine.js): plays the story's scenes with a cast on a road and checks what happens in them, with screenshots.
//  1 Jules's wreck (chapter 4): the Kestrel and two Disciples come past, Abel puts the Kestrel off the road onto its roof, Abel's car explodes, Silas drives on;
//    the lines wait for the crash, the scene is not much longer than its voices, nothing hits your car.
//  2 the police scene before an escape: the police cars come up behind you with their lights on and stop behind you, not on you.
//  3 the prologue: Jules pulls in and leaves; the camera goes with the car.
//  4 the cast is gone after a scene (the Kestrel after the next one), no errors.
//  usage: RFILE=build.html RACER_OUT=dir node tests/rcine.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};const OUT=process.env.RACER_OUT||'.';
(async()=>{const T=await L.launch({q:'go=1&scale=.6&fixed=1&story=new',w:640,h:360,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  /* the scene runs in steps of 1/60 s from the page; shots are taken between them */
  await T.ev(()=>{UI.paused=true;window.__cs={};
    window.__place=(id,f)=>{const r=ROADS.find(q=>q.id==id),i=Math.round(f*r.n),a=Math.atan2(r.X[i+1]-r.X[i],-(r.Z[i+1]-r.Z[i]));RACER.carPlace(r.X[i]+Math.cos(a)*r.hw*.45,r.Z[i]+Math.sin(a)*r.hw*.45,a,r.Y[i]+.5);C.vx=C.vz=0;for(const c of TR.cars)if(c.alive&&Math.hypot(c.x-C.x,c.z-C.z)<400)trKill(c,0)};
    window.__run=(sec)=>{const S=window.__cs;for(let f=0;f<sec*60;f++){UI.paused=false;RACER.worldStep(1/120);RACER.worldStep(1/120);UI.paused=true;R.time+=1/60;R.alpha=1;fxUpdate(1/60);RACER.camStep(1/60,false);S.t=(S.t||0)+1/60;
        if(!STORY.dlg){S.done=S.done||S.t;continue}
        S.maxD=Math.max(S.maxD||0,...CINE.cast.map(q=>q.c&&q.c.alive?Math.hypot(q.c.x-C.x,q.c.z-C.z):0));
        for(const q of CINE.cast)if(q.c&&q.c.alive&&q.c.state!=1)S.minP=Math.min(S.minP??1e9,Math.hypot(q.c.x-C.x,q.c.z-C.z));
        S.booms=CINE.nb-(S.nb0??(S.nb0=CINE.nb));S.hp=Math.min(S.hp??1,1-(C.dmg||0));S.sp=Math.max(S.sp||0,C.speed)}
      return S.done||0};
    window.__scene=(sc)=>{window.__cs={};STORY.on=true;storyScene(sc,()=>{window.__cs.end=1})};
  });
  const shot=async(n)=>{await T.ev(()=>{RACER.renderOnce(UI.cw,UI.ch)});await T.page.screenshot({path:OUT+'/cine_'+n+'.png'})};
  const run=s=>T.ev(s=>window.__run(s),s);
  const step=(ch,id)=>T.ev(([ch,id])=>{const st=STORY_CH[ch].steps.find(s=>s.id==id);return !!st},[ch,id]);
  /* ---- 1 the wreck ---- */
  await T.ev(()=>{__place('sh',.35);const st=STORY_CH[4].steps.find(s=>s.id=='wreck');const vd=st.lines.map(l=>storyDur(l));window.__vd=vd.reduce((a,b)=>a+b,0);__scene(st)});
  const W={};for(let k=0;k<70;k++){await run(.5);const s=await T.ev(()=>({i:STORY.dlg?STORY.dlg.i:-1,sh:STORY.shot,on:CINE.on,b:CINE.booms.length,k:(()=>{const c=cineWho('kestrel');return c?{st:c.state,roll:+(c.roll||0).toFixed(2),air:c.air,d:Math.round(Math.hypot(c.x-C.x,c.z-C.z))}:null})(),a:(()=>{const c=cineWho('abel');return c?{st:c.state,d:Math.round(Math.hypot(c.x-C.x,c.z-C.z)),dmg:c.dmg}:null})()}));
    if(s.i<0)break;W.last=s;if(s.b&&!W.boomShot){W.boomShot=1;await shot('1_boom');await run(.45);await shot('1_boom2')}if(s.k&&s.k.st==1&&!W.flipShot&&s.k.air){W.flipShot=1;await shot('1_flip')}if(s.i==1&&!W.s2){W.s2=1;await shot('1_silas')}if(s.i==2&&!W.s3){W.s3=1;await run(3);await shot('1_kestrel')}}
  const R1=await T.ev(()=>{const c=cineWho('kestrel');return{S:window.__cs,vd:window.__vd,kroll:c?+Math.abs(c.roll).toFixed(2):null,kst:c?c.state:null,cast:CINE.cast.map(q=>q.id),dlg:!!STORY.dlg}});
  console.log('     ',JSON.stringify(R1),JSON.stringify(W.last));
  ok(R1.S.booms>=1,'1 the wreck: '+R1.S.booms+' explosion(s) (Abel\'s car)');
  ok(R1.kroll!=null&&Math.abs(R1.kroll-Math.PI)<0.3&&R1.kst==1,'1 the Kestrel lies on its roof at the end (roll '+R1.kroll+'), kept for the next scene: ['+R1.cast+']');
  ok(!R1.dlg&&R1.S.done>0&&R1.S.done<R1.vd+14,'1 the scene took '+(+R1.S.done).toFixed(1)+' s (its voices '+R1.vd.toFixed(1)+' s; the first line waits for the crash)');
  ok(R1.S.hp>.98&&R1.S.minP>3,'1 nothing hit your car (health '+(R1.S.hp*100).toFixed(0)+' %, closest moving cast car '+(R1.S.minP||0).toFixed(1)+' m)');
  /* the help scene: the Kestrel is shown, then gone */
  await T.ev(()=>{const st=STORY_CH[4].steps.find(s=>s.id=='help');__scene(st)});await run(2);await shot('1_help');
  const shotOn=await T.ev(()=>CINE.on);await run(40);
  const R1b=await T.ev(()=>({cast:CINE.cast.length,dlg:!!STORY.dlg}));
  ok(shotOn=='kestrel'&&R1b.cast==0&&!R1b.dlg,'1 the help scene opens on the Kestrel ('+shotOn+') and takes it away at its end ('+R1b.cast+' left)');
  /* ---- 2 the police ---- */
  await T.ev(()=>{__place('ring',.3);const st=STORY_CH[1].steps.find(s=>s.id=='heat');__scene({lines:st.pre,cast:st.preCast})});
  let cops=null;for(let k=0;k<70;k++){await run(.5);const s=await T.ev(()=>({i:STORY.dlg?STORY.dlg.i:-1,c:CINE.cast.map(q=>({id:q.id,d:Math.round(Math.hypot(q.c.x-C.x,q.c.z-C.z)),v:+q.c.v.toFixed(1),s:q.c.siren})),sir:CINE.siren}));if(s.i<0)break;cops=s;if(k==4)await shot('2_cops_pass');if(s.i==1&&!cops.sh){cops.sh=1;await shot('2_cops_stop')}}
  const R2=await T.ev(()=>({S:window.__cs,cast:CINE.cast.length}));
  console.log('     ',JSON.stringify(cops),JSON.stringify(R2.S));
  ok(cops&&cops.c.length==2&&cops.c.every(c=>c.s&&c.d>8&&c.d<80&&c.v<6)&&R2.S.hp>.98,'2 two police cars came up behind you with lights on and stopped '+(cops?cops.c.map(c=>c.d+' m').join(', '):'?')+' away (moving '+(cops?cops.c.map(c=>c.v).join(', '):'?')+' m/s); your health '+(R2.S.hp*100).toFixed(0)+' %');
  ok(R2.cast==0,'2 and are gone when the scene ends');
  /* ---- 3 the prologue ---- */
  await T.ev(()=>{__place('cr',.55);const st=STORY_CH[1].steps.find(s=>s.k=='scene');__scene(st)});
  let J={};for(let k=0;k<120;k++){await run(.5);const s=await T.ev(()=>{const l=STORY.dlg&&STORY.dlg.lines[STORY.dlg.i];return{i:STORY.dlg?STORY.dlg.i:-1,txt:l?l[1]:'',sh:STORY.shot,on:CINE.on,j:STORY.actor&&STORY.actor.c&&STORY.actor.c.alive?Math.round(Math.hypot(STORY.actor.c.x-C.x,STORY.actor.c.z-C.z)):-1,cam:Math.round(Math.hypot(CAM.x-C.x,CAM.z-C.z))}});if(s.i<0)break;
    if(/pulls in hard/.test(s.txt)){J.inMax=Math.max(J.inMax||0,s.cam);if(!J.a){J.a=1;await run(1.5);await shot('3_arrive')}}
    if(/leaves/.test(s.txt)){J.out=Math.max(J.out||0,s.j);J.camJ=await T.ev(()=>{const c=STORY.actor&&STORY.actor.c;return c&&c.alive?Math.round(Math.hypot(CAM.x-c.x,CAM.z-c.z)):-1});if(!J.b){J.b=1;await run(1.2);await shot('3_leave')}}
    if(/leaves/.test(s.txt)||/pulls in/.test(s.txt))J.sh=(J.sh||'')+s.sh[0]}
  console.log('     ',JSON.stringify(J));
  ok(J.inMax>25&&J.camJ>0&&J.camJ<14,'3 the prologue: the camera waits down the road as Jules pulls in ('+J.inMax+' m from you), then goes with the car as it leaves ('+J.camJ+' m behind it)');
  console.log('errs',T.errs.length?T.errs:0);await T.close();process.exit(bad||T.errs.length?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
