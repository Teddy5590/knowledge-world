KEEP=[];PLANTS=[];PLANTZ=[]
def corners(g,z,h): return [(x,y,zz) for x,y in list(g.minimum_rotated_rectangle.exterior.coords)[:4] for zz in(z,z+h)]
F=4.1; HR=dict(roof='hip',slope=.42,over=1.5,mat='roof')
z=gz(-1120,100)
def hat(x,y,l,w,zt,ang,h=6,mat='roof'): prism(M,rect(x,y,l,w,ang),zt-3,zt+3,'wall'); gable(M,x,y,l,w,zt+3,h,ang,over=1.8,mat=mat)
g=find('智慧樓'); q=g.centroid; block(M,g,z,3,F+.3,JG,ground=ARCADE,cornice=.4,lit=.35); e=math.radians(-10); f=(math.cos(e),math.sin(e)); fx,fy=q.x+f[0]*5,q.y+f[1]*5+1
prism(M,rect(fx,fy,18,21,-10),z+8,z+17,'wall'); gable(M,fx,fy,18,21,z+17,9.5,-10,over=2.6,mat='roof')
px,py=q.x+f[0]*17,q.y+f[1]*17+1; po=rect(px,py,11,18,-10); KEEP.append(po.buffer(5))
for r in rings(po):
    for i in range(4): wall(M,r[i-1],r[i],z,1,6,dict(bay=5.6,w=4.2,sill=0,h=5.2,deep=1.4,arch=True,open=True))
flat(M,po,z+6,para=1.3,stuff=False)
wx,wy=fx+f[0]*9.2,fy+f[1]*9.2
for k in(-1,0,1): cube(M,wx-f[1]*k*5,wy+f[0]*k*5,z+10.6,.3,2.2 if k else 3.0,3.4 if k else 5.6,-10,'roofdark')
PLACE['jg-zhihui']=[(fx,fy,z+27),(q.x+f[0]*36,q.y+f[1]*36,z)]+corners(g,z,14)
for nm,n in(('精進樓',4),('知足樓',4),('感恩樓',4),('協力樓',4),('互愛樓',2),('合心樓',2),('包容樓',4),('善解樓',4)): put(nm,n,F,JG,**HR)
g=find('精進樓'); q=g.centroid; hat(q.x,q.y,14,16,z+4*F+4,-13)
g=find('知足樓'); q=g.centroid; hat(q.x+4,q.y-16,12,12,z+4*F+3,-10,4.5); g=find('感恩樓'); q=g.centroid; hat(q.x+4,q.y+18,12,12,z+4*F+3,-10,4.5)
g=find('圖書館'); q=g.centroid; zl=gz(q.x,q.y); block(M,g,zl,4,F,JG,ground=ARCADE,**HR); t=rect(q.x,q.y,24,26,-13)
for r in rings(t):
    for i in range(4): wall(M,r[i-1],r[i],zl+4*F+3,2,3.6,JG,lit=.4)
hip(M,t,zl+4*F+10.2,slope=.55,over=2.2,curve=1.35,mat='roof',n=6); hat(q.x,q.y,12,13,zl+4*F+16,-13,5.5)
PLACE['jg-lib']=[(q.x,q.y,zl+4*F+24),(q.x+34,q.y-8,zl)]+corners(g,zl,4*F+14)
g=find('智耕樓'); q=g.centroid; zg=gz(q.x,q.y); block(M,g,zg,5,F,JG,**HR); hat(q.x+22,q.y-8,14,15,zg+5*F+3,-17,6)
put('污水處理場',1,5,WHITE,stuff=False)
for nm in('致美樓','致善樓','致真樓'): put(nm,12,3.3,TOWER)
put('太昌活動中心',2,4,WHITE)
