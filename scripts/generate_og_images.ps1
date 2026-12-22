# Generate 48 crisp 1200x630 PNG Open Graph share cards (default.png + 47 prefectures)
# Zero external dependencies: uses Windows .NET System.Drawing
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = "D:\Projects\japan-map"
$outDir = Join-Path $root "web\og"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# Read counts from web/places_data.js via Node to handle UTF-8 cleanly
$countsJson = node -e "const fs=require('fs'), vm=require('vm'); const c={window:{}}; vm.runInNewContext(fs.readFileSync('$($root -replace '\\','/')/web/places_data.js','utf8'),c); const m={}; c.window.JAPAN_PLACES.forEach(p=>{m[p.p]=(m[p.p]||0)+1;}); console.log(JSON.stringify({total:c.window.JAPAN_PLACES.length,byPref:m}));"
$parsed = $countsJson | ConvertFrom-Json
$totalPlaces = $parsed.total
$byPref = $parsed.byPref

# Extract exact 47-prefecture metadata from scripts/build_seo_catalog.mjs so slugs match 100%
$prefsJson = node -e "const fs=require('fs'), vm=require('vm'); const src=fs.readFileSync('$($root -replace '\\','/')/scripts/build_seo_catalog.mjs','utf8'); const m=/const PREF_META = (\[[\s\S]*?\n\]);/.exec(src); const arr=vm.runInNewContext('(' + m[1] + ')'); console.log(JSON.stringify(arr));"
$prefs = $prefsJson | ConvertFrom-Json

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function Save-OgCard([string]$filePath, [string]$title, [string]$subtitle, [string]$badge, [string]$footer) {
  $w = 1200; $h = 630
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  # Deep-ocean gradient background (#0b162c -> #0c3b6e -> #1e3a8a)
  $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
  $grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)),
    (New-Object System.Drawing.Point($w, $h)),
    [System.Drawing.Color]::FromArgb(255, 11, 22, 44),
    [System.Drawing.Color]::FromArgb(255, 30, 58, 138)
  )
  $blend = New-Object System.Drawing.Drawing2D.ColorBlend(3)
  $blend.Colors = @(
    [System.Drawing.Color]::FromArgb(255, 11, 22, 44),
    [System.Drawing.Color]::FromArgb(255, 12, 59, 110),
    [System.Drawing.Color]::FromArgb(255, 30, 58, 138)
  )
  $blend.Positions = @(0.0, 0.55, 1.0)
  $grad.InterpolationColors = $blend
  $g.FillRectangle($grad, $rect)

  # Subtle geometric glow circles & grid dots
  $glow1 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(42, 56, 189, 248))
  $g.FillEllipse($glow1, 780, -110, 520, 520)
  $glow2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(30, 14, 165, 233))
  $g.FillEllipse($glow2, -120, 320, 440, 440)
  $dotBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(28, 224, 242, 254))
  for ($gx = 860; $gx -lt 1160; $gx += 34) {
    for ($gy = 140; $gy -lt 520; $gy += 34) {
      $g.FillEllipse($dotBrush, $gx, $gy, 5, 5)
    }
  }

  # Left accent bar
  $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 56, 189, 248))
  $g.FillRectangle($accentBrush, 72, 175, 8, 250)

  # Top-right brand pill
  $pillPath = New-RoundedRectPath 820 52 316 54 27
  $pillBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(46, 255, 255, 255))
  $pillBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(90, 125, 211, 252), 2)
  $g.FillPath($pillBg, $pillPath)
  $g.DrawPath($pillBorder, $pillPath)
  $fontPill = New-Object System.Drawing.Font("Microsoft JhengHei", 20, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $sfCenter = New-Object System.Drawing.StringFormat
  $sfCenter.Alignment = [System.Drawing.StringAlignment]::Center
  $sfCenter.LineAlignment = [System.Drawing.StringAlignment]::Center
  $g.DrawString("JP  JPGO | 日本玩爆地圖", $fontPill, $whiteBrush, (New-Object System.Drawing.RectangleF(820, 52, 316, 54)), $sfCenter)

  # Top-left badge pill
  $badgePath = New-RoundedRectPath 72 56 320 46 23
  $badgeBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(230, 14, 165, 233))
  $g.FillPath($badgeBg, $badgePath)
  $fontBadge = New-Object System.Drawing.Font("Microsoft JhengHei", 19, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $g.DrawString($badge, $fontBadge, $whiteBrush, (New-Object System.Drawing.RectangleF(72, 56, 320, 46)), $sfCenter)

  # Main title & subtitle
  $titleSize = if ($title.Length -gt 12) { 64 } else { 82 }
  $fontTitle = New-Object System.Drawing.Font("Microsoft JhengHei", $titleSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fontSub = New-Object System.Drawing.Font("Microsoft JhengHei", 32, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(228, 224, 242, 254))
  $g.DrawString($title, $fontTitle, $whiteBrush, (New-Object System.Drawing.RectangleF(108, 178, 980, 150)))
  $g.DrawString($subtitle, $fontSub, $subBrush, (New-Object System.Drawing.RectangleF(108, 336, 980, 80)))

  # Bottom cyan highlight pill
  $footPath = New-RoundedRectPath 72 496 760 66 33
  $footBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(240, 56, 189, 248))
  $g.FillPath($footBg, $footPath)
  $darkText = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 8, 24, 48))
  $fontFoot = New-Object System.Drawing.Font("Microsoft JhengHei", 24, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $g.DrawString($footer, $fontFoot, $darkText, (New-Object System.Drawing.RectangleF(72, 496, 760, 66)), $sfCenter)

  # Save PNG
  $bmp.Save($filePath, [System.Drawing.Imaging.ImageFormat]::Png)

  $g.Dispose(); $bmp.Dispose()
  $grad.Dispose(); $glow1.Dispose(); $glow2.Dispose(); $dotBrush.Dispose(); $accentBrush.Dispose()
  $pillPath.Dispose(); $pillBg.Dispose(); $pillBorder.Dispose(); $badgePath.Dispose(); $badgeBg.Dispose()
  $footPath.Dispose(); $footBg.Dispose(); $fontPill.Dispose(); $fontBadge.Dispose()
  $fontTitle.Dispose(); $fontSub.Dispose(); $fontFoot.Dispose(); $whiteBrush.Dispose(); $subBrush.Dispose(); $darkText.Dispose()
}

# Default site card
Save-OgCard (Join-Path $outDir "default.png") "JPGO 日本玩爆地圖" "All 47 Prefectures · 16 Anime Pilgrimages · 29 Passes" "免登入 · 零付費牆" "$totalPlaces 景點 · 47 縣 · 免登入一鍵排程"

# 47 Prefecture cards
foreach ($p in $prefs) {
  $slug = [string]$p[0]
  $zh = [string]$p[1]
  $en = [string]$p[2]
  $ja = [string]$p[3]
  $region = [string]$p[6]
  $cnt = 0
  if ($byPref.PSObject.Properties[$zh]) { $cnt = [int]$byPref.$zh }
  Save-OgCard (Join-Path $outDir "$slug.png") "$zh 攻略地圖" "$en  ·  $ja" "$region · $cnt 處精選" "$totalPlaces 景點 · 47 縣 · 免登入一鍵排程"
}

$files = Get-ChildItem -Path $outDir -Filter "*.png" | Sort-Object Name
Write-Host "GENERATED_OG_PNGS=$($files.Count)"
$minSz = ($files | Measure-Object Length -Minimum).Minimum
$maxSz = ($files | Measure-Object Length -Maximum).Maximum
Write-Host "OG_SIZE_RANGE=${minSz}..${maxSz} bytes"
