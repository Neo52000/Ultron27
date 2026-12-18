# Disposable public CI runner only. Generated local crates, no lockfile sources, no dependencies.
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ine 'Neo52000/Ultron27'){throw 'Disposable CI only.'}
$rustup=if($env:RUSTUP_HOME){$env:RUSTUP_HOME}else{Join-Path $env:USERPROFILE '.rustup'}
$bin=Join-Path $rustup 'toolchains\stable-x86_64-pc-windows-msvc\bin'
$cargo=Join-Path $bin 'cargo.exe'
$rustc=Join-Path $bin 'rustc.exe'
if(-not [IO.File]::Exists($cargo) -or -not [IO.File]::Exists($rustc)){
  Write-Output 'Offline Rust benchmark unavailable. No toolchain installed by this check.'
  return
}
$root=Join-Path $env:RUNNER_TEMP ('pc-cargo-'+[guid]::NewGuid().ToString('N'))
$null=[IO.Directory]::CreateDirectory($root)
$utf8=New-Object Text.UTF8Encoding($false)
[IO.File]::WriteAllText((Join-Path $root 'Cargo.toml'),'[workspace]'+[Environment]::NewLine+'members = ["fixture-*"]'+[Environment]::NewLine+'resolver = "2"',$utf8)
$body=(1..1200|ForEach-Object{"pub fn op_$_(x:u64)->u64{x.wrapping_mul($_).rotate_left(7)}"}) -join [Environment]::NewLine
foreach($i in 1..8){
  $crate=Join-Path $root "fixture-$i"
  $null=[IO.Directory]::CreateDirectory((Join-Path $crate 'src'))
  $manifest='[package]'+[Environment]::NewLine+'name = "fixture-'+$i+'"'+[Environment]::NewLine+'version = "1.0.0"'+[Environment]::NewLine+'edition = "2021"'
  [IO.File]::WriteAllText((Join-Path $crate 'Cargo.toml'),$manifest,$utf8)
  [IO.File]::WriteAllText((Join-Path $crate 'src\lib.rs'),$body,$utf8)
}
if(Get-Process -Name rustc -ErrorAction SilentlyContinue){throw 'Concurrent Rust compilation. Measurement cancelled.'}
function Measure-Fixture([int]$jobs,[int]$trial){
  $cfg=New-Object Diagnostics.ProcessStartInfo
  $cfg.FileName=$cargo
  $cfg.Arguments='check --offline --workspace --quiet'
  $cfg.UseShellExecute=$false
  $cfg.WorkingDirectory=$root
  $cfg.EnvironmentVariables['CARGO_HOME']=Join-Path $root 'home'
  $cfg.EnvironmentVariables['CARGO_NET_OFFLINE']='true'
  $cfg.EnvironmentVariables['CARGO_INCREMENTAL']='0'
  $cfg.EnvironmentVariables['CARGO_BUILD_JOBS']=[string]$jobs
  $cfg.EnvironmentVariables['CARGO_TARGET_DIR']=Join-Path $root "target-$trial"
  $cfg.EnvironmentVariables['RUSTC']=$rustc
  $cfg.EnvironmentVariables['RUSTC_WRAPPER']=''
  $cfg.EnvironmentVariables['RUSTC_WORKSPACE_WRAPPER']=''
  $clock=[Diagnostics.Stopwatch]::StartNew()
  $child=[Diagnostics.Process]::Start($cfg)
  try {
    $peak=0.0
    $workers=0
    while(-not $child.WaitForExit(25)){
      $procs=@([Diagnostics.Process]::GetProcessesByName('rustc'))
      $bytes=0.0
      foreach($proc in $procs){
        try{$bytes+=$proc.WorkingSet64}catch{}finally{$proc.Dispose()}
      }
      $peak=[Math]::Max([double]$peak,[double]$bytes)
      $workers=[Math]::Max($workers,$procs.Count)
      if($clock.Elapsed.TotalSeconds -gt 30){throw 'Cargo benchmark timeout.'}
    }
    $clock.Stop()
    if($child.ExitCode -ne 0 -or $peak -le 0){throw 'Incomplete benchmark.'}
    return [pscustomobject]@{jobs=$jobs;ms=$clock.ElapsedMilliseconds;peakWorkers=$workers;sampledRustcMiB=[Math]::Round($peak/1MB,2)}
  } finally {$child.Dispose()}
}
# Warm-up excluded. Each check starts with a new target directory. Reverse order in pair two.
$null=Measure-Fixture 2 0
$index=0
foreach($jobs in @(4,1,1,4,4,1)){
  $index++
  $result=Measure-Fixture $jobs $index
  Write-Output ('ULTRON_BENCH '+($result|ConvertTo-Json -Compress))
}
# The hosted VM and its private temporary directory are disposed by GitHub at job completion.
