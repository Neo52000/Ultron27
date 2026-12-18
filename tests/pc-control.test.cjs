'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {analyze,analyzeSeries,compare,validateSnapshot}=require('../intelligence/pc-model.cjs');
const {check}=require('../scripts/pc-check-windows.cjs');
const reference=require('./fixtures/pc-snapshot.synthetic.json');
function point(seconds=0,n=10){
  const s=structuredClone(reference);
  s.source='windows-local';
  s.capturedAt=new Date(Date.parse(s.capturedAt)+seconds*1000).toISOString();
  s.metrics.tcpEstablished=s.metrics.tcpNonLoopback=n;
  return s;
}
const consent={sameDeviceConfirmed:true,comparableWorkloadConfirmed:true};
test('comparison requires literal consent, useful shared readings and a compatible session',()=>{
  const a=point(),b=point(60);
  for(const key of Object.keys(consent))for(const value of ['false',1,null,{}])assert.throws(()=>compare(a,b,{...consent,[key]:value}));
  for(const t of [-1,0,29,86401])assert.throws(()=>compare(a,point(t),consent));
  for(const t of [30,86400])assert.equal(compare(a,point(t),consent).causalGainProven,false);
  b.metrics.ramTotalMiB*=2;
  assert.throws(()=>compare(a,b,consent));assert.throws(()=>analyze(b,a,consent));
  for(const key of Object.keys(b.metrics))b.metrics[key]=null;
  assert.throws(()=>compare(a,b,consent));
  assert.ok(analyze(b).alerts.some(signal=>signal.code==='coverage-low'));
});
test('fractional counts, duplicate PIDs and misleading text refused',()=>{
  for(const key of ['tcpEstablished','processCount','defenderActiveThreats','startupCount']){
    const s=point();s.metrics[key]+=0.5;assert.throws(()=>validateSnapshot(s));
  }
  for(const name of ['  ','\u202eexe','\u0085','x\u2066']){
    const s=point();s.processes[0].name=name;assert.throws(()=>validateSnapshot(s));
  }
  const s=point();s.processes.push(s.processes[0]);assert.throws(()=>validateSnapshot(s));
});
test('TCP increase confirmed on third reading stays advisory and deduplicated',()=>{
  const out=analyzeSeries([point(),point(60,40),point(120,39),point(180,14)],consent);
  const event=r=>r.events.filter(e=>e.code==='tcp-change').map(e=>e.transition);
  assert.deepEqual(out.map(event),[[],['new-signal'],[],['not-observed']]);
  assert.equal(out[2].alerts.find(a=>a.code==='tcp-change').evidence,'signal-repeat-not-diagnosis');
  assert.equal(out[2].policy.modificationsAuthorized,false);
});
test('a missing reading interrupts TCP verification and mixed sessions fail closed',()=>{
  const missing=point(120);missing.metrics.tcpNonLoopback=null;
  const sequence=[point(),point(60,40),missing,point(180,60)];
  assert.throws(()=>analyzeSeries(sequence));
  assert.equal(analyzeSeries(sequence,consent).at(-1).alerts.some(a=>a.code==='tcp-change'),false);
  for(const invalid of [[point()],[point(),point(5)],[point(),reference],[point(),point(90),point(60)],Array.from({length:7},(_,i)=>point(i*60))])assert.throws(()=>analyzeSeries(invalid,consent));
});
test('Windows check reports only aggregate costs and rejects missing counters',()=>{
  const snapshot=point(),collect=()=>({snapshot,cpuMs:103,peakMiB:70});
  const result=check(collect);
  assert.equal(result.powerShellCpuMs,103);assert.equal(result.desktopValidated,false);
  assert.doesNotMatch(JSON.stringify(result),/node|pid|workingMiB|startup|TCP|application|capturedAt/i);
  snapshot.metrics.processCount=null;assert.throws(()=>check(collect));
  assert.throws(()=>check(()=>({snapshot:reference,cpuMs:0,peakMiB:0})));
});
test('duplicate traversal excludes synced and protected descendants as well as direct roots',t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const {duplicates}=require('../intelligence/pc-storage.cjs');
  const base=fs.realpathSync(fs.mkdtempSync(path.join(process.platform==='win32'?os.homedir():os.tmpdir(),'ultron-scan-')));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const deny=['OneDrive - Test','.git','.ssh','Dropbox'];
  if(process.platform==='win32')deny.push('AppData','Windows');
  for(const name of deny){
    const dir=path.join(base,name);
    fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'sample'),'test');
    assert.throws(()=>duplicates(dir,{localFolderConfirmed:true}));
  }
  const r=duplicates(base,{localFolderConfirmed:true});
  assert.equal(r.visited,deny.length);assert.equal(r.skipped,deny.length);
  assert.equal(r.hashedBytes,0);assert.equal(r.partial,true);
});
const fs=require('node:fs'),path=require('node:path');
function dashboard(){
  const vm=require('node:vm');
  const app=name=>fs.readFileSync(path.join(__dirname,'../app',name),'utf8');
  function node(){return {hidden:false,value:'',checked:false,files:[],children:[],textContent:'',handlers:{},
    append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},
    addEventListener(k,f){this.handlers[k]=f;},setAttribute(k,v){this[k]=v;}};}
  const html=app('index.html');
  const ids=[...html.matchAll(/id="(pc-[\w-]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  const elements=Object.fromEntries(ids.map(id=>[id,node()]));
  const get=id=>elements['pc-'+id];
  get('orb').hidden=true;
  get('results').querySelectorAll=()=>[...html.matchAll(/id="(pc-[\w-]+)" data-pc-value/g)].map(m=>elements[m[1]]);
  vm.runInNewContext(app('pc-view.js'),{
    document:{getElementById:id=>elements[id],createElement:node},
    window:{UltronPCModel:require('../app/pc-model.js')},
    crypto:require('node:crypto').webcrypto,TextEncoder,TextDecoder
  });
  const click=id=>get(id).handlers.click();
  const pick=(id,...files)=>{get(id).files=files;return get(id).handlers.change();};
  const confirm=checked=>{get('attest').checked=checked;get('attest').handlers.change();};
  return {get,click,pick,confirm};
}
const file=s=>({size:512,text:async()=>JSON.stringify(s)});
test('opt-in orb, rollback plan and fictitious readings are reset together',()=>{
  const {get,click}=dashboard();
  click('toggle');assert.equal(get('toggle')['aria-expanded'],'true');
  click('demo');assert.match(get('orb-label').textContent,/Simulation/);
  assert.match(get('orb').className,/warning/);assert.equal(get('trend-rows').children.length,3);
  assert.equal(get('delta-rows').children[0].children.length,4);
  get('plan').value='storage-review';get('plan').handlers.change();
  assert.match(get('rollback').textContent,/Aucune modification/);
  click('clear');assert.equal(get('trend-rows').children.length,0);assert.equal(get('steps').children.length,0);
  assert.match(get('orb-label').textContent,/attente/);assert.equal(get('cpu').textContent,'—');
});
test('new files invalidate consent and stale asynchronous reads cannot reinstate data',async()=>{
  const {get,pick,click,confirm}=dashboard();
  let resolve;
  const pending=pick('current',{size:200,text:()=>new Promise(r=>{resolve=r;})});
  click('clear');resolve(JSON.stringify(point()));await pending;
  assert.equal(get('results').hidden,true);
  await pick('current',file(point(60)));await pick('before',file(point(0)));
  assert.equal(get('delta').hidden,true);confirm(true);assert.equal(get('delta').hidden,false);
  await pick('before',file(point(90)));assert.equal(get('attest').checked,false);
  confirm(true);assert.match(get('status').textContent,/refusée/);assert.equal(get('delta').hidden,true);
  confirm(false);assert.match(get('status').textContent,/désactivée/);
  await pick('current',{size:65537,text:()=>assert.fail()});assert.equal(get('results').hidden,true);
});
test('real history format round-trips with SHA-256, alias isolation and chronological ordering',async t=>{
  const history=require('../intelligence/pc-history.cjs');
  const dir=fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ultron-history-')));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const archive=(s,id='pc-a')=>{
    const {digest}=history.save(dir,id,s,true);
    const name=fs.readdirSync(dir).find(f=>f.endsWith(digest+'.json'));
    const bytes=fs.readFileSync(path.join(dir,name));
    return {name,size:bytes.length,arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
  };
  const a=archive(point()),b=archive(point(60,40)),c=archive(point(120,39));
  const {pick,get,confirm}=dashboard();
  await pick('series',c,a,b);assert.equal(get('trend').hidden,true);
  confirm(true);assert.equal(get('trend-rows').children.length,3);assert.equal(get('tcp').textContent,'39');
  assert.match(get('alerts').children.map(li=>li.children[0].textContent).join(' '),/Hausse TCP toujours visible/);
  for(const rows of [[a,archive(point(90),'pc-b')],[a,{...b,arrayBuffer:c.arrayBuffer}],[a,{...b,name:'copie.json'}],[a],Array(7).fill(b)]){
    await pick('series',...rows);assert.match(get('status').textContent,/refusé/);assert.equal(get('results').hidden,true);
  }
});
test('portable launcher keeps Windows policy, opt-in and exclusive file creation',()=>{
  const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
  const ps=read('intelligence/pc-portable.ps1'),cmd=read('Diagnostic.cmd');
  assert.match(cmd,/-NoProfile -File "%~dp0intelligence\\pc-portable.ps1"/);
  assert.doesNotMatch(ps+cmd,/ExecutionPolicy|Set-Service|Stop-Service|Invoke-Expression|Invoke-WebRequest|RunAs|DownloadString|Remove-Item|Stop-Process/i);
  assert.match(ps,/WaitForExit\(60000\)/);
  assert.match(ps,/if\(\$answer -cne 'ENREGISTRER'\)\{return\}/);
  assert.match(ps,/FileMode\]::CreateNew/);
  assert.ok(ps.indexOf('ENREGISTRER')<ps.indexOf('[IO.File]::Open'));
  assert.ok(ps.includes('Get-Acl -LiteralPath'));
  assert.ok(ps.includes('ReparsePoint'));
});
test('history refuses common sync roots even when explicitly confirmed',t=>{
  const history=require('../intelligence/pc-history.cjs');
  const root=fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ultron-private-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(const name of ['OneDrive','OneDrive - Test','Dropbox','iCloud Drive','.git']){
    const dir=path.join(root,name,'private');
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    assert.throws(()=>history.save(dir,'pc-a',point(),true));
    assert.deepEqual(fs.readdirSync(dir),[]);
  }
});
