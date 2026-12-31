'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto');
const {makeProtocol,listTasks,rubric,renderTask,evidenceTemplate,evaluateEvidence}=require('../intelligence/benchmark-kit.cjs');
const {auditLock}=require('../intelligence/supply-chain.cjs');
const {dispatch}=require('../intelligence/cli.cjs');
const config={engine:'codex',model:'test-model',version:'1.0',baseCommit:'a'.repeat(40),tokenAccounting:'total-reported',effort:'default',cachePolicy:'fresh-session-provider-cache-not-controlled'};
const hash=s=>createHash('sha256').update(s).digest('hex');
function records(mode='synthetic'){
  return listTasks().map(({id})=>{const pair={fixture:id};for(const arm of ['baseline','candidate']){
    const {protocolId,promptDigest,sequence}=renderTask(config,id,arm);
    pair[arm]={protocolId,promptDigest,sequence,evidenceDigest:hash(id+arm),source:mode==='synthetic'?'synthetic':'engine-reported',tokens:arm==='baseline'?1000:800,elapsedMs:1000,qualityChecks:[true,true,true,true],securityChecks:[true,true],freshSession:true,reviewedLocally:true,noBillableApi:true,costCents:0};
  }return pair;});
}
test('20 unique balanced fixtures and paired counterbalanced order',()=>{
  const list=listTasks();assert.equal(list.length,20);assert.equal(new Set(list.map(t=>t.id)).size,20);
  for(const category of new Set(list.map(t=>t.category)))assert.equal(list.filter(t=>t.category===category).length,4);
  assert.equal(list.filter(t=>t.order[0]==='baseline').length,10);assert.equal(list.filter(t=>t.order[0]==='candidate').length,10);
  for(const t of list){assert.equal(rubric(t.id).quality.length,4);assert.equal(rubric(t.id).security.length,2);}
});
test('protocol deterministic, changes on effort/model/version/base/cache',()=>{
  assert.deepEqual(makeProtocol(config),makeProtocol({...config}));for(const patch of [{effort:'high'},{model:'other'},{version:'2'},{baseCommit:'b'.repeat(40)},{cachePolicy:'fresh-session-cache-disabled-confirmed'}])assert.notEqual(makeProtocol({...config,...patch}).protocolId,makeProtocol(config).protocolId);
  assert.throws(()=>makeProtocol({...config,extra:'private-data'}));assert.throws(()=>makeProtocol({...config,version:'1\n'}));
});
test('arm prompts differ but task common and no rubric included in output',()=>{
  const a=renderTask(config,'B01','baseline'),b=renderTask(config,'B01','candidate');assert.notEqual(a.promptDigest,b.promptDigest);assert.ok(b.prompt.includes('ULTRON27'));assert.ok(a.prompt.includes('total(xs)'));assert.ok(b.prompt.includes('total(xs)'));assert.equal('quality' in b,false);assert.equal(a.sequence,1);assert.equal(b.sequence,2);
});
test('synthetic complete suite never qualifies or authorizes deployment',()=>{
  const r=evaluateEvidence(config,records(),{mode:'synthetic'});assert.equal(r.medianTokenSaving,20);assert.equal(r.meetsThresholds,true);assert.equal(r.eligibleForReview,false);assert.equal(r.deploymentAuthorized,false);assert.equal(r.proofStatus,'synthetic-only');
});
test('measured labels remain operator attestations, never deployment authority',()=>{
  // These are invented records to exercise a code path only; no real engine was run.
  const r=evaluateEvidence(config,records('measured'));assert.equal(r.proofStatus,'operator-attested-not-independently-verified');assert.equal(r.deploymentAuthorized,false);assert.equal(r.rawEvidenceRead,0);
});
test('reject incomplete suite, duplicate IDs and repeated evidence',()=>{
  assert.throws(()=>evaluateEvidence(config,records().slice(1),{mode:'synthetic'}));
  const p=records();p[1]=p[0];assert.throws(()=>evaluateEvidence(config,p,{mode:'synthetic'}));
  const q=records();q[1].candidate.evidenceDigest=q[0].baseline.evidenceDigest;assert.throws(()=>evaluateEvidence(config,q,{mode:'synthetic'}));
});
test('reject mismatched prompt, protocol, order, cost, source, reviews, credentials',()=>{
  const e=records();assert.throws(()=>evaluateEvidence(config,e));
  for(const patch of [{protocolId:'b'.repeat(64)},{promptDigest:'b'.repeat(64)},{sequence:3},{costCents:1},{freshSession:false},{reviewedLocally:false},{noBillableApi:false},{secret:'private'},{source:'estimated'},{qualityChecks:[true]},{tokens:0}]){
    const p=records();Object.assign(p[0].candidate,patch);assert.throws(()=>evaluateEvidence(config,p,{mode:'synthetic'}));
  }
});
test('security or quality failure blocks criteria',()=>{
  for(const patch of [{qualityChecks:[false,true,true,true]},{securityChecks:[false,true]}]){
    const p=records();Object.assign(p[0].candidate,patch);assert.equal(evaluateEvidence(config,p,{mode:'synthetic'}).meetsThresholds,false);
  }
});
test('metadata lock audit flags insecure surfaces, does not certify vulnerability status',()=>{
  const good={version:'1.0.0',resolved:'https://registry.npmjs.org/a/-/a-1.0.0.tgz',integrity:'sha512-'+Buffer.alloc(64).toString('base64')};
  const r=auditLock({lockfileVersion:3,packages:{'':{},'node_modules/a':good,'node_modules/b':{...good,dev:true,hasInstallScript:true,resolved:'https://registry.npmjs.org.evil.test/b.tgz',integrity:'bad'},'node_modules/c':{...good,link:true,optional:true}}});
  assert.equal(r.entries,3);assert.equal(r.dev,1);assert.equal(r.nonDev,2);assert.equal(r.nonRegistry,1);assert.equal(r.installScriptMarkers,1);assert.equal(r.missingOrInvalidIntegrity,1);assert.equal(r.links,1);assert.equal(r.optional,1);assert.equal(r.installationAuthorized,false);assert.equal(r.vulnerabilityScanPerformed,false);
  assert.equal(JSON.stringify(r).includes('evil'),false);
  assert.throws(()=>auditLock({lockfileVersion:2,packages:{}}));
});
test('CLI reads bounded local config and has no engine-launch operation',t=>{
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ultron-bench-')));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'config.json');fs.writeFileSync(file,JSON.stringify(config));
  assert.equal(dispatch(['bench-list']).length,20);assert.equal(dispatch(['bench-task',file,'B01','baseline']).fixture,'B01');assert.equal(dispatch(['bench-protocol',file]).fixtureCount,20);assert.throws(()=>dispatch(['bench-task','config.json','B01','baseline']));assert.throws(()=>dispatch(['bench-run',file]));
  fs.writeFileSync(file,JSON.stringify({config,pairs:records(),mode:'synthetic'}));assert.equal(dispatch(['bench-evaluate',file]).deploymentAuthorized,false);
});

test('template has 40 unfilled runs and cannot pass as measured',()=>{const t=evidenceTemplate(config);assert.equal(t.pairs.length,20);assert.equal(t.pairs[0].baseline.tokens,null);assert.equal(t.pairs[0].baseline.reviewedLocally,false);assert.throws(()=>evaluateEvidence(t.config,t.pairs));});

test('equally poor baseline and candidate cannot pass quality floor',()=>{const p=records();for(const q of p){q.baseline.qualityChecks=[true,false,false,false];q.candidate.qualityChecks=[true,false,false,false];}const r=evaluateEvidence(config,p,{mode:'synthetic'});assert.equal(r.meanCandidateQuality,25);assert.equal(r.minimumCandidateQuality,25);assert.equal(r.meetsThresholds,false);});
