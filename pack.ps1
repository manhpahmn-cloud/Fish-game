$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8Read = [System.Text.Encoding]::UTF8
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

$templatePath = Join-Path $root 'src\template.html'
$cssPath      = Join-Path $root 'src\styles.css'
$jsFiles      = @(
    'src\config.js',
    'src\ui_audio.js',
    'src\art_engine.js',
    'src\multiplayer.js',
    'src\gameplay.js'
)
$outPath      = Join-Path $root 'aquarium_multiplayer.html'
$indexPath    = Join-Path $root 'index.html'

if (-not (Test-Path -LiteralPath $templatePath)) {
    throw "Missing template file: $templatePath"
}
if (-not (Test-Path -LiteralPath $cssPath)) {
    throw "Missing CSS file: $cssPath"
}
foreach ($rel in $jsFiles) {
    $full = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $full)) {
        throw "Missing JS file: $full"
    }
}

$template = [System.IO.File]::ReadAllText($templatePath, $utf8Read)
if (-not $template.Contains('<!-- INLINE_CSS -->')) {
    throw "Template is missing <!-- INLINE_CSS --> placeholder."
}
if (-not $template.Contains('<!-- INLINE_JS -->')) {
    throw "Template is missing <!-- INLINE_JS --> placeholder."
}

$css = [System.IO.File]::ReadAllText($cssPath, $utf8Read).Trim()
if ($css -match '</style>') {
    throw "src\styles.css contains literal </style> tag which would break inline styling."
}

$jsBuilder = [System.Text.StringBuilder]::new()
for ($i = 0; $i -lt $jsFiles.Count; $i++) {
    $rel = $jsFiles[$i]
    $full = Join-Path $root $rel
    $content = [System.IO.File]::ReadAllText($full, $utf8Read).Trim()
    if ($content -match '</script>') {
        throw "$rel contains literal </script> tag which would break inline script."
    }
    if ($i -gt 0) {
        [void]$jsBuilder.AppendLine("")
        [void]$jsBuilder.AppendLine("// === $rel ===")
    }
    [void]$jsBuilder.AppendLine($content)
}

$styleBlock = "<style>`n$css`n  </style>"
$scriptBlock = "<script>`n$($jsBuilder.ToString().TrimEnd())`n  </script>"

$output = $template.Replace('<!-- INLINE_CSS -->', $styleBlock)
$output = $output.Replace('<!-- INLINE_JS -->', $scriptBlock)

# Verification checks
if ($output -match '<link[^>]+href\s*=\s*["'']src/' -or $output -match '<script[^>]+src\s*=\s*["'']src/') {
    throw "Output still contains external src/ references."
}
if ($output.Contains('<!-- INLINE_CSS -->') -or $output.Contains('<!-- INLINE_JS -->')) {
    throw "Output still contains unreplaced placeholders."
}

$scriptStartIdx = $output.IndexOf('<script>')
$firebaseIdx = $output.IndexOf('FIREBASE_CONFIG')
if ($scriptStartIdx -lt 0 -or $firebaseIdx -lt 0 -or ($firebaseIdx - $scriptStartIdx) -gt 1200) {
    throw "FIREBASE_CONFIG and its 3-line guide must sit right at the top of the <script> block."
}

[System.IO.File]::WriteAllText($outPath, $output, $utf8NoBom)
[System.IO.File]::WriteAllText($indexPath, $output, $utf8NoBom)

$info = Get-Item -LiteralPath $outPath
$sizeKB = [Math]::Round($info.Length / 1KB, 2)
Write-Host "Packed successfully: $outPath and $indexPath ($sizeKB KB, UTF-8 without BOM)"
