"""Create deterministic material packs from a built checkout. Run from the repository root."""
from pathlib import Path
import hashlib,json,zipfile,collections
out=Path('dist/release')
out.mkdir(exist_ok=True,parents=True)
root=Path('public')
options=json.loads(Path('surface-options.json').read_text())
groups=collections.defaultdict(list)
for m in json.loads((root/'maps/index.json').read_text()):
    m.pop('originalDefaults',None)
    groups[m['kind']].append(m)
packs=[]
def put(z,name,data):
    f=zipfile.ZipInfo(name,(2026,1,1,0,0,0))
    f.external_attr=0o100644<<16
    z.writestr(f,data)
for kind,items in sorted(groups.items()):
    files=[]
    for m in sorted(items,key=lambda m:m['id']):
        src=root/'maps'/m['id']
        paths=sorted(p for p in src.iterdir() if p.suffix in {'.webp','.png'})
        assert len(paths)>=12 and all(not p.is_symlink() for p in paths)
        files.append((m,paths))
    n=0
    for start in range(0,len(files),36):
        part=files[start:start+36]
        n+=1
        path=out/f'pbr-{kind}-{n:02}.zip'
        with zipfile.ZipFile(path,'w',compression=zipfile.ZIP_STORED) as z:
            put(z,'LICENSE',Path('LICENSE').read_bytes())
            put(z,'NOTICE.md',Path('NOTICE.md').read_bytes())
            put(z,'MATERIALS.txt',b'One folder per material. Albedo is sRGB. Normal, height and ARM are linear. ARM is red ambient occlusion, green roughness, blue metallic. Height PNG is 16-bit. The material.json record describes the input normal map convention and viewer adjustments. Size is the estimated width in meters. For preview and edited exports use paint_* for normal, height and ARM where present. Files are inputs, without slider adjustments baked in. For baked maps see https://github.com/corysimmons/pbr\n')
            for m,paths in part:
                opt=options.get(m['id'],{})
                record=dict(m,normalConvention='OpenGL' if opt.get('normalGL') else 'DirectX',flipNormalX=bool(opt.get('flipX')),usePaintMaps=bool(opt.get('paint')))
                put(z,'maps/'+m['id']+'/material.json',(json.dumps(record,indent=2)+'\n').encode())
                for p in paths:put(z,p.relative_to(root).as_posix(),p.read_bytes())
        assert path.stat().st_size<2**31
        with zipfile.ZipFile(path) as z:assert z.testzip() is None
        h=hashlib.sha256()
        with path.open('rb') as f:
            for buf in iter(lambda:f.read(2**20),b''):h.update(buf)
        digest=h.hexdigest()
        packs.append(dict(file=path.name,kind=kind,bytes=path.stat().st_size,sha256=digest,ids=[m['id'] for m,_ in part]))
        print(path.name, len(part),path.stat().st_size,flush=True)
Path('packs.json').write_text(json.dumps({'release':'v1.0.0','packs':packs},indent=2)+'\n')
