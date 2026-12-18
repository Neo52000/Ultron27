'use strict';
(function(){
  const $=id=>document.getElementById(id),api=window.UltronPCModel;
  let current=null,before=null,sequence=null,demo=false;
  const revision={current:0,before:0,series:0};
  const consent=$('pc-attest');
  const fmt=(n,d=1)=>n===null||n===undefined?'Indisponible':n.toLocaleString('fr-FR',{maximumFractionDigits:d});
  const unit=(n,u)=>n===null||n===undefined?'Indisponible':fmt(n)+' '+u;
  function set(id,value){$(id).textContent=value;}
  function orb(state,label,detail){
    $('pc-orb').className='pc-orb '+state;
    set('pc-orb-label',label);set('pc-orb-detail',detail);
  }
  $('pc-toggle').addEventListener('click',()=>{
    const el=$('pc-orb');el.hidden=!el.hidden;
    $('pc-toggle').setAttribute('aria-expanded',String(!el.hidden));
    set('pc-toggle',el.hidden?'Afficher l’orbe':'Masquer l’orbe');
  });
  function table(id,rows,labels){
    const body=$(id);body.replaceChildren();
    if(rows===null||rows.length===0){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=labels.length;td.textContent=rows===null?'Donnée indisponible':'Aucune entrée recensée';tr.append(td);body.append(tr);return;}
    for(const row of rows){const tr=document.createElement('tr');for(const val of labels.map(f=>f(row))){const td=document.createElement('td');td.textContent=String(val);tr.append(td);}body.append(tr);}
  }
  function reset(){
    orb('idle','En attente d’un relevé','L’orbe réagit aux relevés importés. Aucun microphone actif.');
    $('pc-results').hidden=true;$('pc-delta').hidden=true;$('pc-trend').hidden=true;
    $('pc-results').querySelectorAll('[data-pc-value]').forEach(x=>x.textContent='—');
    for(const id of ['pc-processes','pc-startup','pc-disks','pc-physical','pc-alerts','pc-delta-rows','pc-trend-rows','pc-steps'])$(id).replaceChildren();
  }
  function showPlan(){
    if(!current)return;
    const plan=api.optimizationPlan(current,$('pc-plan').value||'dev-memory');
    const steps=$('pc-steps');steps.replaceChildren();
    for(const text of plan.steps){
      const li=document.createElement('li');li.textContent=text;steps.append(li);
    }
    set('pc-rollback','Retour arrière — '+plan.rollback);
  }
  function render(){
    reset();
    consent.disabled=demo||!before||!current;
    if(!current)return;
    const m=current.metrics;
    set('pc-source',current.source==='synthetic'?'SIMULATION — aucune mesure réelle':'RELEVÉ LOCAL DÉCLARÉ — non authentifié');
    showPlan();
    set('pc-coverage',Object.values(m).filter(x=>x!==null).length+' indicateurs disponibles sur '+api.keys.length+'. Les valeurs manquantes restent inconnues.');
    set('pc-inventory','Processus recensés · '+fmt(m.processCount,0)+'    /    Programmes au démarrage · '+fmt(m.startupCount,0));
    set('pc-date',new Date(current.capturedAt).toLocaleString('fr-FR'));
    set('pc-cpu',unit(m.cpuPercent,'%'));set('pc-gpu',unit(m.gpuEnginePeakPercent,'%'));
    set('pc-ram',m.ramUsedMiB!==null&&m.ramTotalMiB!==null?fmt(m.ramUsedMiB/1024)+' / '+fmt(m.ramTotalMiB/1024)+' Gio':'Indisponible');
    set('pc-disk',unit(m.diskBusyPercent,'%'));set('pc-thermal',unit(m.thermalZoneMaxC,'°C'));set('pc-network',m.networkPeakRxBytesSec!==null&&m.networkPeakTxBytesSec!==null?fmt(m.networkPeakRxBytesSec/1024)+' ↓ / '+fmt(m.networkPeakTxBytesSec/1024)+' ↑ Kio/s':'Indisponible');
    set('pc-dev',unit(m.devWorkingMiB,'Mio'));set('pc-tcp',fmt(m.tcpNonLoopback,0));set('pc-update',unit(m.lastHotfixDays,'jours'));set('pc-backup',unit(m.backupEventDays,'jours'));
    set('pc-protection',m.defenderRealTime===null?'Indisponible':m.defenderRealTime?'Active selon Defender':'Non indiquée active');
    set('pc-collector',unit(current.collectorMs,'ms'));
    table('pc-processes',current.processes,[x=>x.name,x=>x.pid,x=>unit(x.workingMiB,'Mio')]);
    table('pc-startup',current.startup,[x=>x.name]);
    table('pc-disks',current.drives,[x=>x.drive,x=>unit(x.totalGiB,'Gio'),x=>unit(x.freeGiB,'Gio')]);
    const health={healthy:'Sain déclaré',warning:'À examiner',unhealthy:'Dégradé',unknown:'Indisponible'};
    table('pc-physical',current.physical,[x=>x.index,x=>x.media==='unknown'?'Indisponible':x.media,x=>health[x.health],x=>unit(x.wearPercent,'%'),x=>unit(x.temperatureC,'°C')]);
    let report=api.analyze(current);
    if(before&&(demo||consent.checked)){
      try{
        const reports=api.analyzeSeries(sequence||[before,current],{sameDeviceConfirmed:true});
        report=reports.at(-1);
        table('pc-trend-rows',reports,[
          r=>new Date(r.snapshot.capturedAt).toLocaleString('fr-FR'),
          r=>unit(r.snapshot.metrics.cpuPercent,'%'),r=>unit(r.snapshot.metrics.ramUsedMiB,'Mio'),
          r=>unit(r.snapshot.metrics.gpuEnginePeakPercent,'%'),r=>fmt(r.snapshot.metrics.tcpNonLoopback,0),
          r=>r.alerts.length
        ]);
        $('pc-trend').hidden=false;
        const c=api.compare(before,current,{sameDeviceConfirmed:true,comparableWorkloadConfirmed:true});
        const names={cpuPercent:'CPU (points)',ramUsedMiB:'RAM (Mio)',gpuEnginePeakPercent:'Moteur GPU (points)',diskBusyPercent:'Disque (points)',devWorkingMiB:'Outils dev/IA (Mio)',tcpNonLoopback:'Connexions TCP',collectorMs:'Collecte (ms)'};
        const read=(s,k)=>k==='collectorMs'?s.collectorMs:s.metrics[k];
        table('pc-delta-rows',Object.keys(c.delta),[k=>names[k],k=>fmt(read(before,k)),k=>fmt(read(current,k)),k=>fmt(c.delta[k])]);
        $('pc-delta').hidden=false;
        set('pc-status',demo?'Démonstration fictive · 3 relevés. Aucun accès au PC.':'Comparaison du premier au dernier relevé. La charge comparable est déclarée par l’utilisateur.');
      }catch{set('pc-status','Comparaison refusée. Vérifier la source, la mémoire, les mesures communes et l’intervalle de 30 secondes à 24 heures.');}
    }
    set('pc-signal-count',report.alerts.length+' signal(s) sur le dernier relevé. Un signal répété doit être vérifié.');
    const priority={high:0,warning:1,info:2};
    report.alerts.sort((a,b)=>priority[a.severity]-priority[b.severity]);
    const level=report.alerts[0]?.severity||'idle';
    const title={high:'Signal prioritaire',warning:'Point à vérifier',info:'Informations à examiner',idle:'Aucun signal sur les mesures disponibles'};
    orb(level,(current.source==='synthetic'?'Simulation · ':'')+title[level],report.alerts[0]?.title||'La couverture dépend des capteurs disponibles.');
    const list=$('pc-alerts');if(report.alerts.length===0){const li=document.createElement('li');li.textContent='Aucun signal détecté sur les mesures disponibles. Cela ne garantit pas la sécurité du PC.';list.append(li);}
    for(const a of report.alerts){const li=document.createElement('li'),strong=document.createElement('strong');li.className=a.severity;strong.textContent=({high:'Prioritaire',warning:'À examiner',info:'Information'})[a.severity]+' · '+a.title;li.append(strong);const detail=document.createElement('p');detail.textContent=(a.evidence==='simulation'?'Simulation. ':a.evidence==='signal-repeat-not-diagnosis'?'Signal répété, diagnostic non confirmé. ':'À vérifier. ')+a.action;li.append(detail);list.append(li);}
    $('pc-results').hidden=false;
  }
  function clear(){
    for(const key of Object.keys(revision)){revision[key]++;$('pc-'+key).value='';}
    current=before=sequence=null;demo=false;consent.checked=false;consent.disabled=true;
    $('pc-plan').value='dev-memory';set('pc-status','Aucun relevé chargé.');reset();
  }
  async function digest(bytes){
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  }
  async function historyFile(f){
    if(f.size>65536||!/^pc-[a-f0-9]{64}-[a-f0-9]{64}\.json$/.test(f.name))throw Error();
    const bytes=await f.arrayBuffer(),text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
    const {schema,device,snapshot}=JSON.parse(text);
    if(schema!==1||typeof device!=='string'||!/^[a-z0-9][a-z0-9-]{0,47}$/.test(device))throw Error();
    const s=api.validateSnapshot(snapshot);
    if(s.processes!==null||s.startup!==null||JSON.stringify({schema,device,snapshot:s})+'\n'!==text)throw Error();
    if(f.name!=='pc-'+await digest(new TextEncoder().encode(device))+'-'+await digest(bytes)+'.json')throw Error();
    return {device,s};
  }
  async function pick(input,kind){
    const files=Array.from(input.files);
    if(!files.length)return;
    if(kind==='series'||sequence||demo)clear();
    else revision.series++;
    const ticket=++revision[kind];
    input.value='';consent.checked=false;
    if(kind==='current')current=null;
    if(kind==='before')before=null;
    set('pc-status','Contrôle du relevé…');render();orb('busy','Analyse en cours','Vérification locale du fichier.');
    try{
      if(kind==='series'){
        if(files.length<2||files.length>6)throw Error();
        const rows=await Promise.all(files.map(historyFile));
        if(ticket!==revision[kind])return;
        if(rows.some(r=>r.device!==rows[0].device||r.s.source!==rows[0].s.source))throw Error();
        sequence=rows.map(r=>r.s).sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt));
        before=sequence[0];current=sequence.at(-1);
      }else{
        const f=files[0];
        if(f.size>65536)throw Error();
        const value=api.validateSnapshot(JSON.parse(await f.text()));
        if(ticket!==revision[kind])return;
        if(kind==='current')current=value;else before=value;
      }
      consent.checked=false;
      set('pc-status',current&&before?'Relevés chargés. Confirmez leur comparabilité pour afficher les écarts.':current?'Relevé accepté en mémoire.':'Référence chargée. Sélectionnez le relevé actuel.');
      render();
    }catch{
      if(ticket!==revision[kind])return;
      set('pc-status',kind==='series'?'Historique refusé. Sélectionnez 2 à 6 fichiers originaux du même poste, sans les renommer.':'Relevé refusé. Vérifier le format, la taille et les valeurs.');
      render();
    }
  }
  for(const kind of Object.keys(revision)){
    const input=$('pc-'+kind);
    input.addEventListener('change',()=>pick(input,kind));
  }
  consent.addEventListener('change',()=>{
    if(!consent.checked)set('pc-status','Comparaison désactivée. Seul le relevé actuel est affiché.');
    render();
  });
  $('pc-plan').addEventListener('change',showPlan);
  $('pc-clear').addEventListener('click',clear);
  $('pc-demo').addEventListener('click',()=>{
    clear();demo=true;
    sequence=[88,65,41].map((cpu,i)=>api.validateSnapshot({
      schema:1,source:'synthetic',capturedAt:new Date(Date.UTC(2026,0,1,10,i)).toISOString(),collectorMs:1100,
      metrics:{...Object.fromEntries(api.keys.map(k=>[k,null])),cpuPercent:cpu,ramTotalMiB:16384,ramUsedMiB:14500-i*1400,
        diskBusyPercent:60-i*12,gpuEnginePeakPercent:25+i,devWorkingMiB:6400-i*1050,thermalZoneMaxC:47,
        networkPeakRxBytesSec:124000,networkPeakTxBytesSec:17000,processCount:150,startupCount:7,
        tcpEstablished:i?50:20,tcpNonLoopback:i?46:18,tcpWildcardListeners:0,lastHotfixDays:12,defenderRealTime:true,defenderActiveThreats:0},
      processes:[{name:'Éditeur fictif',pid:42,workingMiB:700}],startup:[{name:'Application de démonstration'}],
      drives:[{drive:'C:',totalGiB:200,freeGiB:15}],physical:[{index:1,media:'SSD',health:'healthy',wearPercent:10,temperatureC:42}]
    }));
    before=sequence[0];current=sequence[2];render();
  });
})();
