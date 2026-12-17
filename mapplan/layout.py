# Original county layout (plan for the new map). World metres: x east, z south, -5120..5120 (same 10.24 km square as now). North is up in the picture.
import math, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
S=2; PX=1600; M=5120.0
def P(x,z): return ((x+M)/(2*M)*PX*S, (z+M)/(2*M)*PX*S)
def cr(pts, n=24, closed=False):
    """Catmull-Rom through control points"""
    p=pts[:] 
    if closed: p=[p[-1]]+p+[p[0],p[1]]
    else: p=[p[0]]+p+[p[-1]]
    out=[]
    for i in range(1,len(p)-2):
        p0,p1,p2,p3=p[i-1],p[i],p[i+1],p[i+2]
        for k in range(n):
            t=k/n;t2=t*t;t3=t2*t
            out.append(tuple(0.5*((2*p1[j])+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3) for j in (0,1)))
    out.append(p[-2] if not closed else p[1])
    return out
# ---------------- land ----------------
COAST=[(-5120,-5120),(5120,-5120),(5120,5120),(4300,4700),(3600,4450),(2900,4600),(2200,4350),(1600,4500),(900,4250),(300,4380),(-300,4150),
 (-700,3900),(-850,3300),(-760,2700),(-980,2150),(-1500,1950),(-2050,2050),(-2350,2500),(-2300,3100),(-2500,3700),(-2900,4150),(-3500,4300),(-3900,3900),
 (-3800,3200),(-4150,2500),(-4500,1600),(-4350,700),(-4600,-200),(-4450,-1100),(-4700,-2000),(-4500,-2900),(-4750,-3800),(-4600,-4500),(-5120,-4700)]
LAKES=[[(-900,-1900),(-300,-2150),(300,-1950),(250,-1600),(-400,-1450),(-1000,-1550)],
       [(3300,-1700),(3700,-1850),(3950,-1600),(3600,-1350),(3250,-1450)]]
ISLAND=[(-3300,4750),(-2800,4650),(-2650,4900),(-3150,5000)]
# ---------------- districts ----------------
DIST={
 'BAYPORT': dict(c=(-1350,1150), note='the city: a ring boulevard, curving avenues, waterfront'),
 'DOCKS': dict(c=(-500,2700), note='port and container yards'),
 'CORAL POINT': dict(c=(1700,4050), note='beach town'),
 'MILLBROOK': dict(c=(-3000,-600), note='farm town'),
 'PINECREST': dict(c=(300,-3250), note='mountain town'),
 'SUNDOWN STRIP': dict(c=(3650,1350), note='desert casino strip'),
 'MOTOR PARK': dict(c=(1200,900), note='race track + airfield'),
}
# city grids: (cx,cz,half-x,half-z,spacing,angle)
# towns: no grids. Each is an organic street net: a ring boulevard, an inner loop, curved avenues out from the middle, and flowing streets across.
TOWNS=[('BAYPORT',-1150,1050,820,560,0,1),('DOCKS',-480,2650,330,600,8,2),('CORAL POINT',1650,3980,520,230,-8,3),('MILLBROOK',-3000,-650,380,280,12,4),
       ('PINECREST',300,-3250,330,200,0,5),('SUNDOWN STRIP',3650,1300,300,700,0,6)]
# ---------------- roads ----------------
# class: H highway (4-6 lanes, sweeping only), A main road (2-4 lanes, sweeping), B country road (2 lanes, flowing), P pass (switchbacks), C city boulevard
R=[]
def road(cls,name,pts,closed=False): R.append(dict(cls=cls,name=name,pts=pts,closed=closed))
road('H','Ring Highway',[(-3900,-3900),(-2600,-4250),(-1200,-4050),(200,-4350),(1200,-4300),(2500,-4550),(3700,-4300),(4500,-3500),(4400,-2300),(4700,-1000),(4500,600),(4700,1900),(4450,3100),(4100,4100),(3000,4250),(1900,4050),(900,3950),
     (200,3850),(-250,3500),(-300,2200),(-500,1800),(-1100,1700),(-1900,1600),(-2700,1750),(-3500,1300),(-3900,400),(-3750,-700),(-4150,-1700),(-4000,-2900)],closed=True)
