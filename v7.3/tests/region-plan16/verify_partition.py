"""Validate the four delivered planning polygons (requires Shapely 2.x)."""
import json, pathlib
from shapely.geometry import shape
from shapely.ops import unary_union
root=pathlib.Path(__file__).parent
for family in ['game','real']:
 for shore in ['K','H']:
  d=json.loads((root/f'{family}-regions-{shore}.json').read_text())
  a=shape(d['scope']); p=[shape(x['geometry']) for x in d['regions']]
  assert len(p)==50 and len(set(x['id'] for x in d['regions']))==50
  assert all(x.is_valid and x.area>0 for x in p)
  u=unary_union(p);g=a.difference(u).area;o=u.difference(a).area
  overlap=sum(p[i].intersection(p[j]).area for i in range(50) for j in range(i))
  assert g<1e-3 and o<1e-3 and overlap<1e-3,(family,shore,g,o,overlap)
  ids=[x for r in d['regions'] for x in r['known_footprint_ids']]
  assert len(ids)==len(set(ids)) or family=='game', 'duplicate source ID'
  assert not d['verification']['crossing_asset_ids']
  assert not d['verification']['unowned_asset_ids']
  print(f'{family} {shore}: {len(p)} zones; gap {g:.8f}, outside {o:.8f}, pairwise overlap {overlap:.8f} m2; {len(ids)} footprint records')
