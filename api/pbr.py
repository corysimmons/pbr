"""Search the public PBR catalog. Python 3.9+. Pillow is optional for sheets."""
import argparse, json, math, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path

BASE = "https://pbr.corysimmons.com"
def fetch(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent":"PBR-catalog/1.0"}),timeout=30) as r:
                return r.read()
        except OSError:
            if attempt==2: raise
            time.sleep(attempt+1)

def font(size):
    from PIL import ImageFont
    for path in ("DejaVuSans.ttf","arial.ttf","/System/Library/Fonts/Helvetica.ttc"):
        try: return ImageFont.truetype(path,size)
        except OSError: pass
    return ImageFont.load_default()

def sheet(items, path, site=None):
    from PIL import Image, ImageDraw
    cols=min(4,len(items))
    out=Image.new("RGB",(cols*248+16, math.ceil(len(items)/cols)*294+16),"#141719")
    draw=ImageDraw.Draw(out)
    title,sub=font(16),font(14)
    def thumb(m):
        src=Path(site)/"maps"/m["id"]/"tile.webp" if site else BytesIO(fetch(m["thumbnail"]))
        return Image.open(src).convert("RGB").resize((232,232),Image.Resampling.LANCZOS)
    with ThreadPoolExecutor(max_workers=5) as pool:
        for i,img in enumerate(pool.map(thumb,items)):
            x,y=16+i%cols*248,16+i//cols*294
            out.paste(img,(x,y))
            label=items[i]["name"]
            draw.text((x,y+238),label,fill="white",font=title if draw.textlength(label,font=title)<232 else font(13))
            draw.text((x,y+260),items[i]["id"]+"   /   "+str(items[i]["tileMeters"])+" m",font=sub,fill="#ffb45e")
    out.save(path,format="JPEG" if isinstance(path,BytesIO) else None,quality=91)

synonyms=dict(armour="armor",gun="weapons",weapon="weapons",wall="walls",floor="floors",vehicle="vehicles",
    ship="spacecraft",spaceship="spacecraft",bunker="bunkers",scifi="sci-fi",grey="gray",shiny="glossy",
    wooden="wood",painted="paint",cloth="fabric",rusted="rust",rusty="rust",aged="worn",damaged="weathered")
def words(s):
    return {synonyms.get(t,t) for t in re.findall(r"[a-z0-9]+",s.lower().replace("sci-fi","scifi"))}

def rgb(s): return [int(s[i:i+2],16) for i in (1,3,5)]
def rank(m,q,like):
    name=words(m["name"])|{m["id"]}
    terms=words(" ".join(m["tags"]+m["keywords"]+m["colors"]+[m["kind"]]))
    score=sum(6 if w in name else 4 if w in terms else 3 if w in m["uses"] else 0 for w in words(q))
    if q and q.lower() in (m["id"],"tat_"+m["id"],m["name"].lower()): score+=100
    if like:
        a,b=set(m["tags"]),set(like["tags"])
        score+=4*(m["kind"]==like["kind"])+5*len(a&b)/max(len(a|b),1)
        score-=math.dist(rgb(m["color"]),rgb(like["color"]))/55
        score-=2*sum(abs(m[k]-like[k]) for k in ("roughness","metallic"))
    return score

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("query",nargs="*",help="words to rank, e.g. worn blue painted armor")
    for flag in ("id","kind","tag","color","use","like","sheet","catalog","project"):
        p.add_argument("--"+flag)
    p.add_argument("--base",default=BASE)
    p.add_argument("--min-m",type=float,default=0)
    p.add_argument("--max-m",type=float,default=math.inf)
    p.add_argument("--limit",type=int,default=12)
    p.add_argument("--json",action="store_true")
    args=p.parse_args()
    if args.limit<1: p.error("limit must be positive")
    data=json.loads(Path(args.catalog).read_bytes() if args.catalog else fetch(args.base.rstrip("/")+"/api/v1/catalog.json"))
    materials=data["materials"]
    q=" ".join(args.query)
    like=None
    if args.like:
        like=next((m for m in materials if args.like.lower() in (m["id"],"tat_"+m["id"],m["name"].lower())),None)
        if not like: p.error("Unknown reference material")
    rows=[]
    for m in materials:
        if args.id and args.id.removeprefix("tat_")!=m["id"] or args.kind and args.kind!=m["kind"]: continue
        if args.tag and args.tag not in m["tags"] or args.color and args.color not in m["colors"]: continue
        if args.use and args.use not in m["uses"] or not args.min_m<=m["tileMeters"]<=args.max_m: continue
        if m is like: continue
        score=rank(m,q,like)
        if not like and q and score<=0: continue
        rows.append((score,m))
    items=[m.copy() for _,m in sorted(rows,key=lambda pair:-pair[0])[:args.limit]]
    if args.project:
        root=Path(args.project)
        ini=(root/"Config"/"DefaultGame.ini").read_text(encoding="utf-8-sig")
        paths=dict(re.findall(r'^\+Finishes=\(Id="tat_([a-z0-9]+)",.*?Material="([^"]+)"',ini,re.M))
    for m in items:
        i=m["id"]
        m.update({k:v.replace("REPLACE",i) for k,v in data["templates"].items()})
        if args.project and i in paths and re.fullmatch("[a-z0-9]+",i):
            fid="tat_"+i
            m.update(finishId=fid,unrealMaterial=paths[i],hasMacrotile=(root/"Saved"/"FinishTiles"/(fid+"_albedo.png")).is_file())
            meta=root/"SourceArt"/"Tatami"/fid/"finish.json"
            if meta.exists():
                m["sourceTileMeters"]=json.loads(meta.read_bytes())["size_m"]
                m["scaleMismatch"]=m["sourceTileMeters"]!=m["tileMeters"]
    if args.sheet and items:
        try: sheet(items,args.sheet)
        except ImportError: p.error("Install Pillow >=9.1 to create contact sheets.")
    if args.json: print(json.dumps(items,indent=2))
    else:
        if not items: print("No matches. Try fewer filters.")
        for m in items:
            print(f"{m['id']}  {m['name']}  {m['kind']}  {m['tileMeters']} m  {m['color']}\n  {m['viewer']}\n  {m['details']}")
            if m.get("unrealMaterial"): print(" ",m["unrealMaterial"],"(check tile size)" if m.get("scaleMismatch") else "")
if __name__=="__main__": main()
