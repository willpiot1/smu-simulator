"""Bake residential frontage choices from the same OSM and NAIP snapshot as world.json.

The game receives only geometry and roof colours. Street tags resolve corner lots, footpath ends and
bright paving suggest approaches. A clear line to a public road is required.
Run after build_lidar.py. Needs numpy and Pillow.
"""
from collections import Counter, defaultdict
from pathlib import Path
from math import floor
import xml.etree.ElementTree as ET
import json
import numpy as np
from PIL import Image, ImageDraw
from build_world import ROOT, SRC, to_xy, area, KX, KZ

DATA = Path(ROOT) / 'src/data'
world = json.loads((DATA/'world.json').read_text())
bounds = 40


def coord(p):
    return floor(p.real/bounds), floor(p.imag/bounds)


def points(b):
    ring = [complex(x,z) for x,z in zip(b['p'][::2],b['p'][1::2])]
    if area([(p.real, p.imag) for p in ring]) > 0:
        ring.reverse()
    return ring


def dot(u,v):
    return (u*v.conjugate()).real


def crosses(a,b,c,d):
    def side(x,y,z):
        return ((x-z)*(y-z).conjugate()).imag > 0
    return side(a,c,d) != side(b,c,d) and side(a,b,c) != side(a,b,d)


def register(grid, a,b,item,pad):
    x,z=coord(complex(min(a.real,b.real)-pad,min(a.imag,b.imag)-pad))
    X,Z=coord(complex(max(a.real,b.real)+pad,max(a.imag,b.imag)+pad))
    for i in range(x,X+1):
        for j in range(z,Z+1):
            grid[i,j].append(item)


roads, walls, addresses, paths = [defaultdict(list) for _ in range(4)]
osm=ET.parse(SRC).getroot()
nodes={n.get('id'): complex(*to_xy(float(n.get('lat')),float(n.get('lon')))) for n in osm.iter('node')}
for el in osm:
    street=el.find("tag[@k='addr:street']")
    if street is None: continue
    coords=[nodes[el.get('id')]] if el.tag=='node' else [nodes[n.get('ref')] for n in el.findall('nd') if n.get('ref') in nodes]
    if coords:
        c=sum(coords)/len(coords)
        register(addresses,c,c,(c,street.get('v')),18)
for r in world['roads']:
    p=[complex(x,z) for x,z in zip(r['p'][::2],r['p'][1::2])]
    if r['t']=='foot':
        for q in [p[0],p[-1]]: register(paths,q,q,q,3)
    elif r.get('n') and r['w']>=5:
        for a,b in zip(p,p[1:]):
            if abs(a-b)>1: register(roads,a,b,(a,b,r['w'],r['n']),44)
for b in world['buildings']:
    pts=points(b)
    for a,c in zip(pts,pts[1:]+pts[:1]):
        register(walls,a,c,(a,c),40)
for p in world['pois']:
    if p['t']=='entrance':
        q=complex(p['x'],p['z'])
        register(paths,q,q,q,3)

# Keep vegetation out of the paving and roof samples. These are colour
# observations, not elevations or evidence of architectural style.
mosaic=Image.new('RGB',(3840,4608))
for t in json.loads((DATA/'imagery.json').read_text())['tiles']:
    tile=Image.open(DATA/'imagery'/t['f'])
    # ArcGIS exportImage preserves aspect in degrees. A square EPSG:4326
    # export of a square in metres includes extra latitude on both sides.
    # Register each tile before sampling. At its edges the offset exceeds
    # 29 m, enough to confuse opposite sides of the street.
    pad=tile.height*(1-KX/KZ)*.5
    tile=tile.resize((768,768),box=(0,pad,tile.width,tile.height-pad))
    mosaic.paste(tile,(round(2*(820+t['x'])),round(2*(900+t['z']))))
rgb=np.array(mosaic)
def pixels(p):
    return rgb[((p.imag+900)*2).astype(int).clip(0,4607),((p.real+820)*2).astype(int).clip(0,3839)].astype(float)


def roof_colour(b):
    # Sample inside the traced footprint, avoiding canopy pixels and the
    # first metre at the eaves where even a small shift picks up lawn.
    pts=[(round(2*(p.real+820)),round(2*(p.imag+900))) for p in points(b)]
    x=min(a for a,_ in pts)
    z=min(a for _,a in pts)
    w=max(a for a,_ in pts)-x+1
    h=max(a for _,a in pts)-z+1
    if x<0 or z<0 or x+w>rgb.shape[1] or z+h>rgb.shape[0]: return
    mask=Image.new('L',(w,h))
    ImageDraw.Draw(mask).polygon([(a-x,c-z) for a,c in pts],fill=1,outline=0,width=2)
    px=rgb[z:z+h,x:x+w][np.asarray(mask)>0].astype(float)
    if len(px)<12: return
    clean=px[px[:,1]<=np.maximum(px[:,0],px[:,2])+5]
    med=np.median(clean if len(clean)>.34*len(px) else px,axis=0)
    b['rc']='#%02x%02x%02x'%tuple(map(int,med))
    # A pale residential shingle is common. Reserve the membrane hint
    # for the brightest, nearly neutral roof samples.
    b['flat']=int(med.max()>165 and np.ptp(med)<40)


