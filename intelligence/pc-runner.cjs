'use strict';
// Explicit, finite Windows-only collection. No service/daemon/scheduled task.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {rootPath,inspect}=require('./safe-files.cjs'),{validateSnapshot,analyze,alertTransitions}=require('./pc-model.cjs'),history=require('./pc-history.cjs');
function sample(){
  if(process.platform!=='win32')throw Error('Windows collector unavailable');
  const root=rootPath(process.env.SystemRoot);
  const exe=inspect(root,['System32','WindowsPowerShell','v1.0','powershell.exe']);
  const script=inspect(rootPath(__dirname),['pc-collect.ps1']);
  if(!exe||!script||!fs.lstatSync(exe).isFile()||!fs.lstatSync(script).isFile()||fs.lstatSync(script).nlink!==1)throw Error('Trusted collector unavailable');
  const r=spawnSync(exe,['-NoLogo','-NoProfile','-NonInteractive','-File',script],{shell:false,windowsHide:true,encoding:'utf8',timeout:60000,maxBuffer:256*1024});
  if(r.error||r.status!==0)throw Error('Collector failed or timed out; do not bypass the execution policy');
  return validateSnapshot(JSON.parse(r.stdout.replace(/^\uFEFF/,'')));
}
function parseWatch(args){
  if(args.length!==5||args[4]!=='--private-confirmed'||!/^[2-6]$/.test(args[2])||!/^(?:[6-9][0-9]|[1-5][0-9]{2}|600)$/.test(args[3]))throw Error('Watch requires private parent, alias, 2–6 samples, interval 60–600 seconds and confirmation');
  return {root:args[0],device:args[1],count:Number(args[2]),intervalSeconds:Number(args[3])};
}
async function runFinite(config,deps){
  if(!Number.isSafeInteger(config.count)||config.count<2||config.count>6||!Number.isSafeInteger(config.intervalSeconds)||config.intervalSeconds<60||config.intervalSeconds>600)throw Error('Watch bounds required');
  await deps.preflight(config.root,config.device,true);
  let previous=null,previousAlerts=[];const results=[];
  for(let i=0;i<config.count;i++){
    if(i>0)await deps.wait(config.intervalSeconds*1000);
    const current=validateSnapshot(await deps.collect());
    // If timing/source mismatches, refuse verification but keep the observation.
    let report;try{report=analyze(current,previous,{sameDeviceConfirmed:true});}catch{report=analyze(current);}
    const stored=await deps.save(config.root,config.device,current,true);
    const events=alertTransitions(previousAlerts,report.alerts);previousAlerts=report.alerts;
    const row={capturedAt:current.capturedAt,digest:stored.digest,alerts:report.alerts,events,source:current.source};
    results.push(row);if(deps.onSample)deps.onSample(row);
    previous=current;
  }
  return {mode:'finite-read-only-session',count:results.length,results,modificationsAuthorized:false};
}
if(require.main===module){
  (async()=>{
    if(process.platform!=='win32')throw Error('Windows only');
    const config=parseWatch(process.argv.slice(2));
    const r=await runFinite(config,{preflight:history.list,collect:sample,save:history.save,wait:ms=>new Promise(r=>setTimeout(r,ms)),onSample:row=>console.error('Releve local enregistre : '+row.capturedAt+' — '+row.alerts.length+' signal(aux), '+row.events.length+' transition(s)')});
    console.log(JSON.stringify(r,null,2));
  })().catch(()=>{console.error('Supervision interrompue ou refusee. Les releves deja enregistres sont conserves.');process.exitCode=1;});
}
module.exports={sample,parseWatch,runFinite};
