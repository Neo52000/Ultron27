(function(root){
'use strict';
const fields=['engine','model','version','baseCommit','tokenAccounting','effort','cachePolicy','protocolId','fixtureDigest'];
const metrics=['count','counts','medianTokenSaving','medianTimeSaving','regressions','securityFailures','meanBaselineQuality','meanCandidateQuality','minimumCandidateQuality'];
const categories=['bugfix','test-writing','review','research','resumption'];
const maxBytes=64*1024;
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
const digest=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const label=s=>typeof s==='string'&&s.length<=100&&s.trim()===s&&/^[A-Za-z0-9][A-Za-z0-9._:/+-]*$/.test(s);
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const score=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
function validateReport(r){
  if(!exact(r,['schema','type','mode','protocol','metrics','review'])||r.schema!==1||r.type!=='ultron27-benchmark-report'||!['synthetic','measured'].includes(r.mode))throw Error('Format de rapport non pris en charge.');
  const p=r.protocol,m=r.metrics,v=r.review;
  if(!exact(p,fields)||!['codex','claude-code','ollama'].includes(p.engine)||![p.model,p.version].every(label)||!digest(p.baseCommit,40)||!digest(p.protocolId,64)||!digest(p.fixtureDigest,64)||!['total-reported','input-plus-output'].includes(p.tokenAccounting)||!['default','low','medium','high'].includes(p.effort)||!['fresh-session-provider-cache-not-controlled','fresh-session-cache-disabled-confirmed'].includes(p.cachePolicy))throw Error('Protocole invalide.');
  if(!exact(m,metrics)||m.count!==20||!exact(m.counts,categories)||categories.some(k=>m.counts[k]!==4)||![m.medianTokenSaving,m.medianTimeSaving].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=-1e18&&n<=100)||!int(m.regressions,0,20)||!int(m.securityFailures,0,40)||![m.meanBaselineQuality,m.meanCandidateQuality,m.minimumCandidateQuality].every(score)||m.minimumCandidateQuality>m.meanCandidateQuality)throw Error('Métriques invalides.');
  if(m.meanBaselineQuality*4%5!==0||m.meanCandidateQuality*4%5!==0||m.minimumCandidateQuality%25!==0)throw Error('Notation incohérente.');
  const meets=m.medianTokenSaving>=10&&m.medianTimeSaving>=-20&&m.regressions===0&&m.securityFailures===0&&m.minimumCandidateQuality>=75;
  if(!exact(v,['meetsThresholds','eligibleForReview','proofStatus','deploymentAuthorized'])||v.meetsThresholds!==meets||v.eligibleForReview!==(r.mode==='measured'&&meets)||v.proofStatus!==(r.mode==='synthetic'?'synthetic-only':'operator-attested-not-independently-verified')||v.deploymentAuthorized!==false)throw Error('Résultat incohérent ou autorisation interdite.');
  // Reconstruct rather than retaining the original object and/or extra data.
  return {mode:r.mode,protocol:Object.fromEntries(fields.map(k=>[k,p[k]])),metrics:{...Object.fromEntries(metrics.filter(k=>k!=='counts').map(k=>[k,m[k]])),counts:Object.fromEntries(categories.map(k=>[k,m.counts[k]]))},review:{meetsThresholds:meets,eligibleForReview:v.eligibleForReview,deploymentAuthorized:false}};
}
function parseReport(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>maxBytes)throw Error('Rapport trop volumineux (64 Kio maximum).');
  return validateReport(JSON.parse(text));
}
const api={parseReport,validateReport,maxBytes};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.UltronIntelligenceReport=api;
})(globalThis);
