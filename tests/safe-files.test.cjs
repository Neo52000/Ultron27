'use strict';
// Non-régression CWE-22/23/36/59 sur la couche de confinement intelligence/safe-files.cjs.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {rootPath,inspect,readBounded}=require('../intelligence/safe-files.cjs');
const posix=process.platform!=='win32';
function sandbox(t){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'u27-safe-')));
  const outside=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'u27-out-')));
  t.after(()=>{fs.rmSync(root,{recursive:true,force:true});fs.rmSync(outside,{recursive:true,force:true});});
  return {root,outside};
}

test('rootPath refuse une racine relative, absente ou non canonique',t=>{
  const {root}=sandbox(t);
  for(const bad of ['relatif',`.${path.sep}x`,'',null,42])assert.throws(()=>rootPath(bad));
  assert.throws(()=>rootPath(path.join(root,'absent')));
  assert.equal(rootPath(root),root);
  if(posix){
    const link=path.join(root,'lien');fs.symlinkSync(root,link);
    assert.throws(()=>rootPath(link),/Canonical directory required/);
  }
});

test('inspect refuse chaque charge de traversée sans toucher au disque',t=>{
  const {root}=sandbox(t);
  const payloads=['..','.','','a/b','a\\b','../etc/passwd','..\\..\\Windows','C:x','C:\\Windows','\\\\server\\share','a\x00b','/etc/passwd'];
  for(const p of payloads)assert.throws(()=>inspect(root,[p]),/Invalid path segment/,JSON.stringify(p));
  for(const p of [undefined,null,7,{}])assert.throws(()=>inspect(root,[p]),/Invalid path segment/);
  // Un parent absent ne doit pas court-circuiter la validation des segments suivants.
  assert.throws(()=>inspect(root,['absent','..']),/Invalid path segment/);
  assert.throws(()=>inspect(root,['absent','a/../../x']),/Invalid path segment/);
  assert.throws(()=>inspect(root,'..'),/Invalid path segment/);
  assert.equal(inspect(root,[]),root);
});

test('inspect renvoie null pour un fichier absent et le chemin confiné sinon',t=>{
  const {root}=sandbox(t);
  assert.equal(inspect(root,['absent.txt']),null);
  fs.mkdirSync(path.join(root,'d'));fs.writeFileSync(path.join(root,'d','f.txt'),'x');
  assert.equal(inspect(root,['d','f.txt']),path.join(root,'d','f.txt'));
  assert.throws(()=>inspect(root,['d','f.txt','plus']),/Invalid path parent/);
});

test('inspect refuse un lien symbolique vers l’extérieur (fichier ou dossier)',{skip:!posix},t=>{
  const {root,outside}=sandbox(t);
  fs.writeFileSync(path.join(outside,'secret.txt'),'secret');
  fs.symlinkSync(path.join(outside,'secret.txt'),path.join(root,'f'));
  fs.symlinkSync(outside,path.join(root,'d'));
  fs.symlinkSync(path.join(outside,'absent'),path.join(root,'pendant'));
  assert.throws(()=>inspect(root,['f']),/Linked path refused/);
  assert.throws(()=>inspect(root,['d','secret.txt']),/Linked path refused/);
  assert.throws(()=>inspect(root,['pendant']),/Linked path refused/);
  assert.throws(()=>readBounded(root,['f']),/Linked path refused/);
});

test('readBounded lit un fichier régulier et borne la taille',t=>{
  const {root}=sandbox(t);
  fs.writeFileSync(path.join(root,'ok.txt'),'bonjour');
  assert.equal(readBounded(root,['ok.txt']),'bonjour');
  assert.equal(readBounded(root,['absent.txt']),null);
  fs.writeFileSync(path.join(root,'gros.txt'),'a'.repeat(65));
  assert.throws(()=>readBounded(root,['gros.txt'],64),/Regular bounded file required/);
  fs.mkdirSync(path.join(root,'dossier'));
  assert.throws(()=>readBounded(root,['dossier']),/Regular bounded file required/);
});

test('readBounded refuse un lien dur (nlink > 1)',{skip:!posix},t=>{
  const {root,outside}=sandbox(t);
  fs.writeFileSync(path.join(outside,'secret.txt'),'secret');
  fs.linkSync(path.join(outside,'secret.txt'),path.join(root,'dur.txt'));
  assert.throws(()=>readBounded(root,['dur.txt']),/Regular bounded file required/);
});
