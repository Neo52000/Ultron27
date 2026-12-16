'use strict';
const {audit}=require('./audit.cjs');
const {nativePreview,compactionProposal}=require('./native-plan.cjs');
const path=require('node:path');
const {rootPath,readBounded}=require('./safe-files.cjs');
const bench=require('./benchmark-kit.cjs');
const {auditLock}=require('./supply-chain.cjs');
const {buildReport}=require('./report.cjs');
function readInput(file){
  if(typeof file!=='string'||!path.isAbsolute(file))throw Error('Absolute JSON path required');
  const raw=readBounded(rootPath(path.dirname(file)),[path.basename(file)],2*1024*1024);
  if(raw===null)throw Error('Missing input');
  return JSON.parse(raw);
}
const usage='ULTRON27 Intelligence Core (offline pilot)\n  audit <absolute-project-directory>\n  preview <repo-id> <owner/repo> <commit> <claude-code|codex|ollama|manual> <task>\n  compaction <engine>\n  bench-list\n  bench-protocol <absolute-config.json>\n  bench-task <absolute-config.json> <fixture-id> <baseline|candidate>\n  bench-rubric <fixture-id>\n  bench-template <absolute-config.json>\n  bench-evaluate <absolute-evidence.json>\n  bench-report <absolute-evidence.json>\n  lock-audit <absolute-package-lock.json>\nNo engine is launched. No configuration is modified.';
function dispatch(args){
  if(!Array.isArray(args))throw Error('Invalid arguments');
  if(args.length===0||(args.length===1&&args[0]==='--help'))return usage;
  if(args.length===2&&args[0]==='audit')return audit(rootPath(args[1]));
  if(args.length===6&&args[0]==='preview'){
    const [,id,fullName,commit,engine,task]=args;
    return nativePreview({repository:{id,fullName,commit},engine,task});
  }
  if(args.length===2&&args[0]==='compaction')return compactionProposal({engine:args[1]});
  if(args.length===1&&args[0]==='bench-list')return bench.listTasks();
  if(args.length===2&&args[0]==='bench-protocol')return bench.makeProtocol(readInput(args[1]));
  if(args.length===4&&args[0]==='bench-task')return bench.renderTask(readInput(args[1]),args[2],args[3]);
  if(args.length===2&&args[0]==='bench-rubric')return bench.rubric(args[1]);
  if(args.length===2&&args[0]==='bench-template')return bench.evidenceTemplate(readInput(args[1]));
  if(args.length===2&&args[0]==='bench-evaluate'){
    const data=readInput(args[1]);
    if(!data||Object.keys(data).sort().join(',')!=='config,mode,pairs')throw Error('Explicit evidence schema required');
    if(!['measured','synthetic'].includes(data.mode))throw Error('Explicit evidence mode required');
    return bench.evaluateEvidence(data.config,data.pairs,{mode:data.mode});
  }
  if(args.length===2&&args[0]==='bench-report')return buildReport(readInput(args[1]));
  if(args.length===2&&args[0]==='lock-audit')return auditLock(readInput(args[1]));
  throw Error('Unsupported command or arguments');
}
if(require.main===module){
  try{const r=dispatch(process.argv.slice(2));console.log(typeof r==='string'?r:JSON.stringify(r,null,2));}
  catch{console.error('Request refused. Check absolute paths, exact arguments and trusted project identity.');process.exitCode=1;}
}
module.exports={dispatch};
