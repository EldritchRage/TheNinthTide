param([string]$Source = (Join-Path $PSScriptRoot '..\assets\branding\app-icon-source.png'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$artwork = [System.Drawing.Image]::FromFile([System.IO.Path]::GetFullPath($Source))
function Write-BrandIcon([int]$Size, [string]$RelativePath, [double]$ArtworkFraction = 0.94, [bool]$Transparent = $false) {
    $outputPath = Join-Path $projectRoot $RelativePath
    New-Item -ItemType Directory -Path (Split-Path -Parent $outputPath) -Force | Out-Null
    $bitmap = [System.Drawing.Bitmap]::new($Size, $Size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
        if ($Transparent) { $graphics.Clear([System.Drawing.Color]::Transparent) }
        else { $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#020A0B')) }
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $ratio = ($Size * $ArtworkFraction) / [Math]::Max($artwork.Width, $artwork.Height)
        $width = [int][Math]::Round($artwork.Width * $ratio)
        $height = [int][Math]::Round($artwork.Height * $ratio)
        $graphics.DrawImage($artwork, [int](($Size - $width) / 2), [int](($Size - $height) / 2), $width, $height)
        $bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose(); $bitmap.Dispose() }
}
try {
    foreach ($size in @(32, 64, 192, 512, 1024)) { Write-BrandIcon $size "public/icons/icon-$size.png" }
    Write-BrandIcon 180 'public/icons/apple-touch-icon.png'
    # A padded maskable asset preserves the portrait artwork inside launcher masks.
    Write-BrandIcon 512 'public/icons/icon-maskable-512.png' 0.64
    $densities = @(@('mdpi',48,108), @('hdpi',72,162), @('xhdpi',96,216), @('xxhdpi',144,324), @('xxxhdpi',192,432))
    foreach ($density in $densities) {
        $folder = "android/app/src/main/res/mipmap-$($density[0])"
        Write-BrandIcon $density[1] "$folder/ic_launcher.png"
        Write-BrandIcon $density[1] "$folder/ic_launcher_round.png" 0.72
        Write-BrandIcon $density[2] "$folder/ic_launcher_foreground.png" 0.64 $true
    }
} finally { $artwork.Dispose() }
