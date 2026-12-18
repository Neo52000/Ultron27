'use strict';
const {compare}=require('./core.cjs');
const categories=['bugfix','test-writing','review','research','resumption'];
const median=values=>{const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;};
function evaluateCampaign(pairs,{mode='measured'}={}){
  if(!['measured','synthetic'].includes(mode))throw Error('Invalid campaign mode');
  if(!Array.isArray(pairs)||pairs.length<20||pairs.length>1000)throw Error('20 to 1000 unique paired fixtures required');
  const ids=new Set(),counts=Object.fromEntries(categories.map(k=>[k,0])),results=[];
  for(const p of pairs){
    if(!p||!Object.hasOwn(counts,p.category)||!p.baseline||!p.candidate)throw Error('Incomplete fixture');
    const a=p.baseline,b=p.candidate;
    for(const k of ['engine','model','version','baseCommit','protocolId','tokenAccounting'])if(a[k]!==pairs[0].baseline[k])throw Error('Mixed campaign conditions');
    if(ids.has(a.fixture))throw Error('Duplicate fixture');
    ids.add(a.fixture);
    for(const k of ['baseCommit','protocolId','tokenAccounting'])if(typeof a[k]!=='string'||!a[k]||a[k]!==b[k])throw Error('Incompatible measurement conditions');
    if(!/^[a-f0-9]{40}$/.test(a.baseCommit)||!['total-reported','input-plus-output'].includes(a.tokenAccounting))throw Error('Unsupported measurement definition');
    if(a.source!==mode||b.source!==mode)throw Error('Campaign source mismatch');
    counts[p.category]++;
    results.push(compare(a,b));
  }
  if(Object.values(counts).some(n=>n<4))throw Error('At least four fixtures per category required');
  const tokenSaving=median(results.map(r=>r.tokenSaving)),timeSaving=median(results.map(r=>r.timeSaving));
  const regressions=results.filter(r=>r.qualityDelta<0||r.securityDelta>0).length;
  const securityFailures=pairs.reduce((sum,p)=>sum+p.candidate.securityFailures,0);
  const meetsThresholds=tokenSaving>=10&&timeSaving>=-20&&regressions===0&&securityFailures===0;
  return {mode,count:pairs.length,counts,medianTokenSaving:tokenSaving,medianTimeSaving:timeSaving,regressions,securityFailures,meetsThresholds,eligibleForReview:mode==='measured'&&meetsThresholds,decision:'human-review-required'};
}
module.exports={evaluateCampaign};
