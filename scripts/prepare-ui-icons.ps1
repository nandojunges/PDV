# Generates lightweight UI icons only. Original assets are never modified.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'public\Icons'
$dest = Join-Path $root 'public\Icons-ui'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
$count = 0
foreach ($file in (Get-ChildItem -LiteralPath $source -Filter '*.png' -File)) {
    $target = Join-Path $dest $file.Name
    if ((Test-Path -LiteralPath $target) -and (Get-Item -LiteralPath $target).LastWriteTimeUtc -ge $file.LastWriteTimeUtc) { continue }
    $image = [System.Drawing.Image]::FromFile($file.FullName)
    try {
        $scale = [Math]::Min(1.0, 128.0 / [Math]::Max($image.Width, $image.Height))
        $w = [Math]::Max(1, [int][Math]::Round($image.Width * $scale))
        $h = [Math]::Max(1, [int][Math]::Round($image.Height * $scale))
        $bitmap = [System.Drawing.Bitmap]::new($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try {
            $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
            try {
                $graphics.Clear([System.Drawing.Color]::Transparent)
                $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
                $graphics.DrawImage($image, 0, 0, $w, $h)
            } finally { $graphics.Dispose() }
            $temp = "$target.tmp"
            $bitmap.Save($temp, [System.Drawing.Imaging.ImageFormat]::Png)
            Move-Item -LiteralPath $temp -Destination $target -Force
            $count++
        } finally { $bitmap.Dispose() }
    } finally { $image.Dispose() }
}
Write-Host "UI icons: $count updated (128px max). Original print icons unchanged."
