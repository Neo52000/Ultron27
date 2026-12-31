const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const pc=require('../app/pc-model.js');
const root=path.join(__dirname,'..');
function snapshot(time, metrics={}){
 return {schema:1,source:'synthetic',capturedAt:new Date(time).toISOString(),collectorMs:25,metrics:{...Object.fromEntries(pc.keys.map(k=>[k,null])),...metrics},processes:null,startup:null,drives:null,physical:null};
}
test('PC model is identical to portable module',()=> {
 const source=fs.readFileSync(path.join(root,'src-tauri/pc-intelligence/intelligence/pc-model.cjs'),'utf8').replace(/\r\n/g,'\n').trim();
 assert.equal(fs.readFileSync(path.join(root,'app/pc-model.js'),'utf8').trim(),source);
});
test('navigation and script targets exist once and no inline scripts',()=>{
 const html=fs.readFileSync(path.join(root,'app/index.html'),'utf8');
 assert.match(html,/data-view="pc"/); assert.match(html,/<section id="pc" class="view" hidden>/);
 assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/i);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const id of fs.readFileSync(path.join(root,'app/pc-view.js'),'utf8').matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id[1]),id[1]);
});
test('diagnostic bundled with unchanged restricted CSP',()=>{
 const c=require('../src-tauri/tauri.conf.json');
 assert.deepEqual(c.bundle.targets,['nsis','msi']);
 assert.ok(c.bundle.resources.includes('pc-intelligence/'));
 assert.match(c.app.security.csp,/frame-src 'none'/);
 assert.doesNotMatch(c.app.security.csp,/unsafe-inline|unsafe-eval/);
 assert.ok(fs.existsSync(path.join(root,'src-tauri/pc-intelligence/Diagnostic.cmd')));
});
test('invalid RAM and invented metric rejected',()=>{
 assert.throws(()=>pc.validateSnapshot(snapshot(0,{ramTotalMiB:10,ramUsedMiB:20})));
 assert.throws(()=>pc.validateSnapshot(snapshot(0,{badMetric:3})));
});
test('synthetic signals and no authorized automatic modifications',()=>{
 const report=pc.analyze(snapshot(0,{cpuPercent:93}));
 assert.ok(report.alerts.some(a=>a.code==='cpu-high'&&a.evidence==='simulation'));
 assert.equal(report.policy.modificationsAuthorized,false);
});
test('comparison only with confirmation and comparable timing',()=>{
 const before=snapshot(0,{cpuPercent:90}),after=snapshot(60000,{cpuPercent:30});
 assert.throws(()=>pc.compare(before,after));
 const result=pc.compare(before,after,{sameDeviceConfirmed:true,comparableWorkloadConfirmed:true});
 assert.equal(result.delta.cpuPercent,-60);assert.equal(result.causalGainProven,false);
});
