const fs=require('fs');const src=fs.readFileSync(__dirname+'/../src/math.js','utf8').replace("if (typeof module !== 'undefined') module.exports = BM;","")+fs.readFileSync(__dirname+'/../src/worker.js','utf8');
const msgs=[];global.self={postMessage:m=>msgs.push(m)};global.performance=require('perf_hooks').performance;
new Function('self','performance',src)(global.self,global.performance);
const BM=require('../src/math.js');const L={shelves:8,perShelf:1600};
// tests: random invalid places near the edge -> clamped result valid, and no larger valid exists one step up; valid -> unchanged
const N=BM.N;let bad=0,cnt=0,moved=0;const r=BM.mulberry(5);
for(let t=0;t<12;t++){ const A=new Uint8Array(N);for(let i=0;i<N;i++)A[i]=94;if(t>3){for(let i=0;i<6;i++)A[N-1-i-(t%3)*2]=94-Math.floor(r()*3);} if(t>7)A[Math.floor(r()*N)]=Math.floor(r()*95);
  const c=BM.addrToCoords(A,L); // valid point near the end
  for(const dk of [1,7,1000]){ const s2=BM.sAdd(c.seg,c.seg.neg?-dk:dk), f2=BM.sAdd(c.floor,(t%2?-1:1)*dk);
    for(const [ff,ss] of [[c.floor,s2],[f2,c.seg],[f2,s2]]){ msgs.length=0; self.onmessage({data:{id:1,op:'clampPlace',f:ff,s:ss,side:0,L}}); const m=msgs[0]; cnt++;
      if(!m.ok){bad++;console.log('ERR',m.error);continue;} const f=BM.sNorm(m.f),s=BM.sNorm(m.s); if(!BM.coordsToAddr({side:0,shelf:0,vol:0,floor:f,seg:s},L)){bad++;console.log('invalid result');continue;}
      if(m.moved){moved++; // one step further out (same sign) must be invalid
        const which=m.which, v=which==='seg'?s:f, step=BM.sAdd(v,v.neg?-1:1); const cc={side:0,shelf:0,vol:0,floor:which==='seg'?f:step,seg:which==='seg'?step:s}; if(BM.coordsToAddr(cc,L)){bad++;console.log('not the nearest');}
        const orig=which==='seg'?ss:ff, keep=which==='seg'?ff:ss, kept=which==='seg'?f:s; if(!BM.sEq(BM.sNorm(keep),kept)){bad++;console.log('changed the other number')} if(BM.sNorm(orig).neg!==v.neg){bad++;console.log('sign changed')} }
    } } }
console.log('cases',cnt,'moved',moved,'bad',bad);
