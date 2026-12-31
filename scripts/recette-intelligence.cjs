'use strict';
// Manual smoke test. Only disposable fictional data; no engine/network/registry access.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {install,uninstall,status,DIR,FILES}=require('../intelligence/install-pilot.cjs');
function smoke(){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'ultron27-recette-')));
  const checks=[];
  const pass=name=>checks.push({name,status:'passed'});
  function call(script,args){return JSON.parse(execFileSync(process.execPath,[script,...args],{encoding:'utf8',timeout:15000,maxBuffer:512*1024,windowsHide:true}));}
  try{
    assert.equal(status(root).state,'absent');pass('empty-temporary-parent');
    assert.equal(install(root,{confirm:true}).state,'verified');pass('offline-copy-integrity');
    const cli=path.join(root,DIR,'cli.cjs');
    assert.equal(call(cli,['bench-list']).length,20);pass('installed-cli-fixtures');
    const audit=call(cli,['audit',root]);assert.equal(audit.automaticChanges,0);pass('installed-cli-read-only-audit');
    const plan=call(cli,['compaction','codex']);assert.equal(plan.writes,0);pass('compaction-preview-only');
    assert.equal(status(root).files,FILES.length);pass('manifest-still-matches');
    assert.equal(uninstall(root,{confirm:true}).state,'removed');assert.equal(fs.readdirSync(root).length,0);fs.rmdirSync(root);pass('verified-removal');
    return {schema:1,platform:process.platform,architecture:process.arch,node:process.versions.node,checks,windowsSmokePassed:process.platform==='win32',aclVerified:false,tauriBuildExecuted:false,engineInvoked:false,paidApi:false};
  }catch{
    // Do not recursively delete uncertain content on error.
    return {schema:1,platform:process.platform,architecture:process.arch,node:process.versions.node,checks,status:'failed-or-interrupted',windowsSmokePassed:false,aclVerified:false,tauriBuildExecuted:false,engineInvoked:false,paidApi:false,cleanup:'Inspect the temporary ULTRON27 recipe folder manually; no forced removal.'};
  }
}
if(require.main===module){
  const r=smoke();console.log(JSON.stringify(r,null,2));if(r.status==='failed-or-interrupted')process.exitCode=1;
}
module.exports={smoke};
