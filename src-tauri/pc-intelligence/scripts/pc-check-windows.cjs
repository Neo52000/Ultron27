'use strict';
// Windows preflight. Never print a snapshot, provider errors, paths, or process names.
const {performance}=require('node:perf_hooks');
const {measureCollector}=require('../intelligence/pc-runner.cjs');
const {analyze}=require('../intelligence/pc-model.cjs');
function check(collect){
  const start=performance.now();
  const {snapshot,cpuMs,peakMiB}=collect();
  const {metrics,source,collectorMs}=analyze(snapshot).snapshot;
  if(source!=='windows-local'||![metrics.processCount,metrics.ramTotalMiB,metrics.ramUsedMiB].every(Number.isFinite))throw Error('Required counters unavailable');
  return {status:'passed',durationMs:Math.round(performance.now()-start),collectorMs,
    powerShellCpuMs:cpuMs,powerShellPeakMiB:peakMiB,
    countersAvailable:Object.values(metrics).filter(x=>x!==null).length,
    countersTotal:Object.keys(metrics).length,
    desktopValidated:false,optimizationGainMeasured:false};
}
if(require.main===module){
  if(process.platform!=='win32'||process.argv.length!==3||process.argv[2]!=='--collect-local'){
    console.error('Windows uniquement. Autorisation requise avec --collect-local.');process.exitCode=2;
  }else{
    try{console.log(JSON.stringify(check(measureCollector)));}
    catch{console.error('Échec du contrôle Windows. Vérifier la stratégie PowerShell et les compteurs RAM et processus. Aucune élévation automatique.');process.exitCode=1;}
  }
}
module.exports={check};
