// Batch 147: in a race the minimap shows the route ahead (the event's own route, ~2.5 km), not just the shortest line to the next checkpoint.
// usage: node racer/tests/rminiroute.js
const L=require('./rlib.js');let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
(async()=>{
  const T=await L.launch({q:'go=1&scale=.3&fixed=1',w:480,h:270,mobile:false,traffic:false});
  await T.page.waitForFunction(()=>window.RACER&&window.RACER.BOOT.genMs,null,{timeout:120000});
  for(const id of ['x_down','t_ring','d_down']){
    const r=await T.ev((id)=>{const {UI}=RACER;UI.paused=true;const ev=EV.list.find(e=>e.id==id);if(!ev)return null;evStart(ev);for(let s=0;s<240;s++)RACER.worldStep(1/120);
      /* a recording canvas context: count the route points and the checkpoint dots */
      let pts=[],arcs=0,txt=[];const ctx=new Proxy(document.createElement('canvas').getContext('2d'),{get(t,k){if(k=='lineTo'||k=='moveTo')return(x,z)=>pts.push([x,z]);if(k=='arc')return()=>arcs++;if(k=='fillText')return(s)=>txt.push(s);const v=t[k];return typeof v=='function'?v.bind(t):v},set(t,k,v){t[k]=v;return true}});
      const pxm=0.1,drew=evMiniRoute(ctx,pxm,1);let len=0;for(let i=1;i<pts.length;i++)len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
      /* the overlay with mini=true hides the plain checkpoint line */
      let navPts=0;const c2=new Proxy(document.createElement('canvas').getContext('2d'),{get(t,k){if(k=='lineTo')return()=>navPts++;const v=t[k];return typeof v=='function'?v.bind(t):v},set(t,k,v){t[k]=v;return true}});
      const hadNav=!!NAV.route;navMapOverlay(c2,pxm,1,true);const evPts=pts.length;evQuit();
      return{drew,len:Math.round(len/pxm),evPts,arcs,txt,hadNav,navPts}},id);
    if(!r){ok(false,id+' missing');continue}
    ok(r.drew&&r.len>1500&&r.len<2700,id+': the minimap draws '+r.len+' m of the route ahead ('+r.evPts+' points)');
    ok(r.arcs>=2&&r.txt.length>=2,id+': the next checkpoints are numbered ('+r.txt.join(', ')+')');
  }
  ok(T.errs.length==0,'no console errors '+T.errs.slice(0,3).join(' | '));
  await T.close();process.exit(bad?1:0)})();
