'use strict';
const {audit}=require('./audit.cjs');
const {nativePreview,compactionProposal}=require('./native-plan.cjs');
const path=require('node:path');
const {rootPath,readBounded}=require('./safe-files.cjs');
const bench=require('./benchmark-kit.cjs');
const {auditLock}=require('./supply-chain.cjs');
const {buildReport}=require('./report.cjs');
const {sample:pcSample}=require('./pc-runner.cjs');
const pc=require('./pc-model.cjs'),pcHistory=require('./pc-history.cjs'),{duplicates}=require('./pc-storage.cjs');
function readInput(file){
  if(typeof file!=='string'||!path.isAbsolute(file))throw Error('Absolute JSON path required');
  const raw=readBounded(rootPath(path.dirname(file)),[path.basename(file)],2*1024*1024);
  if(raw===null)throw Error('Missing input');
  return JSON.parse(raw);
}
const usage='ULTRON27 Intelligence Core (offline pilot)\n  audit <absolute-project-directory>\n  preview <repo-id> <owner/repo> <commit> <claude-code|codex|ollama|manual> <task>\n  compaction <engine>\n  bench-list\n  bench-protocol <absolute-config.json>\n  bench-task <absolute-config.json> <fixture-id> <baseline|candidate>\n  bench-rubric <fixture-id>\n  bench-template <absolute-config.json>\n  bench-evaluate <absolute-evidence.json>\n  bench-report <absolute-evidence.json>\n  lock-audit <absolute-package-lock.json>\n  pc-sample --collect-local\n  pc-analyze <absolute-snapshot.json>\n  pc-plan <snapshot.json> <dev-memory|engine-concurrency|startup-review|storage-review>\n  pc-compare <before.json> <after.json> --same-device-and-workload\n  pc-history-save <snapshot.json> <private-parent> <device-alias> --private-confirmed\n  pc-history-list <private-parent> <device-alias> --private-confirmed\n  pc-history-analyze <private-parent> <device-alias> <current-digest> <prior-digest> --private-confirmed\n  pc-duplicates <absolute-folder> --local-folder-confirmed\nNo engine is launched. No system configuration is modified. History is an explicit local write.';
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
  if(args.length===2&&args[0]==='pc-sample'&&args[1]==='--collect-local')return pcSample();
  if(args.length===2&&args[0]==='pc-analyze')return pc.analyze(readInput(args[1]));
  if(args.length===3&&args[0]==='pc-plan')return pc.optimizationPlan(readInput(args[1]),args[2]);
  if(args.length===4&&args[0]==='pc-compare'&&args[3]==='--same-device-and-workload')return pc.compare(readInput(args[1]),readInput(args[2]),{sameDeviceConfirmed:true,comparableWorkloadConfirmed:true});
  if(args.length===5&&args[0]==='pc-history-save'&&args[4]==='--private-confirmed')return pcHistory.save(args[2],args[3],readInput(args[1]),true);
  if(args.length===4&&args[0]==='pc-history-list'&&args[3]==='--private-confirmed')return pcHistory.list(args[1],args[2],true);
  if(args.length===6&&args[0]==='pc-history-analyze'&&args[5]==='--private-confirmed')return pc.analyze(pcHistory.load(args[1],args[2],args[3],true),pcHistory.load(args[1],args[2],args[4],true),{sameDeviceConfirmed:true});
  if(args.length===3&&args[0]==='pc-duplicates'&&args[2]==='--local-folder-confirmed')return duplicates(args[1],{localFolderConfirmed:true});
  throw Error('Unsupported command or arguments');
}
if(require.main===module){
  try{const r=dispatch(process.argv.slice(2));console.log(typeof r==='string'?r:JSON.stringify(r,null,2));}
  catch{console.error('Request refused. Check absolute paths, exact arguments and trusted project identity.');process.exitCode=1;}
}
module.exports={dispatch};
