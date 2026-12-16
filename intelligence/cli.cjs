'use strict';
const {audit}=require('./audit.cjs');
const {nativePreview,compactionProposal}=require('./native-plan.cjs');
const {rootPath}=require('./safe-files.cjs');
const usage='ULTRON27 Intelligence Core (offline pilot)\n  audit <absolute-project-directory>\n  preview <repo-id> <owner/repo> <commit> <claude-code|codex|ollama|manual> <task>\n  compaction <engine>\nNo engine is launched. No configuration is modified.';
function dispatch(args){
  if(!Array.isArray(args))throw Error('Invalid arguments');
  if(args.length===0||(args.length===1&&args[0]==='--help'))return usage;
  if(args.length===2&&args[0]==='audit')return audit(rootPath(args[1]));
  if(args.length===6&&args[0]==='preview'){
    const [,id,fullName,commit,engine,task]=args;
    return nativePreview({repository:{id,fullName,commit},engine,task});
  }
  if(args.length===2&&args[0]==='compaction')return compactionProposal({engine:args[1]});
  throw Error('Unsupported command or arguments');
}
if(require.main===module){
  try{const r=dispatch(process.argv.slice(2));console.log(typeof r==='string'?r:JSON.stringify(r,null,2));}
  catch{console.error('Request refused. Check absolute paths, exact arguments and trusted project identity.');process.exitCode=1;}
}
module.exports={dispatch};
