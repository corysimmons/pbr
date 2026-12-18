"""Run after a build from the repository root. Requires Pillow >=9.1."""
from pbr import sheet
from pathlib import Path
import json

Path("api/sheets").mkdir(exist_ok=True)
for file in Path("public/api/v1/collections").glob("*.json"):
    data=json.loads(file.read_bytes())
    sheet(data["items"], "api/sheets/"+file.stem+".jpg",site="public")
