# Servidor local do Treino NOC, só com PowerShell (sem Python nem Node)
# Uso: powershell -ExecutionPolicy Bypass -File .\serve.ps1  [-Port 8000]
param([int]$Port = 8000)

$root = $PSScriptRoot
$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.md'   = 'text/plain; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.ico'  = 'image/x-icon'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch {
  Write-Host "Não consegui abrir a porta $Port. Tente: .\serve.ps1 -Port 8080" -ForegroundColor Red
  exit 1
}

Write-Host "Treino NOC rodando em http://localhost:$Port  (Ctrl+C para parar)" -ForegroundColor Green
Start-Process "http://localhost:$Port/"

try {
  while ($listener.IsListening) {
    $task = $listener.GetContextAsync()
    while (-not $task.AsyncWaitHandle.WaitOne(500)) { }   # permite Ctrl+C
    $ctx = $task.GetAwaiter().GetResult()
    $res = $ctx.Response

    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $rel))

    if ($file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $res.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      Write-Host "200 /$rel"
    } else {
      $res.StatusCode = 404
      Write-Host "404 /$rel" -ForegroundColor DarkGray
    }
    $res.Close()
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
