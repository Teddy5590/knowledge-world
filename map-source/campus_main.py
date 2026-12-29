KEEP=[];PLANTS=[];PLANTZ=[]
def corners(g,z,h): return [(x,y,zz) for x,y in list(g.minimum_rotated_rectangle.exterior.coords)[:4] for zz in(z,z+h)]
r2=math.sqrt(.5); ST=lambda s0,s1,t0,t1:Polygon([((s+t)*r2,(s-t)*r2) for s,t in((s0,t0),(s1,t0),(s1,t1),(s0,t1))])  # s runs to the north-east, t to the south-east
F=3.9; W1=dict(WHITE,ledge=.35)
g=find('醫學院'); z=gz(1467,-413); hi=ST(600,752,1200,1314); lo=ST(600,752,1314,1500); ne=ST(752,900,1200,1500)
for part,n in((hi,8),(lo,5),(ne,6)): block(M,g.intersection(part),z,n,F,W1)
for s,t,n,w,d in((678,1290,9.4,8,9),(752,1312,9.2,9,9),(806,1316,7.2,9,10),(757,1352,7.6,9,12),(690,1343,6.2,8,8)): cube(M,(s+t)*r2,(s-t)*r2,z,w,d,n*F,45,'wall','flat')
e=ST(752,798,1340,1372); KEEP.append(e); block(M,e.difference(g),z,3,F,dict(WHITE,bay=5,w=4.2,h=1.5),ground=dict(bay=6,w=5.2,sill=0,h=3.3,deep=5,open=True))
g=find('生命科學院'); a=ST(600,768,1200,1500); z=gz(1415,-365)
block(M,g.intersection(a),z,9,F,W1,ground=dict(bay=5,w=3.8,sill=0,h=3.5,deep=1.6,arch=True,open=True)); block(M,g.difference(a),z,5,F,W1)
for s,t,n in((724,1238,10),(764,1284,10),(800,1230,6.3)): cube(M,(s+t)*r2,(s-t)*r2,z,8,8,n*F,45,'wall','flat')
PLACE['mn-futian']=[(1415,-365,z+9*F),(1452,-392,z)]+corners(g.intersection(a),z,9*F)
# Great Love: a curved slab between two round towers, a drum in front, a crown of beams on top
g=find('教育傳播學院'); C0=(1366,-262); z=gz(*C0); L=lambda t,u:(C0[0]+(t+u)*r2,C0[1]+(u-t)*r2); fh=3.75
block(M,g,z,3,fh,W1,stuff=False)
Rf=46; uc=48; arc=lambda R_,n=26:[(R_*math.sin(b),uc-R_*math.cos(b)) for b in np.linspace(-.56,.56,n)]
front,back=arc(Rf),arc(Rf+15); slab=Polygon([L(*p) for p in front+back[::-1]]); nf=11
for r in rings(slab):
    for i in range(len(r)):
        p,q=r[i-1],r[i]; m=((p[0]+q[0])/2-C0[0],(p[1]+q[1])/2-C0[1]); u=(m[0]+m[1])*r2; t=(m[0]-m[1])*r2; inside=math.hypot(t,u-uc)<Rf+1; l=math.dist(p,q)
        wall(M,p,q,z,nf,fh,dict(bay=max(l,.1),w=l*.72,sill=.9,h=1.9,deep=.9 if inside else .4,bars=0 if inside else 1,ledge=.9 if inside else 0) if l<6 else WHITE,lit=.3)
flat(M,slab,z+nf*fh)
for t in(-27.5,27.5):
    u=uc-math.sqrt((Rf-1)**2-(t*.86)**2)+4; c=Point(*L(t,u)); PT=c.buffer(6.6,quad_segs=4); block(M,PT,z,13,fh,dict(bay=2.5,w=1.7,sill=.9,h=1.9,deep=.35,ledge=.25),stuff=False); H=z+13*fh; prism(M,c.buffer(5.2,quad_segs=4),H,H+1.6,'wall'); hip(M,c.buffer(6.4,quad_segs=4),H+1.6,slope=.45,over=2.2,curve=1.5,mat='roof',n=4)
top=z+nf*fh
for b in np.linspace(-.47,.47,11): x,y=L((Rf+1)*math.sin(b),uc-(Rf+1)*math.cos(b)); cube(M,x,y,top,.9,.9,7.5,45-math.degrees(b),'trim')
prism(M,Polygon([L(*p) for p in [(( Rf+.2)*math.sin(b),uc-(Rf+.2)*math.cos(b)) for b in np.linspace(-.5,.5,20)]+[((Rf+1.8)*math.sin(b),uc-(Rf+1.8)*math.cos(b)) for b in np.linspace(.5,-.5,20)]]),top+7.5,top+8.6,'trim',bottom=True)
dr=Point(*L(0,13)); dr_=dr.buffer(20.5,quad_segs=12); prism(M,dr_,z+8.5,z+14,'trim','red',True); prism(M,dr.buffer(21.2,quad_segs=12).difference(dr.buffer(19.8,quad_segs=12)),z+13.2,z+14.8,'wall',bottom=True); prism(M,dr.buffer(14,quad_segs=10),z-3,z+8.5,'dark')
for b in np.linspace(-1.45,1.45,12): x,y=L(18.6*math.sin(b),13+18.6*math.cos(b)); prism(M,Point(x,y).buffer(.8,quad_segs=3),z-2,z+8.6,'wall')
KEEP.append(dr.buffer(24)); PLACE['mn-daai']=[(*L(0,8),z+13*fh+4),(*L(6,36),z)]+[(*L(t,u),zz) for t in(-34,34) for u in(-10,32) for zz in(z,z+13*fh)]
g,z=put('體育館',2,6.4,dict(bay=7,w=5,sill=1.2,h=4,deep=1.0,bars=3),ground=dict(bay=7,w=5,sill=0,h=5.2,deep=2.4,arch=True,open=True),cornice=1.6)
put('機車停車場',2,3.4,dict(bay=6,w=5.2,sill=1,h=1.9,deep=4,open=True),stuff=False); put('環保站',1,5,WHITE,roof='hip',mat='metal',slope=.2); put('靜思竹軒',1,4,WHITE,roof='hip',mat='roofdark',curve=1.5,slope=.7)
put('慈濟大學男生宿舍',10,3.4,TOWER); put('慈濟大學女生宿舍',10,3.4,TOWER); put('全球慈濟人寮房',5,3.5,TOWER,roof='hip',slope=.4,top=5,mat='roofdark')
for i,(g,s,k,n,p) in enumerate(B):
    if n in('教職員宿舍','醫護宿舍') and g.centroid.distance(Point(cx,cy))<700: done.add(i); q=g.centroid; block(M,g,gz(q.x,q.y),6 if n[0]=='教' else 7,3.3,TOWER)
