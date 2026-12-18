"""Render labeled contact sheets after a build. Use --check to detect stale sheets."""
from io import BytesIO
from pathlib import Path
import argparse
import json
from pbr import sheet

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
root = Path('public/api/v1')
dest = Path('api/sheets')
dest.mkdir(exist_ok=True)
groups = json.loads((root / 'index.json').read_bytes())['collections']
count = 0
for group in groups:
    key = group['key']
    items = json.loads((root / 'collections' / (key + '.json')).read_bytes())['items']
    path = dest / (key + '.jpg')
    image = BytesIO()
    sheet(items, image, site='public')
    if args.check:
        if image.getvalue() != path.read_bytes() or image.getvalue() != (root / 'sheets' / path.name).read_bytes():
            raise SystemExit(f'{key} sheet is stale. Run python3 api/sheets.py and rebuild.')
    else:
        path.write_bytes(image.getvalue())
    count += len(items)
print('Verified' if args.check else 'Rendered',len(groups),'sheets with',count,'labels')
