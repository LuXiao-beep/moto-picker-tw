# 將 index.html + styles.css + data.js + calc.js + app.js 打包成單一可移植 HTML
# 用途：可直接貼入 Google Sites「嵌入程式碼」、離線單檔打開，或上傳至靜態空間託管
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$html = Get-Content -LiteralPath (Join-Path $root 'index.html') -Raw -Encoding UTF8
$css = Get-Content -LiteralPath (Join-Path $root 'styles.css') -Raw -Encoding UTF8
$dataJs = Get-Content -LiteralPath (Join-Path $root 'data.js') -Raw -Encoding UTF8
$calcJs = Get-Content -LiteralPath (Join-Path $root 'calc.js') -Raw -Encoding UTF8
$appJs = Get-Content -LiteralPath (Join-Path $root 'app.js') -Raw -Encoding UTF8

# 防止 inline script 內容意外出現 </script>
$safeScripts = ($dataJs + "`n`n" + $calcJs + "`n`n" + $appJs) -replace '</script>', '<\/script>'

$bundled = [regex]::Replace(
  $html,
  '<link rel="stylesheet" href="styles\.css(?:\?[^"]*)?">',
  [System.Text.RegularExpressions.MatchEvaluator]{ param($m) "<style>`n$css`n</style>" }
)
$bundled = [regex]::Replace(
  $bundled,
  '  <script defer src="data\.js(?:\?[^"]*)?"></script>\r?\n  <script defer src="calc\.js(?:\?[^"]*)?"></script>\r?\n  <script defer src="app\.js(?:\?[^"]*)?"></script>',
  [System.Text.RegularExpressions.MatchEvaluator]{ param($m) "  <script>`n$safeScripts`n  </script>" }
)

if ($bundled -match 'src="app\.js') {
  throw 'Failed to inline script tags cleanly.'
}

$outPath = Join-Path $root 'moto-picker-standalone.html'
[System.IO.File]::WriteAllText($outPath, $bundled, [System.Text.UTF8Encoding]::new($false))
Write-Output "Built standalone single-file HTML: $outPath ($(([System.IO.FileInfo]$outPath).Length) bytes)"
