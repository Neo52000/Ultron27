'use strict';
// Pure planning functions: no filesystem, subprocess, network or credentials.
const skills = Object.freeze({plan:['planner','architect'],build:['tdd','verification'],review:['code-review','security-review'],research:['iterative-retrieval'],resume:['strategic-compact']});
function projectId(id) {
  if(typeof id!=='string'||id.trim()!==id||!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)) throw Error('Explicit project ID required');
  return id;
}
function plan({project,engine,task,supportsCompactWindow=false}) {
  projectId(project);
  if(!['claude-code','codex','ollama','manual'].includes(engine)||!Object.hasOwn(skills,task)) throw Error('Unknown engine or task');
  return {project,engine,skills:[...skills[task]],mode:'manual-preview',env:engine==='claude-code'&&supportsCompactWindow===true?{CLAUDE_CODE_AUTO_COMPACT_WINDOW:'200000'}:{},permissions:{network:false,paidApi:false,hooks:false,sharedMemory:false,execute:false},checkpointFields:['objective','constraints','decisions','branch','files','tests','blockers','nextAction']};
}
// Only reviewed, enumerated patterns; never retain raw prompts or tool outputs.
const patterns = new Set(['test-before-fix','read-before-write','verify-build','review-diff']);
function learningCandidate({project,pattern,successes,failures}) {
  projectId(project);
  if(!patterns.has(pattern)||![successes,failures].every(n=>Number.isSafeInteger(n)&&n>=0)||successes+failures>10000||successes+failures===0) throw Error('Invalid observation');
  return {project,pattern,confidence:(successes+1)/(successes+failures+2),status:'pending-review',scope:'project'};
}
function compare(a,b) {
  const valid=r=>r&&['fixture','engine','model','version'].every(k=>typeof r[k]==='string'&&r[k].length>0)&&['tokens','elapsedMs','quality','securityFailures'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)&&r.quality<=100&&r.costCents===0&&r.tokens>0&&r.elapsedMs>0;
  if(!valid(a)||!valid(b)||!['fixture','engine','model','version'].every(k=>a[k]===b[k])) throw Error('Unmatched or incomplete measurement');
  const tokenSaving=100*(a.tokens-b.tokens)/a.tokens, timeSaving=100*(a.elapsedMs-b.elapsedMs)/a.elapsedMs;
  return {tokenSaving,timeSaving,qualityDelta:b.quality-a.quality,securityDelta:b.securityFailures-a.securityFailures,eligibleForReview:b.quality>=a.quality&&b.securityFailures===0&&a.securityFailures>=b.securityFailures&&tokenSaving>=10};
}
module.exports={plan,learningCandidate,compare};