road('H','Cross-County Freeway',[(-500,1750),(-300,1000),(200,550),(800,250),(1800,300),(2800,700),(3500,900),(4500,600)])
road('H','North Freeway',[(200,3850),(500,2800),(700,1500),(800,250),(700,-900),(450,-1500),(700,-2400),(600,-3100),(900,-3800),(1200,-4300)])
road('H','Bay Bridge',[(-2300,3600),(-1700,3600),(-900,3600),(-250,3500)])
road('A','Coast Road',[(-2300,3600),(-2900,3950),(-3500,4050),(-3800,3400),(-4100,2500),(-3900,1800),(-3500,1300)])
road('A','Lakeshore Drive',[(-1100,-1300),(-300,-1250),(500,-1350),(900,-1800),(700,-2400),(-200,-2500),(-1100,-2350),(-1400,-1800)],closed=True)
road('A','Valley Road',[(-3500,1300),(-3300,700),(-3100,-200),(-2700,-1000),(-2000,-1300),(-1400,-1800)])
road('A','Canyon Road',[(-2000,-1300),(-1500,-500),(-800,0),(-300,1000)])
road('A','Desert Highway 9',[(1800,300),(2300,1300),(2700,2300),(3300,3000),(4450,3100)])
road('A','Strip Boulevard',[(3650,700),(3650,1300),(3650,1950)])
road('A','Mesa Road',[(2800,700),(3150,-400),(3500,-1100),(4100,-1700),(4500,-1600)])
road('A','Sunset Coast Drive',[(900,3900),(1200,3500),(2100,3550),(2900,3700),(3600,3900),(4200,4100)])
road('A','Orchard Road',[(-2700,-1000),(-3100,-1900),(-3300,-2900),(-2700,-3600),(-1500,-3700),(-500,-3300),(200,-3250)])
road('B','Hill Loop',[(-300,1000),(-200,300),(300,-300),(800,250)])
road('B','Ridge Run',[(-800,0),(-1300,-900),(-1100,-1300)])
road('B','Old Mill Road',[(-3100,-200),(-2200,250),(-1600,600),(-1250,600)])
road('B','Vineyard Lane',[(-3300,700),(-2500,900),(-1900,1600)])
road('B','Dry Creek Road',[(1800,300),(2200,-400),(2500,-1300),(3100,-1900),(3300,-1700)])
road('B','Coyote Road',[(2300,1300),(3000,1700),(3650,1950),(4100,2300),(4450,3100)])
road('B','Seaview Road',[(700,1500),(1300,2300),(1300,3000),(1200,3500)])
road('B','Gully Road',[(500,2800),(-100,2500),(-300,2200)])
road('B','Lighthouse Loop',[(-3800,3400),(-3300,3700),(-2900,3950)])
road('B','North Shore Road',[(-3900,-1100),(-3500,-1300),(-3100,-1900)])
road('B','Timber Road',[(700,-2400),(1500,-2700),(2300,-2900),(3100,-2700),(3500,-1850)])
road('P','Summit Pass',[(1500,-2700),(1650,-3050),(1350,-3200),(1700,-3400),(1400,-3600),(1750,-3800),(1500,-4000),(1900,-4150),(2300,-4400),(2500,-4550)])
road('P','Glacier Switchbacks',[(-1500,-3700),(-1700,-4000),(-1350,-4100),(-1650,-4250),(-1200,-4050)])
# ---------------- terrain colours ----------------
N=400;img=np.zeros((N,N,3))
xs=np.linspace(-M,M,N);X,Z=np.meshgrid(xs,xs)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
rng=np.random.default_rng(3);noise=np.array(Image.fromarray((rng.random((40,40))*255).astype(np.uint8)).resize((N,N),Image.BICUBIC))/255.0
green=np.array([86,120,70]);grass=np.array([120,140,80]);desert=np.array([196,170,120]);rock=np.array([130,122,112]);snow=np.array([236,238,240]);farm=np.array([140,150,88])
mount=ss(-2500,-3700,Z)*(1-0.4*ss(3000,4500,X));des=ss(1600,2900,X)*(1-mount)*ss(-2200,-1200,Z)
base=green[None,None,:]*(1-noise[...,None]*0.3)+grass*noise[...,None]*0.3
base=base*(1-des[...,None])+desert*des[...,None]
fm=ss(-3600,-2400,X)*(1-ss(-2000,-1200,X))*ss(-2400,-1800,Z)*(1-ss(800,1400,Z))*(1-mount)
base=base*(1-0.6*fm[...,None])+farm*0.6*fm[...,None]
base=base*(1-mount[...,None])+(rock*(1-ss(-3900,-4400,Z)[...,None])+snow*ss(-3900,-4400,Z)[...,None])*mount[...,None]
ter=Image.fromarray(np.clip(base,0,255).astype(np.uint8)).resize((PX*S,PX*S),Image.BICUBIC)
im=Image.new('RGB',(PX*S,PX*S),(38,92,140))
mask=Image.new('L',(PX*S,PX*S),0);md=ImageDraw.Draw(mask);md.polygon([P(*p) for p in cr(COAST,12,True)],fill=255)
im.paste(ter,(0,0),mask)
d=ImageDraw.Draw(im)
# shallow water ring
for L in LAKES: d.polygon([P(*p) for p in cr(L,12,True)],fill=(52,112,160))
d.polygon([P(*p) for p in cr(ISLAND,12,True)],fill=(110,135,80))
# towns: an organic blob of blocks and flowing streets
TOWN_STREETS=[]
for (nm,cx,cz,rx,rz,ang,seed) in TOWNS:
    rr=np.random.default_rng(seed);a=math.radians(ang);ca,sa=math.cos(a),math.sin(a);ph=rr.random()*6.28
    Wm=lambda u,v:(cx+u*ca-v*sa,cz+u*sa+v*ca)
    E=lambda t,k:Wm(math.cos(t)*rx*k*(1+0.06*math.sin(2*t+ph)),math.sin(t)*rz*k*(1+0.06*math.sin(2*t+ph)))  # a point on the town's shape at angle t, scale k
    d.polygon([P(*p) for p in cr([E(t,1.0) for t in np.linspace(0,2*math.pi,16,endpoint=False)],12,True)],fill=(150,146,140))
    TOWN_STREETS.append(dict(cls='C',name=nm+' ring boulevard',pts=[E(t,0.8) for t in np.linspace(0,2*math.pi,16,endpoint=False)],closed=True))
    TOWN_STREETS.append(dict(cls='C',name=nm+' inner loop',pts=[E(t,0.38) for t in np.linspace(0,2*math.pi,12,endpoint=False)],closed=True))
    n=6 if nm=='BAYPORT' else 4;t0=rr.random()*6.28
    for k in range(n):   # curved avenues from the inner loop out to the ring, all swept the same way (a pinwheel)
        t=t0+2*math.pi*k/n
        TOWN_STREETS.append(dict(cls='C',name=nm+' avenue',pts=[E(t,0.38),E(t+0.12,0.52),E(t+0.24,0.66),E(t+0.32,0.8)],closed=False))
    if nm=='BAYPORT':   # and a middle ring between them
        TOWN_STREETS.append(dict(cls='C',name=nm+' middle ring',pts=[E(t,0.6) for t in np.linspace(0,2*math.pi,14,endpoint=False)],closed=True))