def survey(b):
    pts=points(b)
    ar=abs(area([(p.real,p.imag) for p in pts]))
    if ar<48: return
    center=sum(pts)/len(pts)
    street=min(((abs(q-center),name) for q,name in addresses[coord(center)] if abs(q-center)<10),default=(0,None))[1]
    best=1e6
    result=None
    for i,a in enumerate(pts):
        v=pts[(i+1)%len(pts)]-a
        length=abs(v)
        if length<2.05: continue
        mid=a+v*.5
        cell=coord(mid)
        direction=v/length
        n=direction*1j
        for u,w,width,name in roads[cell]:
            axis=(w-u)/abs(w-u)
            normal=axis*1j
            facing=dot(normal,n)
            if abs(facing)<.79: continue
            distance=dot(u-mid,normal)/facing
            reach=distance-width*.5/abs(facing)
            if reach<2.15 or reach>34: continue
            along=dot(mid+n*distance-u,axis)
            if not -2<=along<=abs(w-u)+2: continue
            score=distance+22*(1-abs(facing))+max(0,3.7-length)*2
            score-=7 if name==street else 0
            score+=min(9,abs(dot(mid-center,direction))*.36)
            if score-7>=best: continue
            # Sample paving at candidate door bays. Narrow returns favour
            # one entry. On wide, formal fronts prefer a centre bay.
            bays=max(1,round(length/3.08))
            if length>7.6 and bays%2==0 and length/bays>2.95: bays+=1
            for j in range(bays):
                p=a+v*(j+.5)/bays
                d=reach-dot(p-mid,normal)/facing
                if d<2.15 or d>34: continue
                rank=score+abs(j+.5-bays*.5)*.82
                if any(abs(p-q)<1.9 for q in paths[cell]): rank-=5
                if rank-1.7>=best: continue
                if any(crosses(p+n*.08,p+n*d,c,e) for c,e in walls[cell]): continue
                samples=p+n*np.linspace(.8,d-.4,15)[:,None]+direction*np.array([-.46,0,.46])
                pix=pixels(samples)
                pave=((pix.max(2)-pix.min(2)<28)&(pix.mean(2)>124)).mean()
                rank-=pave*1.65
                if rank<best:
                    best=rank
                    result=(i,bays,j,round(d*10),name,p,n)
    return result


def garden_walks(entries):
    """Infer a continuous walk only on long residential stretches where an
    exposed strip of light paving is visible. Reject parallel mapped paths,
    building edges and intersections. Canopy gaps are bridged per block.
    """
    grid=defaultdict(list)
    for r in world['roads']:
        pts=[complex(x,z) for x,z in zip(r['p'][::2],r['p'][1::2])]
        for a,b in zip(pts,pts[1:]):
            if a!=b:
                register(grid,a,b,(a,b,r['w']/2,r['t']),6)

    def near(p,axis):
        for a,b,r,t in grid[coord(p)]:
            v=(b-a)/abs(b-a)
            if t=='foot' and abs(dot(v,axis))<.84: continue
            d=abs(p-a-v*min(abs(b-a),max(0,dot(p-a,v))))
            if d<r+(1.8 if t=='foot' else .55): return True
        for a,b in walls[coord(p)]:
            if a==b: continue
            v=(b-a)/abs(b-a)
            if abs(p-a-v*min(abs(b-a),max(0,dot(p-a,v))))<1: return True
        return False

    for r in world['roads']:
        if r.get('n') not in entries or r['t']!='road' or r['w']>10: continue
        pts=[complex(x,z) for x,z in zip(r['p'][::2],r['p'][1::2])]
        for a,b in zip(pts,pts[1:]):
            length=abs(b-a)
            if length<48:continue
            axis=(b-a)/length
            for normal in [axis*1j,-axis*1j]:
                homes=[dot(p-a,axis) for p,n in entries[r['n']]
                       if dot(n,normal)<-.82 and -2<dot(p-a,axis)<length+2 and 0<dot(p-a,normal)<37]
                if len(homes)<3:continue
                lo=max(0,min(homes)-14)
                hi=min(length,max(homes)+14)
                off=np.arange(1.75,4.76,.25)
                dist=np.arange(lo,hi,.5)
                ref=a+normal*(r['w']/2+off[:,None])+axis*dist
                pix=pixels(ref)
                brightness=pix.mean(2)
                light=(pix.max(2)-pix.min(2)<28)&(brightness>125)
                score=light.mean(1)+brightness.mean(1)/255-.025*abs(off-2.75)
                best=score.argmax()
                # On these blocks the paths reappear between dense crowns.
                # Short exposed strips suffice where confirmed on the mosaic.
                shaded=a.real < -480 and r['n'] in ('Rankin Avenue','Milton Avenue')
                if light[best].mean()<(.065 if shaded else .115):continue
                start=a+normal*(r['w']/2+off[best])
                prev=None
                for d in range(round(lo),round(hi)+1):
                    p=start+axis*d
                    if d==round(hi) or min(abs(h-d) for h in homes)>24 or near(p,axis):
                        if prev is not None and abs(p-prev)>13:
                            end=p-axis
                            yield [round(v,2) for v in [prev.real,prev.imag,end.real,end.imag]]
                        prev=None
                    elif prev is None:prev=p


if __name__=='__main__':
    records={}
    counts=Counter()
    entries=defaultdict(list)
    for k,b in enumerate(world['buildings']):
        if b['k']!='house':continue
        roof_colour(b)
        front=survey(b)
        if not front:continue
        i,bays,j,d,name,p,n=front
        counts[name]+=1
        entries[name].append((p,n))
        records[k]=[i,bays,j,d]
    print(len(records),'frontages on',len(counts),'streets',counts.most_common(15))
    (DATA/'homes.json').write_text(json.dumps(records,separators=(',',':'))+'\n')
    walks=list(garden_walks(entries))
    print(len(walks),'garden walks')
    (DATA/'garden_walks.json').write_text(json.dumps(walks,separators=(',',':'))+'\n')
    (DATA/'world.json').write_text(json.dumps(world,ensure_ascii=False,separators=(',',':')))
