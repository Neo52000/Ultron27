'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {wakeCommand, createSession, captureWav} = require('../app/voice-session.js');
const deferred = () => { let resolve, reject; const promise = new Promise((ok, fail) => {resolve=ok;reject=fail;}); return {promise,resolve,reject}; };
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(overrides={}) {
  const drafts=[], states=[];
  const session=createSession({
    allowed: async()=>true, capture: async({onRecording})=>{onRecording();return [1,2];},
    transcribe: async()=> 'Jarvis, montre les projets.', draft: text=>drafts.push(text),
    status: (phase,message)=>states.push([phase,message]), ...overrides
  });
  return {session,drafts,states};
}
test('mot d’éveil en tête exclusivement, avec demande séparée',()=>{
  assert.deepEqual(wakeCommand(' Bonjour JARVIS, ouvre mes projets ! '),{wake:'jarvis', command:'ouvre mes projets !'});
  assert.deepEqual(wakeCommand('Ultron.'),{wake:'ultron',command:''});
  for(const s of ['Jarvisien, ouvre', 'Je parle de Jarvis', 'ultronique', 'jarvis123', 'ultron-web', '', null]) assert.equal(wakeCommand(s),null);
});
test('une activation volontaire produit seulement un brouillon',async()=>{
  let maxMs;
  const f=fixture({capture:async(options)=>{maxMs=options.maxMs;options.onRecording();return [1];}});
  assert.equal(await f.session.start('wake'),true);
  assert.equal(maxMs,10000);
  assert.deepEqual(f.drafts,['montre les projets.']);
  assert.equal(f.session.state(),'idle');
});
test('sans mot d’éveil, ou mot isolé, aucun brouillon',async()=>{
  for(const value of ['Je parle à Ultron', 'Ultron !']){
    const f=fixture({transcribe:async()=>value});
    await f.session.start('wake');
    assert.deepEqual(f.drafts,[]);
  }
});
test('refus de permission : aucun appel au micro',async()=>{
  let opened=0;
  const f=fixture({allowed:async()=>false,capture:async()=>{opened++;}});
  assert.equal(await f.session.start('ptt'),false);
  assert.equal(opened,0);
});
test('relâchement pendant autorisation : aucun micro ni brouillon',async()=>{
  const permission=deferred(); let opened=0;
  const f=fixture({allowed:()=>permission.promise,capture:async()=>{opened++;}});
  const pending=f.session.start('ptt');
  f.session.release();
  permission.resolve(true);
  assert.equal(await pending,false);
  assert.equal(opened,0);
  assert.deepEqual(f.drafts,[]);
});
test('relâchement pendant ouverture du micro annule et interdit transcription',async()=>{
  const ready=deferred();let signal,transcriptions=0;
  const f=fixture({capture:({signal:s})=>{signal=s;return ready.promise;},transcribe:async()=>{transcriptions++;}});
  const pending=f.session.start('ptt');
  await tick();
  f.session.release();
  assert.equal(signal.aborted,true);
  ready.resolve([1]);
  assert.equal(await pending,false);
  assert.equal(transcriptions,0);
});
test('relâchement après démarrage termine le PTT et transcrit',async()=>{
  let finish;
  const f=fixture({capture:({finish:s,onRecording})=>{finish=s;onRecording();return new Promise(resolve=>s.addEventListener('abort',()=>resolve([1])));}});
  const pending=f.session.start('ptt');
  await tick();
  assert.equal(f.session.state(),'recording');
  f.session.release();
  assert.equal(finish.aborted,true);
  assert.equal(await pending,true);
  assert.deepEqual(f.drafts,['Jarvis, montre les projets.']);
});
test('annulation pendant transcription ignore résultat tardif, empêche cycle concurrent',async()=>{
  const reply=deferred();
  const f=fixture({transcribe:()=>reply.promise});
  const pending=f.session.start('wake');
  await tick();
  assert.equal(f.session.state(),'transcribing');
  f.session.cancel();
  assert.equal(await f.session.start('ptt'),false);
  reply.resolve('Jarvis, commande');
  assert.equal(await pending,false);
  assert.deepEqual(f.drafts,[]);
  assert.equal(f.session.active(),false);
});
test('révocation pendant transcription empêche le brouillon',async()=>{
  let n=0;
  const f=fixture({allowed:async()=>++n===1});
  assert.equal(await f.session.start('wake'),false);
  assert.deepEqual(f.drafts,[]);
});
test('échec STT libère le cycle et ne crée pas de brouillon',async()=>{
  const f=fixture({transcribe:async()=>{throw Error('service indisponible');}});
  assert.equal(await f.session.start('wake'),false);
  assert.equal(f.session.active(),false);
  assert.ok(f.states.some(([phase,message])=>phase==='error'&&message.includes('service indisponible')));
  assert.deepEqual(f.drafts,[]);
});
test('micro accordé tardivement : les pistes sont fermées sans MediaRecorder',async()=>{
  const request=deferred(),cancel=new AbortController(),finish=new AbortController();let stopped=0;
  const pending=captureWav({signal:cancel.signal,finish:finish.signal,maxMs:100,onRecording:()=>assert.fail()},{
    mediaDevices:{getUserMedia:()=>request.promise},Recorder:class{constructor(){assert.fail();}},
  });
  cancel.abort();
  request.resolve({getTracks:()=>[{stop:()=>stopped++}]});
  await assert.rejects(pending,/annulée/);
  assert.ok(stopped>=1);
});
test('constructeur MediaRecorder en échec ferme les pistes',async()=>{
  let stopped=0;
  await assert.rejects(captureWav({signal:new AbortController().signal,finish:new AbortController().signal,maxMs:100,onRecording:()=>assert.fail()},{
    mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop:()=>stopped++}]})},
    Recorder:class{constructor(){throw Error('codec indisponible');}},
  }),/codec/);
  assert.ok(stopped>=1);
});
test('annulation de la capture déconnecte le microphone sans décodage',async()=>{
  let stopped=0,recording=deferred();
  const cancel=new AbortController();
  const pending=captureWav({signal:cancel.signal,finish:new AbortController().signal,maxMs:1000,onRecording:()=>recording.resolve()},{
    mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop:()=>stopped++}]})},
    Recorder:class{state='inactive';start(){this.state='recording';}stop(){this.state='inactive';this.onstop();}},
    AudioCtx:class{constructor(){assert.fail();}},
  });
  await recording.promise;
  cancel.abort();
  await assert.rejects(pending,/annulée/);
  assert.ok(stopped>=1);
});
test('capture bornée : stop automatique, pistes fermées avant décodage',async()=>{
  let stopped=0, output;
  const wav=await captureWav({signal:new AbortController().signal,finish:new AbortController().signal,maxMs:5,onRecording:()=>{}},{
    mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop:()=>stopped++}]})},
    Recorder:class{state='inactive';mimeType='audio/webm';start(){this.state='recording';}stop(){this.state='inactive';this.ondataavailable({data:new Blob(['ok'])});this.onstop();}},
    AudioCtx:class{constructor(){assert.ok(stopped>=1);}async decodeAudioData(){return {duration:40};}async close(){}},
    OfflineCtx:class{constructor(channels,samples,hz){assert.equal(channels,1);assert.equal(samples,480000);assert.equal(hz,16000);}createBufferSource(){return {connect(){},start(){}};}async startRendering(){return {getChannelData:()=>[.25]};}},
    encodeWav:(samples,hz)=>{output=[samples,hz];return [7];},
  });
  assert.deepEqual(wav,[7]);assert.deepEqual(output,[[.25],16000]);
});
