"""Gera narração pt-BR com voz neural para as cenas da campanha."""
import argparse
import asyncio
import audioop
import json
from pathlib import Path
import re
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "evocore-backend/.local/tts-deps"))
sys.path.insert(0, str(ROOT / "evocore-backend/.local/media-deps"))
import edge_tts
import imageio_ffmpeg

def trim_silence(data, rate, width):
    frame_size = int(rate * 0.01) * width
    chunks = [data[i:i + frame_size] for i in range(0, len(data), frame_size)]
    audible = [i for i, chunk in enumerate(chunks) if audioop.rms(chunk, width) > 130]
    if not audible:
        return data
    return b"".join(chunks[max(0, audible[0] - 7):min(len(chunks), audible[-1] + 11)])

async def narrate_scene(text, output, index):
    spoken = text.replace("EvoCore", "Evo Core")
    sentences = re.split(r"(?<=[.!?])\s+", spoken.strip())
    pieces = []
    rate = 22050
    width = 2
    for j, sentence in enumerate(sentences):
        mp3 = output / f"neural-{index:02d}-{j:02d}.mp3"
        wav_path = output / f"part-{index:02d}-{j:02d}.wav"
        voice = edge_tts.Communicate(sentence, "pt-BR-FranciscaNeural", rate="+0%")
        await voice.save(str(mp3))
        subprocess.run([
            imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(mp3), "-ac", "1", "-ar", str(rate), "-c:a", "pcm_s16le", str(wav_path),
        ], check=True)
        with wave.open(str(wav_path), "rb") as part:
            data = trim_silence(part.readframes(part.getnframes()), rate, width)
        pieces.append(data)
        if j < len(sentences) - 1:
            pause = 0.20 if sentence.endswith("?") else 0.14
            pieces.append(bytes(int(rate * pause) * width))
    data = b"".join(pieces)
    peak = audioop.max(data, width)
    if peak:
        data = audioop.mul(data, width, min(1.35, 28000 / peak))
    with wave.open(str(output / f"voice-{index:02d}.wav"), "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(width)
        target.setframerate(rate)
        target.writeframes(data)

async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--scenes", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    scenes = json.loads(Path(args.scenes).read_text(encoding="utf-8"))
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    for i, scene in enumerate(scenes):
        await narrate_scene(scene["narration"], output, i)

if __name__ == "__main__":
    asyncio.run(main())
