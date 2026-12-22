param(
  [Parameter(Mandatory=$true)][string]$Scenes,
  [Parameter(Mandatory=$true)][string]$Output
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voice.SelectVoiceByHints(
    [System.Speech.Synthesis.VoiceGender]::NotSet,
    [System.Speech.Synthesis.VoiceAge]::NotSet, 0,
    (New-Object System.Globalization.CultureInfo('pt-BR'))
  )
  $voice.Rate = 1
  $voice.Volume = 100
  $items = Get-Content -Raw -Encoding UTF8 -LiteralPath $Scenes | ConvertFrom-Json
  New-Item -ItemType Directory -Force -Path $Output | Out-Null
  for ($i = 0; $i -lt $items.Count; $i++) {
    $target = Join-Path $Output ('voice-{0:D2}.wav' -f $i)
    $voice.SetOutputToWaveFile($target)
    $voice.Speak([string]$items[$i].narration)
    $voice.SetOutputToNull()
  }
} finally {
  $voice.Dispose()
}
