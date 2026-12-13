// Batch 149: gas stations spread out and more of them (none within 600 m of another; was 18 with three pairs 150-225 m apart), Margo's stays where the story needs it,
// and each roadside stop's lot sits level with its road (no bank between the road and the forecourt).
// usage: node racer/tests/rgas.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:300,h:200,mobile:false,traffic:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:300000});
  const o=await T.ev(()=>{const sc=RACER.R.stats.scenery.at.gas.map(g=>[g[0],g[1]]);const rs=RSTOPS.filter(p=>p.kind==0).map(p=>[p.x,p.z]);const all=sc.concat(rs);
    let nn=1e9;for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)nn=Math.min(nn,Math.hypot(all[i][0]-all[j][0],all[i][1]-all[j][1]));
    const m=storyGas?storyGas():null;let mg=1e9;for(const p of RSTOPS)if(p.kind==0)mg=Math.min(mg,Math.hypot(p.x+1794,p.z-2027));
    /* the lot: ground at points across it vs the road's height */
    let worst=0,wi='';for(const p of RSTOPS){const ax=-p.sn*p.side,az=p.cs*p.side;for(const u of [-.8,0,.8])for(const v of [-.6,0,.6]){const x=p.x+p.cs*u*p.hl+ax*v*p.hw,z=p.z+p.sn*u*p.hl+az*v*p.hw,d=Math.abs(terrainH(x,z)-p.y);if(d>worst){worst=d;wi=p.road}}}
    return{n:all.length,sc:sc.length,rs:rs.length,nn:Math.round(nn),mg:Math.round(mg),stops:RSTOPS.length,worst:+worst.toFixed(2),wi}});
  ok(o.n>18&&o.nn>=600,o.n+' gas stations ('+o.rs+' roadside, '+o.sc+' in the scenery; there were 18), the closest two '+o.nn+' m apart');
  ok(o.mg==758,"Margo's on the coast is still the same gas station ("+o.mg+' m from the story\'s point, as before)');
  ok(o.worst<0.6,'every roadside lot ('+o.stops+') is level with its road (worst '+o.worst+' m, '+o.wi+')');
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
