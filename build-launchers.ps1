$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) {
  throw "找不到 C# 编译器：$csc"
}

$names = @(
  @{ final = '战九边-联机.exe'; temp = 'launcher-online.exe' },
  @{ final = '战九边-单机.exe'; temp = 'launcher-solo.exe' },
  @{ final = '战九边-本地.exe'; temp = 'launcher-local.exe' }
)
foreach ($item in $names) {
  $tempOut = Join-Path $root $item.temp
  $finalOut = Join-Path $root $item.final
  & $csc /nologo /target:exe /optimize+ /codepage:65001 "/out:$tempOut" (Join-Path $PSScriptRoot 'launcher.cs')
  if ($LASTEXITCODE -ne 0) {
    throw "编译失败：$($item.final)"
  }
  Move-Item -LiteralPath $tempOut -Destination $finalOut -Force
  Write-Host "已生成 $finalOut"
}
