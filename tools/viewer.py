"""Package the viewer and current material metadata without duplicating map images."""
from pathlib import Path
import hashlib,json,shutil,zipfile

out=Path('dist/release')
out.mkdir(exist_ok=True,parents=True)
zpath=out/'viewer.zip'
with zipfile.ZipFile(zpath,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=5) as z:
    for p in sorted(Path('public').rglob('*')):
        path=p.relative_to('public')
        if not p.is_file() or (path.parts[0]=='maps' and path.as_posix()!='maps/index.json'): continue
        z.write(p,path.as_posix())
    # A v2.0.0 mirror can update its viewer and metadata without fetching 95 GB again.
    recipes=json.loads(Path('tools/procedural/recipes.json').read_bytes())
    appearance=json.loads(Path('api/appearance.json').read_bytes())
    for item in json.loads(Path('public/maps/index.json').read_bytes()):
        key=item['id']
        recipe=recipes[key]
        for field in ('name','kind','tags','size','defaults'):
            if item[field]!=recipe[field]:
                raise ValueError(f'Stale {field} for {key}. Run node tools/sync-metadata.mjs and rebuild.')
        data=dict(**recipe,appearance=appearance[key],resolutions=item['resolutions'])
        z.writestr(f'maps/{key}/material.json',json.dumps(data,indent=2))
with zipfile.ZipFile(zpath) as z: assert z.testzip() is None
meta=json.loads(Path('packs.json').read_bytes())
meta['viewer']=dict(file='viewer.zip',kind='viewer',bytes=zpath.stat().st_size,sha256=hashlib.sha256(zpath.read_bytes()).hexdigest())
src=Path('tools/download.py').read_text(encoding='utf-8')
(out/'download.py').write_text(src.replace('BUNDLED = None','BUNDLED = '+repr(meta)),encoding='utf-8',newline='\n')
shutil.copyfile('packs.json',out/'packs.json')
hashes={p['file']:p['sha256'] for p in meta['packs']}
for name in ['viewer.zip','packs.json','download.py']:
    hashes[name]=hashlib.sha256((out/name).read_bytes()).hexdigest()
(out/'SHA256SUMS').write_text(''.join(f'{h}  {name}\n' for name,h in hashes.items()),encoding='ascii',newline='\n')
print(len(hashes),'files with SHA-256 checksums')
