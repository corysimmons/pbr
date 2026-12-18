"""Tileable PBR recipes. All fields are evaluated on a periodic 4096 x 4096 grid."""
import math,random,cv2,torch
import torch.nn.functional as F
import numpy as np
N=4096
device='cuda'
tau=2*math.pi
def unit(x):
    return F.normalize(x,dim=0,eps=1e-6)
def dx(u):
    return (u.roll(-1,-1)-u.roll(1,-1))*.5
def dy(u):
    return (u.roll(-1,-2)-u.roll(1,-2))*.5
def soften(x,r):
    bat=x.ndim==3
    a=x[None] if bat else x[None,None]
    # Periodic separable box filter.
    a=F.avg_pool2d(F.pad(a,(r,r,0,0),'circular'),(1,r*2+1),1)
    a=F.avg_pool2d(F.pad(a,(0,0,r,r),'circular'),(r*2+1,1),1)
    return a[0] if bat else a[0,0]
def sat(x):
    return x.clamp(0,1)
def smooth(a,b,x):
    t=sat((x-a)/(b-a))
    return t*t*(3-2*t)
def color(v):
    return torch.tensor(v,device=device,dtype=torch.float32)[:,None,None]/255.
def mix(a,b,t):
    return a+(b-a)*t
def linear(c):
    return torch.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4)
def srgb(c):
    return torch.where(c<=.0031308,c*12.92,1.055*c.clamp_min(0)**(1/2.4)-.055)
def scratches(seed):
    rng=np.random.default_rng(seed)
    plane=np.zeros((N,N),dtype=np.uint8)
    for j in range(1100):
        px,py=rng.integers(N,size=2)
        theta=rng.normal(-.48,.23) if j%3 else rng.uniform(-3.14,3.14)
        L=min(450,6+rng.lognormal(3.55,.94))
        ct,st=np.cos(theta),np.sin(theta)
        for i in range(1+int(rng.random()<.08)*rng.integers(2,9)):
            start=rng.uniform(0,.25)*L
            stop=rng.uniform(.7,1)*L
            phase=rng.normal(0,4) if i else 0
            width=rng.choice([1,1,1,1,1,2,2,3,4])
            gray=int(rng.uniform(55,242))
            def point(t,s):
                h=phase+np.sin(t/L*2.6)*L*.003*s
                return (int(px+ct*t-st*h),int(py+st*t+ct*h))
            p=np.array([point(t,1) for t in np.linspace(start,stop,5)],dtype=np.int32)
            for ox in [0]+([N] if p[:,0].min()<5 else [-N] if p[:,0].max()>N-5 else []):
                for oy in [0]+([N] if p[:,1].min()<5 else [-N] if p[:,1].max()>N-5 else []):
                    cv2.polylines(plane,[p+np.array([ox,oy],np.int32)],False,gray,int(width),cv2.LINE_AA)
    return torch.as_tensor(plane,device=device).float()/255

def rgb(s):
    return color(list(bytes.fromhex(s)))
def phase(x):return x.remainder(1)-.5
def wave(x):return (x*tau).sin()
def bell(x,s):return (-((x/s)**2)).exp()
def rect(x,y,a,b,r=.04):
    x=x.abs()-a+r
    y=y.abs()-b+r
    return (x.clamp_min(0)**2+y.clamp_min(0)**2+1e-9).sqrt()+torch.maximum(x,y).clamp_max(0)-r
def circle(x,y):return (x*x+y*y+1e-7).sqrt()
def noise(f,u=None,v=None,g=None):
    if u is None:u=X
    if v is None:v=Y
    g=g or f
    field=torch.randn((1,1,g,f),device=device)
    field=F.pad(field,(2,2,2,2),'circular')
    pts=torch.stack(((u.remainder(1)*f+2)*(2/(f+4))-1,(v.remainder(1)*g+2)*(2/(g+4))-1),-1)
    return F.grid_sample(field,pts[None],mode='bicubic',align_corners=False)[0,0]
def fb(f,layers,decay=.7,u=None,v=None,g=None):
    return sum(decay**j*noise(f<<j,u,v,(g or f)<<j) for j in range(layers))
