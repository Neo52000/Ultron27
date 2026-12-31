'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {install,uninstall,status,dispatch,DIR,FILES}=require('../intelligence/install-pilot.cjs');
const {compactionProposal,nativePreview}=require('../intelligence/native-plan.cjs');
const {dispatch:cli}=require('../intelligence/cli.cjs');
function workspace(t){const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ultron-install-')));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root;}
const yes={confirm:true}, repo={id:'123',fullName:'owner/repo',commit:'a'.repeat(40)};
test('offline install verifies and cleanly uninstalls only its own bundle',t=>{
  const root=workspace(t);fs.writeFileSync(path.join(root,'unrelated.txt'),'keep');
  assert.equal(status(root).state,'absent');assert.equal(install(root,yes).state,'verified');assert.equal(status(root).files,FILES.length);
  assert.throws(()=>install(root,yes));assert.equal(uninstall(root,yes).state,'removed');assert.deepEqual(fs.readdirSync(root),['unrelated.txt']);
});
test('install and uninstall require exact explicit confirmation',t=>{
  const root=workspace(t);assert.throws(()=>install(root));assert.throws(()=>dispatch(['install',root]));assert.equal(status(root).state,'absent');install(root,yes);assert.throws(()=>uninstall(root));assert.equal(status(root).state,'verified');
});
test('refuse pre-existing directories and preserve contents',t=>{
  const root=workspace(t),dest=path.join(root,DIR);fs.mkdirSync(dest);fs.writeFileSync(path.join(dest,'user.txt'),'keep');assert.throws(()=>install(root,yes));assert.throws(()=>uninstall(root,yes));assert.equal(fs.readFileSync(path.join(dest,'user.txt'),'utf8'),'keep');
});
test('refuse changed, added or missing files before deletion',t=>{
  for(const kind of ['changed','added','missing','manifest']){const root=workspace(t);install(root,yes);const dest=path.join(root,DIR);
    if(kind==='changed')fs.appendFileSync(path.join(dest,FILES[0]),'x');
    if(kind==='added')fs.writeFileSync(path.join(dest,'extra.txt'),'keep');
    if(kind==='missing')fs.unlinkSync(path.join(dest,FILES[0]));
    if(kind==='manifest')fs.writeFileSync(path.join(dest,'manifest.json'),'{}');
    const before=fs.readdirSync(dest);assert.throws(()=>uninstall(root,yes));assert.deepEqual(fs.readdirSync(dest),before);
  }
});
test('refuse linked destination', {skip:process.platform==='win32'},t=>{
  const root=workspace(t),another=workspace(t);fs.symlinkSync(another,path.join(root,DIR),'dir');assert.throws(()=>install(root,yes));assert.throws(()=>uninstall(root,yes));assert.equal(fs.readdirSync(another).length,0);
});
test('refuse hard-linked installation file before removal',t=>{
  const root=workspace(t);install(root,yes);const dest=path.join(root,DIR);fs.linkSync(path.join(dest,FILES[0]),path.join(root,'linked.cjs'));assert.throws(()=>uninstall(root,yes));assert.equal(fs.existsSync(path.join(root,'linked.cjs')),true);
});
test('native proposals preserve existing values and refuse unknown settings',()=>{
  for(const engine of ['claude-code','codex']){
    assert.equal(compactionProposal({engine}).status,'existing-configuration-not-verified');
    assert.equal(compactionProposal({engine,existingKnown:true,existing:200000}).status,'preserve-existing');
    assert.equal(compactionProposal({engine,existingKnown:true,existing:100000}).status,'existing-conflict-preserve');
    assert.equal(compactionProposal({engine,existingKnown:true,versionSupportConfirmed:true,modelWindow:200000}).status,'compatibility-not-verified');
    const p=compactionProposal({engine,existingKnown:true,versionSupportConfirmed:true,modelWindow:400000});assert.equal(p.status,'proposal-only');assert.equal(p.writes,0);assert.equal(p.value,engine==='claude-code'?'200000':200000);
  }
  assert.equal(compactionProposal({engine:'ollama'}).status,'no-equivalent-verified');
});
test('native preview never launches an engine or changes config',()=>{
  const p=nativePreview({repository:repo,engine:'codex',task:'build'});assert.equal(p.engineLaunch,false);assert.equal(p.configEdits,0);assert.deepEqual(p.env,{});assert.equal(p.mode,'preview-only');
});
test('CLI audit and preview offline, rejects unknown commands',t=>{
  const root=workspace(t);assert.equal(cli(['audit',root]).automaticChanges,0);assert.equal(cli(['preview',repo.id,repo.fullName,repo.commit,'claude-code','resume']).engineLaunch,false);
  assert.equal(cli(['compaction','codex']).writes,0);assert.throws(()=>cli(['run','claude']));assert.throws(()=>cli(['audit','.']));assert.throws(()=>cli(['preview',repo.id,repo.fullName,repo.commit,'claude-code','resume','extra']));
  assert.deepEqual(fs.readdirSync(root),[]);
});
