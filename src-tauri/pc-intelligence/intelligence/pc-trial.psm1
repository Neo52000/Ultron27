# Optional scope: only the current Windows PowerShell process and its future children.
# No invocation of Cargo, Ollama or user workloads. No change to existing services.
$script:Trial=$null
function Read-TrialSample {
  $s=& ([IO.Path]::Combine($PSScriptRoot,'pc-portable.ps1')) -AsObject
  if($s.source -ne 'windows-local' -or $s.schema -ne 1 -or $null -eq $s.metrics.ramTotalMiB -or $null -eq $s.metrics.ramUsedMiB){throw 'Mesures requises indisponibles.'}
  # No process inventory in session state.
  return [pscustomobject]@{
    at=[DateTimeOffset]::ParseExact($s.capturedAt,"yyyy-MM-dd'T'HH:mm:ss.fff'Z'",[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::AssumeUniversal)
    total=$s.metrics.ramTotalMiB
    ram=$s.metrics.ramUsedMiB
    cpu=$s.metrics.cpuPercent
    dev=$s.metrics.devWorkingMiB
  }
}
function Restore-Trial {
  if($null -eq $script:Trial){return}
  $key=$script:Trial.key
  if($key -cnotin @('CARGO_BUILD_JOBS','OLLAMA_NUM_PARALLEL')){throw 'Variable non autorisee.'}
  if([Environment]::GetEnvironmentVariable($key,'Process') -cne '1'){
    $script:Trial=$null
    throw 'La variable a change depuis le debut. Valeur externe conservee.'
  }
  [Environment]::SetEnvironmentVariable($key,$script:Trial.prior,'Process')
  if([Environment]::GetEnvironmentVariable($key,'Process') -cne $script:Trial.prior){throw 'Restauration non verifiee. Fermer cette console.'}
  $script:Trial=$null
}
function Start-UltronTrial {
  [CmdletBinding()]
  param([ValidateSet('Dev','IA')][string]$Profil='Dev',[string]$Confirmer='')
  if($null -ne $script:Trial){throw 'Un essai est deja actif.'}
  $key=if($Profil -eq 'Dev'){'CARGO_BUILD_JOBS'}else{'OLLAMA_NUM_PARALLEL'}
  $consent='LIMITER-'+$Profil.ToUpperInvariant()
  if($Confirmer -cne $consent){
    return "Apercu. $key=1 pour les futurs processus de cette console. Pour autoriser, ajouter -Confirmer $consent. Retour par Stop-UltronTrial."
  }
  if($env:OS -ne 'Windows_NT' -or $PSVersionTable.PSEdition -ne 'Desktop'){throw 'Windows PowerShell 5.1 requis.'}
  $prior=[Environment]::GetEnvironmentVariable($key,'Process')
  if($prior -ceq '1'){throw 'Limite deja egale a un. Aucun changement.'}
  if($null -ne $prior -and $prior -notmatch '^[0-9]{1,6}$'){throw 'Valeur existante non reconnue. Aucun changement.'}
  $before=Read-TrialSample
  if([Environment]::GetEnvironmentVariable($key,'Process') -cne $prior){throw 'Etat initial modifie. Aucun changement.'}
  $script:Trial=[pscustomobject]@{key=$key;prior=$prior;before=$before}
  try {
    [Environment]::SetEnvironmentVariable($key,'1','Process')
    if([Environment]::GetEnvironmentVariable($key,'Process') -cne '1'){throw 'Limite non verifiee.'}
  } catch {
    if([Environment]::GetEnvironmentVariable($key,'Process') -ceq '1'){Restore-Trial}else{$script:Trial=$null}
    throw
  }
  return "Essai actif pour $key. Reproduire la charge locale depuis cette console. Apres au moins 30 s, lancer Stop-UltronTrial -ChargeComparable. Aucun moteur lance."
}
function Get-TrialDelta($a,$b){
  if($null -eq $a -or $null -eq $b){return $null}
  return [Math]::Round(([double]$b-[double]$a),2)
}
function Stop-UltronTrial {
  [CmdletBinding()]
  param([switch]$ChargeComparable)
  if($null -eq $script:Trial){throw 'Aucun essai actif.'}
  $before=$script:Trial.before
  try {
    $after=Read-TrialSample
    $gap=($after.at-$before.at).TotalSeconds
    if(-not $ChargeComparable -or $gap -lt 30 -or $gap -gt 86400 -or $before.total -ne $after.total){
      return 'Comparaison refusee. Verifier la charge, la memoire et le delai de 30 secondes a 24 heures.'
    }
    $report=[pscustomobject]@{
      secondes=$gap
      ecartCpuPoints=(Get-TrialDelta $before.cpu $after.cpu)
      ecartMemoireMio=(Get-TrialDelta $before.ram $after.ram)
      ecartDevIaMio=(Get-TrialDelta $before.dev $after.dev)
      gainProuve=$false
    }
  } finally { Restore-Trial }
  return $report
}
$ExecutionContext.SessionState.Module.OnRemove={Restore-Trial}
Export-ModuleMember -Function Start-UltronTrial,Stop-UltronTrial
