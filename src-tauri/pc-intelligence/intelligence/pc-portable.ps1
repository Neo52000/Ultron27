# Explicit Windows PowerShell 5.1 entry point. No prompts in -CheckOnly mode.
[CmdletBinding()]
param([switch]$CheckOnly,[switch]$AsObject)
$ErrorActionPreference='Stop'
if ($env:OS -ne 'Windows_NT' -or $PSVersionTable.PSEdition -ne 'Desktop') { throw 'Windows PowerShell 5.1 requis.' }
if ($CheckOnly -and $AsObject) { throw 'Options incompatibles.' }

function Read-LocalSample {
  $collector=[IO.Path]::Combine($PSScriptRoot,'pc-collect.ps1')
  if (-not [IO.File]::Exists($collector) -or ([IO.File]::GetAttributes($collector) -band [IO.FileAttributes]::ReparsePoint)) { throw 'Collecteur absent ou lie.' }
  $config=New-Object Diagnostics.ProcessStartInfo
  $config.FileName=[IO.Path]::Combine($PSHOME,'powershell.exe')
  $config.WorkingDirectory=$PSHOME
  $config.Arguments='-NoLogo -NoProfile -NonInteractive -File "' + $collector + '"'
  $config.UseShellExecute=$false
  $config.CreateNoWindow=$true
  $config.RedirectStandardOutput=$true
  $config.RedirectStandardError=$true
  $config.StandardOutputEncoding=[Text.Encoding]::UTF8
  $config.EnvironmentVariables.Clear()
  foreach($name in @('SystemRoot','WINDIR','OS','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','ProgramData','ProgramFiles','CommonProgramFiles','PROCESSOR_ARCHITECTURE','SystemDrive')){
    $v=[Environment]::GetEnvironmentVariable($name,'Process')
    if($null -ne $v){$config.EnvironmentVariables[$name]=$v}
  }
  $config.EnvironmentVariables['PSModulePath']=[IO.Path]::Combine($PSHOME,'Modules')
  $config.EnvironmentVariables['PATH']=[Environment]::SystemDirectory
  $child=[Diagnostics.Process]::Start($config)
  try {
    $out=$child.StandardOutput.ReadToEndAsync()
    $err=$child.StandardError.ReadToEndAsync()
    if(-not $child.WaitForExit(60000)){
      # This handle belongs exclusively to this one child, never a PID supplied by a caller.
      if(-not $child.HasExited){$child.Kill()}
      throw 'Collecte interrompue au bout de 60 secondes.'
    }
    if($child.ExitCode -ne 0 -or -not $out.Wait(2000) -or -not $err.Wait(2000)){ throw 'Collecte refusee. Conserver les protections PowerShell.' }
    $json=$out.Result.TrimStart([char]0xfeff)
    if([Text.Encoding]::UTF8.GetByteCount($json) -gt 65536){throw 'Releve trop grand.'}
    $s=ConvertFrom-Json -InputObject $json
    if($s.schema -ne 1 -or $s.source -ne 'windows-local' -or $null -eq $s.metrics -or $s.capturedAt -notmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$'){throw 'Releve invalide.'}
    return [pscustomobject]@{Data=$s;Json=$json}
  } finally { $child.Dispose() }
}
function Get-PrivateDestination {
  $base=[Environment]::GetFolderPath('LocalApplicationData')
  if($base -notmatch '^[A-Za-z]:\\' -or [IO.DriveInfo]::new($base.Substring(0,3)).DriveType -ne 'Fixed'){throw 'Disque local requis.'}
  $dir=[IO.DirectoryInfo]::new($base)
  while($null -ne $dir){
    if(-not $dir.Exists -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $dir.Name -match '^(OneDrive( - .+)?|Dropbox|Google Drive|iCloudDrive)$' -or (Test-Path -LiteralPath ([IO.Path]::Combine($dir.FullName,'.git')))){throw 'Dossier non admissible.'}
    $dir=$dir.Parent
  }
  # Create one unique file directly under LocalAppData, never follow an existing child.
  $acl=Get-Acl -LiteralPath $base
  $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $allowed=@($sid,'S-1-5-18','S-1-5-32-544')
  foreach($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){
    if($rule.AccessControlType -eq 'Allow' -and ($rule.InheritanceFlags -band [Security.AccessControl.InheritanceFlags]::ObjectInherit) -and $rule.IdentityReference.Value -notin $allowed){throw 'Droits du dossier trop larges. Export refuse.'}
  }
  return [IO.Path]::Combine($base,('ULTRON27-'+[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')+'-'+[guid]::NewGuid().ToString('N')+'.pc-snapshot.json'))
}
function Metric($value,$unit){
  if($null -eq $value){return 'indisponible'}
  return "$value $unit"
}
$result=Read-LocalSample
$s=$result.Data
if($AsObject){return $s}
$m=$s.metrics
if($CheckOnly){
  if($null -eq $m.ramUsedMiB -or $null -eq $m.processCount){throw 'Compteurs requis indisponibles.'}
  try { $null=Get-PrivateDestination; Write-Output 'Verification ACL du dossier reussie.' }
  catch { Write-Output 'Export protege indisponible sur ce poste.' }
  Write-Output 'Collecte portable valide. Aucune sauvegarde.'
  return
}
Write-Host 'ULTRON27 | Diagnostic en lecture seule'
Write-Host ('CPU            '+(Metric $m.cpuPercent '%'))
Write-Host ('Memoire        '+(Metric $m.ramUsedMiB 'Mio'))
Write-Host ('GPU (moteur)   '+(Metric $m.gpuEnginePeakPercent '%'))
Write-Host ('Disque         '+(Metric $m.diskBusyPercent '%'))
Write-Host ('Zone thermique '+(Metric $m.thermalZoneMaxC 'C'))
Write-Host ('Collecte       '+(Metric $s.collectorMs 'ms'))
Write-Host 'Aucun fichier cree. Pour le tableau de bord, un export JSON local est possible.'
Write-Host 'Il contient des noms de processus et de programmes. Ne jamais le partager.'
$answer=Read-Host 'Si %LOCALAPPDATA% est prive et non synchronise, taper ENREGISTRER pour y creer un fichier. Entree pour quitter'
if($answer -cne 'ENREGISTRER'){return}
$dest=Get-PrivateDestination
$bytes=[Text.Encoding]::UTF8.GetBytes($result.Json)
$file=[IO.File]::Open($dest,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$file.Write($bytes,0,$bytes.Length);$file.Flush($true)}finally{$file.Dispose()}
Write-Host 'Ouvrir Tableau-de-bord.html et choisir ce fichier dans Releve actuel'
Write-Host $dest
