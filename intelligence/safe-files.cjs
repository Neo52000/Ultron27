'use strict';
const fs=require('node:fs'),path=require('node:path');
function rootPath(root){
  if(typeof root!=='string'||!path.isAbsolute(root)||(process.platform==='win32'&&!/^[A-Za-z]:[\\/]/.test(root)))throw Error('Explicit absolute trusted root required');
  const resolved=path.resolve(root);
  if(!fs.lstatSync(resolved).isDirectory()||fs.realpathSync(resolved)!==resolved)throw Error('Canonical directory required (no symlinks/junctions)');
  return resolved;
}
function inspect(root,parts){
  let target=rootPath(root);
  // Tous les segments sont validés avant le moindre accès disque (un parent absent ne court-circuite pas le contrôle).
  if(!Array.isArray(parts))throw Error('Invalid path segment');
  for(const part of parts)if(typeof part!=='string'||!part||part==='.'||part==='..'||/[/\\:\x00]/.test(part))throw Error('Invalid path segment');
  for(const [i,part] of parts.entries()){
    target=path.join(target,part);
    let st;
    try{st=fs.lstatSync(target);}catch(e){if(e.code==='ENOENT')return null;throw e;}
    if(st.isSymbolicLink()||fs.realpathSync(target)!==target)throw Error('Linked path refused');
    if(i<parts.length-1&&!st.isDirectory())throw Error('Invalid path parent');
  }
  return target;
}
function readBounded(root,parts,max=256*1024){
  const target=inspect(root,parts);
  if(target===null)return null;
  const before=fs.lstatSync(target);
  if(!before.isFile()||before.nlink!==1||before.size>max)throw Error('Regular bounded file required');
  const fd=fs.openSync(target,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
    const st=fs.fstatSync(fd);
    if(!st.isFile()||st.nlink!==1||st.size>max||st.dev!==before.dev||st.ino!==before.ino)throw Error('File changed or too large');
    const buf=Buffer.alloc(max+1);let n=0,k;
    while(n<buf.length&&(k=fs.readSync(fd,buf,n,buf.length-n,null))>0)n+=k;
    if(n>max)throw Error('File too large');
    return buf.subarray(0,n).toString('utf8');
  }finally{fs.closeSync(fd);}
}
module.exports={rootPath,inspect,readBounded};
