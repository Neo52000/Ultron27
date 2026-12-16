'use strict';
const {createHash}=require('node:crypto');
const {plan}=require('./core.cjs');
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
function identity(repository){
  if(!repository||typeof repository.id!=='string'||repository.id.trim()!==repository.id||!/^[1-9][0-9]{0,19}$/.test(repository.id)||typeof repository.fullName!=='string'||repository.fullName.trim()!==repository.fullName||!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(repository.fullName)||typeof repository.commit!=='string'||repository.commit.trim()!==repository.commit||!/^[a-f0-9]{40}$/.test(repository.commit))throw Error('Verified repository identity required');
  const [owner,name]=repository.fullName.split('/');
  if(name==='.'||name==='..')throw Error('Invalid repository name');
  return {id:repository.id,fullName:owner.toLowerCase()+'/'+name.toLowerCase(),commit:repository.commit};
}
const guidance=Object.freeze({
  planner:'Define scope, constraints, acceptance criteria and rollback before edits.',
  architect:'Inspect existing architecture; prefer minimal compatible changes.',
  tdd:'Use a failing regression test when practical before fixing behavior.',
  verification:'Run available checks; distinguish executed, failed and unavailable tests.',
  'code-review':'Review the actual diff; prioritize regressions and maintainability.',
  'security-review':'Check trust boundaries, secret handling and least privilege; do not activate unreviewed hooks.',
  'iterative-retrieval':'Read targeted files first; expand only when evidence is insufficient.',
  'strategic-compact':'Preserve objective, constraints, decisions, branch, files, tests, blockers and next action.'
});
function preview({repository,engine,task,supportsCompactWindow=false}){
  const repo=identity(repository);
  const p=plan({project:'repo-'+repo.id,engine,task,supportsCompactWindow});
  const content=['# ULTRON27 — task-scoped instruction preview','','Repository: '+repo.fullName+' (ID '+repo.id+')','Base commit: '+repo.commit,'Engine: '+engine,'','Existing project instructions and permissions remain authoritative. No paid API, new network transfer, installation, hook activation or cross-project memory. This document grants no permission.','',...p.skills.map(s=>'- '+guidance[s]),'','Record actual results, unresolved blockers and next action.',''].join('\n');
  return {repository:repo,engine,task,mode:'preview-only',destination:'docs/ultron27-pilot/'+engine+'-'+task+'.md',content,sha256:sha(content),env:p.env};
}
function assess(previewRequest,{repository,existingContent}){
  const expected=preview(previewRequest),actual=identity(repository);
  if(actual.id!==expected.repository.id||actual.fullName!==expected.repository.fullName||actual.commit!==expected.repository.commit)throw Error('Repository mismatch or stale base');
  if(existingContent!==null&&typeof existingContent!=='string')throw Error('Explicit file state required');
  return {destination:expected.destination,sha256:expected.sha256,status:existingContent===null?'new-file-proposal':existingContent===expected.content?'already-present':'conflict-no-overwrite',writes:0};
}
module.exports={preview,assess};
