'use strict';
// Native configuration proposals only, never executing a harness or editing a setting.
const {preview}=require('./adapter.cjs');
const engines=['claude-code','codex','ollama','manual'];
const target=200000;
function compactionProposal({engine,versionSupportConfirmed=false,modelWindow=null,existing=null,existingKnown=false}){
  if(!engines.includes(engine))throw Error('Unknown engine');
  const key=engine==='claude-code'?'CLAUDE_CODE_AUTO_COMPACT_WINDOW':engine==='codex'?'model_auto_compact_token_limit':null;
  const base={engine,policyTarget:target,key,writes:0,activation:'manual-review-required'};
  if(!key)return {...base,status:'no-equivalent-verified'};
  if(!existingKnown)return {...base,status:'existing-configuration-not-verified'};
  if(existing===target||existing==='200000')return {...base,status:'preserve-existing'};
  if(existing!==null)return {...base,status:'existing-conflict-preserve'};
  if(versionSupportConfirmed!==true||!Number.isSafeInteger(modelWindow)||modelWindow<=target)
    return {...base,status:'compatibility-not-verified'};
  return {...base,status:'proposal-only',value:engine==='claude-code'?'200000':200000,scope:'user-approved-session-or-project'};
}
function nativePreview(request){
  const p=preview({...request,supportsCompactWindow:false});
  return {...p,insertion:'paste-reviewed-instructions-into-existing-authorized-session',engineLaunch:false,
    configEdits:0,compaction:compactionProposal({engine:request.engine})};
}
module.exports={compactionProposal,nativePreview};
