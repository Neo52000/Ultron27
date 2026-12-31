'use strict';
const fs=require('node:fs'),{createHash}=require('node:crypto');
const {rootPath,inspect,readBounded}=require('./safe-files.cjs');
const jsonFiles=[['.claude','settings.json'],['.claude','settings.local.json'],['.mcp.json']];
const dirs=[['.claude','agents'],['.claude','skills'],['.agents','skills']];
const other=[['CLAUDE.md'],['AGENTS.md'],['.codex','config.toml'],['.codex','hooks.json']];
function audit(root){
  const base=rootPath(root),files=[],hookHashes=new Set();
  let duplicates=0;
  for(const parts of jsonFiles){
    const row={path:parts.join('/'),status:'absent',hooks:0,mcp:0};
    try{
      const raw=readBounded(base,parts);
      if(raw===null){files.push(row);continue;}
      const d=JSON.parse(raw);
      if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Invalid JSON');
      row.status='parsed';
      if(d.hooks!==undefined){
        if(!d.hooks||typeof d.hooks!=='object'||Array.isArray(d.hooks))throw Error('Malformed hooks');
        for(const groups of Object.values(d.hooks)){
          if(!Array.isArray(groups))throw Error('Malformed hook group');
          for(const group of groups){
            if(!Array.isArray(group?.hooks))throw Error('Malformed hook action');
            for(const h of group.hooks){
              row.hooks++;
              if(typeof h?.command==='string'){
                const id=createHash('sha256').update(h.command).digest('hex');
                if(hookHashes.has(id))duplicates++;else hookHashes.add(id);
              }
            }
          }
        }
      }
      if(d.mcpServers!==undefined){
        if(!d.mcpServers||typeof d.mcpServers!=='object'||Array.isArray(d.mcpServers))throw Error('Malformed MCP list');
        row.mcp=Object.keys(d.mcpServers).length;
      }
      if(parts[0]==='.claude'){
        const v=d.env?.CLAUDE_CODE_AUTO_COMPACT_WINDOW;
        row.compaction=v===undefined?'unspecified':v===200000||v==='200000'?'matches-200000':'different-or-invalid';
      }
    }catch{row.status='invalid-or-refused';}
    files.push(row);
  }
  for(const parts of [...dirs,...other]){
    const row={path:parts.join('/'),status:'absent'};
    try{
      const p=inspect(base,parts);
      if(p!==null){
        if(dirs.includes(parts)){
          if(!fs.lstatSync(p).isDirectory())throw Error('Expected directory');
          const fd=fs.opendirSync(p);let n=0;
          try{while(n<=1000&&fd.readSync()!==null)n++;}finally{fd.closeSync();}
          row.status=n>1000?'inventory-limit':'present';row.entries=Math.min(n,1000);
        }else row.status=fs.lstatSync(p).isFile()?'present-not-parsed':'invalid-or-refused';
      }
    }catch{row.status='invalid-or-refused';}
    files.push(row);
  }
  return {mode:'local-project-only',files,duplicateCommandOccurrences:duplicates,automaticChanges:0,activation:'not-authorized',limits:['No global/home or account configuration inspected','TOML and Codex hooks presence only','Command duplication is a review signal, not proof of duplicate execution']};
}
module.exports={audit};
