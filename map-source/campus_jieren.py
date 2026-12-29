KEEP=[];PLANTS=[];PLANTZ=[]
def corners(g,z,h): return [(x,y,zz) for x,y in list(g.minimum_rotated_rectangle.exterior.coords)[:4] for zz in(z,z+h)]
def fid(p):
    for i,(g,s,k,n,q) in enumerate(B):
        if q['id'].startswith(p): done.add(i); return g
F=4.1; low=dict(GREYLOW)
for nm in('2E','2D'): put(nm,3,F,GREY,ground=low,cornice=.8)
for i in('735eca05','96d33319'): g=fid(i); q=g.centroid; block(M,g,gz(q.x,q.y),3,F,GREY,ground=low,cornice=.8)
g=find('圖書館'); a=find('行政中心'); z=gz(-228,370); block(M,g,z,4,F,GREY,ground=low,cornice=.9); block(M,a.difference(g),z,3,F,GREY,ground=low,cornice=.8)
q=g.centroid; hip(M,rect(q.x,q.y,20,14,18),z+4*F+.4,slope=.5,over=1.2,curve=1.5,mat='roofdark',n=5)
PLACE['jr-lib']=[(q.x,q.y,z+4*F+6),(-190,362,z)]+corners(g.union(a),z,4*F)
g=find('學生活動中心'); q=g.centroid; z=gz(q.x,q.y); block(M,g,z,3,4.6,dict(GREY,bay=6,w=3.6,h=3.1),ground=dict(bay=6,w=4.4,sill=0,h=4,deep=2.6,arch=True,open=True,mat='wall2'),cornice=1.0); up=rect(q.x+2,q.y-6,34,26,18); prism(M,up,z+13,z+19,'wall2','flat'); hip(M,up,z+19,slope=.32,over=1.6,curve=1.4,mat='roofdark',n=5)
PLACE['jr-act']=[(q.x,q.y,z+24),(-338,262,z)]+corners(g,z,15)
g=fid('17051638'); q=g.centroid; z=gz(q.x,q.y); block(M,g,z,2,6.2,dict(bay=7,w=4.4,sill=1.5,h=3.4,deep=.8,bars=3,mat='wall2'),roof='hip',slope=.14,over=1.2,mat='roof')
for nm in('男生宿舍','女生宿舍'): put(nm,5,3.5,dict(TOWER,mat='wall2'),cornice=.6)
put('餐廳',2,4,GREY,ground=low,roof='hip',mat='roofdark',curve=1.4,slope=.5)
for nm,n in(('親師樓',4),('慈悲樓',4),('大愛樓',4),('志善樓',4),('幼兒園',2),('妙膳廳',2)): put(nm,n,3.9,GREY,ground=low,cornice=.7)
