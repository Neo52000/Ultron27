'use strict';
// Local overhead measurement, synthetic snapshot, no system collection or AI invocation.
const fs=require('node:fs'),path=require('node:path'),{performance}=require('node:perf_hooks'),{analyze}=require('../intelligence/pc-model.cjs');
const s=JSON.parse(fs.readFileSync(path.join(__dirname,'../tests/fixtures/pc-snapshot.synthetic.json'),'utf8'));
const iterations=10000;
for(let i=0;i<100;i++)analyze(s);
const cpu0=process.cpuUsage(),rss0=process.memoryUsage().rss,t0=performance.now();
for(let i=0;i<iterations;i++)analyze(s);
const elapsedMs=performance.now()-t0,cpu=process.cpuUsage(cpu0),rss1=process.memoryUsage().rss;
console.log(JSON.stringify({workload:'synthetic-snapshot-analysis-only',platform:process.platform,node:process.versions.node,iterations,elapsedMs:Math.round(elapsedMs*100)/100,meanWallMs:Math.round(elapsedMs/iterations*100000)/100000,cpuMs:Math.round((cpu.user+cpu.system)/10)/100,rssBeforeMiB:Math.round(rss0/1048576*100)/100,rssAfterMiB:Math.round(rss1/1048576*100)/100,engineCalls:0,networkCalls:0,windowsCollectorMeasured:false,optimizationGainMeasured:false},null,2));
