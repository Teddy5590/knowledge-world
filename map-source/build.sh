#!/bin/sh
# Makes all six campus pictures again, from nothing. Needs Python 3.13 and about 25 minutes on a laptop.
set -e
cd "$(dirname "$0")"
pip install bpy shapely pyarrow rasterio scipy pillow numpy OpenEXR
for t in buildings/building transportation/segment base/land_use base/land base/water base/infrastructure; do python pull.py $t; done
python dem.py
mkdir -p out
for c in main jieren jianguo; do
  python ground.py $c
  for m in bright dim; do
    python scene.py $c $m 1920 28 out/f-$c-$m.exr
    python develop.py out/f-$c-$m.exr $m out/f-$c-$m.png
  done
done
python export.py ..
