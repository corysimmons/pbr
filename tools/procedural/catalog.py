"""Install verified previews and generate the public v2 pack index and PNG byte ranges."""
import json,re,sys,hashlib,zipfile
from pathlib import Path
root=Path(sys.argv[1])
target=Path('maps')
recipes=json.loads(Path('tools/procedural/recipes.json').read_text())
packs=[]
files={}
appearance={}
seen=set()
for part in sorted(root.glob('pbr-*.json')):
    meta=json.loads(part.read_text())
    name=meta['file']
    assert re.fullmatch(r'pbr-([a-z]+)-[0-9]{2}\.zip',name) and part.stem+'.zip'==name
    assert 0<meta['bytes']<2000000000 and re.fullmatch('[a-f0-9]{64}',meta['sha256'])
    ids=list(meta['files'])
    for key,row in meta['files'].items():
        assert re.fullmatch('[a-z0-9]+',key) and key not in files and recipes[key]['kind']==meta['kind']
        assert len(row['offsets'])==12
        offsets=[]
        for level in [1,2,4]:
            for channel in ['albedo','normal','arm','height']:
                start,size=row['offsets'][f'{level}k/{channel}.png']
                assert 0<start<start+size<meta['bytes'] and 100<size<55000000
                offsets.extend([start,size])
        files[key]=[name]+offsets
        appearance[key]=row['appearance']
        for x in row['stats']['std']:assert x>0
    packs.append(dict(kind=meta['kind'],file=name,bytes=meta['bytes'],sha256=meta['sha256'],ids=ids))
    archive=part.with_suffix('.zip')
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==meta['previews']
    with zipfile.ZipFile(archive) as z:
        assert len(z.namelist())==len(ids)*9
        for file in z.namelist():
            assert re.fullmatch(r'maps/[a-z0-9]+/(tile|(small|view)_(albedo|arm|normal|height))\.webp',file) and file.split('/')[1] in ids and file not in seen
            seen.add(file)
            dest=Path(file)
            dest.parent.mkdir(parents=True,exist_ok=True)
            data=z.read(file)
            if not dest.exists() or data!=dest.read_bytes():dest.write_bytes(data)
if set(files)!=set(recipes):
    print('Previews installed for',len(files),'materials')
    sys.exit(0 if '--partial' in sys.argv else 1)
def save(path,data,indent=None):
    Path(path).write_text(json.dumps(data,indent=indent,ensure_ascii=False,separators=(',',':') if indent is None else None)+'\n')
save('packs.json',dict(release='v2.0.1',packs=packs),2)
save('ranges.json',files)
save('api/appearance.json',appearance,1)
print(len(files),'materials,',len(packs),'packs,',sum(p['bytes'] for p in packs),'bytes')
