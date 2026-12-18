'use strict';
// Metadata-only npm lockfile checks. Never installs packages or queries a registry.
function registryOnly(v){
  if(typeof v!=='string')return false;
  try{const u=new URL(v);return u.protocol==='https:'&&u.hostname==='registry.npmjs.org'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.endsWith('.tgz');}
  catch{return false;}
}
function integrityShape(s){
  if(typeof s!=='string'||s.length>500)return false;
  return s.split(' ').some(x=>/^sha512-[A-Za-z0-9+/]{86}==$/.test(x)&&Buffer.from(x.slice(7),'base64').length===64);
}
function auditLock(lock){
  if(!lock||lock.lockfileVersion!==3||!lock.packages||Array.isArray(lock.packages)||typeof lock.packages!=='object'||!Object.hasOwn(lock.packages,''))throw Error('npm v3 lockfile required');
  const all=Object.entries(lock.packages).filter(([k])=>k!=='');
  if(all.length>5000)throw Error('Lockfile exceeds audit limit');
  const result={entries:0,dev:0,nonDev:0,optional:0,nonRegistry:0,missingOrInvalidIntegrity:0,installScriptMarkers:0,links:0,invalidEntries:0};
  for(const [key,p] of all){
    result.entries++;
    if(!p||typeof p!=='object'||Array.isArray(p)||!key.startsWith('node_modules/')||typeof p.version!=='string'){result.invalidEntries++;continue;}
    p.dev===true?result.dev++:result.nonDev++;
    if(p.optional===true)result.optional++;
    if(!registryOnly(p.resolved))result.nonRegistry++;
    if(!integrityShape(p.integrity))result.missingOrInvalidIntegrity++;
    if(p.hasInstallScript===true)result.installScriptMarkers++;
    if(p.link===true)result.links++;
  }
  return {...result,metadataWarnings:result.nonRegistry+result.missingOrInvalidIntegrity+result.installScriptMarkers+result.links+result.invalidEntries,decision:'manual-supply-chain-review-required',vulnerabilityScanPerformed:false,integrityVerifiedAgainstTarballs:false,installationAuthorized:false};
}
module.exports={auditLock};
