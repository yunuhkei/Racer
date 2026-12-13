// Batch 151: a traffic car far off is the same car as up close. Each type draws its own far body (15 types used to borrow the plain sedan, hatch, SUV or van body and
// changed into another car at 46 m), and that far body has the near body's size: width, height and length within 12 %. The frame cost: tests/rbudget.js.
// usage: node racer/tests/rfarcar.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:300,h:200,mobile:false,traffic:true});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  const o=await T.ev(()=>{const bb=B=>{const P=B.P;let a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(let i=0;i<P.length;i+=3)for(let k=0;k<3;k++){a[k]=Math.min(a[k],P[i+k]);b[k]=Math.max(b[k],P[i+k])}return b.map((v,k)=>v-a[k])};
    const shared=[],off=[];
    for(let i=0;i<TTYPES.length;i++){const f=TRM.far[i];if(f!==i){shared.push(TTYPES[i].n+'->'+TTYPES[f].n);continue}
      if(TTYPES[i].rc)continue;const n=bb(trGenType(i)),fb=bb(trFarOf(i)),r=n.map((v,k)=>fb[k]/v);if(r.some(x=>Math.abs(x-1)>0.12))off.push(TTYPES[i].n+' '+r.map(x=>x.toFixed(2)).join('/'))}
    return{n:TTYPES.length,shared,off}});
  ok(o.shared.length==0,'every one of the '+o.n+' traffic types draws its own far body'+(o.shared.length?' (shared: '+o.shared.join(', ')+')':''));
  ok(o.off.length==0,'each far body is the near car\'s size (width/height/length within 12 %)'+(o.off.length?': '+o.off.join(', '):''));
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
