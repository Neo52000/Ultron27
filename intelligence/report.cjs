'use strict';
// Aggregate only. Never include a transcript, prompt, evidence digest or user project identifier.
const {makeProtocol,evaluateEvidence}=require('./benchmark-kit.cjs');
function buildReport(data){
  if(!data||typeof data!=='object'||Object.keys(data).sort().join(',')!=='config,mode,pairs'||!['measured','synthetic'].includes(data.mode))throw Error('Explicit evidence schema required');
  const p=makeProtocol(data.config),r=evaluateEvidence(p.config,data.pairs,{mode:data.mode});
  return {
    schema:1,type:'ultron27-benchmark-report',mode:r.mode,
    protocol:{...p.config,protocolId:p.protocolId,fixtureDigest:p.fixtureDigest},
    metrics:{count:r.count,counts:r.counts,medianTokenSaving:r.medianTokenSaving,medianTimeSaving:r.medianTimeSaving,regressions:r.regressions,securityFailures:r.securityFailures,meanBaselineQuality:r.meanBaselineQuality,meanCandidateQuality:r.meanCandidateQuality,minimumCandidateQuality:r.minimumCandidateQuality},
    review:{meetsThresholds:r.meetsThresholds,eligibleForReview:r.eligibleForReview,proofStatus:r.proofStatus,deploymentAuthorized:false},
  };
}
module.exports={buildReport};
