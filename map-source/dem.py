# Downloads the height of the land: python dem.py
import math,urllib.request,ssl,concurrent.futures as cf,os
ctx=ssl.create_default_context()
def t(lon,lat,z): n=2**z; r=math.radians(lat); return int((lon+180)/360*n),int((1-math.asinh(math.tan(r))/math.pi)/2*n)
os.makedirs('dem',exist_ok=True); jobs=[]
for z,(a,b,c,d) in {11:(121.05,23.7,121.75,24.35),13:(121.42,23.93,121.66,24.10)}.items():
    x0,y1=t(a,b,z); x1,y0=t(c,d,z); jobs+=[(z,x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]
def g(j):
    p='dem/%d_%d_%d.tif'%j
    if not os.path.exists(p): open(p,'wb').write(urllib.request.urlopen('https://elevation-tiles-prod.s3.amazonaws.com/geotiff/%d/%d/%d.tif'%j,timeout=60,context=ctx).read())
    return os.path.getsize(p)
with cf.ThreadPoolExecutor(12) as e: s=list(e.map(g,jobs))
print(len(jobs),sum(s)//1024,'KB')
