# Downloads one layer of the map around the campuses: python pull.py buildings/building
import sys,os,io,json,re,urllib.request,concurrent.futures as cf,ssl,struct
import pyarrow.parquet as pq, shapely
B=(121.555,23.985,121.600,24.008); H='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'; R='release/2026-12-16.0/'
ctx=ssl.create_default_context()
def get(u,h={}):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=h),timeout=60,context=ctx).read()
        except Exception as e: err=e
    raise err
class F(io.RawIOBase):  # a remote file read by ranges, tail kept in memory
    def __init__(s,k,size): s.u=H+k; s.n=size; s.p=0; t=min(size,1<<20); s.t0=size-t; s.tail=get(s.u,{'Range':f'bytes={s.t0}-{size-1}'})
    def seekable(s): return True
    def readable(s): return True
    def tell(s): return s.p
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def read(s,n=-1):
        n=s.n-s.p if n<0 else min(n,s.n-s.p); a=s.p; s.p+=n
        if n<=0: return b''
        return s.tail[a-s.t0:a-s.t0+n] if a>=s.t0 else get(s.u,{'Range':f'bytes={a}-{a+n-1}'})
def files(theme,typ):
    out=[];tok=''
    while True:
        x=get(H+f'?list-type=2&prefix={R}theme={theme}/type={typ}/'+(f'&continuation-token={urllib.request.quote(tok,safe="")}' if tok else '')).decode()
        out+=[(k,int(s)) for k,s in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',x)]
        m=re.search(r'<NextContinuationToken>([^<]+)',x)
        if not m: return out
        tok=m[1]
def one(a):
    k,n=a; f=F(k,n); pf=pq.ParquetFile(f,pre_buffer=False); md=pf.metadata; ix={md.schema.column(i).path:i for i in range(md.num_columns)}; keep=[]
    for g in range(md.num_row_groups):
        rg=md.row_group(g); st=lambda c:rg.column(ix['bbox.'+c]).statistics
        if st('xmax').max>=B[0] and st('xmin').min<=B[2] and st('ymax').max>=B[1] and st('ymin').min<=B[3]: keep.append(g)
    rows=[]
    for g in keep:
        for r in pf.read_row_group(g).to_pylist():
            b=r['bbox']
            if b['xmax']>=B[0] and b['xmin']<=B[2] and b['ymax']>=B[1] and b['ymin']<=B[3]:
                rows.append({'type':'Feature','geometry':json.loads(shapely.to_geojson(shapely.from_wkb(r.pop('geometry')))),'properties':r})
    return rows
theme,typ=sys.argv[1].split('/')
fs=files(theme,typ)
with cf.ThreadPoolExecutor(24) as ex: rows=[r for rs in ex.map(one,fs) for r in rs]
json.dump({'type':'FeatureCollection','features':rows},open(typ+'.geojson','w'),ensure_ascii=False,default=str); print(typ,len(fs),'files',len(rows),'rows')
