'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {evidenceTemplate}=require('../intelligence/benchmark-kit.cjs');
const {buildReport}=require('../intelligence/report.cjs');
const {parseReport,validateReport,maxBytes}=require('../app/intelligence-report.js');
const {smoke}=require('../scripts/recette-intelligence.cjs');
const config={engine:'codex',model:'test-model',version:'1.0',baseCommit:'a'.repeat(40),tokenAccounting:'total-reported',effort:'default',cachePolicy:'fresh-session-provider-cache-not-controlled'};
function sample(mode='synthetic'){
  const t=evidenceTemplate(config,mode);
  for(const p of t.pairs)for(const arm of ['baseline','candidate'])Object.assign(p[arm],{
    source:mode==='synthetic'?'synthetic':'engine-reported',evidenceDigest:createHash('sha256').update(p.fixture+arm).digest('hex'),
    tokens:arm==='baseline'?1000:800,elapsedMs:1000,qualityChecks:[true,true,true,true],securityChecks:[true,true],freshSession:true,reviewedLocally:true,noBillableApi:true,costCents:0
  });return t;
}
test('report built from verified fixture structure excludes raw evidence and private records',()=>{
  const report=buildReport(sample()),data=JSON.stringify(report);assert.equal(data.includes('evidenceDigest'),false);assert.equal(data.includes('promptDigest'),false);assert.equal(data.includes('pairs'),false);assert.equal(data.includes('qualityChecks'),false);
  const view=parseReport(data);assert.equal(view.mode,'synthetic');assert.equal(view.metrics.medianTokenSaving,20);assert.equal(view.review.eligibleForReview,false);assert.equal(view.review.deploymentAuthorized,false);
});
test('measured labels remain declarative and never authorize deployment',()=>{const r=buildReport(sample('measured'));const v=validateReport(r);assert.equal(v.review.eligibleForReview,true);assert.equal(v.review.deploymentAuthorized,false);assert.equal(r.review.proofStatus,'operator-attested-not-independently-verified');});
test('reject injected text, extra payloads, malformed metrics and forged approval',()=>{
  const mutations=[r=>r.protocol.model='<img src=x onerror=alert(1)>',r=>r.prompt='raw',r=>r.metrics.medianTokenSaving=Infinity,r=>r.metrics.count=19,r=>r.metrics.counts.bugfix=8,r=>r.metrics.meanCandidateQuality=97.1,r=>r.review.deploymentAuthorized=true,r=>r.review.eligibleForReview=true,r=>r.review.meetsThresholds=false,r=>r.review.proofStatus='verified'];
  for(const m of mutations){const r=buildReport(sample());m(r);assert.throws(()=>validateReport(r));}
  assert.throws(()=>parseReport(' '.repeat(maxBytes+1)));assert.throws(()=>parseReport('{'));
});
test('poor results visibly fail thresholds',()=>{const e=sample();e.pairs[0].candidate.qualityChecks=[false,true,false,true];const v=validateReport(buildReport(e));assert.equal(v.review.meetsThresholds,false);assert.equal(v.metrics.minimumCandidateQuality,50);});
test('unfilled template cannot emit report',()=>{assert.throws(()=>buildReport(evidenceTemplate(config)));});
test('offline installed CLI smoke test including removal',()=>{const s=smoke();assert.notEqual(s.status,'failed-or-interrupted');assert.equal(s.checks.length,7);assert.equal(s.windowsSmokePassed,process.platform==='win32');assert.equal(s.aclVerified,false);assert.equal(s.tauriBuildExecuted,false);assert.equal(s.engineInvoked,false);});
test('report view clears prior results, rejects forged file and ignores late reads',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const ids=['intelligence-file','intelligence-status','intelligence-results','intelligence-clear','intelligence-engine','intelligence-protocol','intelligence-fixtures','intelligence-tokens','intelligence-speed','intelligence-quality','intelligence-minimum','intelligence-regressions','intelligence-security','intelligence-decision','intelligence-proof'];
  const nodes=Object.fromEntries(ids.map(id=>[id,{textContent:'',hidden:false,value:'',files:[],handlers:{},addEventListener(k,fn){this.handlers[k]=fn;}}]));
  nodes['intelligence-results'].querySelectorAll=()=>ids.slice(4).map(id=>nodes[id]);
  const api=require('../app/intelligence-report.js');
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app/intelligence-view.js'),'utf8'),{document:{getElementById:id=>nodes[id]},window:{UltronIntelligenceReport:api}});
  const file=nodes['intelligence-file'],body=nodes['intelligence-results'],status=nodes['intelligence-status'];
  function pick(value){const text=JSON.stringify(value);file.files=[{size:Buffer.byteLength(text),text:async()=>text}];return file.handlers.change();}
  await pick(buildReport(sample()));assert.equal(body.hidden,false);assert.match(nodes['intelligence-proof'].textContent,/SIMULATION/);assert.match(nodes['intelligence-tokens'].textContent,/20/);
  const forged=buildReport(sample());forged.review.deploymentAuthorized=true;await pick(forged);assert.equal(body.hidden,true);assert.match(status.textContent,/refusé/);assert.equal(nodes['intelligence-tokens'].textContent,'—');
  let done;file.files=[{size:1024,text:()=>new Promise(r=>{done=r;})}];const pending=file.handlers.change();nodes['intelligence-clear'].handlers.click();done(JSON.stringify(buildReport(sample())));await pending;assert.equal(body.hidden,true);assert.equal(status.textContent,'Aucun rapport chargé.');
});