for r in TOWN_STREETS:
    pts=[P(*p) for p in cr(r['pts'],24,r['closed'])];d.line(pts,fill=(70,70,70),width=7*S,joint='curve');d.line(pts,fill=(236,236,236),width=4*S,joint='curve')
R.extend(TOWN_STREETS)
json.dump(dict(coast=COAST,lakes=LAKES,dist=DIST,towns=TOWNS,roads=R),open('mapplan/layout_v2.json','w'),indent=0)
# motor park oval
cx,cz=1200,900;d.ellipse([P(cx-420,cz-200),P(cx+420,cz+200)],outline=(240,240,240),width=4*S);d.rectangle([P(cx-600,cz+330),P(cx+600,cz+400)],fill=(170,170,170))
# roads
STY={'H':((40,40,40),11,(255,196,60),6),'A':((40,40,40),7,(250,250,250),4),'B':((40,40,40),5,(235,230,215),3),'P':((40,40,40),5,(255,120,90),3)}
for cls in ['B','P','A','H']:
    for r in R:
        if r['cls']!=cls: continue
        pts=[P(*p) for p in cr(r['pts'],24,r['closed'])]
        o,ow,c,cw=STY[cls];d.line(pts,fill=o,width=ow*S,joint='curve');d.line(pts,fill=c,width=cw*S,joint='curve')
