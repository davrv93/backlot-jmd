# Backlot JMD para Windows 10 y 11 (64 bits): instala o actualiza el estudio en tu carpeta de usuario.
#
#   irm https://jmd-learn.online/openmontage/app/instalar.ps1 | iex
#
# Que hace (todo dentro de %LOCALAPPDATA%\BacklotJMD; no pide permisos de administrador):
#   1. Baja la aplicacion (el codigo fuente, licencia AGPL-3.0) y comprueba su huella SHA-256.
#   2. Baja uv (Astral), que trae un Python 3.12 propio, y crea el entorno con las versiones fijadas.
#   3. Corre empaque\preparar.py: Node.js, el render (HyperFrames + ffmpeg + navegador sin ventana), dos voces en
#      espanol, el buscador de ideas y DeepSeek Harness (el agente). Cada descarga se comprueba.
#   4. Crea el acceso directo "Backlot JMD" en el Escritorio y en el menu Inicio.
#
# Volver a correrlo actualiza o repara: tus videos (app\projects) y tus claves (app\.env) se conservan.
#
# Opciones (variables de entorno, porque "| iex" no admite argumentos):
#   $env:BACKLOT_SIN_AGENTE = "1"       no instala DeepSeek Harness (ahorra unos 600 MB)
#   $env:BACKLOT_SIN_ABRIR  = "1"       no abre el estudio al terminar
#   $env:BACKLOT_RAIZ       = "D:\..."  otra carpeta de instalacion
#   $env:BACKLOT_PAQUETE    = "C:\...\backlot-jmd-....tar.gz"   instala desde un paquete ya descargado
#   $env:BACKLOT_BASE       = "https://..."                     de donde bajar el paquete
#
# Este archivo va en ASCII a proposito: Windows PowerShell 5.1 lee los .ps1 sin BOM como ANSI y rompe las tildes.

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"   # Invoke-WebRequest es 10 veces mas lento dibujando su barra
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Base = if ($env:BACKLOT_BASE) { $env:BACKLOT_BASE } else { "https://jmd-learn.online/openmontage/app" }
$Raiz = if ($env:BACKLOT_RAIZ) { $env:BACKLOT_RAIZ } else { Join-Path $env:LOCALAPPDATA "BacklotJMD" }
$UvVersion = "0.13.10"
$UvSha = "297b3881fe1adfb922becc2c1613202abb41dc83ea5ff43d472aa087ca1f8683"

function Decir($texto) { Write-Host $texto }
function Fallar($texto) { Write-Host ""; Write-Host "X $texto" -ForegroundColor Red; throw $texto }
function Huella($ruta) { (Get-FileHash -Algorithm SHA256 -LiteralPath $ruta).Hash.ToLower() }
function Bajar($url, $destino) {
  for ($i = 1; $i -le 3; $i++) {
    try { Invoke-WebRequest -Uri $url -OutFile $destino -UseBasicParsing; return }
    catch { if ($i -eq 3) { throw }; Start-Sleep -Seconds (3 * $i) }
  }
}

if (-not [Environment]::Is64BitOperatingSystem) { Fallar "Backlot JMD necesita Windows de 64 bits." }
if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { Decir "Aviso: Windows en ARM usa la version x64 con emulacion; el render sera mas lento." }
$Tar = Join-Path $env:SystemRoot "System32\tar.exe"
if (-not (Test-Path $Tar)) { Fallar "Falta tar.exe (viene con Windows 10 version 1803 o posterior). Actualiza Windows." }

Decir "Backlot JMD - instalando en $Raiz"
$H = Join-Path $Raiz "herramientas"
New-Item -ItemType Directory -Force -Path $H | Out-Null
Set-Location $Raiz
$Libre = [math]::Floor((Get-Item $Raiz).PSDrive.Free / 1GB)
if ($Libre -lt 3) { Fallar "Quedan $Libre GB libres y la instalacion necesita unos 3 GB. Libera espacio y vuelve a intentarlo." }

# Si el estudio esta abierto, se detiene antes de cambiarle los archivos (Windows no deja reemplazar archivos en uso).
$Py = Join-Path $Raiz "app\.venv\Scripts\python.exe"
if ((Test-Path $Py) -and (Test-Path (Join-Path $H "config.json"))) {
  try { $env:PYTHONUTF8 = "1"; & $Py (Join-Path $Raiz "app\empaque\arrancar.py") parar | Out-Null } catch { }
}

