"""Independently check the geography shipped to dashboard users. No data writes."""
import json
import re
import datetime as dt
from pathlib import Path

import numpy as np
import shapely as geo
from pyproj import Transformer
from shapely.geometry import shape
from validate_exports import decode_crashes, decode_segments

DOCS = Path(__file__).resolve().parents[1] / 'docs'
project = Transformer.from_crs(4326, 2278, always_xy=True).transform


def read(name):
    return json.loads((DOCS / name).read_text())


def geometry(name):
    features = decode_segments(read(name + '.packed.json'))
    properties = [row['properties'] for row in features]
    objects = np.array([shape(row['geometry']) for row in features])
    objects = geo.transform(objects, project, interleaved=False)
    invalid = ~geo.is_valid(objects)
    print('SPATIAL', name, len(objects), 'invalid after rounding', int(invalid.sum()))
    # Use repairs only in the diagnostic measurements, never for assignment.
    objects[invalid] = geo.make_valid(objects[invalid])
    return properties, objects


def lengths(properties, shapes, name):
    reported = np.array([p['length_ft'] for p in properties], float)
    measured = geo.length(shapes)
    assert np.all(np.isfinite(reported)) and np.all(reported >= 0)
    print('SPATIAL', name, 'published and measured miles',
          round(reported.sum()/5280, 2), round(measured.sum()/5280, 2),
          'zero length', int((reported == 0).sum()))
    assert abs(reported.sum()/measured.sum() - 1) < .02, name
    return reported


def main():
    blocks, lines = geometry('segments')
    junctions, areas = geometry('intersections')
    highway, sections = geometry('freeway_sections')
    total = lengths(blocks, lines, 'all blocks')
    lengths(highway, sections, 'freeways and ramps')
    outside = np.array([p['mid_ft'] for p in blocks])
    inside = sum(p['length_ft'] for p in junctions)
    assert np.all((outside >= 0) & (outside <= total+1))
    print('SPATIAL miles outside/inside crossings', round(outside.sum()/5280, 2),
          round(inside/5280, 2), 'residual ft', int(total.sum()-outside.sum()-inside))
    assert abs((inside+outside.sum())/total.sum()-1) < .005
    props = blocks + junctions + highway
    objects = np.concatenate((lines, areas, sections))
    ids = {p['seg_id']: i for i, p in enumerate(props)}
    assert len(ids) == len(props), 'Ambiguous location ID'
    street = decode_crashes(read('crashes.packed.json'))
    freeway = decode_crashes(read('freeway_crashes.packed.json'))
    last = dt.date.fromisoformat(max(row[7] for row in street))
    first = (last + dt.timedelta(days=1)).replace(day=1)
    end = (first-dt.timedelta(days=1)).isoformat()
    rows = [p for p in street + freeway if p[7] <= end]
    print('SPATIAL edition', read('vz_summary.json')['generated'], 'through', end)
    ix = np.array([ids[p[14]] if p[14] is not None else -1 for p in rows])
    # Match the dashboard's person records. Crash-level injury fields are used for costs.
    ksi = np.array([len(p[23].split(',')) if p[23] else 0 for p in rows])
    road = np.array([p[24] for p in rows])
    assert set(road) <= {0,1,2,3}
    matched = ix >= 0
    crossing = (ix >= len(lines)) & (ix < len(lines)+len(areas))
    is_street = np.isin(road,[0,3])
    assert np.all((ix[matched] < len(lines)+len(areas)) == is_street[matched])
    points = geo.points(*project([p[1] for p in rows], [p[0] for p in rows]))
    distance = np.full(len(ix),np.nan)
    distance[matched] = geo.distance(points[matched],objects[ix[matched]])
    assert np.isfinite(distance[matched]).all()

    def describe(label, mask):
        print('SPATIAL', label, int(mask.sum()), 'crashes', int(ksi[mask].sum()), 'people K+A')

    # Compare both public tables with counts computed from the published records.
    # Keep the separate pinned values below for regression detection.
    methods = (DOCS / 'vision-zero.html').read_text(encoding='utf-8')
    table = methods.split('class="example coverage-table">', 1)[1].split('</table>', 1)[0]
    audit = Path(__file__).with_name('SPATIAL.md').read_text(encoding='utf-8')
    for code, label in [(0, 'Surface streets'), (3, 'Frontage roads'), (1, 'Freeways'),
                        (2, 'Toll roads'), (None, 'All roads')]:
        mask = road == code if code is not None else np.ones(len(rows), dtype=bool)
        count = ksi[mask].sum()
        unknown = ksi[mask & ~matched].sum()
        assert f'<th scope="row">{label}</th>' in table
        row = table.split(f'<th scope="row">{label}</th>', 1)[1].split('</tr>', 1)[0]
        assert re.findall(r'<td>([0-9,]+)</td>', row) == [
            f'{value:,}' for value in (count - unknown, unknown, count)
        ], label
        title = label if code is not None else 'All'
        assert f'| {title} | {mask.sum():,} | {(mask & ~matched).sum():,} | {count:,} | {unknown:,} |' in audit, label

    # Fixed reference table on the methods page. Keep historical snapshots intact.
    expected = {0:(432860,8207,11688,241,7973),3:(73647,4861,1891,129,535),
                1:(165424,2828,4007,57,0),2:(22862,2443,464,50,0)}
    for r,name in [(0,'surface'),(3,'frontage'),(1,'freeway'),(2,'toll')]:
        mask = road == r
        if read('vz_summary.json')['generated'] == '2026-10-31':
            assert (mask.sum(), (mask & ~matched).sum(), ksi[mask].sum(),
                    ksi[mask & ~matched].sum(), ksi[mask & crossing].sum()) == expected[r], name
        describe(name, mask)
        describe(name+' unmatched', mask & ~matched)
        describe(name+' intersections', mask & crossing)
        line = mask & matched & ~crossing
        if line.any():
            print('SPATIAL', name, 'line distance ft p50/p95/p99/max',
                  np.percentile(distance[line],[50,95,99,100]).round(1).tolist())
        describe(name+' beyond nominal distance + rounding', line & (distance > (205 if r in (0,3) else 255)))
    describe('outside assigned polygon', crossing & (distance>0))
    describe('outside assigned polygon by >5 ft', crossing & (distance>5))
    # Rounding to 0.00001 degree can move both a point and the polygon edge.
    tree = geo.STRtree(areas)
    a,b = tree.query(points,predicate='within')
    deep = geo.distance(points[a],geo.boundary(areas[b])) > 5
    missed = np.zeros(len(rows),bool)
    missed[a[deep]] = True
    describe('unassigned to intersection but >5 ft inside one',is_street & ~crossing & missed)
    for col,attr in [(10,'district'),(15,'sn'),(13,'on_txdot')]:
        different = np.array([i>=0 and row[col]!=props[i].get(attr) for row,i in zip(rows,ix)])
        describe('point versus location '+attr, different)
    for r in (0,3):
        eligible = np.array([(p['road_class']=='Frontage road')==(r==3) for p in blocks])
        print('SPATIAL',r,'miles',round(total[eligible].sum()/5280,2))
        nearby = geo.STRtree(lines[eligible]).query(points[(road==r)&~matched],predicate='dwithin',distance=195)[0]
        print('SPATIAL',r,'unmatched within 195 ft of a published line',len(np.unique(nearby)))
    print('SPATIAL checked',len(rows),'crashes and',len(ids),'unique locations')


if __name__ == '__main__':
    main()
