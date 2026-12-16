# Diagnostic local, lecture seule. Pas de connexion ni de téléchargement.
$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$ram = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$gpu = @(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name)
$free = [math]::Round((Get-PSDrive -Name ($env:SystemDrive.TrimEnd(':'))).Free / 1GB, 1)
$ollama = Get-Command ollama -ErrorAction SilentlyContinue
$recommendation = if ($ram -lt 8) { 'Tester un petit modele (1-2B)' } elseif ($ram -lt 16) { 'Tester un modele quantifie 3B' } elseif ($ram -lt 32) { 'Tester 3B-7B quantifie' } else { 'Tester 7B-14B quantifie selon GPU' }
[pscustomobject]@{
  Windows = $os.Caption
  Architecture = $os.OSArchitecture
  CPU = $cpu.Name
  RAM_GiB = $ram
  GPU = $gpu -join '; '
  Espace_libre_GiB = $free
  Ollama_detecte = [bool]$ollama
  Recommandation_indicative = $recommendation
} | Format-List
