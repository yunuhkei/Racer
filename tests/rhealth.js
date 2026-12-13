// (batch 152) Health stations (the drive-through repair shops) all over the map: at least 24, never two within 600 m, no stretch of open main road more than 1.9 km from one (as the crow flies),
// and the ground level with the road under the bay and along the slip road (the station sits flush with the road, no step, no grass through the paving).
// usage: node racer/tests/rhealth.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:240,h:160,mobile:false,traffic:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  const R=await T.ev(()=>{const P=REPAIRS;let minD=1e9;for(const a of P)for(const b of P)if(a!==b)minD=Math.min(minD,Math.hypot(a.x-b.x,a.z-b.z));
    /* the farthest any point of the open main roads (wide, outside the towns) is from a station, as the crow flies */
    let far=0,farAt='';for(const r of ROADS){if(r.city||r.hw<7||r.style==5)continue;for(let i=0;i<r.n;i+=4){const x=r.X[i],z=r.Z[i];let d=1e9;for(const p of P)d=Math.min(d,Math.hypot(p.x-x,p.z-z));if(d>far){far=d;farAt=r.id+'@'+Math.round(x)+','+Math.round(z)}}}
    /* the ground under the bay (where the car drives, against the road beside it: on a hill the bay slopes with the road) and under the slip road where it is off the road (3 m out or more, not under the road itself): level with the road */
    let bay=0,slip=0,slipAt='';for(const p of P){repairPath(p);const nx=-p.sn*p.side,nz=p.cs*p.side;
      for(let a=-p.L/2;a<=p.L/2;a+=1){const ky=p.py[Math.round((a+p.rA-4)/2)];for(let b=-3;b<=3;b+=1){const h=terrainH(p.x+p.cs*a+nx*b,p.z+p.sn*a+nz*b);bay=Math.max(bay,Math.abs(h-ky))}}
      for(let k=0;k<p.pn;k++){if(p.sep[k]<3)continue;const x=p.path[k*2],z=p.path[k*2+1],t=[p.path[Math.min(p.pn-1,k+1)*2]-p.path[Math.max(0,k-1)*2],p.path[Math.min(p.pn-1,k+1)*2+1]-p.path[Math.max(0,k-1)*2+1]],tl=Math.hypot(t[0],t[1])||1;
        for(const b of[-2.9,0,2.9]){const X=x-t[1]/tl*b,Z=z+t[0]/tl*b;if(roadAt(X,Z,p.py[k]+1))continue;const e=Math.abs(terrainH(X,Z)-p.py[k]);if(e>slip){slip=e;slipAt=p.id+' k'+k}}}}
    return{n:P.length,minD,far,farAt,bay,slip,slipAt,roads:[...new Set(P.map(p=>p.road))].length}});
  console.log('     '+JSON.stringify(R));
  ok(R.n>=24,R.n+' health stations on the map (at least 24; 9 before batch 152), on '+R.roads+' roads');
  ok(R.minD>=600,'never two within 600 m (closest '+Math.round(R.minD)+' m; two pairs stood 670 and 770 m apart before)');
  ok(R.far<1900,'no open main road is more than 1.9 km from a station, as the crow flies (farthest '+Math.round(R.far)+' m, '+R.farAt+'; 2.7 km before)');
  ok(R.bay<0.3,'the ground in every bay is level with the road (worst '+R.bay.toFixed(2)+' m)');
  ok(R.slip<0.4,'the ground under every slip road is level with it, edge to edge (worst '+R.slip.toFixed(2)+' m, '+R.slipAt+'; 0.56 m before)');
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
