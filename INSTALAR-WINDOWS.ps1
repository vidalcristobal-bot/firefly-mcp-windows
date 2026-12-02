[CmdletBinding(SupportsShouldProcess=$true)]
param([ValidateSet('none','api','web','both')][string]$Prepare='none',[switch]$InstallBrowser)
$ErrorActionPreference='Stop'
$Root=$PSScriptRoot
$Plan="Instalar dependencias fijadas y compilar en $Root; adaptadores: $Prepare; descargar Chromium: $InstallBrowser. Sin cuentas, navegador ni cambios a clientes."
if (-not $PSCmdlet.ShouldProcess($Root,$Plan)) { return }
$Node=(Get-Command node.exe -ErrorAction Stop).Source
$Npm=(Get-Command npm.cmd -ErrorAction Stop).Source
& $Node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a<20||(a===20&&b<11)?1:0)"
if($LASTEXITCODE -ne 0){throw 'Requiere Node >=20.11; se recomienda Node 24 LTS.'}
function Invoke-Npm([string]$Folder,[string[]]$NpmArgs) {
  Push-Location $Folder
  try { & $Npm @NpmArgs; if($LASTEXITCODE -ne 0){throw 'Falló npm; revise conexión o Node.'} } finally { Pop-Location }
}
Invoke-Npm $Root @('ci','--ignore-scripts','--no-fund','--no-audit','--cache',(Join-Path $Root '.npm-cache'))
Invoke-Npm $Root @('run','build')
$Modes=@()
# API is built in the root OpenAPI engine; only WEB uses a subprocess.
if($Prepare -eq 'both' -or $Prepare -eq 'web'){$Modes=@('web')}
foreach($Mode in $Modes){
  $Adapter=Join-Path (Join-Path $Root 'review') $Mode
  & $Node (Join-Path $Root 'scripts/verify-source.mjs') $Mode
  if($LASTEXITCODE -ne 0){throw 'Fuentes distintas a las revisadas; se detuvo antes de instalar.'}
  Invoke-Npm $Adapter @('ci','--ignore-scripts','--no-fund','--no-audit','--cache',(Join-Path $Root '.npm-cache'))
  Invoke-Npm $Adapter @('run','build')
  & $Node (Join-Path $Root 'scripts/build-manifest.mjs') $Mode
  if($LASTEXITCODE -ne 0){throw 'Fuentes o build no coinciden con la revisión.'}
  if($Mode -eq 'web' -and $InstallBrowser){
    $PreviousBrowserPath=$env:PLAYWRIGHT_BROWSERS_PATH
    try {
      $env:PLAYWRIGHT_BROWSERS_PATH=Join-Path $env:LOCALAPPDATA 'FireflyMCP/browsers'
      & $Node (Join-Path $Adapter 'node_modules/playwright/cli.js') install chromium
      if($LASTEXITCODE -ne 0){throw 'No se pudo preparar Chromium; no se inició el navegador.'}
    } finally {
      if($null -eq $PreviousBrowserPath){Remove-Item Env:PLAYWRIGHT_BROWSERS_PATH -ErrorAction SilentlyContinue}
      else {$env:PLAYWRIGHT_BROWSERS_PATH=$PreviousBrowserPath}
    }
  }
}
Write-Host 'Preparación finalizada. Ambos modos siguen desactivados. Ejecute CONFIGURAR-WINDOWS.cmd.'
