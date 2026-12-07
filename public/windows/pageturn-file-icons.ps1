param(
  [switch]$Remove,
  [string]$Site = "https://pageturn-ebook-reader.vercel.app"
)

$ErrorActionPreference = "Stop"

$Icons = [ordered]@{
  "mobi" = "mobi"; "azw" = "mobi"; "prc" = "mobi"
  "azw3" = "azw3"
  "epub" = "epub"
  "fb2" = "fb2"; "fbz" = "fb2"
  "pdf" = "pdf"
  "djvu" = "djvu"; "djv" = "djvu"
  "cbz" = "cbz"
  "cbr" = "cbr"
  "zip" = "zip"
  "rar" = "rar"
  "txt" = "txt"; "text" = "txt"
  "html" = "html"; "htm" = "html"; "xhtml" = "html"
  "docx" = "docx"; "docm" = "docx"; "dotx" = "docx"; "dotm" = "docx"
  "odt" = "odt"
  "rtf" = "rtf"
  "doc" = "doc"
}

$Folder = Join-Path $env:LOCALAPPDATA "Pageturn\file-icons"
$Classes = "HKCU:\Software\Classes"

function Get-PageturnProgIds {
  $found = [ordered]@{}
  foreach ($extension in $Icons.Keys) {
    $list = Get-Item -LiteralPath "$Classes\.$extension\OpenWithProgids" -ErrorAction SilentlyContinue
    if (-not $list) { continue }
    foreach ($progId in $list.GetValueNames()) {
      if (-not $progId -or $found.Contains($progId)) { continue }
      $app = Get-ItemProperty -LiteralPath "$Classes\$progId\Application" -ErrorAction SilentlyContinue
      if ($app -and $app.ApplicationName -like "Pageturn*") { $found[$progId] = $Icons[$extension] }
    }
  }
  $found
}

function Update-ShellIcons {
  Add-Type -Namespace Pageturn -Name Shell -MemberDefinition @"
[System.Runtime.InteropServices.DllImport("shell32.dll")]
public static extern void SHChangeNotify(int eventId, uint flags, System.IntPtr item1, System.IntPtr item2);
"@
  [Pageturn.Shell]::SHChangeNotify(0x08000000, 0, [System.IntPtr]::Zero, [System.IntPtr]::Zero)
}

$progIds = Get-PageturnProgIds
if ($progIds.Count -eq 0) {
  Write-Host "Pageturn is not registered for any file type yet."
  Write-Host "Install Pageturn from Chrome, Edge or Brave ($Site), open it once, then run this again."
  return
}

if (-not $Remove) { New-Item -ItemType Directory -Force -Path $Folder | Out-Null }

foreach ($progId in $progIds.Keys) {
  $icon = $progIds[$progId]
  $key = "$Classes\$progId\DefaultIcon"
  if ($Remove) {
    if (Test-Path -LiteralPath $key) { Set-Item -LiteralPath $key -Value "" }
    Write-Host "Reset  $progId"
    continue
  }
  $path = Join-Path $Folder "$icon.ico"
  Invoke-WebRequest -UseBasicParsing -Uri "$Site/file-icons/$icon.ico" -OutFile $path
  New-Item -Force -Path $key -Value "$path,0" | Out-Null
  Write-Host "Icon   $progId -> $icon"
}

Update-ShellIcons
if ($Remove) { Write-Host "Done. Pageturn files show the default icon again." }
else { Write-Host "Done. Files that open with Pageturn now show the Pageturn book icon." }
