# Paints the ground of one campus from the map data: python ground.py main  ->  tex-main-1.png (close, 0.18 m a pixel), tex-main-2.png (wide, 1 m)
import sys
from common import *
from PIL import Image,ImageDraw
from scipy.ndimage import zoom,gaussian_filter
from shapely.ops import unary_union
C={'main':(1430,-330),'jieren':(-320,310),'jianguo':(-1170,60)}
CAMPUS={'main':['慈濟大學','慈濟文化園區','校本部學生宿舍區','同心圓宿舍區'],'jieren':['慈濟大學介仁校區'],'jianguo':['慈濟大學建國校區']}
WIDE={'tertiary':13,'secondary':16,'primary':20,'residential':6.5,'living_street':5,'unclassified':6.5,'service':5.5,'unknown':4,'footway':2.4,'path':1.8,'track':2.8,'cycleway':2.5,'steps':2.5}
def polys(g): return [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and not p.is_empty]
def noise(n,cell,seed,octaves=4):
    r=np.random.default_rng(seed); a=np.zeros((n,n),np.float32); amp=1
    for o in range(octaves):
        k=max(2,int(n/cell*2**o)+2)
        if k>n: break
        z=zoom(r.standard_normal((k,k)).astype(np.float32),(n+8)/(k-1),order=1)[:n,:n]; a+=z*amp; amp*=.55
    return a/a.std()
def paint(name,res,half):
    cx,cy=C[name]; n=int(2*half/res); im=Image.new('RGB',(n,n),(105,122,68)); d=ImageDraw.Draw(im); reach=box(cx-half,cy-half,cx+half,cy+half)
    pt=lambda c:[((x-cx+half)/res,(cy+half-y)/res) for x,y in c]
    def fill(g,col,hole=None):
        for p in polys(g):
            if not p.intersects(reach): continue
            d.polygon(pt(p.exterior.coords),fill=col)
            if hole:
                for h in p.interiors: d.polygon(pt(h.coords),fill=hole)
    def line(g,col,w):
        for l in getattr(g,'geoms',[g]):
            if l.geom_type=='LineString' and l.intersects(reach): d.line(pt(l.coords),fill=col,width=max(1,round(w/res)),joint='curve')
    U=layer('land_use'); rng=np.random.default_rng(5)
    def rows(p,cols,w):
        r=p.minimum_rotated_rectangle; e=np.array(r.exterior.coords)[:4]
        if math.dist(e[0],e[1])<math.dist(e[1],e[2]): e=np.roll(e,-1,0)
        a,b,c_=e[0],e[1],e[3]; L=math.dist(a,c_); k=max(1,int(L/w)); v=(c_-a)/k
        for i in range(k): fill(Polygon([a+v*i,b+v*i,b+v*(i+1),a+v*(i+1)]).intersection(p),cols[i%len(cols)])
    for g,s,c,nm,_ in sorted(U,key=lambda u:-u[0].area):
        if s=='residential': fill(g,(142,140,134))
        elif s in('education','medical','religious','park','recreation') and c not in('pitch','track'): fill(g,(101,128,62))
        elif c in('industrial','commercial','retail','railway','base'): fill(g,(138,136,130))
        elif c=='cemetery': fill(g,(128,134,100))
    for g,s,c,nm,_ in U:
        if c=='farmland':
            for p in polys(g):
                base=[(112,136,64),(134,148,78),(92,124,58),(150,146,96)][int(rng.integers(4))]; fill(p,base)
                if p.area<60000 and res<.5: rows(p,[base,tuple(int(v*.86) for v in base)],2.2)
    land=layer('land')
    for g,s,c,nm,_ in land:
        if s=='forest': fill(g,(56,78,38))
        elif s=='grass': fill(g,(112,134,66))
    B=layer('building'); near=[b for b in B if b[0].centroid.distance(Point(cx,cy))<half*1.4]
    town=unary_union([b[0].buffer(9) for b in near if b[0].area<700]).buffer(5).buffer(-7)
    fill(town,(136,134,128))
    camp=[g for g,s,c,nm,_ in U if nm in CAMPUS[name]]; campus=unary_union(camp)
    for g in camp: fill(g,(94,117,62))
    for g,s,c,nm,_ in U:
        if c=='grass': fill(g,(102,128,62))
        elif s=='pedestrian': fill(g,(176,170,158))
    for g,s,c,nm,_ in layer('water'):
        if g.geom_type in('Polygon','MultiPolygon'): fill(g,(146,144,128) if c=='river' else (74,96,92))
        elif c!='river': line(g,(96,100,88),3)
    for g,s,c,nm,_ in layer('water'):
        if c=='river' and 'Line' in g.geom_type:
            for amp,w1,w2,ph,k in((9,70,31,0,9),(13,95,27,2,4.5),(12,60,41,4,2.6)):   # a braided stream in a gravel bed
                for l in getattr(g,'geoms',[g]):
                    p=[]
                    for s_ in np.arange(0,l.length,5):
                        q,q2=l.interpolate(s_),l.interpolate(min(l.length,s_+1)); dx,dy=q2.x-q.x,q2.y-q.y; n_=math.hypot(dx,dy) or 1; o=amp*(.65*math.sin(s_/w1+ph)+.35*math.sin(s_/w2+2*ph)); p.append((q.x-dy/n_*o,q.y+dx/n_*o))
                    if len(p)>1: line(LineString(p),(96,120,118),k)
    on=[b for b in near if campus.contains(b[0].centroid) and b[0].area>250]
    fill(unary_union([b[0].buffer(4.5,join_style='mitre') for b in on]),(172,168,158),(116,140,76))
    for g,s,c,nm,_ in layer('infrastructure'):
        if c in('parking','motorcycle_parking') and g.geom_type!='Point':
            fill(g,(104,104,104))
            if res<.5:
                for p in polys(g): rows(p,[(104,104,104)],2.6); [line(LineString(q),(214,214,208),.15) for q in stripes(p)]
    S=layer('segment'); road=[(g,WIDE.get(c,5),c) for g,s,c,nm,_ in S if c!='standard_gauge']
    for g,w,c in road:
        if w>4: line(g,(158,156,150),w+1.6)
    for g,w,c in sorted(road,key=lambda r:r[1]): line(g,(172,166,152) if c in('footway','path','steps','cycleway') else (136,126,104) if c=='track' else (98,98,100),w)
    if res<.5:
        for g,w,c in road:
            if w>=12 and g.geom_type=='LineString':
                for o in(-w/2+.6,w/2-.6): line(g.offset_curve(o),(220,220,214),.16)
                for a in np.arange(0,g.length,10): line(shapely.ops.substring(g,a,min(a+4,g.length)),(224,196,96),.18)
    for g,s,c,nm,_ in U:
        if c=='track':
            for p in polys(g):
                if p.length>1500: continue
                q=p.convex_hull
                fill(q,(158,80,62)); fill(q.buffer(-9.8),(102,134,64))
                if res<.5:
                    for k in range(9): line(LineString(q.buffer(-.4-1.18*k).exterior.coords),(226,204,196),.14)
                    r=q.buffer(-14).minimum_rotated_rectangle; line(LineString(r.exterior.coords),(222,230,214),.18)
    for g,s,c,nm,_ in U:
        if c=='pitch':
            for p in polys(g): court(p,nm or '',fill,line,name,res)
        elif c=='playground': fill(g,(176,120,84))
        elif c=='garden': herb(g,fill,line,rows,res)
    a=np.asarray(im,np.float32); big=noise(n,60/res,1)[...,None]; mid=noise(n,6/res,2,3)[...,None]; green=(a[...,1:2]>a[...,0:1]+8).astype(np.float32)
    a*=1+green*(.06*big+.07*mid)+(1-green)*(.03*big+.025*mid)
    a[...,0:1]+=green*big*5
    Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(f'{HERE}/tex-{name}-{1 if res<.5 else 2}.png')
