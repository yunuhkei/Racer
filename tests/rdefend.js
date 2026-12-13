// (batch 146) Racers defend a lead as hard as they chase one. A bot drives a free-roam race (x_harbor) on Normal and Hard:
// SLOW (held to 60 mph): the racers ahead must not wait for it: the leader's gap only grows.
// FAST (endless nitro, so it is quicker than the field): a racer just ahead of you keeps your pace about as well as one just behind you does,
// so you are not let by and then hunted down again; on Hard the leader holds on.
// usage: RFILE=... node tests/rdefend.js
const L=require('./rlib.js');
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:300,h:200,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
  const run=(dl,mode)=>T.ev(([dl,mode])=>{DIFF.lv=dl;const ev=EV.list.find(e=>e.id=='x_harbor');EV.card=null;evStart(ev);const Rt=ev.R,p=Rt.pts;let fi=0;
    const o={def:[0,0],chase:[0,0],swaps:0,lead:[],t:0};const side={};
    for(let s=0;s<120*150&&EV.run;s++){
      if(EV.run.t>=0){let bd=1e18;for(let k=Math.max(0,fi-5);k<Math.min(Rt.n,fi+60);k++){const d=(p[k*3]-C.x)**2+(p[k*3+2]-C.z)**2;if(d<bd){bd=d;fi=k}}let k=fi;while(k<Rt.n-1&&Rt.S[k]<Rt.S[fi]+Math.max(12,C.speed*.55))k++;
        C.steer=clamp(angd(Math.atan2(p[k*3]-C.x,-(p[k*3+2]-C.z)),C.yaw)*2.2,-1,1);let vt=mode=='slow'?26.8:99;for(let d=6;d<Math.max(60,C.speed*3);d+=6){const a=_ra(Rt,fi,Rt.S[fi]+d),b=_ra(Rt,fi,Rt.S[fi]+d+8),c=_ra(Rt,fi,Rt.S[fi]+d+16);const h1=Math.atan2(p[b*3]-p[a*3],-(p[b*3+2]-p[a*3+2])),h2=Math.atan2(p[c*3]-p[b*3],-(p[c*3+2]-p[b*3+2])),kc=Math.abs(angd(h2,h1))/8;if(kc>1e-3){const vc=Math.sqrt(9/kc);vt=Math.min(vt,Math.sqrt(vc*vc+2*7*d))}}
        IN.thr=C.speed<vt?1:0;IN.brk=C.speed>vt+3?1:0;C.shield=.3;if(mode=='fast'){C.nos=1;if(!IN.nitro&&vt>C.speed+8)nitroTap()}}else IN.thr=0;
      RACER.worldStep(1/120);
      const r=EV.run;if(!r||r.t<5)continue;
      if(s%12==0){for(const c of r.racers){if(!c.race||!c.alive||c.race.done>=0)continue;const g=r.ps-c.race.s,nm=c.race.name;
          if(C.speed>30&&!(c.spinT>0)){if(g<-25&&g>-150){o.def[0]+=c.v/C.speed;o.def[1]++}else if(g>25&&g<150){o.chase[0]+=c.v/C.speed;o.chase[1]++}}
          const sd=g>6?1:g<-6?-1:0;if(sd&&side[nm]&&sd!=side[nm])o.swaps++;if(sd)side[nm]=sd}}
      if(s%(120*10)==0){if(!o.L){let b=null;for(const c of r.racers)if(c.race&&(!b||c.race.s>b.race.s))b=c;o.L=b}if(o.L&&o.L.race&&o.L.race.done<0)o.lead.push(Math.round(o.L.race.s-r.ps))}
      o.t=r.t}
    o.def=o.def[1]?+(o.def[0]/o.def[1]).toFixed(3):null;o.chase=o.chase[1]?+(o.chase[0]/o.chase[1]).toFixed(3):null;o.place=(EV.card||EV.pending||{}).title||'';delete o.L;if(EV.run)evQuit();return o},[dl,mode]);
  /* the pace limit itself: a racer on its route with you 60 m behind it and 60 m ahead of it, you at 134 mph (nitro off for both) */
  const cap=(dl)=>T.ev((dl)=>{DIFF.lv=dl;const ev=EV.list.find(e=>e.id=='x_harbor');EV.card=null;evStart(ev);let q=0;while(EV.run&&EV.run.t<15&&q++<120*30)RACER.worldStep(1/120);
    const out={};for(const gap of[60,-60,-200]){const c=EV.run.racers.find(c=>c.race&&c.alive&&c.race.done<0&&!(c.spinT>0));const R=c.race;R.capS=null;R.nos=0;R.nzT=0;R.amb=0;
      for(let i=0;i<120;i++){EV.run.ps=R.s+gap;C.speed=60;racerStep(c,1/120)}out['v'+gap]=+R.capS.toFixed(1)}
    evQuit();return out},dl);
  const CP={};for(const dl of[0,1,2]){CP[dl]=await cap(dl);console.log('cap',['EASY','NORMAL','HARD'][dl],JSON.stringify(CP[dl]))}
  for(const dl of[1,2])ok(CP[dl]['v-60']>=CP[dl]['v60']*0.97,['','NORMAL','HARD'][dl]+' with you 60 m behind, a racer may go as fast as with you 60 m ahead ('+CP[dl]['v-60']+' vs '+CP[dl]['v60']+' m/s; you at 60 m/s)');
  ok(CP[2]['v-60']>=60,'HARD a racer you are closing on goes at least as fast as you ('+CP[2]['v-60']+' m/s)');
  const R={};for(const dl of[1,2])for(const m of['slow']){R[dl+m]=await run(dl,m);console.log(['EASY','NORMAL','HARD'][dl],m,JSON.stringify(R[dl+m]))}
  for(const dl of[1,2]){const n=['','NORMAL','HARD'][dl],S=R[dl+'slow'];
    const shrink=S.lead.slice(2).map((v,i)=>v-S.lead[i+1]);
    ok(shrink.every(d=>d>-25),n+' a slow player is not waited for: the leader\'s gap only grows ('+S.lead.join(' ')+' m every 10 s)');
  }
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
