const test=require('node:test'),assert=require('node:assert/strict'),C=require('../app/core.js');
test('16 modules, cinq prototypes et un pilote',()=>{assert.equal(C.modules.length,16);assert.equal(C.modules.filter(x=>x[2]==='Prototype').length,5)});
test('projet normalisé',()=>assert.deepEqual(C.validateProject('  Site  ',' test '),{name:'Site',note:'test'}));
test('projet vide, trop long, types incorrects',()=>{for(const n of ['', ' ', 'x'.repeat(81),null])assert.throws(()=>C.validateProject(n));assert.throws(()=>C.validateProject('ok','x'.repeat(2001)))});
test('instruction valide et bornée',()=>{assert.equal(C.validatePrompt('  Bonjour  '),'Bonjour');for(const s of [' ',null,'x'.repeat(12001)])assert.throws(()=>C.validatePrompt(s))});
test('modèles cloud et caractères inattendus refusés',()=>{assert.equal(C.validateModel('qwen2.5:3b'),'qwen2.5:3b');for(const s of ['','gpt-cloud','model:Cloud','test model','a;rm','x'.repeat(201)])assert.throws(()=>C.validateModel(s))});
test('contexte limité à dix messages et 12000 caractères',()=>{const a=Array.from({length:15},(_,i)=>({role:'user',content:String(i)+'x'.repeat(13000),secret:'non'}));const r=C.context(a);assert.equal(r.length,10);assert.ok(r[0].content.startsWith('5'));assert.equal(r[0].content.length,12000);assert.equal(r[0].secret,undefined)});
test('snapshot valide et ne conserve que rôle et contenu',()=>assert.deepEqual(C.snapshot([{role:'user',content:'Bonjour',secret:'non'}]),[{role:'user',content:'Bonjour'}]));
test('snapshot refuse les rôles inconnus, textes vides, types et volumes incorrects',()=>{for(const m of [null,{}, {role:'system',content:'x'}, {role:'user',content:' '},{role:'assistant',content:'a'.repeat(12001)}])assert.throws(()=>C.snapshot([m]));assert.throws(()=>C.snapshot(null));assert.throws(()=>C.snapshot(Array(101).fill({role:'user',content:'x'})));});
test('snapshot vide autorisé',()=>assert.deepEqual(C.snapshot([]),[]));
const test = require('node:test'),
  assert = require('node:assert/strict'),
  C = require('../app/core.js');
test('15 modules, cinq prototypes', () => {
  assert.equal(C.modules.length, 15);
  assert.equal(C.modules.filter((x) => x[2] === 'Prototype').length, 5);
});
test('projet normalisé', () =>
  assert.deepEqual(C.validateProject('  Site  ', ' test '), { name: 'Site', note: 'test' }));
test('projet vide, trop long, types incorrects', () => {
  for (const n of ['', ' ', 'x'.repeat(81), null]) assert.throws(() => C.validateProject(n));
  assert.throws(() => C.validateProject('ok', 'x'.repeat(2001)));
});
test('instruction valide et bornée', () => {
  assert.equal(C.validatePrompt('  Bonjour  '), 'Bonjour');
  for (const s of [' ', null, 'x'.repeat(12001)]) assert.throws(() => C.validatePrompt(s));
});
test('modèles cloud et caractères inattendus refusés', () => {
  assert.equal(C.validateModel('qwen2.5:3b'), 'qwen2.5:3b');
  for (const s of ['', 'gpt-cloud', 'model:Cloud', 'test model', 'a;rm', 'x'.repeat(201)])
    assert.throws(() => C.validateModel(s));
});
test('contexte limité à dix messages et 12000 caractères', () => {
  const a = Array.from({ length: 15 }, (_, i) => ({
    role: 'user',
    content: String(i) + 'x'.repeat(13000),
    secret: 'non',
  }));
  const r = C.context(a);
  assert.equal(r.length, 10);
  assert.ok(r[0].content.startsWith('5'));
  assert.equal(r[0].content.length, 12000);
  assert.equal(r[0].secret, undefined);
});
test('snapshot valide et ne conserve que rôle et contenu', () =>
  assert.deepEqual(C.snapshot([{ role: 'user', content: 'Bonjour', secret: 'non' }]), [
    { role: 'user', content: 'Bonjour' },
  ]));
test('snapshot refuse les rôles inconnus, textes vides, types et volumes incorrects', () => {
  for (const m of [
    null,
    {},
    { role: 'system', content: 'x' },
    { role: 'user', content: ' ' },
    { role: 'assistant', content: 'a'.repeat(12001) },
  ])
    assert.throws(() => C.snapshot([m]));
  assert.throws(() => C.snapshot(null));
  assert.throws(() => C.snapshot(Array(101).fill({ role: 'user', content: 'x' })));
});
test('snapshot vide autorisé', () => assert.deepEqual(C.snapshot([]), []));
