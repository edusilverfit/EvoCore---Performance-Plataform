"""Renderiza vídeos narrados a partir de cenas comerciais EvoCore."""
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "evocore-backend/.local/media-deps"))
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
OUTPUT = Path(os.environ.get("CAMPAIGN_OUTPUT", ROOT / "docs/campanha-evocore"))
WORK = ROOT / ".codex-finalizer/video"
FONT_DIR = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
FPS = 25

VIDEOS = [
    ("visao-geral", False, [
        ("Gestão para academias", "Conheça o EvoCore", "Conheça o EvoCore. Uma plataforma para acompanhar a rotina da sua academia."),
        ("Alunos e matrículas", "Cadastros e planos", "Sua equipe organiza os cadastros e os planos. Assim, fica fácil consultar cada matrícula."),
        ("Treinos e avaliações", "Registros de acompanhamento", "O professor registra treinos e avaliações. E o aluno acompanha seus próprios registros no portal."),
        ("Frequência e financeiro", "Visão do gestor", "Quer saber quem esteve na academia ou quais mensalidades estão em aberto? Consulte o painel."),
        ("R$ 350 por mês", "Vencimento no dia 10", "A assinatura do EvoCore custa trezentos e cinquenta reais por mês. Conheça a plataforma e cadastre sua academia."),
    ]),
    ("demonstracao", False, [
        ("Comece pelo aluno", "Cadastro de demonstração", "Vamos começar com o cadastro de um aluno fictício."),
        ("Escolha o plano", "Matrícula e parcelas", "Agora, a equipe escolhe o plano e registra a forma de pagamento da matrícula."),
        ("Acompanhe o treino", "Sessões e avaliações", "O professor consulta o treino e registra as avaliações. O aluno pode acompanhar tudo pelo portal."),
        ("Consulte o financeiro", "Valores e vencimentos", "No financeiro, o gestor vê os valores e os vencimentos. Depois de conferir o pagamento, registra o recebimento."),
        ("Conheça o EvoCore", "Assinatura mensal", "Gostou de conhecer? A assinatura custa trezentos e cinquenta reais por mês. Cadastre sua academia para começar."),
    ]),
    ("oferta-story", True, [
        ("EvoCore", "Gestão para academias", "Conheça o EvoCore. Gestão para academias, em um só lugar."),
        ("R$ 350 por mês", "Vencimento no dia 10", "A assinatura custa trezentos e cinquenta reais por mês, com vencimento no dia dez."),
        ("Cadastre sua academia", "Conheça os recursos", "Acesse a página do EvoCore e cadastre sua academia."),
    ]),
]

SLOGAN = "A gestão que move sua academia."
for _, _, scenes in VIDEOS:
    scenes.append(("EvoCore", SLOGAN, "EvoCore. " + SLOGAN))

def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ("arialbd.ttf" if bold else "arial.ttf")), size)

def wrap(draw, text, face, width):
    lines = []
    line = ""
    for word in text.split():
        trial = (line + " " + word).strip()
        if line and draw.textlength(trial, font=face) > width:
            lines.append(line)
            line = word
        else:
            line = trial
    if line:
        lines.append(line)
    return lines

def frame(path, title, subtitle, index, count, vertical):
    w, h = (720, 1280) if vertical else (1280, 720)
    image = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(image)
    for y in range(h):
        t = y / h
        d.line((0, y, w, y), fill=(int(13 - 8*t), int(39 - 22*t), int(62 - 31*t)))
    for x in range(0, w, 48):
        d.line((x, 0, x, h), fill=(18, 46, 66), width=1)
    for y in range(0, h, 48):
        d.line((0, y, w, y), fill=(18, 46, 66), width=1)
    margin = 54 if vertical else 72
    d.rounded_rectangle((margin, 52, margin+42, 94), radius=11, fill="#43C5FF")
    d.line((margin+11, 81, margin+30, 62), fill="#081525", width=4)
    d.line((margin+19, 62, margin+30, 62, margin+30, 73), fill="#081525", width=4)
    d.text((margin+58, 54), "EVOCORE", font=font(32, True), fill="white")
    y = 265 if vertical else 185
    d.text((margin, y), "GESTÃO PARA ACADEMIAS", font=font(18, True), fill="#55CCFF")
    y += 53
    title_font = font(61 if vertical else 66, True)
    for line in wrap(d, title, title_font, w-2*margin):
        d.text((margin, y), line, font=title_font, fill="white")
        y += 76
    y += 15
    for line in wrap(d, subtitle, font(29), w-2*margin):
        d.text((margin, y), line, font=font(29), fill="#BBD4E6")
        y += 38
    panel_y = 810 if vertical else 465
    d.rounded_rectangle((margin, panel_y, w-margin, panel_y+132), radius=24, fill="#112B40", outline="#2C526B", width=2)
    span = (w-2*margin-48) // 5
    for i in range(5):
        x = margin+24+i*span
        d.rounded_rectangle((x, panel_y+38, x+span-12, panel_y+88), radius=10,
                            fill="#41C6FF" if i <= index % 5 else "#21465E")
    d.text((margin, h-72), f"{index+1:02d} / {count:02d}", font=font(20, True), fill="#55CCFF")
    image.save(path)

