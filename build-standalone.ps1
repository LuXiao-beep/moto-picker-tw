# 將 index.html + styles.css + data.js + calc.js + app.js 打包成單一可移植 HTML
# 用途：可直接貼入 Google Sites「嵌入程式碼」、離線單檔打開，或上傳至靜態空間託管
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$html = Get-Content -LiteralPath (Join-Path $root 'index.html') -Raw -Encoding UTF8
$css = Get-Content -LiteralPath (Join-Path $root 'styles.css') -Raw -Encoding UTF8
$dataJs = Get-Content -LiteralPath (Join-Path $root 'data.js') -Raw -Encoding UTF8
$calcJs = Get-Content -LiteralPath (Join-Path $root 'calc.js') -Raw -Encoding UTF8
$appJs = Get-Content -LiteralPath (Join-Path $root 'app.js') -Raw -Encoding UTF8

# 將預設車款參考圖 (./assets/bikes/*) 轉成 Base64 Data URL，確保單檔 HTML 離線也能完整顯示圖片
$inlinedDataJs = [regex]::Replace(
  $dataJs,
  "'(\./assets/bikes/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp)))'",
  [System.Text.RegularExpressions.MatchEvaluator]{
    param($m)
    $relFile = $m.Groups[2].Value
    $imgPath = Join-Path $root (Join-Path 'assets\bikes' $relFile)
    if (-not (Test-Path -LiteralPath $imgPath)) {
      throw "Missing bike asset for standalone build: $imgPath"
    }
    $ext = [System.IO.Path]::GetExtension($relFile).ToLowerInvariant()
    $mime = switch ($ext) {
      '.png'  { 'image/png' }
      '.webp' { 'image/webp' }
      default { 'image/jpeg' }
    }
    $b64 = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($imgPath))
    "'data:$mime;base64,$b64'"
  }
)

# 防止 inline script 內容意外出現 </script>
$safeScripts = ($inlinedDataJs + "`n`n" + $calcJs + "`n`n" + $appJs) -replace '</script>', '<\/script>'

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
