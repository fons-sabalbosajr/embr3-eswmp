# Synthesizes one WAV per narration line with Windows' built-in voice.
# Usage: powershell -File tts.ps1 -In lines.json -OutDir vo -Voice "Microsoft David Desktop"
# lines.json: [{ "i": 0, "text": "...", "max": 5.6 }, ...]  (max = seconds before the next line starts)
# Writes vo\NN.wav and prints JSON [{ i, file, dur, rate }].
param([string]$In, [string]$OutDir, [string]$Voice = "Microsoft David Desktop")
Add-Type -AssemblyName System.Speech
$lines = Get-Content -Raw -Encoding UTF8 $In | ConvertFrom-Json
New-Item -ItemType Directory -Force $OutDir | Out-Null
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$out = @()
foreach ($l in $lines) {
  $file = Join-Path $OutDir ("{0:D2}.wav" -f $l.i)
  $dur = 0; $rate = 0
  foreach ($r in 0, 1, 2, 3) {
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try { $s.SelectVoice($Voice) } catch {}
    $s.Rate = $r
    $s.SetOutputToWaveFile($file, $fmt)
    $s.Speak([string]$l.text)
    $s.Dispose()
    $dur = ((Get-Item $file).Length - 46) / 88200.0
    $rate = $r
    if ($dur -le $l.max) { break }
  }
  $out += [pscustomobject]@{ i = $l.i; file = $file; dur = [math]::Round($dur, 2); rate = $rate }
}
$out | ConvertTo-Json -Compress