def cells(f,u,v,g=None):
    g=g or f
    centers=torch.rand((g,f,3),device=device)
    u,v=u*f,v*g
    cx,cy=u.floor().long(),v.floor().long()
    u,v=u-cx,v-cy
    a=torch.full_like(u,10)
    b=a
    tint=torch.zeros_like(u)
    for ox in (-1,0,1):
        for oy in (-1,0,1):
            loc=centers[(cy+oy)%g,(cx+ox)%f]
            d=(u-ox-loc[...,0]*.86-.07)**2+(v-oy-loc[...,1]*.86-.07)**2
            tint=torch.where(d<a,loc[...,2],tint)
            b=torch.minimum(b,torch.maximum(a,d))
            a=torch.minimum(a,d)
    return a.sqrt(),b.sqrt()-a.sqrt(),tint
def twist(f,amp):
    return X+fb(f,6,.53)*amp,Y+fb(f,6,.53)*amp
def raised(d,b=.025):return smooth(b,-b,d)

def machinery(form,record,u,v):
    # Signed distances for structural elements. Positive relief lifts them above the substrate.
    style=record['kind']
    k=record['id']
    f=R.choice([3,4,5,6])
    g=R.choice([3,4,5,7])
    if R.random()<.35:u,v=v,u
    x,y=phase(u*f),phase(v*g)
    w=R.randint(1,4)
    inset=0.
    trim=0.
    band=0.
    if form in ('hatch','patch','rivets','girders','electronics','circuit'):
        if form in ('hatch','patch','girders'):
            f=R.choice([2,3,4]) if form!='patch' else R.choice([4,5,6])
            g=R.choice([2,3,4,5])
            x,y=phase(u*f+(v*g).floor().remainder(2)*(.5 if g%2==0 and form=='patch' else 0)),phase(v*g)
        ax,ay=x.abs(),y.abs()
        bevel=R.uniform(.022,.134)
        d=rect(x,y,.491,.491,bevel)
        h=raised(d,.012)*.39+bell(d+.012,.006)*.05
        inner=rect(x,y,.405,.386,bevel*.83)
        lines=bell(inner,.0065)
        fast=circle(ax-.414,ay-.417)
        if form=='rivets':
            fast=circle(phase(u*f*4)*.25,ay-.433)
            h+=.23*raised(fast-.043,.009)+.12*bell(fast,.036)
            h-=.105*bell(fast-.052,.008)
            trim=raised(fast-.048)
            if w>2:h-=.14*bell(ax-.454,.007)
        elif form=='girders':
            rail=torch.minimum((ax-.315).abs()-.042,(ay-.33).abs()-.058)
            cross=(ax-ay).abs()-.049
            beam=torch.minimum(rail,cross)
            h+=.43*raised(beam)+.21*raised(beam+.02)-.24*raised(inner)
            h-=.13*bell(beam-.026,.012)
            trim=raised(beam+.032)
            inset=raised(inner)*.6
        elif form in ('electronics','circuit'):
            tr=phase(u*f*13).abs()
            seg=phase(v*g*11).abs()
            chip=rect(x+.065,y-.07,.248,.194,.025)
            board=rect(x-.30,y+.1,.092,.299)
            leads=raised(tr-.18)*raised(ax-.3)*raised((ay-.19).abs()-.073)
            leads+=raised(seg-.16)*raised(ay-.24)*raised((ax-.261).abs()-.05)
            trim=sat(leads+raised(phase(v*g*23).abs()-.12)*raised(ax-.4)*raised(ay-.4)*.41)
            h+=.12*trim+.58*raised(chip,.015)+.48*raised(board,.014)
            h+=.12*raised(rect(x+.065,y-.07,.191,.143))-.17*bell(board,.01)
            h+=.23*raised(rect(phase(u*f*6),y+.359,.34,.054),.014)
            inset=raised(chip)*.9
            band=raised(circle(x+.236,y-.166)-.027,.006)
        elif form=='hatch':
            h+=.27*raised(inner,.016)-.26*lines
            vent=rect(x,y-.085,.298,.18,.028)
            if w%2:
                h-=.28*raised(vent)
                h+=.2*raised(vent)*raised(phase(v*g*19).abs()-.28,.065)
            else:
                seal=circle(x,y)-.248
                h+=.17*raised(seal)-.29*bell(seal,.012)-.12*bell(seal+.033,.01)
                trim=bell(seal-.024,.014)
            band=raised(rect(x,y+.277,.295,.026,.009),.008)*raised(phase((u*f+v*g)*10).abs()-.26,.04)
        else:
            cx=(u*f).floor().remainder(2 if f%2==0 else f)
            cy=(v*g).floor().remainder(2 if g%2==0 else g)
            var=((cx*17.7+cy*49.57+w).sin()*.5+.5)
            lip=rect(x,y,.336,.299,.041)
            h+=raised(inner)*.11-.145*lines+.21*raised(lip)*(var-.3)
            vent=raised(rect(x,y-.027,.255,.163))
            h-=.20*vent*raised(phase((u*f if w%2 else v*g)*11).abs()-.24,.065)*(var>.48)
            inset=var*.42
            trim=raised(rect(x-.04,y+.346,.189,.023,.013),.005)
            band=raised(rect(x+.255,y+.337,.068,.028,.012),.006)*(var>.41)
        if form!='rivets':
            h+=.16*raised(fast-.029,.006)-.20*bell(fast-.035,.006)-.105*raised(fast-.013,.004)
            trim=trim+raised(fast-.03,.006)
    elif form in ('rib','gasket','weld','pipes'):
        f=R.choice([5,6,8,9,12,14,16])
        x=phase(u*f);ax=x.abs()
        if form=='pipes':
            f=R.choice([6,8,11,14]); x=phase(u*f);ax=x.abs()
            p=(1-(x/.449)**2).clamp_min(0).sqrt()
            banding=phase(v*R.choice([2,3,4])+.04*wave(u*f)).abs()
            trim=raised(banding-.07,.009)
            h=p*.83+trim*.17-.09*bell(banding-.049,.006)
            h+=.018*wave(v*109)*trim+.06*bell(ax-.41,.025)
            inset=raised(p-.19)
            if 'loom' in k or 'ferrule' in k:h+=.035*wave(68*v+f*u)
        elif form=='weld':
            f=R.choice([2,3,4])
            seam=phase(u*f+.002*noise(2,g=40)).abs()
            ripple=wave(v*R.randint(140,220)-3.8*seam**.55)
            h=bell(seam,.026)*(.6+.058*ripple)-.15*bell(seam-.031,.006)+.025*noise(27,g=720)
            trim=bell(seam,.054)
            inset=bell(seam-.054,.031)*.6
        else:
            width=R.uniform(.19,.35)
            h=.59*raised(ax-width,R.uniform(.03,.135))+.13*bell(ax-width,.061)
            if form=='gasket' or 'spline' in k:h-=.2*bell(ax-.125,.036)
            if 'rollup' in k or 'ribbed' in k:h+=.09*wave(u*f*3)
            if 'rail' in k or 'ribbed' in k:h-=.2*bell(y.abs()-.484,.022)
            trim=bell(ax-width,.037)
    elif form=='hex':
        f=R.choice([5,7,9,12,16]);g=round(f/.866/2)*2
        x=phase(u*f+(v*g).floor()*.5)
        y=phase(v*g)*.866
        d=torch.maximum(x.abs(),.5*x.abs()+.866*y.abs())
        d=torch.minimum(d,torch.maximum(.5-x.abs(),.5*(.5-x.abs())+.866*(.866-y.abs())))
        h=.64*raised(d-.461,.029)-.09*bell(d-.427,.015)
        if w>2:h+=.12*raised(d-.31,.036)
        trim=bell(d-.43,.024)
        inset=raised(.46-d,.025)
    elif form in ('stud','grille','tread','tire'):
        f=R.choice([10,14,16,20,24,30]);g=f if form!='tire' else 12
        x,y=phase(u*f+.5*(v*g).floor()),phase(v*g)
        if form=='grille':
            d=circle(x,y)-.366 if w%2 else rect(x,y,.348,.341,.12)
            h=.81*raised(-d,.045)+.057*bell(d-.051,.033)
            inset=raised(d,.026)
            trim=bell(d-.047,.06)
        elif form=='tire':
            x=phase(u*6);y=phase(v*g-.68*x.abs())
            tread=rect(x,y,.417,.32,.08)
            h=.76*raised(tread,.046)-.29*bell(x,.05)-.16*bell(y,.026)
            h+=.021*wave(u*133)*raised(tread)
        elif form=='stud':
            dist=circle(x,y)
            h=.57*raised(dist-.321,.06)+.085*bell(dist,.21)
            if w>=3:h-=.14*bell(dist-.21,.023)
        else:
            x,y=phase(u*f),phase(v*f)
            alt=((u*f).floor()+(v*f).floor()).remainder(2)*2-1
            d=rect((x-alt*y)*.7071,(y+alt*x)*.7071,.485,.136,.125)
            h=.55*raised(d,.06)+.11*bell(d+.108,.105)
            trim=raised(d+.025,.05)
    elif form=='blade':
        x,y=phase(u*f),phase(v*f)
        r=circle(x,y);a=torch.atan2(y,x)/tau
        shroud=bell(r-.391,.018)+bell(r-.323,.016)+bell(r-.127,.014)
        fan=wave(a*R.randint(8,19)+r*1.5)
        h=.31*raised(.391-r)+.32*shroud+raised(r-.12)*.55+.14*fan*raised(r-.33)*raised(.13-r)
        trim=shroud+bell(r,.089)
        inset=raised(r-.323)*raised(.126-r)
    else: h=0.
    return h,trim,inset,band

