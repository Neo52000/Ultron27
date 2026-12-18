(function(root){
'use strict';
const keys=['cpuPercent','gpuEnginePeakPercent','ramTotalMiB','ramUsedMiB','diskBusyPercent','networkPeakRxBytesSec','networkPeakTxBytesSec','thermalZoneMaxC','processCount','startupCount','tcpEstablished','tcpNonLoopback','tcpWildcardListeners','devWorkingMiB','lastHotfixDays','rebootPending','backupEventDays','defenderRealTime','defenderActiveThreats'];
const cap=Number.MAX_SAFE_INTEGER;
const range={cpuPercent:[0,100],gpuEnginePeakPercent:[0,100],ramTotalMiB:[1,cap],ramUsedMiB:[0,cap],diskBusyPercent:[0,100],networkPeakRxBytesSec:[0,cap],networkPeakTxBytesSec:[0,cap],thermalZoneMaxC:[-20,130],processCount:[0,10000],startupCount:[0,10000],tcpEstablished:[0,10000],tcpNonLoopback:[0,10000],tcpWildcardListeners:[0,10000],devWorkingMiB:[0,cap],lastHotfixDays:[0,36500],backupEventDays:[0,36500],defenderActiveThreats:[0,10000]};
const bools=new Set(['rebootPending','defenderRealTime']);
const counts=new Set(['processCount','startupCount','tcpEstablished','tcpNonLoopback','tcpWildcardListeners','defenderActiveThreats']);
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
const num=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const label=s=>typeof s==='string'&&s.trim().length>0&&s.length<=100&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(s);
const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
function rows(v,max,validate){if(v===null)return null;if(!Array.isArray(v)||v.length>max||Array.from(v).some(x=>!validate(x)))throw Error('Invalid bounded inventory');return v.map(x=>({...x}));}
function validateSnapshot(s){
  if(!exact(s,['schema','source','capturedAt','collectorMs','metrics','processes','startup','drives','physical'])||s.schema!==1||!['windows-local','synthetic'].includes(s.source)||!iso(s.capturedAt)||!int(s.collectorMs,0,600000)||!exact(s.metrics,keys))throw Error('Invalid PC snapshot');
  const metrics={};
  for(const k of keys){const v=s.metrics[k];if(v!==null&&(bools.has(k)?typeof v!=='boolean':!(counts.has(k)?int:num)(v,...range[k])))throw Error('Invalid metric');metrics[k]=v;}
  if(metrics.ramTotalMiB!==null&&metrics.ramUsedMiB!==null&&metrics.ramUsedMiB>metrics.ramTotalMiB)throw Error('Invalid memory');
  if(metrics.tcpNonLoopback!==null&&metrics.tcpEstablished!==null&&metrics.tcpNonLoopback>metrics.tcpEstablished)throw Error('Invalid connection count');
  const processes=rows(s.processes,12,x=>exact(x,['name','pid','workingMiB'])&&label(x.name)&&int(x.pid,0,4294967295)&&num(x.workingMiB,0,cap));
  const startup=rows(s.startup,20,x=>exact(x,['name'])&&label(x.name));
  const drives=rows(s.drives,26,x=>exact(x,['drive','totalGiB','freeGiB'])&&typeof x.drive==='string'&&/^[A-Z]:$/.test(x.drive)&&num(x.totalGiB,0,cap)&&num(x.freeGiB,0,x.totalGiB));
  const physical=rows(s.physical,16,x=>exact(x,['index','media','health','wearPercent','temperatureC'])&&int(x.index,1,16)&&['SSD','HDD','SCM','unknown'].includes(x.media)&&['healthy','warning','unhealthy','unknown'].includes(x.health)&&(x.wearPercent===null||num(x.wearPercent,0,100))&&(x.temperatureC===null||num(x.temperatureC,-20,130)));
  if(processes&&new Set(processes.map(x=>x.pid)).size!==processes.length)throw Error('Duplicate process rows');
  if(processes&&metrics.processCount!==null&&processes.length>metrics.processCount||startup&&metrics.startupCount!==null&&startup.length>metrics.startupCount)throw Error('Inconsistent inventory');
  if(drives&&new Set(drives.map(x=>x.drive)).size!==drives.length||physical&&new Set(physical.map(x=>x.index)).size!==physical.length)throw Error('Duplicate device rows');
  return {schema:1,source:s.source,capturedAt:s.capturedAt,collectorMs:s.collectorMs,metrics,processes,startup,drives,physical};
}
function signalList(s){
  const m=s.metrics,alerts=[];
  function add(code,severity,title,action){alerts.push({code,severity,title,action});}
  const ram=m.ramTotalMiB&&m.ramUsedMiB!==null?100*m.ramUsedMiB/m.ramTotalMiB:null;
  if(![m.cpuPercent,m.ramUsedMiB,m.diskBusyPercent,m.gpuEnginePeakPercent].some(Number.isFinite))add('coverage-low','warning','Mesures de performance indisponibles','Vérifier les compteurs Windows et les droits en lecture. Aucun bilan de performance fiable.');
  if(m.cpuPercent!==null&&m.cpuPercent>=85)add('cpu-high','warning','Charge CPU élevée','Relever une seconde mesure sous charge comparable ; examiner les processus, sans les arrêter.');
  if(ram!==null&&ram>=85)add('ram-high','warning','Pression mémoire possible','Comparer les usages IDE et IA ; enregistrer le travail avant toute fermeture.');
  if(m.gpuEnginePeakPercent!==null&&m.gpuEnginePeakPercent>=95)add('gpu-engine-high','info','Un moteur GPU très sollicité','Vérifier la charge en cours ; ce compteur n’est pas une utilisation GPU globale.');
  if(m.diskBusyPercent!==null&&m.diskBusyPercent>=90)add('disk-busy','warning','Activité disque élevée','Confirmer sur plusieurs relevés ; vérifier les opérations en cours.');
  if(s.drives?.some(d=>d.totalGiB>0&&d.freeGiB/d.totalGiB<0.1))add('disk-space-low','warning','Volume avec moins de 10 % libres','Analyser un dossier local autorisé ; aucun effacement automatique.');
  if(m.thermalZoneMaxC!==null&&m.thermalZoneMaxC>=85)add('thermal-zone-high','warning','Zone thermique ACPI élevée','Confirmer avec un capteur matériel adapté ; cette mesure ne prouve pas une température CPU/GPU.');
  if(s.physical?.some(d=>d.health==='unhealthy'||d.health==='warning'))add('disk-health','warning','État de disque à vérifier','Contrôler le disque avec les outils Windows et vérifier la restaurabilité des sauvegardes.');
  if(s.physical?.some(d=>d.wearPercent!==null&&d.wearPercent>=80))add('disk-wear','warning','Usure signalée par un pilote de stockage','Vérifier la signification du compteur et la sauvegarde, sans intervention automatique.');
  if(s.physical?.some(d=>d.temperatureC!==null&&d.temperatureC>=70))add('disk-temperature','warning','Température de stockage élevée','Contrôler le seuil du constructeur et confirmer la mesure avant intervention.');
  if(m.tcpWildcardListeners!==null&&m.tcpWildcardListeners>0)add('listener-review','info','Écoutes TCP sur toutes les interfaces','Vérifier les applications et les règles de pare-feu localement ; ne constitue pas un indice de compromission.');
  if(m.defenderActiveThreats!==null&&m.defenderActiveThreats>0)add('defender-reported','high','Defender signale une menace active','Consulter Sécurité Windows pour confirmer ; ne pas supprimer, isoler ou neutraliser un processus depuis ULTRON27.');
  if(m.defenderRealTime===false)add('defender-review','info','Protection en temps réel Defender non indiquée active','Vérifier la protection effective (un autre antivirus peut être actif).');
  if(m.rebootPending===true)add('reboot-review','info','Redémarrage potentiellement requis','Planifier et autoriser manuellement après sauvegarde du travail.');
  if(m.lastHotfixDays!==null&&m.lastHotfixDays>45)add('update-review','info','Dernier correctif CBS recensé ancien','Vérifier Windows Update manuellement ; le relevé CBS est incomplet.');
  if(m.backupEventDays===null||m.backupEventDays>7)add('backup-review','info','Sauvegarde non attestée par ce relevé','Consulter le logiciel de sauvegarde et réaliser une vérification de restauration autorisée.');
  return alerts;
}
function sameSession(a,b,confirmed){
  const gap=Date.parse(b.capturedAt)-Date.parse(a.capturedAt);
  const x=a.metrics.ramTotalMiB,y=b.metrics.ramTotalMiB;
  return confirmed===true&&a.source===b.source&&gap>=30000&&gap<=86400000&&(x===null||y===null||x===y);
}
function analyze(snapshot,previous=null,{sameDeviceConfirmed=false}={}){
  const s=validateSnapshot(snapshot),p=previous===null?null:validateSnapshot(previous);
  if(p&&!sameSession(p,s,sameDeviceConfirmed))throw Error('Comparable snapshots and device confirmation required');
  const former=p?new Set(signalList(p).map(a=>a.code)):new Set(),alerts=signalList(s).map(a=>({...a,evidence:s.source==='synthetic'?'simulation':former.has(a.code)?'signal-repeat-not-diagnosis':'signal-to-verify'}));
  if(p&&s.metrics.tcpNonLoopback!==null&&p.metrics.tcpNonLoopback!==null&&s.metrics.tcpNonLoopback>=Math.max(p.metrics.tcpNonLoopback*2,p.metrics.tcpNonLoopback+20)){
    alerts.push({code:'tcp-change',severity:'info',title:'Hausse des connexions TCP hors boucle locale',action:'Relever une troisième mesure et identifier les applications propriétaires dans le Moniteur de ressources ; aucune réputation de destination vérifiée.',evidence:s.source==='synthetic'?'simulation':'signal-to-verify'});
  }
  return {schema:1,type:'ultron27-pc-report',snapshot:s,alerts,policy:{readOnly:true,modificationsAuthorized:false,networkLookup:false,modelCalls:0},measurementStatus:s.source==='synthetic'?'simulation':'local-source-declared-not-authenticated'};
}
function compare(before,after,{sameDeviceConfirmed=false,comparableWorkloadConfirmed=false}={}){
  const a=validateSnapshot(before),b=validateSnapshot(after);
  if(comparableWorkloadConfirmed!==true||!sameSession(a,b,sameDeviceConfirmed))throw Error('Comparable ordered snapshots required');
  const delta={};
  for(const k of ['cpuPercent','ramUsedMiB','gpuEnginePeakPercent','diskBusyPercent','devWorkingMiB','tcpNonLoopback','collectorMs']){
    const x=k==='collectorMs'?a.collectorMs:a.metrics[k],y=k==='collectorMs'?b.collectorMs:b.metrics[k];delta[k]=x===null||y===null?null:y-x;
  }
  if(!['cpuPercent','ramUsedMiB','gpuEnginePeakPercent','diskBusyPercent','devWorkingMiB'].some(k=>delta[k]!==null))throw Error('No common performance metric');
  return {source:a.source,before:a.capturedAt,after:b.capturedAt,delta,causalGainProven:false,modificationsAuthorized:false};
}
const plans=Object.freeze({
  'dev-memory':{title:'Réduire la pression des outils IA et développement',steps:['Enregistrer les travaux. Examiner les processus de développement affichés et ne fermer manuellement que ses applications connues et inutilisées.','Ne pas arrêter un processus système, antivirus, serveur de production, sauvegarde ou service Windows.'],rollback:'Relancer uniquement les applications utilisateur fermées, récupérer le travail sauvegardé.'},
  'engine-concurrency':{title:'Adapter le parallélisme du moteur local',steps:['Vérifier la documentation de la version et noter le réglage exact actuel.','Proposer un réglage compatible avec le matériel ; ne l’appliquer manuellement qu’après autorisation et sauvegarde de la configuration.'],rollback:'Restaurer le réglage précédent à partir de la sauvegarde vérifiée ; redémarrage du moteur uniquement après accord.'},
  'startup-review':{title:'Examiner les programmes de démarrage',steps:['Identifier l’éditeur, la fonction et l’impact via les outils Windows.','Ne jamais désactiver un service, un outil de chiffrement, de sécurité, de sauvegarde ou un programme inconnu. Une proposition doit rester individuelle.'],rollback:'Si un programme utilisateur a été désactivé manuellement avec accord, rétablir son état relevé avant.'},
  'storage-review':{title:'Analyser le stockage',steps:['Choisir un dossier local hors synchronisation, examiner les doublons potentiels et les fichiers volumineux.','Aucun effacement automatique ; les données et le système restent intacts. Ne pas supprimer sans sauvegarde restaurable et décision explicite.'],rollback:'Aucune modification dans ce plan. Un effacement irréversible est interdit au pilote.'}
});
function optimizationPlan(snapshot,action){
  const before=validateSnapshot(snapshot);
  if(!Object.hasOwn(plans,action))throw Error('Unsupported optimization');
  return {action,title:plans[action].title,steps:[...plans[action].steps],rollback:plans[action].rollback,beforeCapturedAt:before.capturedAt,source:before.source,afterRequired:true,comparableWorkloadRequired:true,authorizationRequired:true,criticalServicesProtected:'no-mutation-command-exists',executionAuthorized:false};
}
function alertTransitions(previous,current){
  // Local WATCHTOWER-style vocabulary: one notification on change, no duplicate events on repeats.
  // Disappearance is NOT resolution; data may be unavailable.
  const a=new Set(previous.map(x=>x.code)),b=new Set(current.map(x=>x.code)),events=[];
  for(const code of b)if(!a.has(code))events.push({domain:'pc',code,transition:'new-signal',scope:'local-only'});
  for(const code of a)if(!b.has(code))events.push({domain:'pc',code,transition:'not-observed',scope:'local-only'});
  return events;
}
// A spike followed by another high count is worth checking, never a verdict on a peer.
function analyzeSeries(input,{sameDeviceConfirmed=false}={}){
  if(sameDeviceConfirmed!==true||!Array.isArray(input)||input.length<2||input.length>6)throw Error('Bounded, confirmed PC session required');
  const snapshots=Array.from(input,validateSnapshot);
  const knownRam=new Set(snapshots.map(s=>s.metrics.ramTotalMiB).filter(x=>x!==null));
  if(knownRam.size>1||!sameSession(snapshots[0],snapshots.at(-1),true))throw Error('Incompatible PC session');
  let prior=[],threshold=null;
  return snapshots.map((s,i)=>{
    const report=analyze(s,snapshots[i-1]??null,{sameDeviceConfirmed:true});
    const tcp=s.metrics.tcpNonLoopback;
    if(threshold!==null&&tcp!==null&&tcp>=threshold){
      report.alerts=report.alerts.filter(a=>a.code!=='tcp-change');
      report.alerts.push({code:'tcp-change',severity:'warning',title:'Hausse TCP toujours visible',action:'Contrôler les applications dans le Moniteur de ressources. La persistance du volume ne prouve aucune intrusion.',evidence:s.source==='synthetic'?'simulation':'signal-repeat-not-diagnosis'});
    }else if(report.alerts.some(a=>a.code==='tcp-change')){
      const base=snapshots[i-1].metrics.tcpNonLoopback;
      threshold=Math.max(base*2,base+20);
    }else threshold=null;
    const events=alertTransitions(prior,report.alerts);
    prior=report.alerts;
    return {...report,events};
  });
}
const api={analyzeSeries,validateSnapshot,analyze,compare,optimizationPlan,alertTransitions,keys};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.UltronPCModel=api;
})(globalThis);
