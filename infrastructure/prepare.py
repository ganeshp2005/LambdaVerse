"""Stage only server code for SAM."""

from pathlib import Path
from shutil import copyfile

root = Path(__file__).resolve().parents[1]
stage = root / "infrastructure" / ".aws-sam-src"
for folder in ("backend", "lambda_functions"):
    dest = stage / folder
    dest.mkdir(parents=True, exist_ok=True)
    for source in (root / folder).glob("*.py"):
        copyfile(source, dest / source.name)
copyfile(root / "backend/requirements.txt", stage / "requirements.txt")
