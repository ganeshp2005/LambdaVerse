"""Stage only the modules used by the file-processing stack."""

from pathlib import Path
from shutil import copyfile

root = Path(__file__).resolve().parents[1]
target = root / "infrastructure" / ".files-src" / "backend"
target.mkdir(parents=True, exist_ok=True)
for module in ("__init__", "authentication", "file_cloud", "file_engine", "file_jobs"):
    filename = module + ".py"
    copyfile(root / "backend" / filename, target / filename)
