'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {rootPath,readBounded}=require('./safe-files.cjs');
const {validateSnapshot}=require('./pc-model.cjs');
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
function privateRoot(root,confirmed){
  if(confirmed!==true)throw Error('Explicit private local storage confirmation required');
  const dir=rootPath(root);
  if(dir===path.parse(dir).root)throw Error('A dedicated private directory is required');
  if(process.platform!=='win32'&&(fs.statSync(dir).mode&0o077)!==0)throw Error('Private directory required');
  let parent=dir;
  for(let i=0;i<64;i++){
    const name=path.basename(parent).replace(/[. ]+$/g,'');
    if(/^(?:OneDrive(?: - .+)?|Dropbox|Google Drive|iCloudDrive|iCloud Drive|\.git|\.ssh|\.aws|\.azure|\.gnupg)$/i.test(name)){
      throw Error('Synchronized or protected history folder refused');
    }
    if(fs.existsSync(path.join(parent,'.git')))throw Error('History must be outside a Git working tree');
    const next=path.dirname(parent);
    if(next===parent)return dir;
    parent=next;
  }
  throw Error('Parent traversal limit');
}
function id(device){if(typeof device!=='string'||device.length>48||device.trim()!==device||!/^[a-z0-9][a-z0-9-]*$/.test(device))throw Error('Explicit opaque device alias required');return device;}
function name(device,digest){return 'pc-'+hash(id(device))+'-'+digest+'.json';}
function record(device,snapshot){
  const s=validateSnapshot(snapshot);
  // History is aggregate-only, no process/startup labels, PIDs or file paths.
  return {schema:1,device:id(device),snapshot:{...s,processes:null,startup:null,drives:s.drives}};
}
function save(root,device,snapshot,confirmed){
  const dir=privateRoot(root,confirmed),data=record(device,snapshot);
  const prefix='pc-'+hash(id(device))+'-',inventory=fs.opendirSync(dir);let scanned=0,matching=0,entry;
  try{while((entry=inventory.readSync())!==null){if(++scanned>2000)throw Error('History inventory limit');if(entry.name.startsWith(prefix))matching++;if(matching>=500)throw Error('Device history full; review retention manually');}}finally{inventory.closeSync();}
  const bytes=JSON.stringify(data)+'\n',digest=hash(bytes),fd=fs.openSync(path.join(dir,name(device,digest)),'wx',0o600);
  try{fs.writeFileSync(fd,bytes,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  return {digest,saved:true,scope:'local-device-only'};
}
function load(root,device,digest,confirmed){
  if(typeof digest!=='string'||digest.length!==64||!/^[a-f0-9]+$/.test(digest))throw Error('Invalid digest');
  const dir=privateRoot(root,confirmed),bytes=readBounded(dir,[name(device,digest)],64*1024);
  if(bytes===null||hash(bytes)!==digest)throw Error('Missing or corrupted history');
  const data=JSON.parse(bytes);if(data.device!==id(device)||JSON.stringify(record(device,data.snapshot))+'\n'!==bytes)throw Error('Invalid history scope');
  return data.snapshot;
}
function list(root,device,confirmed){
  const dir=privateRoot(root,confirmed),prefix='pc-'+hash(id(device))+'-',fd=fs.opendirSync(dir),out=[];let n=0,entry;
  try{while((entry=fd.readSync())!==null){if(++n>2000)throw Error('History inventory limit');if(entry.isFile()&&entry.name.startsWith(prefix)&&/^[a-f0-9]{64}\.json$/.test(entry.name.slice(prefix.length))){const digest=entry.name.slice(prefix.length,-5),s=load(dir,device,digest,confirmed);out.push({digest,capturedAt:s.capturedAt,source:s.source});}}}finally{fd.closeSync();}
  return out.sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt));
}
module.exports={save,load,list};