def industrial(r):
    form=r['form'];kind=r['kind'];k=r['id']
    paint=kind=='paint'
    base,accent=rgb(r['base']),rgb(r['accent'])
    hard=form not in ('paint','flaking','brush','foil','hammer','cast','oxidized')
    if hard:plate,trim,inset,band=machinery(form,r,X,Y)
    else:plate=trim=inset=band=0.
    grain=torch.randn((N,N),device=device)
    fine=fb(373,4,.69);grit=fb(85,5,.71)
    scale=fb(R.randint(13,36),6,.67)
    u,v=twist(9,.008)
    broad=fb(R.randint(3,9),8,.7,u,v)
    wear=fb(27,7,.72,u,v)
    oily=smooth(.68,2.17,fb(7,7,.6,u,v)+.48*noise(84,g=8))
    cuts=smooth(2.14,3.6,fine+.36*grit+.43*wear+.44*grain)
    scratch=scratches(r['seed'])*smooth(-1.45,.47,wear+.28*grain)
    if form=='hammer':
        dist,gap,t=cells(R.randint(19,38),u,v)
        plate=.43*dist+.12*soften(t,5)-.06*bell(gap,.054)+.065*grit
    elif form=='foil':
        _,gap,t=cells(R.randint(8,23),u,v,R.randint(13,37))
        plate=.21*bell(gap,.072)+.16*fb(17,5,.56,u,v,56)+.05*soften(t,4)
    elif form=='brush':
        stripe=noise(3,g=2147)+.55*noise(9,g=530)
        if R.random()<.5:stripe=stripe.transpose(0,1)
        plate=.018*stripe+.013*scale
        fine+=.5*stripe
    elif form=='cast':
        plate=.065*scale+.025*grit
    if isinstance(plate,float):plate=torch.zeros_like(grain)
    edge=soften(plate,8)-plate
    stress=sat(-edge*4)
    cavity=sat(edge*3)
    fade=(.04*broad+.015*scale+.009*grain+.012*fine)
    if form=='oxidized':fade+=.038*wear
    if kind in ('polymer','rubber'):
        c=base+.4*fade+.067*stress+.124*scratch+.113*(plate-.4)-.094*cavity
        if form=='circuit':
            c=base*.65+.28*accent+.34*trim-.075*inset+.091*(plate-.36)+.042*grit
        c=mix(c,accent,.26*oily)
        h=plate+.009*grit+.008*fine+.0028*grain-.022*scratch-.028*cuts
        rough=r['rough']+.036*grit+.037*fine-.113*oily
        return c,h,rough,torch.zeros_like(h),.65
    if form in ('electronics','circuit','patch','hatch','girders','blade','pipes','grille','hex'):
        base=base*(1-.50*inset)
    c=base+fade+.056*stress
    if form=='weld':c=mix(c,color([124,98,68])+.028*scale,trim*.43)
    if form in ('patch','hatch','girders','electronics','rivets') and R.random()>.35:
        c=mix(c,accent+.035*fine,trim*.78)
    if form in ('patch','hatch','electronics','circuit'):
        c=mix(c,color([224,154,61])+.028*fine,band)
    iron=color([165,171,178])+.032*grit+.017*grain+.015*noise(37,g=1733)
    iron=iron*.93+.07*accent
    if paint:
        # Fractures use a warped periodic Voronoi distance field. Chipping spreads along them.
        _,big,scales=cells(R.randint(8,19),u,v)
        _,small,_=cells(R.randint(28,58),u+.001*scale,v)
        stress=stress*1.2+bell(big,.051)*smooth(-1.05,.69,wear+.39*broad)
        stress+=.52*bell(small,.084)*smooth(-.3,1.3,wear+broad)
        crack=bell(big,.006)*smooth(-1.0,.4,broad)
        crack=torch.maximum(crack,bell(small,.014)*smooth(.23,1.28,wear+.2*grit))
        if hard:crack*=.63
        loss=.66*broad+.15*wear+.061*grit+.043*fine+.017*grain+stress*1.57+.66*cuts+.75*scratch
        thresh=.74 if k=='cryogen' else R.uniform(.58,1.52)+(.57 if hard else .0)
        if form=='flaking':
            loss=.53*loss+.3*stress+.26*broad+1.02*(scales-.5)+.15*wear
            crack=torch.maximum(crack,bell(big,.009)*smooth(-.93,.27,wear))
        if k.startswith(('wreck','charring','mortar','primrose')):thresh-=.42
        intact=1-smooth(thresh,thresh+.12,loss)
        paintMask=intact*(1-.92*crack)
        metal=smooth(thresh+.21,thresh+.43,loss+.074*grit)
        lip=sat(soften(1-intact,5)*1.86)*intact
        flakes=sat(soften(1-intact,17)*1.53)*intact
        if k.startswith(('warpaint','canopy','glacier','sandplate')):
            cam=smooth(.1,.26,fb(6,5,.49,u,v))
            c=mix(c,accent+.025*scale,cam*.86)
        c+=.041*lip+.069*scratch
        primer=color([44,49,52])+.025*scale+.018*fine+.018*grain
        c=mix(mix(primer,iron,metal),c,paintMask)
        metal=metal*(1-paintMask)
        h=plate+.018*scale+.011*grit-.029*scratch-.041*crack
        h+=paintMask*(.081+.0037*fine)+.025*(1-metal)+.052*lip+.066*flakes
        if form=='flaking':
            h+=.054*paintMask+(.041+.113*smooth(-.47,.8,wear))*flakes+.026*lip
            c+=.023*lip+.014*scales
        h-=cuts*(.042-.031*paintMask)
        exposure=1-paintMask
    else:
        c+=.036*grit+.1*scratch
        metal=sat(.94-.62*cavity+.13*fine-.062*wear)
        if form in ('electronics','blade','pipes','hex','grille'):metal*=1-.75*inset
        h=plate+.018*grit-.042*scratch-.049*cuts+.01*broad
        exposure=smooth(R.uniform(.28,.92) if form=='oxidized' else R.uniform(.95,1.75),2.1,broad+.18*wear+.4*cavity)
    rust=smooth(.12,1.07,fb(22,7,.69,u,v)+.23*fine+.36*wear+.28*stress)*exposure
    powder=smooth(.54,1.79,wear+.4*grit+.35*fine-.13*broad)*exposure
    oxide=mix(color([62,32,22]),color([185,99,48]),sat(.46+.20*fine+.10*scale+.06*grain))
    if k=='oxidant' or 'bronze' in k or 'copper' in k:
        oxide=mix(color([30,74,65]),color([90,182,152]),sat(.57+.16*scale+.16*grit))
        if k=='oxidant':
            c=color([185,105,63])+.026*fine+.04*wear
            rust=smooth(-.87,.58,broad+.47*wear+.24*fine)
    if k.startswith(('charring','carbonbath','mortar')):oxide*=.37
    c=mix(c,oxide,rust)
    c=mix(c,color([179,180,166])+.035*fine,.61*powder*(1-rust))
    c=c*(1-.29*oily-.26*cavity)+.007*grain-.032*cuts
    if hard:
        # Recessed surfaces retain dark factory coatings. Raised trim loses paint first.
        c=c*(.63+.52*sat(plate*1.45))+.12*sat(stress)*.65-.089*cavity
        if form in ('girders','patch','hatch','rivets','electronics','blade','tread','pipes','hex','grille'):
            c=mix(c,iron+.024*fine,trim.clamp(0,1)*.52)
        if form in ('hatch','patch','blade','electronics','rivets','girders'):
            c+=.105*(plate-.41)
    h+=.006*grain+.005*fine+.024*rust
    metal*=sat(1-rust-.74*powder)
    rough=r['rough']+.044*fine+.034*scale+.021*grain-.16*oily+.18*rust-.12*metal-.062*scratch
    return c,h,rough,metal,.42 if hard else .71

