import os
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
output = Path(os.environ.get("CAMPAIGN_OUTPUT", root / "docs/campanha-evocore"))
archive = output / "campanha-evocore.zip"
readme = output / "LEIA-ME.md"
if not readme.exists():
    copyfile(root / "docs/campanha-evocore/LEIA-ME.md", readme)
with ZipFile(archive, "w", ZIP_DEFLATED) as bundle:
    for item in sorted(output.iterdir()):
        if item.is_file() and item != archive:
            bundle.write(item, item.name)
    for name in ("marketing-evocore.md", "calendario-marketing-evocore.md"):
        bundle.write(root / "docs" / name, name)
    for item in sorted((root / "docs/marketing-assets").glob("*")):
        if item.is_file():
            bundle.write(item, "artes/" + item.name)
print(archive)
