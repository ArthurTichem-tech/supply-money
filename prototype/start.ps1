$python = Get-Command python -ErrorAction SilentlyContinue
$pyLauncher = Get-Command py -ErrorAction SilentlyContinue
$bundledPython = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
$env:OPEN_BROWSER = "1"

if ($python) {
    & $python.Source "$PSScriptRoot\server.py"
} elseif ($pyLauncher) {
    & $pyLauncher.Source "$PSScriptRoot\server.py"
} elseif (Test-Path -LiteralPath $bundledPython) {
    & $bundledPython "$PSScriptRoot\server.py"
} else {
    throw "Python is niet gevonden. Installeer Python 3 om InkoopKompas lokaal te starten."
}
