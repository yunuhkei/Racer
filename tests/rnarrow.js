// (batch 148) Race routes keep off narrow roads: no event route (race, death race, takedown, trial) turns sharply (over 52 degrees) onto a road under 12 m wide that is not
// a town street; the circuits moved for this keep their distance. usage: RFILE=... node tests/rnarrow.js
const L=require('./rlib.js');
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:300,h:200,mobile:false,traffic:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  const o=await T.ev(()=>{const {ROADS}=RACER;const hw={};ROADS.forEach(r=>{const k=r.city?'city':r.style==1?'hwy':'road';(hw[k]=hw[k]||[]).push(+r.hw.toFixed(1))});
    const out=[];for(const ev of EV.list){if(!ev.R||ev.type=='escape')continue;const R=ev.R,p=R.pts,S=R.S;const LL=R.laps&&R.lapLen?R.lapLen:R.len;let j=0;
      const at=q=>{while(j<R.n-1&&S[j]<q)j++;while(j>0&&S[j-1]>=q)j--;return j};
      const tight=[];let last=-999;
      for(let q=20;q<LL-20;q+=5){const a=at(q-20),b=at(q),c=at(q+20);const h1=Math.atan2(p[b*3]-p[a*3],-(p[b*3+2]-p[a*3+2])),h2=Math.atan2(p[c*3]-p[b*3],-(p[c*3+2]-p[b*3+2]));const d=Math.abs(angd(h2,h1));
        if(d>0.9&&q-last>60){last=q;const k=at(q+35);const sn=navSnap(p[k*3],p[k*3+2],20);const k0=at(q-35);const s0=navSnap(p[k0*3],p[k0*3+2],20);
          const rd=sn?ROADS[sn.ri]:null,r0=s0?ROADS[s0.ri]:null;tight.push({s:Math.round(q),deg:Math.round(d*57.3),to:rd?rd.id:'?',hw:rd?+rd.hw.toFixed(1):0,from:r0?r0.id:'?',city:rd&&rd.city?1:0,x:Math.round(p[b*3]),z:Math.round(p[b*3+2])})}}
      out.push({id:ev.id,type:ev.type,len:Math.round(R.len),lap:Math.round(LL),laps:R.laps||1,tight})}
    const hs={};for(const k in hw){const a=hw[k].sort((x,y)=>x-y);hs[k]=[a.length,a[0],a[a.length>>1],a[a.length-1]]}
    return {hs,out}});
  let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
  const nar=o.out.filter(e=>e.tight.some(t=>t.hw<6&&!t.city));
  ok(nar.length==0,'no event route turns sharply onto a narrow road ('+nar.map(e=>e.id).join(', ')+')');
  const was={d_down:11568,t_desert:12452,x_desert:13698},tot=id=>{const e=o.out.find(q=>q.id==id);return e?e.lap*e.laps:0};
  ok(Object.keys(was).every(id=>tot(id)>=was[id]&&tot(id)<was[id]*1.15),'the moved circuits are no shorter and at most 15 % longer ('+Object.keys(was).map(id=>id+' '+(was[id]/1000).toFixed(1)+' -> '+(tot(id)/1000).toFixed(1)+' km').join(', ')+')');
  ok(T.errs.length==0,'no console errors');
  console.log(JSON.stringify(o.hs));for(const e of o.out){const n=e.tight.filter(t=>t.hw<7).length;console.log(e.id.padEnd(10),e.type.padEnd(6),'lap',e.lap,'x',e.laps,'turns>52deg',e.tight.length,'onto narrow(<7m)',n,JSON.stringify(e.tight.filter(t=>t.hw<7).map(t=>[t.s,t.deg,t.from+">"+t.to,t.hw,t.x,t.z])))}
  await T.close();process.exit(bad?1:0)})();
