# Isolated test process. No service is launched. The loader replaces the sensor only.
$ErrorActionPreference='Stop'
$module=Import-Module ([IO.Path]::Combine($PSScriptRoot,'..','intelligence','pc-trial.psm1')) -PassThru
function Assert-True([bool]$value){if(-not $value){throw 'Profile assertion failed.'}}
& $module {
  $script:Tick=0
  function script:Read-TrialSample {
    $script:Tick++
    return [pscustomobject]@{at=[datetime]::UtcNow.AddMinutes($script:Tick);ram=8000-100*$script:Tick;total=16384;cpu=50;dev=$null}
  }
}
$env:CARGO_BUILD_JOBS='4'
$null=Start-UltronTrial -Profil Dev
$null=Start-UltronTrial -Profil Dev -Confirmer 'LIMITER-IA'
Assert-True ($env:CARGO_BUILD_JOBS -ceq '4')
$null=Start-UltronTrial -Profil Dev -Confirmer 'LIMITER-DEV'
Assert-True ($env:CARGO_BUILD_JOBS -ceq '1')
$blocked=$false
try{$null=Start-UltronTrial -Profil IA -Confirmer 'LIMITER-IA'}catch{$blocked=$true}
Assert-True $blocked
$delta=Stop-UltronTrial -ChargeComparable
Assert-True ($env:CARGO_BUILD_JOBS -ceq '4' -and $delta.ecartMemoireMio -eq -100 -and $null -eq $delta.ecartDevIaMio -and $delta.gainProuve -eq $false)
$env:OLLAMA_NUM_PARALLEL=$null
$null=Start-UltronTrial -Profil IA -Confirmer 'LIMITER-IA'
Assert-True ($env:OLLAMA_NUM_PARALLEL -ceq '1')
$r=Stop-UltronTrial
Assert-True ($r -match 'refusee' -and $null -eq $env:OLLAMA_NUM_PARALLEL)
$null=Start-UltronTrial -Profil Dev -Confirmer 'LIMITER-DEV'
$env:CARGO_BUILD_JOBS='3'
$blocked=$false
try{$null=Stop-UltronTrial -ChargeComparable}catch{$blocked=$true}
Assert-True ($blocked -and $env:CARGO_BUILD_JOBS -ceq '3')
$null=Start-UltronTrial -Profil Dev -Confirmer 'LIMITER-DEV'
Remove-Module $module
Assert-True ($env:CARGO_BUILD_JOBS -ceq '3')
$module=Import-Module ([IO.Path]::Combine($PSScriptRoot,'..','intelligence','pc-trial.psm1')) -PassThru
& $module {
  $script:Tick=0
  function script:Read-TrialSample {
    if($script:Tick -ne 0){throw 'Synthetic collection failure'}
    $script:Tick++
    return [pscustomobject]@{at=[datetime]::UtcNow;ram=8000;total=16384;cpu=50;dev=$null}
  }
}
$null=Start-UltronTrial -Profil Dev -Confirmer 'LIMITER-DEV'
$failed=$false
try{$null=Stop-UltronTrial -ChargeComparable}catch{$failed=$true}
Assert-True ($failed -and $env:CARGO_BUILD_JOBS -ceq '3')
Write-Output 'Profile guards, simulated comparison, conflict handling and rollback passed.'