def natural(r):
    k,form,kind=r['id'],r['form'],r['kind']
    base,accent=rgb(r['base']),rgb(r['accent'])
    u,v=twist(6,.012)
    grit=fb(90,6,.76)
    fine=fb(479,4,.65)
    grain=torch.randn_like(grit)
    high=fb(19,7,.65,u,v)
    mass=fb(R.randint(3,9),8,.71,u,v)
    var=fb(R.randint(11,24),7,.72,u,v)
    s=R.uniform(.59,1.21)
    hue=smooth(-.37,1.86,mass+.52*var+.29*grit)
    c=mix(base,accent,hue*.73)+.032*mass+.028*var+.021*grit
    wet=smooth(.47,1.96,high+.26*grit+.11*var)
    pit=smooth(2.06,3.35,fine+.5*grain+.22*grit+.14*high)
    rough=r['rough']+.045*grit+.048*fine-.15*wet
    h=.024*high+.009*fine+.026*grit-.09*pit
    if kind=='concrete':
        c+=.019*noise(133,g=12)
        p,ag,t=cells(R.randint(132,269),X+.00046*fine,Y+.00038*grit)
        flecks=smooth(.012,.16,ag)*smooth(.24,.77,t+.18*fine)
        c+=(t-.46)*flecks*(.31 if form=='aggregate' else .13)
        h+=.019*flecks
        if form=='poured':
            x,y=phase(X*R.choice([2,3,4])),phase(Y*R.choice([2,4,5]))
            hole=circle(x.abs()-.34,y.abs()-.37)
            seam=torch.maximum(x.abs(),y.abs())+.0014*grit
            joint=smooth(.487,.5,seam)
            cut=raised(hole-.029,.004)
            h-=.093*joint+.226*cut
            h+=.014*noise(499,g=5)+.034*bell(hole-.032,.006)
            c-=.053*joint+.092*cut
        if form!='crater':
            _,gap,t=cells(R.choice([3,5,7,11]),u,v)
            crack=bell(gap,.004)*smooth(-.35,1.37,high+.36*grit)
            c-=.13*crack
            h-=.134*crack
    if form in ('sand','track','lichen','leaves','gravel','granite','crater'):
        h+=s*(.098*mass+.061*var+.046*high+.023*fine)
        if form=='crater':
            d,b,t=cells(R.randint(7,24),u,v)
            rad=.074+.201*t
            bowl=sat(1-(d/rad)**2)*smooth(.07,.39,b)*smooth(.23,.42,t)
            rim=bell(d-rad,.023)*smooth(.03,.31,b)*smooth(.23,.44,t)
            h+=.147*rim-.47*bowl
            c+=.049*rim-.082*bowl
        if form in ('sand','track'):
            dunes=wave(v*R.randint(12,37)+.145*high+.08*mass)
            h+=.08*dunes
            c+=.021*dunes
            if form=='track':
                tire=phase(X*2+.06*wave(Y))
                tread=rect(tire,phase(Y*19-.72*tire.abs()),.272,.281)
                h-=.186*raised(tread+.049*grit,.08)
                c-=.044*raised(tread,.06)
        if form in ('gravel','track','sand','lichen','leaves'):
            for i in range(3 if form=='gravel' else 2):
                freq=R.randint(13,26)*(3**i) if form=='gravel' else R.randint(35,65)*(3**i)
                d,gap,t=cells(freq,X+.14/freq*high,Y+.11/freq*var)
                cover=smooth(.01,.106,gap)*smooth(.22,.38,t+.18*mass)
                rock=cover*sat(1-(d/(.15+.282*t))**3)
                c=mix(c,base*(.49+t)+.038*grit+.033*fine,rock)
                h+=rock*(.42 if form=='gravel' else .125)/(1+i*1.7)
        if form in ('lichen','leaves'):
            sprout=smooth(.08,1.45,var+.36*grit+.22*fine)
            c=mix(c,mix(color([54,65,31]),color([140,135,68]),sat(.46+.21*grit+.14*fine)),sprout*.89)
            h+=.131*sprout+.018*fine
            fibers=noise(944,u,v,56)
            c+=.031*fibers
            h+=.018*fibers
            if form=='leaves':
                p,g,t=cells(64,X+.0006*var,Y+.00048*high,23)
                leaf=smooth(.001,.157,g)*smooth(.65,.78,t)*smooth(.53,.28,p)
                c=mix(c,color([147,96,43])+.035*grit,leaf)
                h+=.106*leaf
    elif form in ('ice','mud','lava','ore'):
        d,gap,t=cells(R.randint(5,18),u+.0023*high,v+.0027*var)
        _,more,w=cells(R.randint(24,68),u,v)
        wide=bell(gap,R.uniform(.022,.064))
        network=sat(wide+.64*bell(more,.048)*smooth(-.5,1.,mass))
        h+=.17*mass+.069*high+.043*grit-.32*network
        if form=='ice':
            frost=sat(network+bell(more,.022)+.12*grain)
            c=mix(c,color([154,181,200])+.031*grit,.53)
            c=mix(c,color([224,234,238]),frost*.91)
            rough-=.15
            h*=.55
        elif form=='lava':
            c=mix(c*.51,color([42,36,35])+.035*grit,.65)
            hot=network*smooth(-.6,1.06,high+.22*grit)
            c=mix(c,mix(color([180,39,12]),color([255,149,34]),wide),hot)
            h+=.13*sat(1-2*d)+.059*grit
        elif form=='ore':
            vein=sat(bell(high+.37*mass,.185)+.55*wide+.06*fine)
            veinC=color([193,162,102]) if k.startswith('lode') else color([174,185,184])
            c=mix(c,veinC+.058*grit,vein*.77)
            h+=.072*vein+.048*grit
        else:
            c+=.044*soften(t,2)-.123*network
            h+=.074*soften(t,2)-.17*wide
    elif form=='strata':
        direction=v+.021*high+.024*wave(u*2)
        bands=fb(3,5,.67,u,direction,R.randint(14,36))
        step=(bands*3).round()*.333
        c+=.049*bands+.018*step
        h+=.147*bands+.055*soften(step,2)+.08*high+.033*grit
    h+=.007*grain
    c+=.021*fine+.012*grain-.094*pit
    return c,h,rough,torch.zeros_like(h),.54 if kind=='concrete' else .37

