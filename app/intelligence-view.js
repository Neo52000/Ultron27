'use strict';
(function(){
  const $=id=>document.getElementById(id);
  const api=window.UltronIntelligenceReport;
  const input=$('intelligence-file'),status=$('intelligence-status'),body=$('intelligence-results');
  let generation=0;
  const fmt=(n,d=1)=>n.toLocaleString('fr-FR',{maximumFractionDigits:d});
  function reset(message){
    body.hidden=true;body.querySelectorAll('[data-report-value]').forEach(e=>e.textContent='—');
    status.textContent=message;
  }
  $('intelligence-clear').addEventListener('click',()=>{generation++;input.value='';reset('Aucun rapport chargé.');});
  input.addEventListener('change',async()=>{
    const mine=++generation,file=input.files[0];reset('Lecture locale du rapport…');
    if(!file){reset('Aucun rapport chargé.');return;}
    try{
      if(file.size>api.maxBytes)throw Error('Taille refusée');
      const report=api.parseReport(await file.text());
      if(mine!==generation)return;
      const p=report.protocol,m=report.metrics,r=report.review;
      $('intelligence-engine').textContent=p.engine+' · '+p.model+' · '+p.version;
      $('intelligence-protocol').textContent=p.protocolId;
      $('intelligence-fixtures').textContent=m.count+' exercices / '+(m.count*2)+' passages';
      $('intelligence-tokens').textContent=fmt(m.medianTokenSaving)+' %';
      $('intelligence-speed').textContent=fmt(m.medianTimeSaving)+' %';
      $('intelligence-quality').textContent=fmt(m.meanBaselineQuality)+' → '+fmt(m.meanCandidateQuality)+' / 100';
      $('intelligence-minimum').textContent=fmt(m.minimumCandidateQuality)+' / 100';
      $('intelligence-regressions').textContent=String(m.regressions);
      $('intelligence-security').textContent=String(m.securityFailures);
      $('intelligence-decision').textContent=r.meetsThresholds?'Seuils atteints':'Seuils non atteints';
      $('intelligence-proof').textContent=report.mode==='synthetic'?'SIMULATION — aucune mesure réelle':'ATTESTATION OPÉRATEUR — non authentifiée';
      status.textContent=report.mode==='synthetic'?'Données synthétiques : aucune généralisation autorisée.':'Rapport déclaratif : vérification indépendante des preuves indispensable.';
      body.hidden=false;
    }catch{if(mine===generation)reset('Rapport refusé : format, taille ou cohérence invalide.');}
    finally{if(mine===generation)input.value='';}
  });
})();
