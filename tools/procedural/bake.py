"""Bake v2. Run from a directory containing recipes.json, surface.py and LICENSE."""
import concurrent.futures as cf
from pathlib import Path
import json, time, hashlib, zipfile, os, struct
import numpy as np
import cv2
import torch
import torch.nn.functional as F
from surface import render, sat, srgb, linear, unit

cv2.setNumThreads(1)
torch.set_num_threads(1)
release=Path('release')
pickup=Path('pickup')
for folder in [release,pickup]: folder.mkdir(exist_ok=True)
start=time.monotonic()
def log(*parts):print(round(time.monotonic()-start,1),*parts,flush=True)
def rgb8(x):
    return (sat(x)*255+.5).byte().permute(1,2,0).contiguous().cpu().numpy()
def png(x):
    if x.ndim==3:x=cv2.cvtColor(x,cv2.COLOR_RGB2BGR)
    data=cv2.imencode('.png',x,[cv2.IMWRITE_PNG_COMPRESSION,1])[1].tobytes()
    assert struct.unpack('>IIB',data[16:25])==(*x.shape[:2],8*x.itemsize)
    return data
def web(x,q):
    if x.ndim==3:x=cv2.cvtColor(x,cv2.COLOR_RGB2BGR)
    return cv2.imencode('.webp',x,[cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
def measure(c,a,r):
    col=c[::8,::8].astype(float)
    arm=a[::8,::8].astype(float).mean((0,1))/255
    return dict(color='#%02x%02x%02x'%tuple(np.rint(col.mean((0,1))).astype(int)),accent='#'+r['accent'],
                contrast=round(float(col.mean(2).std()),2),metallic=round(float(arm[2]),3),roughness=round(float(arm[1]),3))
@torch.inference_mode()
def bake(r,pool):
    c,n,a,h=render(r)
    c,h=linear(c),h[None]
    files,views={},{}
    for size in [4096,2048,1024,512]:
        x=rgb8(srgb(c))
        y=rgb8(unit(n)*.5+.5)
        z=rgb8(a)
        d=(sat(h[0])*65535+.5).int().cpu().numpy().astype(np.uint16)
        if size==4096:
            appearance=measure(x,z,r)
            assert d.max()>d.min() and y[:,:,2].min()>=127
            stats=dict(std=[round(float(t[::8,::8].std()),3) for t in (x,y,z,d)])
        for key,img in [('albedo',x),('normal',y),('arm',z),('height',d)]:
            if size>=1024:
                files[f'{size//1024}k/{key}.png']=pool.submit(png,img)
            if size in (512,2048):
                pref='small_' if size==512 else 'view_'
                views[pref+key+'.webp']=pool.submit(web,img if key!='height' else (img>>8).astype(np.uint8),dict(albedo=89,normal=91,arm=86,height=92)[key])
        if size==512:
            light=unit(torch.tensor([-.59,.48,.66],device=c.device))
            nl=(unit(n)*light[:,None,None]).sum(0).clamp(0,1)
            lit=srgb(c*(.35+1.18*nl)*a[0])
            views['tile.webp']=pool.submit(web,rgb8(F.avg_pool2d(lit,2)),91)
        else:c,n,a,h=[F.avg_pool2d(t,2) for t in (c,n,a,h)]
    return r,files,views,appearance,stats

def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def package(name,items):
    files={}
    temp=release/(name+'.partial')
    thumb=pickup/(name+'.partial')
    with zipfile.ZipFile(temp,'w') as z,zipfile.ZipFile(thumb,'w') as v:
        z.write('LICENSE','LICENSE')
        z.writestr('README.txt','Procedural PBR library v2.0.0 | pbr.corysimmons.com\nAlbedo is sRGB. Other maps are linear. Normal is tangent-space OpenGL (+Y). ARM stores occlusion, roughness and metallic in RGB. Height is unsigned 16-bit. Sizes are in meters per tile.\n')
        for r,images,views,appearance,stats in items:
            key=r['id']
            prefix=f'maps/{key}/'
            z.writestr(prefix+'material.json',json.dumps(dict(**r,appearance=appearance,resolutions=[1024,2048,4096]),indent=2))
            offsets={}
            for path,job in images.items():
                data=job.result()
                z.writestr(prefix+path,data)
                offsets[path]=[z.fp.tell()-len(data),len(data)]
            for path,job in views.items():
                data=job.result()
                z.writestr(prefix+path,data)
                v.writestr(prefix+path,data)
            files[key]=dict(appearance=appearance,offsets=offsets,stats=stats)
    assert temp.stat().st_size<1850000000
    with zipfile.ZipFile(temp) as test:assert test.testzip()==None
    meta=dict(file=name+'.zip',bytes=temp.stat().st_size,sha256=sha(temp),previews=sha(thumb),kind=items[0][0]['kind'],files=files)
    temp.replace(release/(name+'.zip'))
    thumb.replace(pickup/(name+'.zip'))
    out=pickup/(name+'.json')
    pending=out.with_suffix('.tmp')
    pending.write_text(json.dumps(meta))
    pending.replace(out)
    log('ready',name,meta['bytes'],(pickup/(name+'.zip')).stat().st_size)
def groups():
    entries=list(json.loads(Path('recipes.json').read_text()).values())
    for kind in sorted(set(r['kind'] for r in entries),key=lambda k:(k!='paint',k)):
        row=[r for r in entries if r['kind']==kind]
        row.sort(key=lambda r:(r['id']!='cryogen',r['id']))
        for i in range(0,len(row),6):
            yield f'pbr-{kind}-{i//6+1:02d}',row[i:i+6]
if __name__=='__main__':
    with cf.ThreadPoolExecutor(36) as pool,cf.ThreadPoolExecutor(2) as writers:
        jobs=[]
        for name,recipes in groups():
            if (pickup/(name+'.json')).exists(): continue
            if len(jobs)>=4:jobs.pop(0).result()
            items=[]
            for r in recipes:
                items.append(bake(r,pool))
                log(r['id'],r['form'])
            jobs.append(writers.submit(package,name,items))
        for job in jobs:job.result()
    log('complete')
