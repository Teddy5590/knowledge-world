# Small mesh kit: walls with real window openings, slabs, hipped and curved roofs.
from common import *
MATS=['wall','trim','glass','lit','roof','roofdark','flat','grass','dark','red','metal','wall2']
class Mesh:
    def __init__(s): s.v=[]; s.f=[]; s.m=[]
    def poly(s,pts,mat): i=len(s.v); s.v+=[tuple(p) for p in pts]; s.f.append(tuple(range(i,i+len(pts)))); s.m.append(MATS.index(mat))
R=np.random.default_rng(11)
def ring(p,ccw=True):
    c=[tuple(q[:2]) for q in p.coords][:-1]; a=sum(c[i-1][0]*c[i][1]-c[i][0]*c[i-1][1] for i in range(len(c))); return c if (a>0)==ccw else c[::-1]
def rings(poly): return [ring(poly.exterior)]+[ring(h,False) for h in poly.interiors]
def polys(g): return [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>.5]
def tris(poly): return [ring(t.exterior) for t in shapely.constrained_delaunay_triangles(poly).geoms]
def cap(M,poly,z,mat,up=True):
    for p in polys(poly):
        for t in tris(p): M.poly([(x,y,z) for x,y in (t if up else t[::-1])],mat)
def prism(M,poly,z0,z1,mat,top=None,bottom=False):
    for p in polys(poly):
        for r in rings(p):
            for i in range(len(r)): (ax,ay),(bx,by)=r[i-1],r[i]; M.poly([(ax,ay,z0),(bx,by,z0),(bx,by,z1),(ax,ay,z1)],mat)
        cap(M,p,z1,top or mat)
        if bottom: cap(M,p,z0,mat,False)
def cube(M,x,y,z,w,d,h,ang,mat,top=None): prism(M,rect(x,y,w,d,ang),z,z+h,mat,top)
def rect(x,y,w,d,ang): return affinity.translate(affinity.rotate(box(-w/2,-d/2,w/2,d/2),ang,origin=(0,0)),x,y)
# One wall from a to b (building on the left of a->b seen from above, so outside is on the right)
def wall(M,a,b,z0,floors,fh,st,ground=None,lit=.25):
    ax,ay=a; dx,dy=b[0]-ax,b[1]-ay; L=math.hypot(dx,dy)
    if L<.05: return
    dx/=L; dy/=L; nx,ny=dy,-dx; P3=lambda u,z,o=0:(ax+dx*u+nx*o,ay+dy*u+ny*o,z); mat=st.get('mat','wall')
    q=lambda u0,z0,u1,z1,m=mat,o=0:M.poly([P3(u0,z0,o),P3(u1,z0,o),P3(u1,z1,o),P3(u0,z1,o)],m)
    q(0,z0-6,L,z0)
    for k in range(floors):
        s=ground if (k==0 and ground) else st; z=z0+k*fh; bay=s['bay']; n=int(round(L/bay)) if L>bay*.8 else 0
        if not n: q(0,z,L,z+fh); continue
        w=L/n; ww=min(s['w'],w*.86); lo,hi=z+s['sill'],z+s['sill']+s['h']; dep=s.get('deep',.35); arch=s.get('arch',False); rad=ww/2 if arch else 0; spring=hi-rad*.9 if arch else hi
        if lo>z+.02: q(0,z,L,lo)
        q(0,hi,L,z+fh); e=0
        for j in range(n):
            c=(j+.5)*w; u0,u1=c-ww/2,c+ww/2; q(e,lo,u0,hi); e=u1
            g='lit' if R.random()<lit else 'glass'
            if s.get('open'): q(u0,lo,u1,hi,'dark',-dep); 
            else: q(u0,lo,u1,hi,g,-dep)
            M.poly([P3(u0,lo),P3(u0,lo,-dep),P3(u0,hi,-dep),P3(u0,hi)][::-1],mat); M.poly([P3(u1,lo),P3(u1,lo,-dep),P3(u1,hi,-dep),P3(u1,hi)],mat); M.poly([P3(u0,lo),P3(u1,lo),P3(u1,lo,-dep),P3(u0,lo,-dep)],'trim')
            if arch:
                A=[(c-math.cos(t)*rad,spring+math.sin(t)*rad*.9) for t in np.linspace(0,math.pi,9)]
                for (x0,y0),(x1,y1) in zip(A,A[1:]): M.poly([P3(x0,y0),P3(x1,y1),P3(x1,hi),P3(x0,hi)],mat); M.poly([P3(x0,y0,-dep),P3(x1,y1,-dep),P3(x1,y1),P3(x0,y0)],mat)
            else: M.poly([P3(u0,hi),P3(u0,hi,-dep),P3(u1,hi,-dep),P3(u1,hi)],mat)
            if s.get('bars') and not s.get('open'):
                for x in np.linspace(u0,u1,s['bars']+2)[1:-1]: q(x-.05,lo,x+.05,hi,'trim',-dep+.06)
                m=lo+(hi-lo)*.68; q(u0,m-.05,u1,m+.05,'trim',-dep+.06)
        q(e,lo,L,hi)
    if st.get('ledge'):
        o=st['ledge']
        for k in range(1,floors+1):
            z=z0+k*fh-.12; M.poly([P3(0,z,0),P3(0,z,o),P3(L,z,o),P3(L,z,0)],'trim'); M.poly([P3(0,z+.3,0),P3(L,z+.3,0),P3(L,z+.3,o),P3(0,z+.3,o)],'trim'); q(0,z,L,z+.3,'trim',o)
