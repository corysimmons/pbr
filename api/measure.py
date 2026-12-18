"""Refresh appearance samples after the viewer build. Requires Pillow. No input image is modified."""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import json,colorsys,hashlib
from PIL import Image,ImageStat

def measure(m):
    folder=Path('public/maps')/m['id']
    opt=m['defaults']
    with Image.open(folder/'albedo.png') as img:
        rgb=img.convert('RGB')
        # Keep a saturated accent separately so that, e.g., chipped blue paint on gray metal can be found.
        mean=[round(n) for n in ImageStat.Stat(rgb).mean]
        contrast=round(ImageStat.Stat(rgb.convert('L')).stddev[0],1)
        palette=rgb.resize((128,128)).quantize(colors=10,method=Image.Quantize.MEDIANCUT)
        colors=palette.getpalette()
        def strength(e):
            count,i=e
            c=colors[i*3:i*3+3]
            return (max(c)-min(c))*min(count/400,1)
        _,accent=max(palette.getcolors(),key=strength)
        other=colors[3*accent:3*accent+3]
    arm=folder/('paint_arm.png' if (folder/'paint_arm.png').exists() else 'arm.png')
    with Image.open(arm) as im:
        def average(c,offset):
            hist=im.getchannel(c).histogram()
            return round(sum(n*min(1,max(0,k/255+offset)) for k,n in enumerate(hist))/sum(hist),3)
        rough,metal=average(1,opt.get('rough',0)),average(2,opt.get('metal',0))
    return m['id'],dict(color='#%02x%02x%02x'%tuple(mean),accent='#%02x%02x%02x'%tuple(other),contrast=contrast,roughness=rough,metallic=metal)

if __name__=='__main__':
    data=json.loads(Path('public/maps/index.json').read_text())
    with ProcessPoolExecutor(3) as pool:
        results=dict(pool.map(measure,data,chunksize=5))
    Path('api/appearance.json').write_text(json.dumps(results,sort_keys=True,indent=1)+'\n')
    print(len(results),'materials measured')