def organic(r):
    kind,form,k=r['kind'],r['form'],r['id']
    base,accent=rgb(r['base']),rgb(r['accent'])
    u,v=twist(6,.004)
    grain=torch.randn((N,N),device=device)
    fine=fb(454,4,.71)
    micro=fb(109,5,.69)
    broad=fb(5,8,.7,u,v)
    stain=smooth(.34,2.24,broad+.41*micro+.25*fine)
    rough=r['rough']+.044*micro+.027*fine-.136*stain
    h=.014*fine+.008*grain+.031*micro+.048*broad
    c=mix(base,accent,stain*.51)+.028*broad+.024*micro+.012*grain
    if kind=='wood':
        f=R.choice([3,4,6,7])
        seam=0.
        if form=='board':
            y=phase(Y*f)
            seam=smooth(.476,.505,y.abs()+.0037*fine)
            x=phase(X*2)
            nail=bell(circle(x.abs()-.41,y.abs()-.31),.019)
            seam=torch.maximum(seam,nail)
            c+=noise(2,g=f)*.041
            c-=.17*seam
            h-=.48*seam
        grainV=v+.016*noise(5,u,v,8)+.006*noise(4,u,v,25)
        if form=='endgrain':
            x,y=phase(X*f),phase(Y*f)
            seam=smooth(.484,.502,torch.maximum(x.abs(),y.abs())+.003*micro)
            radius=circle(x+.11*noise(f),y+.11*noise(f))
            growth=radius*R.randint(15,26)+.13*micro
            h-=.258*seam
            c-=.114*seam
            c+=.044*noise(f,g=f)
        elif form=='osb':
            _,gap,t=cells(22,u,v,142)
            growth=(v+.018*noise(7))*175
            c+=.16*(t-.5)
            h-=.055*bell(gap,.049)
        else:
            p=phase(X*2+.11*noise(2))
            q=phase(Y*4)
            knot=bell(circle(p*1.85,q),.23)
            grainV+=.035*knot
            growth=grainV*R.randint(49,114)+.17*micro
            h-=.082*knot
            c-=.082*knot
        pores=fb(9,4,.65,u,grainV,391)
        ring=(.5+.5*wave(growth))**3
        streak=noise(7,u,grainV,139)
        if form=='endgrain':c+=.008*pores-.114*ring+.024*wave(growth*3)
        else:c+=.043*streak+.031*pores-.089*ring+.037*wave(growth*3)
        h+=.024*pores+.019*streak-.045*ring
        rough+=ring*.115
    elif form in ('canvas','ripstop','mesh','quilt','rope','twill'):
        f=R.choice([80,100,128,144]) if kind=='carbon' else R.choice([108,128,144,192,220])
        warp=u*.13+.87*X;weft=v*.13+.87*Y
        if form=='rope':
            warp=X-.65/16*wave(Y*15)
            weft=Y+.009*wave(X*16)
            c+=.041*wave(X*16+Y*18)
            h+=.176*wave(X*16+Y*18)
        x,y=warp*f,weft*f
        t=(x.floor()+(y.floor() if form!='twill' else -y.floor())).remainder(4 if form=='twill' else 2)<(2 if form=='twill' else 1)
        xx,yy=phase(x),phase(y)
        yarn=torch.where(t,xx,yy)
        fiber=(1-(2*yarn)**2).clamp_min(0).sqrt()
        thread=wave(yarn*5)
        c+=.072*(fiber-.55)+.022*thread
        if kind=='carbon':c+=.075*(t.float()-.5)
        h=.19*fiber+.014*thread+.008*grain+.006*micro+.033*broad
        rough+=.052*t
        if form=='ripstop':
            ridge=bell(phase(warp*16),.068)+bell(phase(weft*16),.068)
            c-=.028*ridge
            h+=.118*ridge
        if form=='mesh':c*=.39+.61*fiber
        if form=='quilt':
            fold=torch.minimum(phase(u*5+v*5).abs(),phase(v*5-u*5).abs())
            h+=.731*smooth(0,.42,fold)
            c-=.074*bell(fold,.026)
        if form=='rope':h+=.245*wave(X*16+Y*18)
    elif form=='chop':
        _,gap,t=cells(35,u,v,149)
        h+=.044*soften(t,1)
        c+=.124*(t-.4)+.022*noise(71,u,v,1181)
    else:
        p,g,t=cells(R.randint(103,214),X+.00078*micro,Y+.0007*fine)
        crease=bell(g,.099)
        h+=.074*(.5-p)-.094*crease+.014*fine
        c-=.036*crease
        if kind=='leather':
            _,g,t=cells(R.randint(9,23),u,v)
            fold=bell(g,.042)*smooth(-.56,1.02,broad)
            h-=.103*fold
            c+=.071*stain-.062*fold+.079*scratches(r['seed'])
        if form=='foam':
            pore=raised(p-.238,.1)*smooth(.17,.39,t)
            h-=.18*pore
            c-=.052*pore
    return c,h,rough,torch.zeros_like(h),.47

@torch.inference_mode()
def render(r):
    global X,Y,R
    R=random.Random(r['seed'])
    torch.manual_seed(r['seed'])
    axis=(torch.arange(N,device=device,dtype=torch.float32)+.5)/N
    Y,X=torch.meshgrid(axis,axis,indexing='ij')
    kind=r['kind']
    if kind in ('concrete','stone'):fields=natural
    elif kind in ('carbon','wood','leather','cloth') or r['form'] in ('pebble','foam','mesh'):fields=organic
    else:fields=industrial
    c,h,rough,metal,strength=fields(r)
    rounded=soften(h,1)*.52+h*.48
    gx,gy=dx(rounded),dy(rounded)
    gain=min(21.,max(2.7,.115/(gx.square().mean()+gy.square().mean()).sqrt().item()))
    n=unit(torch.stack((-gx*gain,gy*gain,torch.ones_like(gx))))
    dent=(soften(h,4)-h).clamp_min(0)*.91+(soften(h,16)-h).clamp_min(0)*.63
    ao=1-dent.clamp(0,.72)
    arm=torch.stack([ao,rough.clamp(.095,.975),sat(metal)])
    heights=sat(.5+strength*(h-h.mean()))
    return c.clamp(.012,.986),n,arm,heights