def flat(M,poly,z,mat='flat',para=1.0,cornice=.0,stuff=True,trim='wall'):
    for p in polys(poly):
        inn=p.buffer(-.35,join_style='mitre'); prism(M,p.difference(inn),z,z+para,trim); cap(M,inn,z+.05,mat)
        if cornice: c=p.buffer(cornice,join_style='mitre'); prism(M,c.difference(p.buffer(-.1,join_style='mitre')),z-.35,z+.35,'trim',bottom=True)
        if stuff:
            q=p.buffer(-3.5); a=max(((math.dist(u,v),math.degrees(math.atan2(v[1]-u[1],v[0]-u[0]))) for u,v in zip(p.exterior.coords,p.exterior.coords[1:])))[1]
            for _ in range(int(min(70,p.area/60))):
                if q.is_empty: break
                b=q.bounds; x,y=R.uniform(b[0],b[2]),R.uniform(b[1],b[3])
                if not q.contains(Point(x,y)): continue
                r=R.random()
                if r<.6: cube(M,x,y,z,R.uniform(1,3),R.uniform(1,2.2),R.uniform(.9,1.8),a,'metal')
                elif r<.85: prism(M,Point(x,y).buffer(1.1,quad_segs=4),z,z+2.4,'metal')
                elif p.area>350: cube(M,x,y,z,R.uniform(4,7),R.uniform(3.5,5),3.2,a,'wall','flat')
# Roof that rises from every edge towards the middle. curve>1 gives the upswept temple line.
def hip(M,poly,z,slope=.5,over=1.4,top=99,curve=1,mat='roof',n=7):
    for p in polys(poly):
        P0=p.buffer(over,join_style='mitre',mitre_limit=3); lo,hi=0,60
        for _ in range(22):
            m=(lo+hi)/2; lo,hi=(m,hi) if not P0.buffer(-m).is_empty else (lo,m)
        D=min(lo*.995,top/slope); H=D*slope; zz=lambda d:z+H*(d/D)**curve
        prism(M,P0.difference(p.buffer(-.2,join_style='mitre')),z-.35,z,'trim',bottom=True); ds=[D*i/n for i in range(n+1)]; R_=[P0.buffer(-d,join_style='mitre',mitre_limit=3) for d in ds]
        for i in range(n):
            band=R_[i].difference(R_[i+1]) if not R_[i+1].is_empty else R_[i]
            for q in polys(band):
                for t in tris(q):
                    c=[]
                    for x,y in t: k=i if R_[i].boundary.distance(Point(x,y))<1e-4 else i+1; c.append((x,y,zz(ds[k])))
                    M.poly(c,mat)
        if not R_[n].is_empty: cap(M,R_[n],zz(D),mat)
