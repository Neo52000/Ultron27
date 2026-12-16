'use strict';
(function(){
  const $=id=>document.getElementById(id),api=window.UltronPCModel;
  let current=null,before=null,generation=0,baseGen=0;
  const fmt=(n,d=1)=>n===null||n===undefined?'Indisponible':n.toLocaleString('fr-FR',{maximumFractionDigits:d});
  const unit=(n,u)=>n===null||n===undefined?'Indisponible':fmt(n)+' '+u;
  function set(id,value){$(id).textContent=value;}
  function table(id,rows,labels){
    const body=$(id);body.replaceChildren();
    if(rows===null||rows.length===0){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=labels.length;td.textContent=rows===null?'Donnée indisponible':'Aucune entrée recensée';tr.append(td);body.append(tr);return;}
    for(const row of rows){const tr=document.createElement('tr');for(const val of labels.map(f=>f(row))){const td=document.createElement('td');td.textContent=String(val);tr.append(td);}body.append(tr);}
  }
  function reset(){
    $('pc-results').hidden=true;$('pc-delta').hidden=true;
    $('pc-results').querySelectorAll('[data-pc-value]').forEach(x=>x.textContent='—');
    for(const id of ['pc-processes','pc-startup','pc-disks','pc-physical','pc-alerts','pc-delta-rows'])$(id).replaceChildren();
  }
  function render(){
    reset();if(!current)return;
    const m=current.metrics;
    set('pc-source',current.source==='synthetic'?'SIMULATION — aucune mesure réelle':'RELEVÉ LOCAL DÉCLARÉ — non authentifié');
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
    if(before&&$('pc-attest').checked){
      try{report=api.analyze(current,before,{sameDeviceConfirmed:true});}catch{/* repeat not established; keep single-sample signals */}
      try{const c=api.compare(before,current,{sameDeviceConfirmed:true,comparableWorkloadConfirmed:true});
        const names={cpuPercent:'CPU (points)',ramUsedMiB:'RAM (Mio)',gpuEnginePeakPercent:'Moteur GPU (points)',diskBusyPercent:'Disque (points)',devWorkingMiB:'Outils dev/IA (Mio)',tcpNonLoopback:'Connexions TCP',collectorMs:'Collecte (ms)'};
        table('pc-delta-rows',Object.entries(c.delta).map(([k,v])=>({name:names[k],value:v})),[x=>x.name,x=>fmt(x.value)]);$('pc-delta').hidden=false;
      }catch{set('pc-status','Comparaison refusée : vérifier la source, la date et la référence.');}
    }
    const list=$('pc-alerts');if(report.alerts.length===0){const li=document.createElement('li');li.textContent='Aucun signal détecté sur les mesures disponibles. Cela ne garantit pas la sécurité du PC.';list.append(li);}
    for(const a of report.alerts){const li=document.createElement('li'),strong=document.createElement('strong');strong.textContent=a.title;li.append(strong);const detail=document.createElement('p');detail.textContent=(a.evidence==='simulation'?'Simulation. ':a.evidence==='signal-repeat-not-diagnosis'?'Signal répété, diagnostic non confirmé. ':'À vérifier. ')+a.action;li.append(detail);list.append(li);}
    $('pc-results').hidden=false;
  }
  async function pick(input,kind){
    const f=input.files[0],ticket=kind==='current'?++generation:++baseGen;
    if(kind==='current')current=null;else before=null;
    $('pc-attest').checked=false;
    render();if(!f)return;
    try{
      if(f.size>64*1024)throw Error('Taille dépassée');
      const raw=JSON.parse(await f.text()),value=api.validateSnapshot(raw);
      if(ticket!==(kind==='current'?generation:baseGen))return;
      if(kind==='current')current=value;else before=value;
      set('pc-status',kind==='current'?'Relevé accepté en mémoire.':'Référence chargée en mémoire ; confirmer la comparabilité si approprié.');
      render();
    }catch{if(ticket===(kind==='current'?generation:baseGen)){set('pc-status','Relevé refusé : schéma, taille ou valeurs invalides.');render();}}
    finally{if(ticket===(kind==='current'?generation:baseGen))input.value='';}
  }
  $('pc-current').addEventListener('change',()=>pick($('pc-current'),'current'));
  $('pc-before').addEventListener('change',()=>pick($('pc-before'),'before'));
  $('pc-attest').addEventListener('change',render);
  $('pc-clear').addEventListener('click',()=>{current=null;before=null;generation++;baseGen++;$('pc-current').value='';$('pc-before').value='';$('pc-attest').checked=false;set('pc-status','Aucun relevé chargé.');reset();});
})();
