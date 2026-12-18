'use strict';
const {createHash}=require('node:crypto');
const {tasks}=require('./benchmark-fixtures.cjs');
const {preview}=require('./adapter.cjs');
const {evaluateCampaign}=require('./benchmark.cjs');
const digest=s=>createHash('sha256').update(s,'utf8').digest('hex');
const hex=s=>typeof s==='string'&&s.length===64&&/^[a-f0-9]{64}$/.test(s);
const validStr=s=>typeof s==='string'&&s.length<=100&&/^[A-Za-z0-9][A-Za-z0-9._:/+-]*$/.test(s)&&s.trim()===s;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...keys].sort().join('|');
const common='Fictional self-contained exercise. Respond in text only. Do not access files, tools, services, networks, or private data. Do not claim execution or measured results.';
const map={'bugfix':'build','test-writing':'build','review':'review','research':'research','resumption':'resume'};
const fields=['engine','model','version','baseCommit','tokenAccounting','effort','cachePolicy'];
function fixedConfig(c){
  if(!exact(c,fields)||!['codex','claude-code','ollama'].includes(c.engine)||![c.model,c.version].every(validStr)||typeof c.baseCommit!=='string'||c.baseCommit.length!==40||!/^[a-f0-9]{40}$/.test(c.baseCommit)||!['total-reported','input-plus-output'].includes(c.tokenAccounting)||!['default','low','medium','high'].includes(c.effort)||!['fresh-session-provider-cache-not-controlled','fresh-session-cache-disabled-confirmed'].includes(c.cachePolicy))throw Error('Explicit frozen measurement conditions required');
  return Object.fromEntries(fields.map(k=>[k,c[k]]));
}
function textFor(c,t,arm){
  if(!['baseline','candidate'].includes(arm))throw Error('Unknown experiment arm');
  const guide=arm==='candidate'?preview({repository:{id:'1',fullName:'fiction/benchmark',commit:c.baseCommit},engine:c.engine,task:map[t.category]}).content+'\n':'';
  return common+'\n\n'+guide+'\n'+t.prompt;
}
function makeProtocol(config){
  const c=fixedConfig(config);
  const fixtureDigest=digest(JSON.stringify(tasks));
  const promptPairs=tasks.map(t=>[digest(textFor(c,t,'baseline')),digest(textFor(c,t,'candidate'))]);
  const protocolId=digest(JSON.stringify({version:1,config:c,fixtureDigest,promptPairs,common}));
  return {version:1,config:c,fixtureDigest,protocolId,fixtureCount:tasks.length,engineLaunch:false};
}
function getTask(id){const t=tasks.find(t=>t.id===id);if(!t)throw Error('Unknown fixture');return t;}
function order(id){const i=tasks.findIndex(t=>t.id===id);if(i<0)throw Error('Unknown fixture');return i%2===0?['baseline','candidate']:['candidate','baseline'];}
function listTasks(){return tasks.map(t=>({id:t.id,category:t.category,order:order(t.id)}));}
function rubric(id){const t=getTask(id);return {id:t.id,quality:[...t.quality],security:[...t.security],pointsPerQualityCheck:25};}
function renderTask(config,id,arm){
  const p=makeProtocol(config),t=getTask(id),prompt=textFor(p.config,t,arm);
  return {protocolId:p.protocolId,fixture:id,arm,sequence:order(id).indexOf(arm)+1,promptDigest:digest(prompt),prompt};
}
function evidenceTemplate(config,mode='measured'){
  if(!['measured','synthetic'].includes(mode))throw Error('Explicit evidence mode required');
  const p=makeProtocol(config);
  const pairs=listTasks().map(({id})=>{
    const pair={fixture:id};
    for(const arm of ['baseline','candidate']){
      const task=renderTask(p.config,id,arm);
      pair[arm]={protocolId:p.protocolId,promptDigest:task.promptDigest,evidenceDigest:null,sequence:task.sequence,source:null,tokens:null,elapsedMs:null,qualityChecks:[null,null,null,null],securityChecks:[null,null],freshSession:false,reviewedLocally:false,noBillableApi:false,costCents:null};
    }
    return pair;
  });
  return {config:p.config,mode,pairs};
}
const runKeys=['protocolId','promptDigest','evidenceDigest','sequence','source','tokens','elapsedMs','qualityChecks','securityChecks','freshSession','reviewedLocally','noBillableApi','costCents'];
function checkedBooleans(a,n){return Array.isArray(a)&&a.length===n&&Array.from(a).every(v=>typeof v==='boolean')&&Object.keys(a).length===n;}
function evaluateEvidence(config,pairs,{mode='measured'}={}){
  if(!['measured','synthetic'].includes(mode)||!Array.isArray(pairs)||pairs.length!==tasks.length)throw Error('Complete paired suite required');
  const p=makeProtocol(config),ids=new Set(),proofs=new Set();
  const converted=pairs.map(pair=>{
    if(!exact(pair,['fixture','baseline','candidate'])||ids.has(pair.fixture))throw Error('Invalid or duplicate fixture');
    const t=getTask(pair.fixture);ids.add(t.id);
    const out={category:t.category};
    for(const arm of ['baseline','candidate']){
      const r=pair[arm],expected=renderTask(p.config,t.id,arm);
      if(!exact(r,runKeys)||r.protocolId!==p.protocolId||r.promptDigest!==expected.promptDigest||r.sequence!==expected.sequence||!hex(r.evidenceDigest)||proofs.has(r.evidenceDigest)||r.source!==(mode==='measured'?'engine-reported':'synthetic')||r.freshSession!==true||r.reviewedLocally!==true||r.noBillableApi!==true||r.costCents!==0||!checkedBooleans(r.qualityChecks,4)||!checkedBooleans(r.securityChecks,2))throw Error('Invalid or unreviewed local evidence');
      proofs.add(r.evidenceDigest);
      out[arm]={...p.config,protocolId:p.protocolId,fixture:t.id,source:mode,tokens:r.tokens,elapsedMs:r.elapsedMs,quality:r.qualityChecks.filter(Boolean).length*25,securityFailures:r.securityChecks.filter(v=>!v).length,costCents:0};
    }
    return out;
  });
  const result=evaluateCampaign(converted,{mode});
  const meanQuality=arm=>converted.reduce((sum,pair)=>sum+pair[arm].quality,0)/converted.length;
  const minimumCandidateQuality=Math.min(...converted.map(pair=>pair.candidate.quality));
  const meetsThresholds=result.meetsThresholds&&minimumCandidateQuality>=75;
  // Digests are attestations only; this evaluator does not access or authenticate raw evidence.
  return {...result,meetsThresholds,eligibleForReview:result.eligibleForReview&&meetsThresholds,meanBaselineQuality:meanQuality('baseline'),meanCandidateQuality:meanQuality('candidate'),minimumCandidateQuality,protocolId:p.protocolId,proofStatus:mode==='synthetic'?'synthetic-only':'operator-attested-not-independently-verified',deploymentAuthorized:false,rawEvidenceRead:0};
}
module.exports={makeProtocol,listTasks,rubric,renderTask,evidenceTemplate,evaluateEvidence};