# Gable whose two sides curve upwards to the ridge. ang = direction of the ridge.
def gable(M,x,y,length,width,z,h,ang,over=2,mat='roofdark',curve=1.75,end='wall',walls=True):
    a=math.radians(ang); ux,uy=math.cos(a),math.sin(a); vx,vy=-uy,ux; W=width/2+over; Lh=length/2+over; T=np.linspace(-1,1,17)
    prof=[(t*W,z-h*.06+h*(1-abs(t))**curve) for t in T]; G=lambda l,w,zz:(x+ux*l+vx*w,y+uy*l+vy*w,zz)
    for (w0,z0),(w1,z1) in zip(prof,prof[1:]):
        M.poly([G(-Lh,w0,z0),G(-Lh,w1,z1),G(Lh,w1,z1),G(Lh,w0,z0)][::-1],mat); M.poly([G(-Lh,w0,z0-.7),G(-Lh,w1,z1-.7),G(Lh,w1,z1-.7),G(Lh,w0,z0-.7)],'trim')
        for s in(-1,1): M.poly([G(s*Lh,w0,z0-.7),G(s*Lh,w1,z1-.7),G(s*Lh,w1,z1),G(s*Lh,w0,z0)],'trim')
        if walls:
            for s in(-1,1): M.poly([G(s*(Lh-over),w0,z-1),G(s*(Lh-over),w1,z-1),G(s*(Lh-over),w1,z1-.5),G(s*(Lh-over),w0,z0-.5)],end)
    for s in(-1,1): M.poly([G(-Lh,s*W,prof[0][1]-.7),G(Lh,s*W,prof[0][1]-.7),G(Lh,s*W,prof[0][1]),G(-Lh,s*W,prof[0][1])],'trim')
    M.poly([G(-Lh,-.5,z+h*.98),G(Lh,-.5,z+h*.98),G(Lh,0,z+h*.98+.5),G(-Lh,0,z+h*.98+.5)],mat); M.poly([G(-Lh,.5,z+h*.98),G(-Lh,0,z+h*.98+.5),G(Lh,0,z+h*.98+.5),G(Lh,.5,z+h*.98)],mat)
def block(M,poly,z,floors,fh,st,ground=None,roof='flat',lit=.25,**k):
    for p in polys(poly):
        p=p.simplify(.4)
        for r in rings(p):
            for i in range(len(r)): wall(M,r[i-1],r[i],z,floors,fh,st,ground,lit)
        H=z+floors*fh
        if roof=='flat': flat(M,p,H,**k)
        elif roof=='hip': hip(M,p,H,**k)
WHITE=dict(bay=4.2,w=3.1,sill=1.0,h=1.75,deep=.45,bars=2)
TOWER=dict(bay=3.6,w=2.0,sill=1.0,h=1.6,deep=.5,bars=1)
GREY=dict(bay=5.2,w=3.0,sill=.5,h=2.9,deep=.9,bars=2,arch=True,mat='wall2'); GREYLOW=dict(bay=5.2,w=3.2,sill=.1,h=3.0,deep=1.6,bars=2,mat='wall2')
JG=dict(bay=4.0,w=2.0,sill=.9,h=1.9,deep=.4,bars=1); ARCADE=dict(bay=4.6,w=3.5,sill=0,h=3.5,deep=2.2,arch=True,open=True)