put('大愛樓',9,4,WHITE); put('感恩樓',11,4,W1); put('協力樓',9,4,WHITE); put('慈濟五期新大樓',8,3.8,WHITE)
# dining hall: a garden roof around a round open court
find('慈濟聯合餐廳'); c=(1499,-112); z=gz(*c); cc=Point(c); o=Polygon([(c[0]+(39+2.4*math.sin(6*a))*math.cos(a),c[1]+(39+2.4*math.sin(6*a))*math.sin(a)) for a in np.linspace(0,2*math.pi,73)[:-1]]); ho=cc.buffer(15,quad_segs=12); d=o.difference(ho); KEEP.append(o.buffer(4))
for r in rings(d.buffer(-2.4)):
    for i in range(0,len(r)): wall(M,r[i-1],r[i],z,1,5,dict(bay=3.2,w=2.6,sill=.2,h=3.4,deep=.4,bars=1),lit=.4)
prism(M,d,z+4.6,z+5.6,'trim',bottom=True); cap(M,o.buffer(-1).difference(cc.buffer(19)),z+5.7,'grass')
for a in np.linspace(0,2*math.pi,25)[:-1]: x,y=c[0]+37*math.cos(a),c[1]+37*math.sin(a); prism(M,Point(x,y).buffer(.45,quad_segs=3),z-2,z+4.7,'wall')
for _ in range(70): a,r_=rng.uniform(0,6.28),rng.uniform(21,35); PLANTZ.append((c[0]+r_*math.cos(a),c[1]+r_*math.sin(a),z+5.6,('bush',int(rng.integers(4))),1.0))
# Jing Si Hall: stone body, several upswept dark roofs (no game place here)
g=find('靜思堂'); q=(1608,-215); z=gz(*q); A=136; u=(math.cos(math.radians(A)),math.sin(math.radians(A))); v=(-u[1],u[0]); JS=dict(bay=6.5,w=2.6,sill=.6,h=3.0,deep=.9,bars=1); block(M,g,z,4,4.4,JS,roof='none'); H=z+17.6; cap(M,g,H,'flat')
W0=lambda a,b:(q[0]+u[0]*a+v[0]*b,q[1]+u[1]*a+v[1]*b)
for b in(-31,31): prism(M,rect(*W0(0,b),92,26,A),H,H+2,'wall'); gable(M,*W0(0,b),94,28,H+2,12,A)
prism(M,rect(*W0(4,0),112,34,A),H,H+9,'wall'); gable(M,*W0(4,0),114,38,H+9,17,A,over=3)
for a_ in(-46,46): prism(M,rect(*W0(a_,0),20,84,A),H,H+1,'wall'); gable(M,*W0(a_,0),82,22,H+1,9,A+90)
# herb garden
gd=[g for g,s,c_,n,_ in U if n=='中草藥園'][0]; q=gd.representative_point(); z=gz(q.x,q.y); b=gd.bounds
for x in np.arange(b[0],b[2],2.0):
    for y in np.arange(b[1],b[3],2.0):
        if gd.buffer(-3).contains(Point(x,y)) and rng.random()<.42: PLANTS.append((x+rng.uniform(-.6,.6),y+rng.uniform(-.6,.6),('bush',int(rng.choice(4,p=[.35,.2,.27,.18]))),rng.uniform(.5,1.0)))
for a in np.arange(0,gd.exterior.length,9): p=gd.exterior.interpolate(a); (rng.random()<.5) and PLANTS.append((p.x,p.y,('tree',int(rng.integers(4))),.6))
gate=(q.x+14,q.y+8)
for k in(-1,1): cube(M,gate[0]+k*2.4,gate[1],z,.6,.6,3.6,0,'red')
cube(M,*gate,z+3.4,6.4,1.0,1.0,0,'red'); hip(M,rect(q.x-6,q.y-4,7,7,45),z+3,slope=.55,over=1.2,curve=1.5,mat='roofdark',n=4)
for k in range(4): cube(M,q.x-6+2.8*math.cos(k*math.pi/2+math.pi/4)*1.2,q.y-4+2.8*math.sin(k*math.pi/2+math.pi/4)*1.2,z,.4,.4,3.1,0,'red')
PLACE['mn-herb']=[(q.x,q.y,z+7),(q.x+8,q.y-6,z)]+corners(gd,z,4)
