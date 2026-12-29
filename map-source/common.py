# Shared: local metres around (X0,Y0), map layers, terrain heights
import json,math,glob,os,numpy as np,shapely
from shapely.geometry import shape,Point,Polygon,MultiPolygon,LineString,box
from shapely import affinity
X0,Y0=121.5755,23.9965; KX=111320*math.cos(math.radians(Y0)); KY=110850
HERE=os.path.dirname(os.path.abspath(__file__))
P=lambda g:shapely.transform(g,lambda a:np.c_[(a[:,0]-X0)*KX,(a[:,1]-Y0)*KY])
def layer(t):
    out=[]
    for f in json.load(open(f'{HERE}/{t}.geojson'))['features']:
        p=f['properties']
        if t!='place' and {q['dataset'] for q in p.get('sources') or []}!={'OpenStreetMap'}: continue
        g=P(shapely.force_2d(shape(f['geometry'])))
        out.append((g,p.get('subtype'),p.get('class'),(p.get('names')or{}).get('primary'),p))
    return out
_g={}
def grid(z):
    if z in _g: return _g[z]
    import rasterio
    fs={tuple(map(int,os.path.basename(f)[:-4].split('_')))[1:]:f for f in glob.glob(f'{HERE}/dem/{z}_*.tif')}
    xs=[k[0] for k in fs]; ys=[k[1] for k in fs]; x0,y0=min(xs),min(ys); N=512
    A=np.zeros(((max(ys)-y0+1)*N,(max(xs)-x0+1)*N),np.float32)
    for (x,y),f in fs.items(): A[(y-y0)*N:(y-y0+1)*N,(x-x0)*N:(x-x0+1)*N]=rasterio.open(f).read(1)
    A[A<-50]=0
    from scipy.ndimage import gaussian_filter
    _g[z]=(gaussian_filter(A,6 if z==13 else 0.6),x0,y0,N,2**z); return _g[z]
def height(x,y,z=13):
    from scipy.ndimage import map_coordinates
    A,x0,y0,N,n=grid(z); lon=X0+np.asarray(x)/KX; lat=np.radians(Y0+np.asarray(y)/KY)
    px=((lon+180)/360*n-x0)*N-.5; py=((1-np.arcsinh(np.tan(lat))/math.pi)/2*n-y0)*N-.5
    return map_coordinates(A,[np.atleast_1d(py),np.atleast_1d(px)],order=1,mode='nearest')
