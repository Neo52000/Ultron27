'use strict';
// Standalone offline copier. Never modifies PATH, registry, settings, hooks or projects.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {rootPath,inspect,readBounded}=require('./safe-files.cjs');
const DIR='ULTRON27-Intelligence-Core', MANIFEST='manifest.json';
const FILES=Object.freeze(['adapter.cjs','audit.cjs','benchmark.cjs','benchmark-fixtures.cjs','benchmark-kit.cjs','cli.cjs','core.cjs','memory.cjs','native-plan.cjs','pc-model.cjs','pc-history.cjs','pc-storage.cjs','pc-collect.ps1','pc-portable.ps1','pc-trial.psm1','pc-runner.cjs','report.cjs','safe-files.cjs','supply-chain.cjs']);
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
function bundle(){
  const source=rootPath(__dirname);
  const items=FILES.map(name=>{
    const content=readBounded(source,[name]);
    if(content===null)throw Error('Incomplete source bundle');
    return {name,content,sha256:sha(content)};
  });
  const manifest=JSON.stringify({schema:1,product:DIR,files:items.map(({name,sha256})=>({name,sha256}))},null,2)+'\n';
  return {items,manifest};
}
function destination(parent){
  if(typeof parent!=='string'||(process.platform==='win32'&&!/^[A-Za-z]:[\\/]/.test(parent)))throw Error('Local absolute parent required');
  const root=rootPath(parent);
  return {root,target:path.join(root,DIR)};
}
function status(parent,b=bundle()){
  const {root,target}=destination(parent);
  const p=inspect(root,[DIR]);
  if(p===null)return {state:'absent',files:0};
  if(!fs.lstatSync(target).isDirectory())throw Error('Installation path occupied');
  const expected=[...FILES,MANIFEST].sort(),names=[];
  const dir=fs.opendirSync(target);
  try{while(names.length<=expected.length){const e=dir.readSync();if(!e)break;names.push(e.name);}}finally{dir.closeSync();}
  names.sort();
  if(JSON.stringify(names)!==JSON.stringify(expected))throw Error('Unexpected or missing installation files');
  for(const name of expected){
    const file=inspect(target,[name]);
    if(!file||fs.lstatSync(file).nlink!==1)throw Error('Linked file refused');
    const data=readBounded(target,[name]);
    if(name===MANIFEST?data!==b.manifest:sha(data)!==b.items.find(i=>i.name===name).sha256)throw Error('Installation differs from trusted source');
  }
  return {state:'verified',files:FILES.length};
}
function install(parent,{confirm=false}={}){
  if(confirm!==true)throw Error('Explicit confirmation required');
  const b=bundle(),{target}=destination(parent);
  if(status(parent,b).state!=='absent')throw Error('Existing installation preserved');
  fs.mkdirSync(target,{mode:0o700});
  // No recursive cleanup on failure: preserve partial contents for operator review.
  for(const item of b.items)fs.writeFileSync(path.join(target,item.name),item.content,{flag:'wx',mode:0o600});
  fs.writeFileSync(path.join(target,MANIFEST),b.manifest,{flag:'wx',mode:0o600});
  return status(parent,b);
}
function uninstall(parent,{confirm=false}={}){
  if(confirm!==true)throw Error('Explicit confirmation required');
  const b=bundle(),{target}=destination(parent);
  if(status(parent,b).state!=='verified')throw Error('No matching installation');
  // Only an exact matching directory can be removed. No memory, settings, or other files.
  for(const name of [...FILES,MANIFEST])fs.unlinkSync(path.join(target,name));
  fs.rmdirSync(target);
  return {state:'removed',files:FILES.length};
}
function dispatch(args){
  if(args.length===2&&args[0]==='status')return status(args[1]);
  if(args.length===3&&args[2]==='--confirm'){
    if(args[0]==='install')return install(args[1],{confirm:true});
    if(args[0]==='uninstall')return uninstall(args[1],{confirm:true});
  }
  throw Error('Use status <absolute-parent>, install/uninstall <absolute-parent> --confirm');
}
if(require.main===module){
  try{console.log(JSON.stringify(dispatch(process.argv.slice(2)),null,2));}
  catch{console.error('Operation refused or interrupted. Inspect the dedicated folder; no recursive removal will be attempted.');process.exitCode=1;}
}
module.exports={install,uninstall,status,dispatch,DIR,FILES};
