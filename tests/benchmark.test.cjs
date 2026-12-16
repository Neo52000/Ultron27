'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {evaluateCampaign}=require('../intelligence/benchmark.cjs');
// Synthetic records exercise the evaluator, not any AI engine. No measured gain is claimed.
function fixtures(){return Array.from({length:20},(_,i)=>{const a={fixture:'fixture-'+i,engine:'codex',model:'test',version:'1',tokens:1000,elapsedMs:1000,quality:90,securityFailures:0,costCents:0,baseCommit:'a'.repeat(40),protocolId:'protocol-1',tokenAccounting:'total-reported',source:'measured'};return {category:['bugfix','test-writing','review','research','resumption'][i%5],baseline:a,candidate:{...a,tokens:800}};});}
test('synthetic cohort calculates medians and requires review',()=>{const r=evaluateCampaign(fixtures());assert.equal(r.count,20);assert.equal(r.medianTokenSaving,20);assert.equal(r.eligibleForReview,true);assert.equal(r.decision,'human-review-required');});
test('reject too few fixtures and duplicate fixtures',()=>{assert.throws(()=>evaluateCampaign(fixtures().slice(1)));const p=fixtures();p[1]=p[0];assert.throws(()=>evaluateCampaign(p));});
test('reject unbalanced categories',()=>{const p=fixtures();p[0].category='review';assert.throws(()=>evaluateCampaign(p));});
test('reject unmatched conditions and estimated counts',()=>{for(const patch of [{baseCommit:'b'.repeat(40)},{protocolId:'other'},{tokenAccounting:'input-plus-output'},{source:'estimated'},{costCents:1}]){const p=fixtures();Object.assign(p[0].candidate,patch);assert.throws(()=>evaluateCampaign(p));}});
test('single quality or security failure blocks cohort',()=>{for(const patch of [{quality:89},{securityFailures:1}]){const p=fixtures();Object.assign(p[0].candidate,patch);assert.equal(evaluateCampaign(p).eligibleForReview,false);}});
test('baseline security failure cannot excuse candidate failure',()=>{const p=fixtures();p[0].baseline.securityFailures=2;p[0].candidate.securityFailures=1;assert.equal(evaluateCampaign(p).eligibleForReview,false);});
test('median latency and token criteria',()=>{for(const patch of [{elapsedMs:1300},{tokens:950}]){const p=fixtures();for(const q of p)Object.assign(q.candidate,patch);assert.equal(evaluateCampaign(p).eligibleForReview,false);}});