def end_frame(path, vertical):
    w, h = (720, 1280) if vertical else (1280, 720)
    image = Image.new("RGB", (w, h), "#06101d")
    d = ImageDraw.Draw(image)
    for y in range(h):
        t = y / h
        d.line((0, y, w, y), fill=(int(15-9*t), int(43-27*t), int(66-38*t)))
    for x in range(0, w, 48):
        d.line((x, 0, x, h), fill="#17334a")
    for y in range(0, h, 48):
        d.line((0, y, w, y), fill="#17334a")
    cx, cy = w // 2, int(h * 0.36)
    d.rounded_rectangle((cx-32, cy-100, cx+32, cy-36), radius=17, fill="#43c5ff")
    d.line((cx-17, cy-52, cx+16, cy-85), fill="#081525", width=6)
    d.line((cx-1, cy-85, cx+16, cy-85, cx+16, cy-68), fill="#081525", width=6)
    d.text((cx, cy+5), "EVOCORE", font=font(48, True), fill="white", anchor="mt")
    face = font(40 if vertical else 44, True)
    y = cy + 88
    for line in wrap(d, SLOGAN, face, w-110):
        d.text((cx, y), line, font=face, fill="#bfeaff", anchor="mt")
        y += 55
    d.rounded_rectangle((cx-72, y+28, cx+72, y+34), radius=3, fill="#43c5ff")
    image.save(path)

def run(args):
    subprocess.run([str(a) for a in args], check=True, stdout=subprocess.DEVNULL)

def timestamp(seconds):
    ms = round(seconds * 1000)
    return f"{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}"

def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, vertical, scenes in VIDEOS:
        folder = WORK / name
        folder.mkdir(parents=True, exist_ok=True)
        data = [dict(title=t, subtitle=s, narration=n) for t, s, n in scenes]
        scene_file = folder / "scenes.json"
        previous = json.loads(scene_file.read_text(encoding="utf-8")) if scene_file.exists() else []
        reuse = (
            os.environ.get("CAMPAIGN_REUSE_SCENES") == "1"
            and previous[:len(data)-1] == data[:-1]
            and all((folder / f"voice-{i:02d}.wav").exists()
                    and (folder / f"segment-{i:02d}.mp4").exists() for i in range(len(data)-1))
        )
        scene_file.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        if reuse:
            closing = folder / "closing"
            closing.mkdir(exist_ok=True)
            closing_file = closing / "scenes.json"
            closing_file.write_text(json.dumps([data[-1]], ensure_ascii=False), encoding="utf-8")
            subprocess.run([sys.executable, str(ROOT / "scripts/generate-neural-narration.py"),
                            "--scenes", str(closing_file), "--output", str(closing)], check=True)
            shutil.copyfile(closing / "voice-00.wav", folder / f"voice-{len(data)-1:02d}.wav")
        else:
            subprocess.run([sys.executable, str(ROOT / "scripts/generate-neural-narration.py"),
                            "--scenes", str(scene_file), "--output", str(folder)], check=True)
        subtitles = []
        clock = 0.0
        segments = []
        for i, (title, subtitle, narration) in enumerate(scenes):
            wav = folder / f"voice-{i:02d}.wav"
            with wave.open(str(wav)) as audio:
                seconds = audio.getnframes() / audio.getframerate()
            duration = math.ceil((seconds + 0.8) * FPS) / FPS
            segment = folder / f"segment-{i:02d}.mp4"
            if reuse and i < len(scenes) - 1:
                segments.append(segment)
                subtitles.append(f"{i+1}\n{timestamp(clock)} --> {timestamp(clock+duration)}\n{narration}\n")
                clock += duration
                continue
            png = folder / f"scene-{i:02d}.png"
            if i == len(scenes) - 1:
                end_frame(png, vertical)
            else:
                frame(png, title, subtitle, i, len(scenes), vertical)
            w, h = (720, 1280) if vertical else (1280, 720)
            frames = round(duration * FPS)
            zoom = f"zoompan=z='min(1.035,1+on*0.035/{frames})':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s={w}x{h}:fps={FPS}"
            run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-loop", "1", "-i", png,
                 "-i", wav, "-vf", zoom, "-af", "apad", "-t", str(duration),
                 "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
                 "-threads", "2", "-c:a", "aac", "-b:a", "128k", segment])
            segments.append(segment)
            subtitles.append(f"{i+1}\n{timestamp(clock)} --> {timestamp(clock+duration)}\n{narration}\n")
            clock += duration
        concat = folder / "concat.txt"
        concat.write_text("".join(f"file '{p.as_posix()}'\n" for p in segments), encoding="utf-8")
        run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0",
             "-i", concat, "-c", "copy", "-movflags", "+faststart", OUTPUT / f"{name}.mp4"])
        (OUTPUT / f"{name}.srt").write_text("\n".join(subtitles), encoding="utf-8")
        print(f"{name}.mp4 — {clock:.1f}s", flush=True)

if __name__ == "__main__":
    main()