im=im.resize((PX,PX),Image.LANCZOS);big=Image.new('RGB',(PX+460,PX),(20,24,30));big.paste(im,(0,0));im=big;d=ImageDraw.Draw(im)
fb=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',22);fs=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15)
def Q(x,z): return ((x+M)/(2*M)*PX,(z+M)/(2*M)*PX)
def label(x,z,t,f,col=(255,255,255)):
    w=d.textlength(t,font=f);px,py=Q(x,z);d.text((px-w/2,py),t,font=f,fill=col,stroke_width=3,stroke_fill=(20,20,20))
for k,v in DIST.items(): label(v['c'][0],v['c'][1]-330 if k!='BAYPORT' else 450,k,fb)
for x,z,t in [(-1600,2800,'BAY'),(-200,-1800,'CRYSTAL LAKE'),(2100,-3700,'SUMMIT PASS'),(-1300,-4250,'GLACIER'),(3300,-200,'RED MESA DESERT'),(-4700,1800,'PACIFIC'),(-2500,3850,'BAY BRIDGE')]: label(x,z,t,fs)
# legend
lx,ly=PX+30,60;d.text((lx,ly-45),'NEW COUNTY: LAYOUT PLAN',font=fb,fill=(255,255,255))
for i,(cls,t) in enumerate([('H','Highway: 4-6 lanes, wide sweeping curves only'),('A','Main road: 2-4 lanes, sweeping'),('B','Country road: 2 lanes, flowing'),('P','Mountain pass: the only hairpins')]):
    o,ow,c,cw=STY[cls];y=ly+i*30+8;d.line([(lx,y),(lx+50,y)],fill=o,width=ow);d.line([(lx,y),(lx+50,y)],fill=c,width=cw);d.text((lx+62,y-9),t,font=fs,fill=(240,240,240))
d.rectangle([lx,ly+125,lx+50,ly+139],fill=(150,146,140));d.line([(lx+4,ly+132),(lx+46,ly+132)],fill=(232,232,232),width=3);d.text((lx+62,ly+122),'Town: flowing streets, no grid',font=fs,fill=(240,240,240))
d.line([(lx,ly+170),(lx+1600/10.24,ly+170)],fill=(255,255,255),width=3);d.text((lx,ly+180),'1 km      (map: 10.2 km square, same as now)',font=fs,fill=(240,240,240))
d.text((lx,ly+205),'N up. Sea west and south, desert east, snow north.',font=fs,fill=(200,200,200))
yy=ly+260
for k,v in DIST.items():
    d.text((lx,yy),k,font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',16),fill=(255,214,120));d.text((lx,yy+20),v['note'],font=fs,fill=(230,230,230));yy+=50
yy+=10
for t in ['Highways: 49 km. A ring round the county, a freeway','  across the middle, one up the middle, a bay bridge.','Main roads 36 km, country roads 22 km, passes 5 km.',
  'Everything links up in loops: no dead ends.','Roads are graded into the land: gentle hills,','  no bumps, nothing floating.','Main roads: curves sized for full speed.','Hairpins only on Summit Pass and the Glacier.','No grid streets anywhere: towns are rings,','  curving avenues and flowing streets.']:
    d.text((lx,yy),t,font=fs,fill=(220,220,220));yy+=24
im.save('mapplan/layout_v2.png')
# road lengths
tot={}
for r in R:
    pts=cr(r['pts'],24,r['closed']);L=sum(math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]) for i in range(len(pts)-1));tot[r['cls']]=tot.get(r['cls'],0)+L
print({k:round(v/1000,1) for k,v in tot.items()})
