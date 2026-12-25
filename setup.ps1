$ErrorActionPreference = "Stop"

$ProjectDir = (Resolve-Path $PSScriptRoot).Path
$PythonLauncher = Get-Command py -ErrorAction SilentlyContinue
if ($PythonLauncher) {
    $PythonCommand = "`"$($PythonLauncher.Source)`" -3"
} else {
    $Python = Get-Command python -ErrorAction SilentlyContinue
    if (-not $Python) {
        throw "Python 3 is required. Install Python and run setup.ps1 again."
    }
    $PythonCommand = "`"$($Python.Source)`""
}

$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\OmniLang\bin"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$LauncherPath = Join-Path $InstallDir "omni.cmd"
$Launcher = "@echo off`r`n$PythonCommand `"$ProjectDir\omni.py`" %*`r`n"
Set-Content -Path $LauncherPath -Value $Launcher -Encoding ASCII

$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
$PathEntries = @($UserPath -split ";" | Where-Object { $_ })
if ($PathEntries -notcontains $InstallDir) {
    $UpdatedPath = (@($PathEntries) + $InstallDir) -join ";"
    [Environment]::SetEnvironmentVariable("Path", $UpdatedPath, "User")
}

$env:Path = "$InstallDir;$env:Path"
Write-Host "OmniLang installed. Run 'omni' or 'omni path\to\script.omni'."
