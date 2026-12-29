# Finished renders -> the game's pictures and view.js.  python export.py ..
import sys,json,os
from PIL import Image
dst=sys.argv[1]; os.makedirs(dst+'/img',exist_ok=True); view={}; lawn={}; size=0
for c in('jianguo','jieren','main'):
    J=json.load(open(f'out/f-{c}-bright.exr.json'))
    for k,p in J['places'].items():
        r=lambda q:[round(min(.985,max(.015,q[0])),3),round(min(.97,max(.03,q[1])),3)]; xs=[q[0] for q in p[2:]]; ys=[q[1] for q in p[2:]]; view[k]=dict(top=r(p[0]),door=r(p[1]),box=[round(v,3) for v in(min(xs),min(ys),max(xs),max(ys))])
    lawn[c]=[s for s in J['spots'] if .2<s[1]<.86][:20]
    for m,n in(('bright','sun'),('dim','mist')):
        f=f'out/f-{c}-{m}.png'
        if not os.path.exists(f): continue
        im=Image.open(f).convert('RGB'); o=f'{dst}/img/{c}-{n}.webp'; im.save(o,quality=80 if m=='bright' else 72,method=6); size+=os.path.getsize(o); im.crop((160,560,1760,1060)).resize((480,150),Image.LANCZOS).save(f'{dst}/img/{c}-{n}-small.webp',quality=74,method=6)
rows=',\n'.join(f"  '{k}': {{ top: {v['top']}, door: {v['door']}, box: {v['box']} }}" for k,v in view.items())
open(dst+'/js/view.js','w').write('// Written by map-source/export.py. Where each place and each open piece of lawn appears in its campus picture, as [across, down] between 0 and 1.\nexport const VIEW = {\n'+rows+',\n};\nexport const LAWN = {\n'+',\n'.join(f"  {k}: {json.dumps(v)}" for k,v in lawn.items())+',\n};\n')
print(size//1024,'KB'); print(rows)
