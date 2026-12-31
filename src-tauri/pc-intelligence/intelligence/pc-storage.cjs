'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {rootPath,inspect}=require('./safe-files.cjs');
const limits=Object.freeze({entries:2000,depth:8,fileBytes:8*1024*1024,totalBytes:64*1024*1024,groups:100});
function excludedDirectory(segment){
  const name=segment.replace(/[. ]+$/g,'');
  if(/^(?:\.git|\.ssh|\.aws|\.azure|\.gnupg|OneDrive(?: - .+)?|Dropbox|Google Drive|iCloudDrive|iCloud Drive)$/i.test(name))return true;
  return process.platform==='win32'&&/^(?:Windows|Program Files(?: \(x86\))?|ProgramData|System Volume Information|AppData|\$Recycle\.Bin)$/i.test(name);
}
function hashFile(root,parts,expected){
  const p=inspect(root,parts);if(!p)throw Error('Missing file');
  const before=fs.lstatSync(p);if(!before.isFile()||before.nlink!==1||before.size!==expected||before.size>limits.fileBytes)throw Error('Changed file');
  const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
    const st=fs.fstatSync(fd);
    if(!st.isFile()||st.nlink!==1||st.ino!==before.ino||st.dev!==before.dev||st.size!==expected)throw Error('Unsafe changed file');
    const h=createHash('sha256'),buf=Buffer.alloc(64*1024);let read=0;
    while(read<expected){const n=fs.readSync(fd,buf,0,Math.min(buf.length,expected-read),null);if(n===0)throw Error('Truncated file');h.update(buf.subarray(0,n));read+=n;}
    const end=fs.fstatSync(fd);if(end.size!==expected||end.mtimeMs!==st.mtimeMs||end.ctimeMs!==st.ctimeMs)throw Error('File changed during scan');
    return h.digest('hex');
  }finally{fs.closeSync(fd);}
}
function duplicates(root,{localFolderConfirmed=false}={}){
  if(localFolderConfirmed!==true)throw Error('Explicit local non-synchronized folder confirmation required');
  const base=rootPath(root),rootOfDrive=path.parse(base).root;
  if(base===rootOfDrive||base.slice(rootOfDrive.length).split(path.sep).some(excludedDirectory))throw Error('Protected or whole-drive scope refused');
  const bySize=new Map();let visited=0,skipped=0,hashedBytes=0,partial=false;
  function walk(parts,depth){
    if(depth>limits.depth){skipped++;partial=true;return;}
    let dir;try{const p=inspect(base,parts);if(!p){skipped++;return;}dir=fs.opendirSync(p);}catch{skipped++;partial=true;return;}
    try{let entry;while(visited<limits.entries&&(entry=dir.readSync())!==null){
      visited++;
      if(excludedDirectory(entry.name)){skipped++;partial=true;continue;}
      const child=[...parts,entry.name];let p,st;
      try{p=inspect(base,child);if(!p)throw Error('Removed');st=fs.lstatSync(p);}
      catch{skipped++;partial=true;continue;}
      if(st.isDirectory()){walk(child,depth+1);continue;}
      if(!st.isFile()||st.nlink!==1||st.size===0||st.size>limits.fileBytes){skipped++;partial=true;continue;}
      if(!bySize.has(st.size))bySize.set(st.size,[]);bySize.get(st.size).push(child);
    }if(visited>=limits.entries)partial=true;}
    finally{dir.closeSync();}
  }
  walk([],0);
  const groups=[];
  for(const [size,paths] of bySize){
    if(paths.length<2)continue;
    const hashes=new Map();
    for(const parts of paths){
      if(hashedBytes+size>limits.totalBytes){partial=true;skipped++;continue;}
      // Charge the full prospective read even if the file changed or a read fails.
      hashedBytes+=size;
      try{const h=hashFile(base,parts,size);if(!hashes.has(h))hashes.set(h,[]);hashes.get(h).push(parts.join('/'));}catch{partial=true;skipped++;}
    }
    for(const names of hashes.values())if(names.length>1){
      if(groups.length>=limits.groups){partial=true;continue;}
      groups.push({sizeBytes:size,identicalAtRead:names,potentialDuplicateBytes:size*(names.length-1)});
    }
  }
  return {mode:'read-only-opt-in',visited,skipped,hashedBytes,partial,limits,groups,potentialDuplicateBytes:groups.reduce((n,g)=>n+g.potentialDuplicateBytes,0),deletionAuthorized:false};
}
module.exports={duplicates,limits};
if(require.main===module){
  const [folder,flag]=process.argv.slice(2);
  try{
    if(process.argv.length!==4||flag!=='--local-folder-confirmed')throw Error();
    console.log(JSON.stringify(duplicates(folder,{localFolderConfirmed:true}),null,2));
  }catch{console.error('Analyse refusée. Vérifier le dossier local et l’autorisation.');process.exitCode=1;}
}
