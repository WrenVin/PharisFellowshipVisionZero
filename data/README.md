# Houston data inventory

For a filtered spreadsheet or map, use the [dashboard downloads](../DASHBOARD_GUIDE.md). For aggregate counts, use the [public API](../DASHBOARD_API.md). This directory contains the working geography and analysis tables used to build the dashboard.

| Directory | Contents |
| --- | --- |
| [raw](raw/) | Houston’s full-purpose boundary, council districts and Super Neighborhoods from City of Houston GIS |
| [external](external/) | Cached traffic counts, posted speeds, census block groups, sidewalk data and TxDOT road network references |
| [processed](processed/) | Cleaned and enriched streets, frontage roads, intersections, freeway sections, segment CSV and imagery coverage results |

## Choosing the right file

- [Houston street segments](processed/houston_segments.csv) gives one row per analysis segment. The [codebook](CODEBOOK.md) describes the variables, units and limitations.
- [Enriched street network](processed/houston_segments_enriched.gpkg) includes analysis geometry and joined attributes. The [clean network](processed/houston_segments_clean.gpkg) retains the audit layers for merged carriageways and removed fragments.
- [Intersection polygons](processed/houston_intersections.gpkg), [frontage blocks](processed/houston_frontage_segments.gpkg) and [freeway sections](processed/houston_freeway_sections.gpkg) support the dashboard’s location assignments.

The analysis network assigns crashes to the nearest eligible street and can include a partial month. The dashboard separates intersection crashes, applies road and date filters, and includes unmatched records in area totals. See the [location audit](../tests/SPATIAL.md) before comparing results.

Distances in the processing scripts use Texas South Central State Plane survey feet (EPSG 2278). Published GeoJSON uses WGS 84 longitude and latitude. Segment identifiers can change after rebuilding the street network. Retain the edition and source commit with any analysis.

## Source coverage

Street topology comes from OpenStreetMap contributors. Houston Public Works supplies roadway attributes and count stations. Census estimates use the 2023 American Community Survey five-year release. Traffic counts vary in age and coverage. A missing street attribute means it was unavailable in the source or unmatched.

Raw CRIS extracts, access keys and large intermediate crash tables stay outside version control. The [manual build guide](../src/README.md) describes the inputs. The checked-in [dashboard data](../docs/) can be used and tested without those inputs.
