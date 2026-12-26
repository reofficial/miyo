param(
    [string]$ImagePath,
    [string]$Language = "ja",
    [string]$OutputPath,
    [switch]$List
)

$ErrorActionPreference = "Stop"

function Write-Result {
    param($Object, [string]$Path)
    $json = $Object | ConvertTo-Json -Depth 8 -Compress
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $json, $utf8)
}

if ($List) {
    try {
        $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
        $tags = @()
        foreach ($lang in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
            $tags += $lang.LanguageTag
        }
        $payload = @{ ok = $true; languages = $tags } | ConvertTo-Json -Depth 4 -Compress
        [Console]::OutputEncoding = [System.Text.Encoding]::ASCII
        Write-Output $payload
        exit 0
    } catch {
        $payload = @{ ok = $false; error = $_.Exception.Message; languages = @() } | ConvertTo-Json -Depth 4 -Compress
        [Console]::OutputEncoding = [System.Text.Encoding]::ASCII
        Write-Output $payload
        exit 0
    }
}

if (-not $OutputPath) {
    Write-Error "OutputPath is required."
    exit 2
}

try {
    if (-not (Test-Path -LiteralPath $ImagePath)) {
        throw "Image not found: $ImagePath"
    }

    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
    $null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
    $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
    $null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
    $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
    $null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType=WindowsRuntime]
    $null = [Windows.Globalization.Language, Windows.Globalization, ContentType=WindowsRuntime]

    $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]

    function Await($WinRtTask, $ResultType) {
        $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
        $netTask = $asTask.Invoke($null, @($WinRtTask))
        $netTask.Wait(-1) | Out-Null
        $netTask.Result
    }

    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImagePath)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

    $lang = New-Object Windows.Globalization.Language($Language)
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
    if ($null -eq $engine) {
        $avail = @()
        foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) { $avail += $l.LanguageTag }
        throw "Windows OCR language '$Language' is not installed. Available: $($avail -join ', ')"
    }

    $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])

    $lines = @()
    foreach ($line in $result.Lines) {
        $words = @()
        $minX = [double]::MaxValue; $minY = [double]::MaxValue
        $maxX = [double]::MinValue; $maxY = [double]::MinValue
        foreach ($w in $line.Words) {
            $r = $w.BoundingRect
            $words += @{
                text = $w.Text
                x = [math]::Round($r.X, 2)
                y = [math]::Round($r.Y, 2)
                width = [math]::Round($r.Width, 2)
                height = [math]::Round($r.Height, 2)
            }
            if ($r.X -lt $minX) { $minX = $r.X }
            if ($r.Y -lt $minY) { $minY = $r.Y }
            if (($r.X + $r.Width) -gt $maxX) { $maxX = $r.X + $r.Width }
            if (($r.Y + $r.Height) -gt $maxY) { $maxY = $r.Y + $r.Height }
        }
        if ($words.Count -eq 0) {
            $minX = 0; $minY = 0; $maxX = 0; $maxY = 0
        }
        $lines += @{
            text = $line.Text
            x = [math]::Round($minX, 2)
            y = [math]::Round($minY, 2)
            width = [math]::Round(($maxX - $minX), 2)
            height = [math]::Round(($maxY - $minY), 2)
            words = $words
        }
    }

    $out = @{
        ok = $true
        text = $result.Text
        width = $decoder.PixelWidth
        height = $decoder.PixelHeight
        language = $Language
        lines = $lines
    }
    Write-Result $out $OutputPath
    try { $stream.Dispose() } catch {}
    exit 0
} catch {
    $message = $_.Exception.Message
    if (-not $message) { $message = "$_" }
    Write-Result @{ ok = $false; error = $message } $OutputPath
    exit 1
}
