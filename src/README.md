# Building the Houston data

The dashboard runs from [published files](../docs/). These Python scripts are for a manual data refresh or street network rebuild. They write to shared output paths. Work in a separate checkout and retain the previous edition for comparison.

## Before a rebuild

From the repository root, create a Python environment and install the geospatial dependencies.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
```

[config.py](config.py) defines Houston’s file paths, study boundary and coordinate systems. The [input inventory](../data/README.md) lists the files included in the repository. Network rebuilds require access to external services. Some scripts reuse cached files. Record source dates and inspect the cache before replacing it.

## Processing order

Run each script from the root with `python src/filename.py`. Existing, unchanged inputs can be reused. A new street network requires rebuilding all dependent assignments.

1. **Boundaries.** Check the three boundary files in `data/raw`. [fetch_boundary.py](fetch_boundary.py) retrieves the full-purpose city limit. [fetch_superneighborhoods.py](fetch_superneighborhoods.py) retrieves neighborhood geography. Verify the separate council district file against City GIS.
2. **Streets.** Run [pull_osm.py](pull_osm.py), [build_segments.py](build_segments.py), [merge_dual_carriageways.py](merge_dual_carriageways.py) and [clean_slivers.py](clean_slivers.py) in order. Keep the raw edge layer for the additional road types.
3. **Attributes.** Run [conflate_speed.py](conflate_speed.py), [conflate_lanes_width_median.py](conflate_lanes_width_median.py), [conflate_adt.py](conflate_adt.py), [conflate_demographics.py](conflate_demographics.py) and [conflate_sidewalks.py](conflate_sidewalks.py). A fresh Census pull needs `CENSUS_API_KEY`. Parcel land use is outside the citywide build.
4. **Other locations.** Run [build_frontage.py](build_frontage.py) before [build_intersections.py](build_intersections.py). Build directional freeway sections and ramps with [build_freeway.py](build_freeway.py).
5. **Crash records.** Place authorized TxDOT CRIS extracts under `data/raw/CRIS/Houston_Crash_*`. For statewide archives, [extract_cris_houston.py](extract_cris_houston.py) writes to a separate staging directory. Check coverage, schema and record counts before using the staged files. Run [build_crashes.py](build_crashes.py), [assign_crashes.py](assign_crashes.py) and [export_csv.py](export_csv.py). Retain the source tables for the web export.
6. **Reference layers.** Refresh the [High Injury Network](export_hin.py) before the web export if its source changed. [export_area_layers.py](export_area_layers.py) and [export_schools_parks.py](export_schools_parks.py) prepare the optional overlays.
7. **Website.** Run [export_webmap_data.py](export_webmap_data.py), [export_vz_summary.py](export_vz_summary.py) and [pack_webmap_data.py](pack_webmap_data.py) in order. Investigate any missing inputs or fallback warnings. The packed files carry individual crash rows and mapped geometry. The summary is a build snapshot with crash counts, including frontage roads and partial months. Use the public API for complete-month surface street totals.

## Verify an edition

The processing scripts do not update the [public API](../DASHBOARD_API.md), annual overview or edition notes automatically. Reconcile these separately against the complete months in the packed files. Review the edition dates, tests, source attribution and example values. Run the [validation and release checks](../tests/DASHBOARD.md) before publication. Never commit source crash extracts, staging directories, credentials or local caches containing private records.

Optional analyses such as imagery coverage and spatial clustering have separate inputs and dates. See the [reports index](../reports/README.md).
