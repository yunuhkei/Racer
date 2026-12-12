// (batch 131) ONLINE: two copies of the game connect through a local PeerServer (npm package 'peer'; PEER_MOD=<path to it> if it is not installed here),
// see each other's car, and race an event together (invite, join, a shared start, who won).
const L=require('./rlib.js');
let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const pm=process.env.PEER_MOD||'peer',{ExpressPeerServer}=require(pm),http=require('http'),express=require(pm=='peer'?'express':require('path').join(pm,'..','express'));
  const app=express(),srv=http.createServer(app);app.use('/',ExpressPeerServer(srv,{path:'/'}));srv.listen(9000,'127.0.0.1');
  await L.sleep(500);
  const q='go=1&peerhost=127.0.0.1&peerport=9000';
  const A=await L.launch({q,w:667,h:375}),B=await L.launch({q,w:667,h:375});
  for(const T of[A,B])await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:180000});
  const lib=await A.ev(()=>typeof Peer);ok(lib=='function','1 the connection library is in the page ('+lib+')');
  await A.ev(()=>{NET.name='ALPHA';netHost()});
  await A.page.waitForFunction(()=>NET.peer&&NET.peer.open,null,{timeout:20000}).catch(async e=>{console.log('host status:',await A.ev(()=>NET.status),A.errs.slice(0,3));throw e});
  const code=await A.ev(()=>NET.code);
  await B.ev(c=>{NET.name='BRAVO';netJoin(c)},code);
  let con=false;try{await B.page.waitForFunction(()=>NET.on&&NET.them,null,{timeout:30000});await A.page.waitForFunction(()=>NET.on&&NET.them,null,{timeout:10000});con=true}catch(e){}
  const st=await B.ev(()=>NET.status);
  ok(con,'2 the guest joins with the code '+code+' ('+st+')');
  if(!con){await A.close();await B.close();srv.close&&srv.close();process.exit(1)}
  const nm=await Promise.all([A.ev(()=>NET.them.name),B.ev(()=>NET.them.name)]);
  ok(nm[0]=='BRAVO'&&nm[1]=='ALPHA','3 each sees the other\'s name ('+nm.join(' / ')+')');
  /* both on the ring road, A 25 m ahead of B; A drives on */
  const place=(T,f)=>T.ev(f=>{const {ROADS}=RACER;const r=ROADS.find(q=>q.id=='ring'),i=Math.max(1,Math.round(f*r.n)),a=Math.atan2(r.X[i+1]-r.X[i],-(r.Z[i+1]-r.Z[i]));RACER.carPlace(r.X[i]+Math.cos(a)*r.hw*.5,r.Z[i]+Math.sin(a)*r.hw*.5,a,r.Y[i]+.5);RACER.camStep(0,true)},f);
  await place(A,.3005);await place(B,.3);
  await L.sleep(2500);
  const s=await Promise.all([A.ev(()=>({x:RACER.C.x,z:RACER.C.z})),B.ev(()=>{const c=NET.car;return c&&{x:c.x,z:c.z,seen:c.seen,drawn:RACER.TR?RACER.TR.drawn:null,rtt:Math.round(NET.rtt)}})]);
  const d=s[1]?Math.hypot(s[0].x-s[1].x,s[0].z-s[1].z):1e9;
  ok(s[1]&&s[1].seen&&d<3,'4 the guest has the host\'s car where the host is ('+d.toFixed(2)+' m off, round trip '+(s[1]&&s[1].rtt)+' ms)');
  await B.page.screenshot({path:L.SP+'/shots/net_guest.png'});
  /* 5 a race together: the host starts, the guest joins, both start within a moment of each other */
  const id=await A.ev(()=>{const ev=EV.list.find(e=>e.type=='race'&&!e.story&&!e.street);netEvStart(ev);return ev.id});
  await B.page.waitForFunction(()=>EV.card&&EV.card.title=='RACE INVITE',null,{timeout:10000}).catch(()=>{});
  const inv=await B.ev(()=>EV.card&&EV.card.title+' / '+EV.card.sub);
  ok(/RACE INVITE/.test(inv||''),'5 the guest gets the invite ('+inv+')');
  await B.ev(()=>EV.card.btns[0].act());
  await Promise.all([A.page.waitForFunction(()=>EV.run,null,{timeout:10000}),B.page.waitForFunction(()=>EV.run,null,{timeout:10000})]).catch(()=>{});
  const t0=await Promise.all([A.ev(()=>EV.run&&[EV.run.ev.id,Date.now()-0]),B.ev(()=>EV.run&&[EV.run.ev.id,Date.now()-0])]);
  ok(t0[0]&&t0[1]&&t0[0][0]==id&&t0[1][0]==id,'  both are in '+id);
  /* 6 the finish: the host is 2.4 s faster */
  await A.ev(()=>{EV.run.t=100;evFinish(true)});await B.ev(()=>{EV.run.t=102.4;evFinish(true)});
  await L.sleep(1500);
  const res=await Promise.all([A.ev(()=>NET.lastRes),B.ev(()=>NET.lastRes)]);
  ok(res[0]=='YOU BEAT BRAVO  BY 2.4 S'&&res[1]=='ALPHA WON  BY 2.4 S','6 who won: "'+res[0]+'" / "'+res[1]+'"');
  /* 7 leaving */
  await B.ev(()=>netLeave());await L.sleep(1500);
  const gone=await A.ev(()=>({on:NET.on,car:!!NET.car,st:NET.status}));
  ok(!gone.on&&!gone.car,'7 when the guest leaves the host is told ('+gone.st+')');
  ok(!A.errs.length&&!B.errs.length,'no page errors '+JSON.stringify(A.errs.concat(B.errs).slice(0,4)));
  await A.close();await B.close();try{srv.close()}catch(e){}
  console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0);
})();
