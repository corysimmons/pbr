"""Install PBR material packs or a complete static website with Python 3.9+."""
import argparse, hashlib, json, os, re, shutil, tempfile, time, urllib.request, zipfile
from pathlib import Path, PurePosixPath

BUNDLED = None  # Replaced in the standalone release
RELEASES = 'https://github.com/corysimmons/pbr/releases/download/'

def sha(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
    return h.hexdigest()

def obtain(pack,cache,release):
    name=pack['file']
    if not re.fullmatch(r'[-a-z0-9]+\.zip',name): raise ValueError(name)
    path=cache/name
    if path.exists() and sha(path)==pack['sha256']: return path
    for attempt in range(4):
        try:
            with tempfile.NamedTemporaryFile(dir=cache,delete=False) as f:
                tmp=Path(f.name)
                with urllib.request.urlopen(RELEASES+release+'/'+name,timeout=120) as r:
                    shutil.copyfileobj(r,f,1024*1024)
            if tmp.stat().st_size!=pack['bytes'] or sha(tmp)!=pack['sha256']:
                raise ValueError('Size or SHA-256 mismatch for '+name)
            os.replace(tmp,path)
            return path
        except (OSError, ValueError):
            if attempt==3: raise
            time.sleep(2**attempt)
        finally:
            if 'tmp' in locals(): tmp.unlink(missing_ok=True)

def install(archive,dest,viewer=False):
    root=dest.resolve()
    with zipfile.ZipFile(archive) as z:
        for f in z.infolist():
            path=PurePosixPath(f.filename)
            if path.parts[0]!='maps' and not viewer and f.filename not in ('LICENSE','NOTICE.md','MATERIALS.txt','README.txt'): raise ValueError(f.filename)
            target=root.joinpath(*path.parts)
            if (path.is_absolute() or '..' in path.parts or '\\' in f.filename or ':' in f.filename or root not in target.resolve().parents):
                raise ValueError(f.filename)
            if f.is_dir(): continue
            target.parent.mkdir(parents=True,exist_ok=True)
            data=z.read(f)
            if target.exists():
                if target.read_bytes()!=data:
                    raise FileExistsError(f'{target} differs. Choose an empty --out folder.')
                continue
            with target.open('xb') as out: out.write(data)

def main():
    source=BUNDLED or json.loads((Path(__file__).resolve().parents[1]/'packs.json').read_bytes())
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,default=Path('pbr') if BUNDLED else Path('.'))
    parser.add_argument('--kind',choices=sorted({p['kind'] for p in source['packs']}),action='append')
    parser.add_argument('--cache',type=Path,help='Keep and reuse downloaded ZIP files in this directory')
    parser.add_argument('--list',action='store_true')
    parser.add_argument('--site',action='store_true',help='Also install viewer (standalone release only)')
    args=parser.parse_args()
    if args.site and (args.kind or 'viewer' not in source): parser.error('Use the standalone download.py without --kind for --site.')
    packs=[p for p in source['packs'] if not args.kind or p['kind'] in args.kind]
    if args.site: packs.append(source['viewer'])
    print(sum(len(p.get('ids',[])) for p in packs),'materials,',round(sum(p['bytes'] for p in packs)/1e9,2),'GB')
    if not args.list: args.out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        cache=args.cache or Path(temp)
        cache.mkdir(parents=True,exist_ok=True)
        for i,p in enumerate(packs,1):
            print(f"{i}/{len(packs)} {p['file']} ({p['bytes']/1e6:.1f} MB)",flush=True)
            if args.list: continue
            path=obtain(p,cache,source['release'])
            install(path,args.out,p.get('kind')=='viewer')
            if not args.cache: path.unlink()
    if not args.list: print('Ready in',args.out.resolve())
if __name__=='__main__': main()
