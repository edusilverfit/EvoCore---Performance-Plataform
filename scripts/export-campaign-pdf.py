import os
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "evocore-backend/.local/media-deps"))
from PIL import Image

output = Path(os.environ.get("CAMPAIGN_OUTPUT", root / "docs/campanha-evocore"))
for name in ("apresentacao-comercial", "roteiro-demonstracao"):
    folder = root / ".codex-finalizer" / name
    slides = sorted(folder.glob("slide-*.png"), key=lambda p: int(p.stem.split("-")[-1]))
    if not slides:
        raise RuntimeError(f"Apresentação sem prévias: {name}")
    images = [Image.open(p).convert("RGB") for p in slides]
    images[0].save(output / f"{name}.pdf", save_all=True, append_images=images[1:], resolution=96)
    for image in images:
        image.close()
    print(f"{name}.pdf")