def stripes(p,w=2.6,deep=5.2):
    e=np.array(p.minimum_rotated_rectangle.exterior.coords)[:4]
    if math.dist(e[0],e[1])<math.dist(e[1],e[2]): e=np.roll(e,-1,0)
    u=(e[1]-e[0]); L=np.linalg.norm(u); u/=L; v=e[3]-e[0]; W=np.linalg.norm(v); v/=W; out=[]
    k=max(1,int(W//(deep*2+6.5))); step=W/k
    for i in range(k):
        for s0 in((0,deep),(step-deep,step)) if W>deep*2 else ((0,min(W,deep)),):
            for j in range(int(L/w)+1):
                a=e[0]+u*j*w+v*(i*step+s0[0]); b=e[0]+u*j*w+v*(i*step+s0[1])
                if p.buffer(.5).contains(Point(a)) and p.buffer(.5).contains(Point(b)): out.append((a,b))
    return out
def court(p,nm,fill,line,name,res):
    e=np.array(p.minimum_rotated_rectangle.exterior.coords)[:4]
    if math.dist(e[0],e[1])<math.dist(e[1],e[2]): e=np.roll(e,-1,0)
    u=e[1]-e[0]; L=np.linalg.norm(u); u=u/L; v=e[3]-e[0]; W=np.linalg.norm(v); v=v/W
    if '草' in nm or '壘' in nm or '棒' in nm or '足' in nm or L*W>5200:
        fill(p,(110,148,64))
        if '壘' in nm or '棒' in nm: fill(Point(e[0]+u*L*.25+v*W*.25).buffer(18).intersection(p),(168,128,88))
        return
    out,inn=((166,84,70),(64,120,164)) if name=='jianguo' else ((120,164,140),(96,146,126)) if name=='main' else ((96,140,104),(70,118,146))
    fill(p,out)
    if '網' in nm: a,b=11,24
    else: a,b=15,28
    na,nb=max(1,round(L/(a+4))),max(1,round(W/(b+3)))
    if L/(b+3)*(W/(a+3))>na*nb*1.2: a,b=b,a; na,nb=max(1,round(L/(a+3))),max(1,round(W/(b+4)))
    for i in range(na):
        for j in range(nb):
            ca,cb=min(a,L/na*.86),min(b,W/nb*.86); o=e[0]+u*((i+.5)*L/na)+v*((j+.5)*W/nb)
            q=Polygon([o+u*x*ca/2+v*y*cb/2 for x,y in((-1,-1),(1,-1),(1,1),(-1,1))]); fill(q,inn)
            if res<.5:
                line(LineString(q.exterior.coords),(232,234,230),.16); m=(u,ca,v,cb) if ca<cb else (v,cb,u,ca)
                line(LineString([o-m[0]*m[1]/2,o+m[0]*m[1]/2]),(232,234,230),.16); line(LineString(Point(o).buffer(1.8).exterior.coords),(232,234,230),.16)
def herb(g,fill,line,rows,res):
    fill(g,(110,132,70))
    for p in polys(g): rows(p.buffer(-3),[(78,116,52),(140,132,92),(122,146,66),(140,132,92),(92,128,84),(140,132,92),(146,126,120),(140,132,92)],2.4)
if __name__=='__main__':
    import shapely.ops
    paint(sys.argv[1],.18,470); paint(sys.argv[1],2.0,5200); print(sys.argv[1],'ok')
