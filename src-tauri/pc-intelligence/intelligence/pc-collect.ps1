# ULTRON27 PC INTELLIGENCE — one-shot local read-only collection; Windows PowerShell 5.1.
# No admin escalation, network request, registry write, repair, service/process change or scheduled task.
param([switch]$MeasureCollector)
$ErrorActionPreference = 'Stop'
$WarningPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
$InformationPreference = 'SilentlyContinue'
$VerbosePreference = 'SilentlyContinue'
# Restrict autoloading to modules shipped with Windows PowerShell for this process.
$env:PSModulePath = [IO.Path]::Combine($PSHOME, 'Modules')
if ($env:OS -ne 'Windows_NT') { throw 'Windows only' }
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$started = [System.Diagnostics.Stopwatch]::StartNew()
$metrics = [ordered]@{
  cpuPercent=$null; gpuEnginePeakPercent=$null; ramTotalMiB=$null; ramUsedMiB=$null; diskBusyPercent=$null
  networkPeakRxBytesSec=$null; networkPeakTxBytesSec=$null; thermalZoneMaxC=$null
  processCount=$null; startupCount=$null; tcpEstablished=$null; tcpNonLoopback=$null; tcpWildcardListeners=$null
  devWorkingMiB=$null; lastHotfixDays=$null; rebootPending=$null; backupEventDays=$null
  defenderRealTime=$null; defenderActiveThreats=$null
}
$processes=$null; $startup=$null; $drives=$null; $physical=$null
function ValidNumber($value,[double]$min,[double]$max) {
  if ($null -eq $value) { return $null }
  try {
    $n=[double]$value
    if ([double]::IsNaN($n) -or [double]::IsInfinity($n) -or $n -lt $min -or $n -gt $max) { return $null }
    return [math]::Round($n,2)
  } catch { return $null }
}
function CleanName($value) {
  $s=([string]$value) -replace '[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]','?'
  $s=$s.Trim()
  if ($s.Length -eq 0) { return '(inconnu)' }
  return $s.Substring(0,[math]::Min(100,$s.Length))
}
function MaxValue($items,[string]$field,[double]$max) {
  $valid=@($items | ForEach-Object { ValidNumber $_.$field 0 $max } | Where-Object { $null -ne $_ })
  if ($valid.Count -eq 0) { return $null }
  return ($valid | Measure-Object -Maximum).Maximum
}
function AgeDays($date) {
  if ($null -eq $date) { return $null }
  try { return (ValidNumber (([datetime]::UtcNow - ([datetime]$date).ToUniversalTime()).TotalDays) 0 36500) } catch { return $null }
}
try {
  $cpu=@(Get-CimInstance -ClassName Win32_Processor -Property LoadPercentage -OperationTimeoutSec 5 | Select-Object -First 65)
  if($cpu.Count -le 64) {
    $loads=@($cpu | ForEach-Object { ValidNumber $_.LoadPercentage 0 100 } | Where-Object { $null -ne $_ })
    if($loads.Count -gt 0){$metrics.cpuPercent=[math]::Round(($loads|Measure-Object -Average).Average,2)}
  }
} catch {}
try {
  $os=Get-CimInstance -ClassName Win32_OperatingSystem -Property TotalVisibleMemorySize,FreePhysicalMemory -OperationTimeoutSec 5
  $total=$null;$free=$null
  if($null -ne $os.TotalVisibleMemorySize){$total=ValidNumber ([double]$os.TotalVisibleMemorySize / 1024) 1 9007199254740991}
  if($null -ne $total -and $null -ne $os.FreePhysicalMemory){$free=ValidNumber ([double]$os.FreePhysicalMemory / 1024) 0 $total}
  if($null -ne $total -and $null -ne $free){$metrics.ramTotalMiB=$total;$metrics.ramUsedMiB=[math]::Round($total-$free,2)}
} catch {}
try {
  $gpu=@(Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Property UtilizationPercentage -OperationTimeoutSec 5 | Select-Object -First 4097)
  if($gpu.Count -le 4096){$metrics.gpuEnginePeakPercent=MaxValue $gpu UtilizationPercentage 100}
} catch {}
try {
  $io=Get-CimInstance -ClassName Win32_PerfFormattedData_PerfDisk_PhysicalDisk -Filter "Name='_Total'" -Property PercentDiskTime -OperationTimeoutSec 5
  $metrics.diskBusyPercent=ValidNumber $io.PercentDiskTime 0 100 # unavailable if the counter exceeds this range
} catch {}
try {
  $net=@(Get-CimInstance -ClassName Win32_PerfFormattedData_Tcpip_NetworkInterface -Property BytesReceivedPersec,BytesSentPersec -OperationTimeoutSec 5 | Select-Object -First 257)
  if($net.Count -le 256){$metrics.networkPeakRxBytesSec=MaxValue $net BytesReceivedPersec 9007199254740991;$metrics.networkPeakTxBytesSec=MaxValue $net BytesSentPersec 9007199254740991}
} catch {}
try {
  $thermal=@(Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -Property CurrentTemperature -OperationTimeoutSec 5 | Select-Object -First 65)
  if($thermal.Count -le 64){
    $temps=@($thermal | Where-Object { $null -ne $_.CurrentTemperature } | ForEach-Object { ValidNumber (([double]$_.CurrentTemperature / 10)-273.15) -20 130 } | Where-Object { $null -ne $_ })
    if($temps.Count -gt 0){$metrics.thermalZoneMaxC=($temps|Measure-Object -Maximum).Maximum}
  }
} catch {}
try {
  $ps=@(Get-Process | Select-Object -First 10001)
  if($ps.Count -le 10000){
    $metrics.processCount=$ps.Count
    $processes=@($ps | Sort-Object WorkingSet64 -Descending | Select-Object -First 12 | ForEach-Object { [ordered]@{name=(CleanName $_.ProcessName);pid=[long]$_.Id;workingMiB=[math]::Round(([double]$_.WorkingSet64 / 1MB),2)} })
    $dev=@($ps | Where-Object { $_.ProcessName -match '^(code|devenv|idea64|node|python|python3|rustc|cargo|codex|claude|ollama|ollama_llama_server|docker|com\.docker\.backend|vmmem|vmmemWSL)$' })
    $totalDev=($dev | Measure-Object -Property WorkingSet64 -Sum).Sum
    $metrics.devWorkingMiB=[math]::Round(([double]$totalDev / 1MB),2)
  }
} catch { $processes=$null }
try {
  $items=@(Get-CimInstance -ClassName Win32_StartupCommand -Property Name -OperationTimeoutSec 5 | Select-Object -First 10001)
  if($items.Count -le 10000){$metrics.startupCount=$items.Count;$startup=@($items|Select-Object -First 20|ForEach-Object{[ordered]@{name=(CleanName $_.Name)}})}
} catch {}
try {
  $items=@(Get-CimInstance -ClassName Win32_LogicalDisk -Filter 'DriveType=3' -Property DeviceID,Size,FreeSpace -OperationTimeoutSec 5 | Select-Object -First 27)
  if($items.Count -le 26){
    $drives=@(foreach($d in $items){if($d.DeviceID -match '^[A-Za-z]:$' -and $null -ne $d.Size -and $null -ne $d.FreeSpace -and $d.FreeSpace -le $d.Size){[ordered]@{drive=$d.DeviceID.ToUpperInvariant();totalGiB=[math]::Round(([double]$d.Size / 1GB),2);freeGiB=[math]::Round(([double]$d.FreeSpace / 1GB),2)}}})
  }
} catch { $drives=$null }
try {
  $items=@(Get-PhysicalDisk | Select-Object -First 17)
  if($items.Count -le 16){
    $physical=@();$i=0
    foreach($d in $items){
      $i++;$wear=$null;$temp=$null
      # Limit potentially slow reliability providers to four disks; others retain null readings.
      if($i -le 4){try{$r=Get-StorageReliabilityCounter -PhysicalDisk $d;$wear=ValidNumber $r.Wear 0 100;$temp=ValidNumber $r.Temperature -20 130}catch{}}
      $media=[string]$d.MediaType;if($media -notin @('SSD','HDD','SCM')){$media='unknown'}
      $health=([string]$d.HealthStatus).ToLowerInvariant();if($health -notin @('healthy','warning','unhealthy')){$health='unknown'}
      $physical+= [ordered]@{index=$i;media=$media.ToUpperInvariant();health=$health;wearPercent=$wear;temperatureC=$temp}
      if($media -eq 'unknown'){$physical[$physical.Count-1].media='unknown'}
    }
  }
} catch {$physical=$null}
try {
  $tcp=@(Get-NetTCPConnection | Select-Object -First 10001)
  if($tcp.Count -le 10000){
    $est=@($tcp|Where-Object State -eq Established);$metrics.tcpEstablished=$est.Count
    $other=0;$parsed=0
    foreach($c in $est){$ip=$null;if([System.Net.IPAddress]::TryParse([string]$c.RemoteAddress,[ref]$ip)){
      $parsed++;if($ip.IsIPv4MappedToIPv6){$ip=$ip.MapToIPv4()}
      if(-not [System.Net.IPAddress]::IsLoopback($ip)){$other++}
    }}
    if($parsed -eq $est.Count){$metrics.tcpNonLoopback=$other}
    $metrics.tcpWildcardListeners=@($tcp|Where-Object {$_.State -eq 'Listen' -and $_.LocalAddress -in @('0.0.0.0','::')}).Count
  }
} catch {}
try {
  $last=Get-HotFix | Where-Object {$null -ne $_.InstalledOn} | Sort-Object InstalledOn -Descending | Select-Object -First 1
  if($null -ne $last){$metrics.lastHotfixDays=AgeDays $last.InstalledOn}
} catch {}
try {
  $metrics.rebootPending=(Test-Path -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') -or (Test-Path -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired')
} catch {}
try {
  # Only last available backup-log event; not evidence of a successful backup or restore.
  $last=$null
  foreach($log in @('Microsoft-Windows-Backup','Microsoft-Windows-Backup/Operational')){
    try{$e=Get-WinEvent -LogName $log -MaxEvents 1;if($null -ne $e -and ($null -eq $last -or $e.TimeCreated -gt $last.TimeCreated)){$last=$e}}catch{}
  }
  if($null -ne $last){$metrics.backupEventDays=AgeDays $last.TimeCreated}
} catch {}
try {
  $def=Get-MpComputerStatus
  if($def.RealTimeProtectionEnabled -is [bool]){$metrics.defenderRealTime=[bool]$def.RealTimeProtectionEnabled}
} catch {}
try {
  $threats=@(Get-MpThreat | Select-Object -First 10001)
  if($threats.Count -le 10000 -and @($threats|Where-Object {$_.IsActive -isnot [bool]}).Count -eq 0){$metrics.defenderActiveThreats=@($threats|Where-Object {$_.IsActive -eq $true}).Count}
} catch {}
$started.Stop()
$result=[ordered]@{schema=1;source='windows-local';capturedAt=[datetime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ',[Globalization.CultureInfo]::InvariantCulture);collectorMs=[long]$started.ElapsedMilliseconds;metrics=$metrics;processes=$processes;startup=$startup;drives=$drives;physical=$physical}
if($MeasureCollector){
  $self=[Diagnostics.Process]::GetCurrentProcess()
  $result=[ordered]@{snapshot=$result;cpuMs=[math]::Round($self.TotalProcessorTime.TotalMilliseconds,2);peakMiB=[math]::Round($self.PeakWorkingSet64 / 1MB,2)}
}
$result | ConvertTo-Json -Depth 7
