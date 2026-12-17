# Claude Code Kit installer for Windows. Needs Node.js 18 or newer.
# Usage: .\install.ps1 [options]   (run .\install.ps1 --help for the list)
# If scripts are blocked, run: powershell -ExecutionPolicy Bypass -File .\install.ps1 [options]

$node = Get-Command node -ErrorAction SilentlyContinue
if ($null -eq $node) {
    [Console]::Error.WriteLine("Claude Code Kit needs Node.js 18 or newer, and Node.js was not found.")
    [Console]::Error.WriteLine("Install it from https://nodejs.org and run this again.")
    exit 1
}

$major = 0
try { $major = [int](& node -p "process.versions.node.split('.')[0]") } catch { $major = 0 }
if ($major -lt 18) {
    $version = & node --version
    [Console]::Error.WriteLine("Claude Code Kit needs Node.js 18 or newer. You have $version.")
    [Console]::Error.WriteLine("Update it from https://nodejs.org and run this again.")
    exit 1
}

$cli = Join-Path $PSScriptRoot "src\cli.js"
# PowerShell turns an unquoted list such as --only agents,hooks into an array; join it back.
$passArgs = @($args | ForEach-Object { if ($_ -is [array]) { $_ -join ',' } else { $_ } })
& node $cli @passArgs
exit $LASTEXITCODE