# 1. La aplicacion
$Paquete = $env:BACKLOT_PAQUETE
$BorrarPaquete = $false
if (-not $Paquete) {
  Decir "1/3 Bajando la aplicacion..."
  $Info = Join-Path $H "version.nueva"
  try { Bajar "$Base/version.txt" $Info } catch { Fallar "No se pudo leer $Base/version.txt. Revisa tu internet." }
  $Partes = (Get-Content -LiteralPath $Info -Raw).Trim() -split "\s+"
  if ($Partes.Count -lt 3) { Fallar "La informacion de version llego incompleta." }
  $Sha = $Partes[1]; $Archivo = $Partes[2]
  $Paquete = Join-Path $H $Archivo
  if (-not (Test-Path $Paquete) -or (Huella $Paquete) -ne $Sha) {
    try { Bajar "$Base/$Archivo" "$Paquete.parcial" } catch { Fallar "No se pudo bajar la aplicacion." }
    if ((Huella "$Paquete.parcial") -ne $Sha) { Fallar "La aplicacion llego alterada (su huella no coincide). Vuelve a intentarlo." }
    Move-Item -Force "$Paquete.parcial" $Paquete
  }
  $BorrarPaquete = $true
} else {
  Decir "1/3 Usando el paquete $Paquete"
  if (-not (Test-Path $Paquete)) { Fallar "No existe $Paquete." }
}
$Nueva = Join-Path $Raiz "app.nueva"
if (Test-Path $Nueva) { Remove-Item -Recurse -Force $Nueva }
New-Item -ItemType Directory -Force -Path $Nueva | Out-Null
& $Tar -xzf $Paquete -C $Nueva
if ($LASTEXITCODE -ne 0) { Fallar "El paquete esta danado." }
if (-not (Test-Path (Join-Path $Nueva "backlot\__main__.py"))) { Fallar "El paquete no trae la aplicacion." }
# Lo tuyo pasa a la version nueva: videos, claves, logos, miniaturas y el entorno de Python (se pone al dia abajo).
$App = Join-Path $Raiz "app"
if (Test-Path $App) {
  foreach ($propio in @("projects", ".env", ".backlot-local", ".backlot", ".venv")) {
    $origen = Join-Path $App $propio
    if (Test-Path $origen) {
      $destino = Join-Path $Nueva $propio
      if (Test-Path $destino) { Remove-Item -Recurse -Force $destino }
      Move-Item -Force $origen $destino
    }
  }
  $Vieja = Join-Path $Raiz "app.vieja"
  if (Test-Path $Vieja) { Remove-Item -Recurse -Force $Vieja }
  Rename-Item $App "app.vieja"
}
Rename-Item $Nueva "app"
if (Test-Path (Join-Path $Raiz "app.vieja")) { Remove-Item -Recurse -Force (Join-Path $Raiz "app.vieja") }
if ($BorrarPaquete) { Remove-Item -Force $Paquete, (Join-Path $H "version.nueva") -ErrorAction SilentlyContinue }

# 2. Python propio
Decir "2/3 Preparando Python..."
$Uv = Join-Path $H "uv.exe"
$UvActual = ""
if (Test-Path $Uv) { try { $UvActual = ((& $Uv --version) -split " ")[1] } catch { } }
if ($UvActual -ne $UvVersion) {
  $Zip = Join-Path $H "uv.zip"
  try { Bajar "https://github.com/astral-sh/uv/releases/download/$UvVersion/uv-x86_64-pc-windows-msvc.zip" $Zip } catch { Fallar "No se pudo bajar uv." }
  if ((Huella $Zip) -ne $UvSha) { Fallar "uv llego alterado (su huella no coincide)." }
  $Tmp = Join-Path $H "uv.tmp"
  if (Test-Path $Tmp) { Remove-Item -Recurse -Force $Tmp }
  Expand-Archive -LiteralPath $Zip -DestinationPath $Tmp -Force
  Copy-Item -Force (Get-ChildItem -Path $Tmp -Recurse -Filter "uv.exe" | Select-Object -First 1).FullName $Uv
  Remove-Item -Recurse -Force $Tmp, $Zip
}
$env:UV_PYTHON_INSTALL_DIR = Join-Path $H "python"
$env:UV_CACHE_DIR = Join-Path $H "cache-uv"
$env:UV_NO_PROGRESS = "1"
$env:UV_PYTHON_PREFERENCE = "only-managed"
$env:PYTHONUTF8 = "1"
if (-not (Test-Path $Py)) {
  & $Uv venv --quiet --python 3.12 (Join-Path $Raiz "app\.venv")
  if ($LASTEXITCODE -ne 0) { Fallar "No se pudo crear el entorno de Python." }
}
& $Uv pip install --quiet --python $Py -r (Join-Path $Raiz "app\empaque\requisitos.txt")
if ($LASTEXITCODE -ne 0) { Fallar "No se pudieron instalar los paquetes de Python." }
Remove-Item -Recurse -Force $env:UV_CACHE_DIR -ErrorAction SilentlyContinue

# 3. Render, voces, agente y accesos
Decir "3/3 Preparando el render, las voces y el agente (la primera vez baja cerca de 1 GB)..."
$Extra = @()
if ($env:BACKLOT_SIN_AGENTE -eq "1") { $Extra += "--sin-agente" }
& $Py (Join-Path $Raiz "app\empaque\preparar.py") --raiz $Raiz @Extra
if ($LASTEXITCODE -ne 0) { Fallar "La instalacion quedo incompleta. Corre el instalador otra vez: retoma donde se quedo." }

Decir ""
Decir "Backlot JMD quedo instalado."
Decir "  Abrelo con el acceso directo 'Backlot JMD' del Escritorio o del menu Inicio."
Decir "  Lo primero: entra a 'Claves y guia' para ver que necesita cada tipo de video."
if ($env:BACKLOT_SIN_ABRIR -ne "1") { & $Py (Join-Path $Raiz "app\empaque\arrancar.py") abrir }
