'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {learningCandidate}=require('./core.cjs');
const {preview}=require('./adapter.cjs');
const {rootPath,readBounded}=require('./safe-files.cjs');
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const digestOk=s=>typeof s==='string'&&s.length===64&&/^[a-f0-9]{64}$/.test(s);
function normalize(repository,observations){
  const repo=preview({repository,engine:'manual',task:'resume'}).repository;
  if(!Array.isArray(observations)||observations.length>4)throw Error('Up to four enumerated observations required');
  const seen=new Set(),records=observations.map(o=>{
    if(!o||Object.keys(o).sort().join(',')!=='failures,pattern,successes')throw Error('Only pattern and numeric counts allowed');
    if(seen.has(o.pattern))throw Error('Duplicate pattern');
    seen.add(o.pattern);
    const candidate=learningCandidate({project:'repo-'+repo.id,...o});
    return {pattern:candidate.pattern,successes:o.successes,failures:o.failures,status:'pending-review'};
  }).sort((a,b)=>a.pattern.localeCompare(b.pattern,'en'));
  return {schema:1,repository:repo,records};
}
function storageRoot(root,{windowsAclConfirmed=false}={}){
  const dir=rootPath(root);
  if(process.platform==='win32'&&windowsAclConfirmed!==true)throw Error('Explicit confirmation of private Windows ACL required');
  if(process.platform!=='win32'&&(fs.statSync(dir).mode&0o077)!==0)throw Error('Use a private storage directory (0700)');
  return dir;
}
function nameFor(repo,digest){return hash(repo.id+'|'+repo.fullName)+'-'+digest+'.json';}
function saveSnapshot(root,repository,observations,options){
  const dir=storageRoot(root,options),data=normalize(repository,observations);
  const bytes=JSON.stringify(data)+'\n',digest=hash(bytes),name=nameFor(data.repository,digest);
  const fd=fs.openSync(path.join(dir,name),'wx',0o600);
  try{fs.writeFileSync(fd,bytes,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  return {digest,count:data.records.length,status:'pending-review'};
}
function loadSnapshot(root,repository,digest,options){
  if(!digestOk(digest))throw Error('Invalid snapshot digest');
  const dir=storageRoot(root,options),repo=normalize(repository,[]).repository;
  const bytes=readBounded(dir,[nameFor(repo,digest)],16384);
  if(bytes===null||hash(bytes)!==digest)throw Error('Snapshot not found or corrupted');
  const data=JSON.parse(bytes);
  if(!Array.isArray(data.records)||data.records.some(r=>r.status!=='pending-review'))throw Error('Invalid snapshot');
  const expected=normalize(repo,data.records.map(({pattern,successes,failures})=>({pattern,successes,failures})));
  if(JSON.stringify(expected)+'\n'!==bytes)throw Error('Snapshot identity or schema mismatch');
  return expected;
}
module.exports={saveSnapshot,loadSnapshot};
